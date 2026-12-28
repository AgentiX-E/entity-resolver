/**
 * SQL Pipeline Engine — full DuckDB pushdown with parameters trained on the
 * candidate set.
 *
 * Architecture (identical for dedupe and two-source linkage):
 *
 *   1. Blocking keys are materialised into a key table `(row, pass, key, side)`.
 *      A token pass contributes one row per token, so multi-key blocking is
 *      expressed as a single equi-join instead of a UNION of one SELECT per
 *      pass.
 *   2. One `CREATE TABLE ... AS SELECT` produces the comparison levels — one
 *      integer column per comparison, the Fellegi-Sunter estimator's input.
 *   3. A deterministic sample of those levels is read back and EM estimates
 *      `m`, `u` and the prior λ *on the candidate population*.
 *   4. Scoring is a single pass over the level table: prior log-odds plus
 *      `log2(m/u)` per field.
 *
 * Only the level integers and the final scores cross the FFI boundary; the
 * text stays in the engine. Training on the candidate set is what makes the
 * score interpretable: fixed ±log2(9) weights assume every field separates at
 * 10:1, which is false on corpora where a shared title word is nearly
 * meaningless.
 */
import type { PipelineConfig } from './runner.js';
import { runBoundaryGate } from './boundary-gate.js';
import { pairKey } from '../matching/sql-comparison.js';
import type { BoundaryGateReport, GatePools } from './boundary-gate.js';
import type { BlockingConfig, BlockingPass, TokenVocabulary } from '../blocking/types.js';
import {
  DEFAULT_BM25_B,
  DEFAULT_BM25_K1,
  DEFAULT_RRF_K,
  DEFAULT_TOP_K,
} from '../blocking/types.js';
import { MISSING_LEVEL, comparisonKey } from '../matching/comparison.js';
import type { ComparisonLevel, ComparisonSpec } from '../matching/comparison.js';
import type { ISqlBackend, SqlRow } from '../interfaces/ISqlBackend.js';
import { weightToProbability } from '../fellegi-sunter/match-weight.js';
import type { FSParameters } from '../fellegi-sunter/parameters.js';
import type {
  ConditionalDependenceOption,
  FieldPairInteraction,
} from '../fellegi-sunter/conditional-dependence.js';
import { DEFAULT_LEVEL_THRESHOLD, resolveLevelThreshold } from '../matching/comparison.js';
import { requiresCorpus } from '../matching/corpus-stats.js';
import {
  embeddingTextFields,
  prepareEmbeddingScorer,
  requiresEmbedding,
  validateComparisonTextFields,
} from '../matching/embedding-cosine.js';
import type { EmbeddingRunOptions } from '../matching/embedding-cosine.js';
import { getFieldString } from '../types/core.js';
import {
  CHANCE_PAIR_SAMPLE,
  MISSING_LEVEL_INDEX,
  NO_LEVEL,
  levelWeight,
  priorLogOdds,
  trainFromLevels,
  uniformParameters,
} from '../fellegi-sunter/level-training.js';
import { preprocessRecords } from '../preprocessing/cleaner.js';
import { buildBlockingKeys, buildTokenVocabulary } from '../blocking/standard.js';
import { blockingRerankRows, prepareBlockingRerank } from '../blocking/rerank.js';
import type { PreparedBlockingRerank } from '../blocking/rerank.js';
import {
  fitContinuousTilt,
  resolveContinuousAggregation,
  sampleRecordIndices,
} from '../fellegi-sunter/continuous-tilt.js';
import { sampleChancePairs } from './chance-sample.js';
import type { ResolvedContinuousAggregation } from '../fellegi-sunter/continuous-tilt.js';
import {
  FULLWIDTH_TO_ASCII_FROM,
  FULLWIDTH_TO_ASCII_TO,
  TRADITIONAL_TO_SIMPLIFIED_FROM,
  TRADITIONAL_TO_SIMPLIFIED_TO,
} from '../preprocessing/cjk-dictionaries.js';
import { cjkOrganizationSimilarity, cjkPinyinSimilarity } from '../preprocessing/pinyin.js';
import { cjkStrokeSimilarity } from '../preprocessing/stroke.js';
import {
  aliasSetSimilarity,
  organizationEnsembleSimilarity,
} from '../matching/scorers/js/scorers.js';

export interface SqlPipelineResult {
  /**
   * Scored candidate pairs. `score` and `probability` are the posterior
   * probability; `weight` is the same posterior as log-odds in bits, which
   * stays informative above the point where the probability rounds to 1.
   */
  pairs: {
    leftId: number;
    rightId: number;
    score: number;
    probability: number;
    weight: number;
  }[];
  timing: { blockingMs: number; comparisonMs: number; emMs: number };
  stats: { inputRows: number; blockedPairs: number; scoredPairs: number };
  /** Present only when a boundary gate ran, and what it cost to run. */
  boundaryGate?: BoundaryGateReport;
}

/**
 * Upper bound on the pairs EM trains on.
 *
 * EM is iterative: every extra pair is re-scored on every iteration. Fifty
 * thousand pairs already pin the level distributions far tighter than the
 * posterior needs, and the sample is drawn deterministically so repeated runs
 * produce identical parameters.
 */
const MAX_TRAINING_PAIRS = 50_000;

/**
 * Records sampled per side to measure the chance-agreement distribution `u`.
 *
 * 200 × 200 cross-pool pairs give each level a sample in the thousands while
 * staying small enough to read back in one go. Sampling *without* blocking is
 * the point: these pairs are never selected for agreeing, so the level
 * distribution they show is the one u is defined by.
 */

/** Which side of a key table a record belongs to. */
const SIDE_LEFT = 0;
const SIDE_RIGHT = 1;

/** One row of the blocking-key table. */
interface KeyRow extends Record<string, unknown> {
  readonly __row_id: number;
  readonly __pass: number;
  readonly __key: string;
  readonly __side: number;
}

// ─── Public entry points ───────────────────────────────────────────

/**
 * Materialize the record ids the chance-agreement sample compares.
 *
 * The continuous tilt reads its chance expectation on a record sample chosen by
 * `sampleRecordIndices`; the SQL layer writes exactly those ids so the JS and
 * SQL tilt fits see the same chance pairs.
 */
async function createChanceSampleTable(
  backend: ISqlBackend,
  name: string,
  leftCount: number,
  rightCount: number,
  perSide: number,
  sample: (total: number, count: number) => number[],
): Promise<void> {
  const rows: Record<string, unknown>[] = [];
  for (const id of sample(leftCount, perSide)) rows.push({ __side: 0, __rid: id });
  for (const id of sample(rightCount, perSide)) rows.push({ __side: 1, __rid: id });
  await backend.createTempTable(rows, { name });
}

/**
 * Materialize the chance-agreement pair list the in-memory estimator compares.
 *
 * The rows are the exact pair ids `sampleChancePairs` draws over the full
 * product, so the SQL layer never re-draws its own sample: both paths fit `u`
 * on the same pairs. `skipSelfPairs` mirrors the dedupe guard on one pool.
 */
async function createChancePairTable(
  backend: ISqlBackend,
  name: string,
  leftCount: number,
  rightCount: number,
  pairCount: number,
  skipSelfPairs: boolean,
): Promise<number> {
  const pairs = sampleChancePairs(leftCount, rightCount, pairCount, skipSelfPairs);
  const rows = pairs.map((pair) => ({ __lid: pair.leftId, __rid: pair.rightId }));
  if (rows.length > 0) await backend.createTempTable(rows, { name });
  return rows.length;
}

/** Join a side of the chance sample to its record table. */
function chanceCte(alias: string, table: string, chanceTable: string, side: number): string {
  return `SELECT ${alias}.* FROM ${table} ${alias}
JOIN ${chanceTable} c ON CAST(c.__side AS INTEGER) = ${side}
  AND CAST(${alias}.__row_id AS BIGINT) = CAST(c.__rid AS BIGINT)`;
}

/**
 * Normalize a record pool before it is written to SQL.
 *
 * The in-memory pipeline runs `preprocessRecords` — Unicode repair, NFKC and
 * lowercasing — before blocking and comparison. Skipping it here made the SQL
 * path score raw text: `Intel® Core™` only yields the token `tm` after repair,
 * so the two paths disagreed on candidate pairs and weights. The copy keeps
 * the caller's array untouched.
 */
function preprocessPool(records: readonly Record<string, unknown>[]): Record<string, unknown>[] {
  const copy = records.map((record) => ({ ...record }));
  preprocessRecords(copy);
  return copy;
}

/** Deduplicate a single record pool. */
export async function runSqlPipeline(
  records: readonly Record<string, unknown>[],
  config: PipelineConfig,
  backend: ISqlBackend,
  embedding?: EmbeddingRunOptions,
): Promise<SqlPipelineResult> {
  const prepared = preprocessPool(records);
  const cols = Object.keys(prepared[0] ?? {});
  const inputTable = `__er_in_${Date.now()}`;

  await backend.createTempTable(
    prepared.map((r, i) => ({ __row_id: i, ...r })),
    { name: inputTable },
  );

  const activeComps = config.comparisons.filter((c) => cols.includes(c.field));
  const passes = selectBlockingPasses(
    config.blocking,
    activeComps.map((c) => c.field),
    cols,
  );

  const result = await blockCompareScore({
    backend,
    passes,
    comparisons: activeComps,
    leftTable: inputTable,
    rightTable: inputTable,
    inputRows: prepared.length,
    // Records per side, used to build keys and to report left/right identity.
    leftRecords: prepared,
    rightRecords: prepared,
    lineage: 'dedupe',
    ...(config.tfFields === undefined ? {} : { tfFields: config.tfFields }),
    ...(embedding === undefined ? {} : { embedding }),
    ...(config.continuousAggregation === undefined
      ? {}
      : { continuous: resolveContinuousAggregation(config.continuousAggregation) }),
    ...(config.conditionalDependence === undefined
      ? {}
      : { conditionalDependence: config.conditionalDependence }),
  });

  return gateSqlResult(result, config, { left: prepared });
}

/**
 * Link two separate record pools (DBLP-ACM, Abt-Buy, Amazon-Google).
 *
 * Right-hand ids are rebased to the right pool so callers index into the pool
 * they passed in, not into a virtual concatenation of both.
 */
export async function runSqlLinkage(
  leftRecords: readonly Record<string, unknown>[],
  rightRecords: readonly Record<string, unknown>[],
  config: PipelineConfig,
  backend: ISqlBackend,
  embedding?: EmbeddingRunOptions,
): Promise<SqlPipelineResult> {
  // Only columns present on both sides can take part in a join predicate or a
  // comparison. Reading the left schema alone makes every right-side reference
  // to a left-only column a binder error.
  const leftPrepared = preprocessPool(leftRecords);
  const rightPrepared = preprocessPool(rightRecords);
  const leftCols = Object.keys(leftPrepared[0] ?? {});
  const rightCols = Object.keys(rightPrepared[0] ?? {});
  const cols = leftCols.filter((c) => rightCols.includes(c));
  const leftTable = `__er_l_${Date.now()}`;
  const rightTable = `__er_r_${Date.now()}`;

  await backend.createTempTable(
    leftPrepared.map((r, i) => ({ __row_id: i, ...r })),
    { name: leftTable },
  );
  // Right-hand rows keep their own index space; the key table's side column
  // prevents a left row from ever joining a left row.
  await backend.createTempTable(
    rightPrepared.map((r, i) => ({ __row_id: i, ...r })),
    { name: rightTable },
  );

  const activeComps = config.comparisons.filter((c) => cols.includes(c.field));
  const passes = selectBlockingPasses(
    config.blocking,
    activeComps.map((c) => c.field),
    cols,
  );

  const result = await blockCompareScore({
    backend,
    passes,
    comparisons: activeComps,
    leftTable,
    rightTable,
    inputRows: leftPrepared.length + rightPrepared.length,
    leftRecords: leftPrepared,
    rightRecords: rightPrepared,
    lineage: 'linkage',
    ...(config.tfFields === undefined ? {} : { tfFields: config.tfFields }),
    ...(embedding === undefined ? {} : { embedding }),
    ...(config.continuousAggregation === undefined
      ? {}
      : { continuous: resolveContinuousAggregation(config.continuousAggregation) }),
    ...(config.conditionalDependence === undefined
      ? {}
      : { conditionalDependence: config.conditionalDependence }),
  });

  return gateSqlResult(result, config, { left: leftPrepared, right: rightPrepared });
}

/**
 * Apply the boundary gate to a scored run, keeping the rows the gate kept.
 *
 * The rows carry `weight`, which `ScoredPair` does not, so the survivors are
 * selected by key rather than replaced: gating decides membership, not shape.
 */
async function gateSqlResult(
  result: SqlPipelineResult,
  config: PipelineConfig,
  pools: GatePools,
): Promise<SqlPipelineResult> {
  if (config.boundaryGate === undefined) return result;

  const gated = await runBoundaryGate(
    result.pairs.map((p) => ({
      leftId: p.leftId,
      rightId: p.rightId,
      score: p.score,
      probability: p.probability,
    })),
    pools,
    config.boundaryGate,
    config.matchThreshold,
  );

  const kept = new Set(gated.pairs.map((p) => pairKey(p.leftId, p.rightId)));
  return {
    ...result,
    pairs: result.pairs.filter((p) => kept.has(`${p.leftId}:${p.rightId}`)),
    boundaryGate: gated.report,
  };
}

// ─── Shared pipeline ──────────────────────────────────────────────

interface PipelineArgs {
  readonly backend: ISqlBackend;
  readonly passes: readonly BlockingPass[];
  readonly comparisons: readonly ComparisonSpec[];
  readonly leftTable: string;
  readonly rightTable: string;
  readonly inputRows: number;
  readonly leftRecords: readonly Record<string, unknown>[];
  readonly rightRecords: readonly Record<string, unknown>[];
  readonly lineage: 'dedupe' | 'linkage';
  /** Fields whose agreement earns a term-frequency correction. */
  readonly tfFields?: readonly string[];
  /** Provider and budget for any `embedding_cosine` comparison. */
  readonly embedding?: EmbeddingRunOptions;
  /** Continuous tilt options; absent, discrete level aggregation is used. */
  readonly continuous?: ResolvedContinuousAggregation;
  /** Pairwise conditional-dependence extension for the discrete weights. */
  readonly conditionalDependence?: ConditionalDependenceOption;
}

async function blockCompareScore(args: PipelineArgs): Promise<SqlPipelineResult> {
  const { backend, passes, comparisons, leftTable, rightTable, lineage } = args;
  for (const comparison of comparisons) validateComparisonTextFields(comparison);
  if (args.continuous !== undefined && comparisons.length === 0) {
    throw new Error(
      'continuousAggregation requires at least one comparison whose fields exist on both sides',
    );
  }
  const stamp = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const keyTable = `__er_k_${stamp}`;
  const blockedTable = `__er_b_${stamp}`;
  const levelTable = `__er_lv_${stamp}`;
  // The input tables are owned by this call, so cleanup covers them too.
  // Dropping the same name twice is harmless: `dropAll` ignores failures.
  const tables = [keyTable, blockedTable, levelTable, leftTable, rightTable];
  let vectorTable: string | undefined;
  let embeddingTable: string | undefined;
  let tokenTables: ComparisonTokenTables | undefined;

  // Scorers that need engine-side macros. `createFunction('ensemble_similarity')`
  // installs the whole family (token_sort_similarity, dl_normalized_similarity,
  // ensemble_similarity); a backend without macro support leaves them undefined
  // and the generated SQL fails loudly rather than scoring every pair 0.
  const needsMacros = comparisons.some(
    (c) => c.scorerName === 'ensemble' || c.scorerName === 'token_sort',
  );
  if (needsMacros && backend.createFunction) {
    await backend.createFunction('ensemble_similarity', () => 0);
  }
  for (const [scorerName, score] of [
    ['cjk_pinyin', cjkPinyinSimilarity],
    ['cjk_org', cjkOrganizationSimilarity],
    ['cjk_stroke', cjkStrokeSimilarity],
    ['org_ensemble', organizationEnsembleSimilarity],
    ['alias_set', aliasSetSimilarity],
  ] as const) {
    if (!comparisons.some((c) => c.scorerName === scorerName)) continue;
    if (!backend.createFunction) {
      throw new Error(
        `Scorer "${scorerName}" needs a SQL backend with createFunction() support to register its scalar function.`,
      );
    }
    await backend.createFunction(scorerName, (a, b) => score(a, b));
  }
  const needsTokenizer = comparisons.some(
    (c) =>
      c.scorerName === 'token_set' ||
      c.scorerName === 'idf_cosine' ||
      c.scorerName === 'digit_token_set',
  );
  if (needsTokenizer) {
    for (const statement of tokenizerMacroSql()) await backend.exec(statement);
  }

  try {
    // No usable blocking pass means no candidate can exist. Returning here keeps
    // `streamKeyTable` from producing a table that is never created.
    if (passes.length === 0) {
      return {
        pairs: [],
        timing: { blockingMs: 0, comparisonMs: 0, emMs: 0 },
        stats: { inputRows: args.inputRows, blockedPairs: 0, scoredPairs: 0 },
      };
    }

    // A rerank pass needs its vectors before the candidate SQL is rendered; the
    // preparation validates every spec and checks the text budget before the
    // first provider call, exactly as the in-memory path does.
    let rerankByPass: Map<number, SqlRerankPass> | undefined;
    if (passes.some((pass) => pass.rerank !== undefined)) {
      const corpus =
        lineage === 'linkage' ? [...args.leftRecords, ...args.rightRecords] : args.leftRecords;
      const prepared = await prepareBlockingRerank(corpus, passes, args.embedding);
      if (prepared !== undefined) {
        const built = await buildSqlRerankTable({
          backend,
          prepared,
          passes,
          leftRecords: args.leftRecords,
          lineage,
          stamp,
          tables,
        });
        rerankByPass = built.byPass;
      }
    }

    // ── Stage 1: blocking keys ──
    const t0 = performance.now();
    const vocabularies = buildVocabularies(args.leftRecords, args.rightRecords, passes);
    // One stream, both pools: a key table is created by the first batch, so a
    // second `createTempTable` on the same name would collide.
    const segments =
      lineage === 'linkage'
        ? [
            { records: args.leftRecords, side: SIDE_LEFT },
            { records: args.rightRecords, side: SIDE_RIGHT },
          ]
        : [{ records: args.leftRecords, side: SIDE_LEFT }];
    await streamKeyTable(backend, keyTable, segments, passes, vocabularies);

    const sidePredicate =
      lineage === 'linkage'
        ? `l.k_side = ${SIDE_LEFT} AND r.k_side = ${SIDE_RIGHT}`
        : `l.k_side = ${SIDE_LEFT} AND r.k_side = ${SIDE_LEFT} AND l.k_row < r.k_row`;

    // Key columns are cast on read: `streamToTable` types every column as
    // VARCHAR, and comparing row ids as text puts "10" before "9". The cast
    // keeps the backend-agnostic contract intact without assuming the engine
    // inferred numeric types.
    await backend.exec(
      renderBlockedPairsSql({
        keyTable,
        blockedTable,
        passes,
        lineage,
        totalRecords: args.inputRows,
        sidePredicate,
        ...(rerankByPass === undefined ? {} : { rerankByPass }),
      }),
    );
    const blockedRows = await backend.rowCount(blockedTable);
    const blockingMs = performance.now() - t0;

    if (blockedRows === 0) {
      return {
        pairs: [],
        timing: { blockingMs, comparisonMs: 0, emMs: 0 },
        stats: { inputRows: args.inputRows, blockedPairs: 0, scoredPairs: 0 },
      };
    }

    // ── Stage 2: comparison levels ──
    const t1 = performance.now();
    if (comparisons.length === 0) {
      // Nothing to compare: every candidate pair is reported with the prior
      // weight alone. Emitting `SELECT ,` instead would be a syntax error.
      await backend.exec(
        `CREATE TABLE ${levelTable} AS
SELECT b.left_id, b.right_id FROM ${blockedTable} b`,
      );
    } else {
      // Token-set comparisons tokenise each record once instead of once per
      // candidate pair. On DBLP-Scholar the word pass yields 2.3M pairs over
      // 66,879 records, and re-running the tokenizer on every pair was the
      // single largest cost in the run; the cached list keeps the per-pair
      // arithmetic identical (same distinct lists, same Jaccard expression).
      if (
        comparisons.some((c) => c.scorerName === 'token_set' || c.scorerName === 'digit_token_set')
      ) {
        tokenTables = await buildComparisonTokenTables({
          backend,
          comparisons,
          leftTable,
          rightTable,
          lineage,
          leftCount: args.leftRecords.length,
          stamp,
          tables,
        });
      }
      // Corpus-fitted comparisons need one vector table for the run, shared by
      // the level table and the random-pair sample that estimates `u`.
      const corpusFields = [
        ...new Set(comparisons.filter((c) => requiresCorpus(c.scorerName)).map((c) => c.field)),
      ];
      if (corpusFields.length > 0) {
        vectorTable = await buildTokenVectorTables({
          backend,
          fields: corpusFields,
          leftTable,
          rightTable,
          lineage,
          leftCount: args.leftRecords.length,
          stamp,
          tables,
        });
      }
      // Embedding-fitted comparisons are materialised only once blocking has
      // produced candidates, so a run with no pairs spends no provider calls.
      if (comparisons.some((c) => requiresEmbedding(c.scorerName))) {
        embeddingTable = await buildEmbeddingTable({
          backend,
          comparisons,
          leftRecords: args.leftRecords,
          rightRecords: args.rightRecords,
          lineage,
          embedding: args.embedding,
          stamp,
          tables,
        });
      }
      await backend.exec(
        `CREATE TABLE ${levelTable} AS
${buildLevelQuery({
  comparisons,
  blockedTable,
  leftTable,
  rightTable,
  rightOffset: lineage === 'linkage' ? args.leftRecords.length : 0,
  ...(vectorTable === undefined ? {} : { vectorTable }),
  ...(embeddingTable === undefined ? {} : { embeddingTable }),
  ...(tokenTables === undefined ? {} : { tokenTables }),
  ...(args.continuous === undefined ? {} : { includeScores: true }),
})}`,
      );
    }
    const comparisonMs = performance.now() - t1;

    // ── Stage 2b: term-frequency correction ──
    //
    // `tfFields` is part of the public pipeline config, and the scoring SELECT
    // has to see it or the option silently does nothing on the SQL path. The
    // correction is evidence in log-odds, so it is a column added to the score
    // rather than a factor multiplying the probability; see
    // `computeTermFrequencyCorrection` for the derivation.
    const tfComparisons = comparisons.filter((c) => args.tfFields?.includes(c.field) === true);
    let scoringTable = levelTable;
    let tfTerm = '';
    if (tfComparisons.length > 0) {
      const vfTable = `__er_vf_${stamp}`;
      const tfTable = `__er_tf_${stamp}`;
      tables.push(vfTable, tfTable);
      const corpus =
        lineage === 'linkage' ? [...args.leftRecords, ...args.rightRecords] : args.leftRecords;

      // One vocabulary row per (field, value), shared by every comparison on
      // that field. A config may compare a field twice — a digit-token and an
      // IDF-cosine comparison on the same name, as Abt-Buy does — and pushing
      // the field's vocabulary once per comparison duplicated every row in the
      // frequency table; each per-comparison LEFT JOIN then matched k rows
      // instead of one and multiplied the scoring table by k^(2k): 16x for two
      // comparisons. F1 hid it because metrics dedupe by pair key, but the
      // scoring SELECT shipped 16 copies of every candidate pair.
      const tfFieldList = [...new Set(tfComparisons.map((c) => c.field))];
      const frequencies: Record<string, unknown>[] = [];
      const meanFrequency = new Map<string, number>();
      for (const field of tfFieldList) {
        const counts = new Map<string, number>();
        for (const record of corpus) {
          // `getFieldString` is what `buildTermFrequencies` uses, so the SQL
          // path and the JavaScript path profile the corpus identically.
          const value = getFieldString(record, field).trim().toLowerCase();
          if (value === '') continue;
          counts.set(value, (counts.get(value) ?? 0) + 1);
        }
        for (const [value, df] of counts) frequencies.push({ field, value, df });
        let occurrences = 0;
        for (const df of counts.values()) occurrences += df;
        meanFrequency.set(field, counts.size === 0 ? 0 : occurrences / counts.size);
      }
      await backend.createTempTable(frequencies, { name: vfTable });

      const normalised = (alias: string, field: string): string =>
        `lower(trim(CAST(${alias}."${field}" AS VARCHAR)))`;
      const columns = tfComparisons.map((c, i) => {
        // Every column `createTempTable` writes is VARCHAR, so the count is
        // cast before it reaches arithmetic.
        const leftFreq = `COALESCE(CAST(fl${i}.df AS DOUBLE), 1)`;
        const rightFreq = `COALESCE(CAST(fr${i}.df AS DOUBLE), 1)`;
        // Levels are stored as indices; `NO_LEVEL` is the "no level matched"
        // sentinel, so the bonus applies exactly when the field agreed.
        // log2(mean² / (df_l * df_r)), with the field's own mean frequency as
        // the baseline: an average value earns nothing.
        // Set in the loop above, for exactly these fields.
        const mean = meanFrequency.get(c.field)!;
        const nullLevels = c.levels
          .map((level, index) => (level.isNull === true ? index : -1))
          .filter((index) => index >= 0);
        // Only configured agreement levels earn a term-frequency correction:
        // absence (`missing`, -2) and disagreement (`not_match`, -1) are not
        // agreement, and an explicit isNull level is not either.
        const key = esc(comparisonKey(c));
        const agreed =
          `v."${key}_level" >= 0` +
          nullLevels.map((index) => ` AND v."${key}_level" <> ${index}`).join('');
        return `CASE WHEN ${agreed}
      THEN ln((${mean} * ${mean}) / (${leftFreq} * ${rightFreq})) / ln(2)
      ELSE 0 END AS "${key}__tf"`;
      });
      const joins = tfComparisons.map(
        (
          c,
          i,
        ) => `LEFT JOIN ${vfTable} fl${i} ON fl${i}.field = '${c.field}' AND fl${i}.value = ${normalised('l', c.field)}
LEFT JOIN ${vfTable} fr${i} ON fr${i}.field = '${c.field}' AND fr${i}.value = ${normalised('r', c.field)}`,
      );

      await backend.exec(
        `CREATE TABLE ${tfTable} AS
SELECT v.*, ${columns.join(',\n')}
FROM ${levelTable} v
JOIN ${leftTable} l ON l.__row_id = v.left_id
JOIN ${rightTable} r ON r.__row_id = v.right_id
${joins.join('\n')}`,
      );
      scoringTable = tfTable;
      tfTerm = tfComparisons.map((c) => ` + COALESCE("${esc(comparisonKey(c))}__tf",0)`).join('');
    }

    // ── Stage 3: estimate the evidence model ──
    const t2 = performance.now();
    let scoreExpr: string;
    if (args.continuous !== undefined) {
      // Continuous aggregation: fit the exponential tilt on the candidate raw
      // scores with the chance expectation read from random pairs, then score
      // every candidate pair linearly in its similarity scores.
      const candidateScores = await readScoreSample(backend, levelTable, comparisons, blockedRows);
      const chanceTable = `__er_cs_${stamp}`;
      tables.push(chanceTable);
      await createChanceSampleTable(
        backend,
        chanceTable,
        args.leftRecords.length,
        args.rightRecords.length,
        args.continuous.samplePerSide,
        sampleRecordIndices,
      );
      const chanceScores = await readRandomScores(
        backend,
        comparisons,
        leftTable,
        rightTable,
        lineage,
        lineage === 'linkage' ? args.leftRecords.length : 0,
        vectorTable,
        embeddingTable,
        tokenTables,
        chanceTable,
      );
      const tilt = fitContinuousTilt(
        comparisons.map((c) => comparisonKey(c)),
        candidateScores,
        chanceScores,
        args.continuous,
      );
      const linear = tilt.weights
        .map(
          (weight, index) =>
            `${formatWeight(weight)} * COALESCE("${esc(comparisonKey(comparisons[index]!))}_score",0)`,
        )
        .join('+');
      scoreExpr = `${formatWeight(tilt.intercept)} + (${linear})${tfTerm}`;
    } else {
      const rows =
        comparisons.length > 0
          ? await readLevelSample(backend, levelTable, comparisons, blockedRows)
          : [];
      let randomRows: number[][] = [];
      if (comparisons.length > 0) {
        const chanceTable = `__er_cs_${stamp}`;
        tables.push(chanceTable);
        const counted = await createChancePairTable(
          backend,
          chanceTable,
          args.leftRecords.length,
          args.rightRecords.length,
          CHANCE_PAIR_SAMPLE,
          lineage === 'dedupe',
        );
        if (counted >= 2) {
          randomRows = await readRandomLevels(
            backend,
            comparisons,
            leftTable,
            rightTable,
            lineage === 'linkage' ? args.leftRecords.length : 0,
            chanceTable,
            vectorTable,
            embeddingTable,
            tokenTables,
          );
        }
      }
      // One-to-one linkage bound: at most `min(|L|, |R|)` pairs can match.
      const matchRateBound =
        lineage === 'linkage'
          ? Math.min(args.leftRecords.length, args.rightRecords.length) / Math.max(1, blockedRows)
          : undefined;
      const trained = trainFromLevels(rows, comparisons, {
        randomRows,
        ...(matchRateBound === undefined ? {} : { initialMatchRate: matchRateBound }),
        ...(args.conditionalDependence === undefined
          ? {}
          : { conditionalDependence: args.conditionalDependence }),
      });
      const parameters = trained?.parameters ?? uniformParameters(comparisons);
      // ── Stage 4: score in one pass over the level table ──
      scoreExpr =
        comparisons.length === 0
          ? formatWeight(priorLogOdds(parameters.lambda))
          : `${formatWeight(priorLogOdds(parameters.lambda))} + (${comparisons
              .map((c) => `COALESCE(${renderWeightExpr(c, parameters)},0)`)
              .join(
                '+',
              )})${renderInteractionSqlExpr(comparisons, parameters.interactions)}${tfTerm}`;
    }
    const emMs = performance.now() - t2;

    const scoredRows = await backend.query(
      `SELECT left_id, right_id, ${scoreExpr} AS match_weight FROM ${scoringTable}`,
    );

    return {
      pairs: scoredRows.map((r: SqlRow) => {
        const weight = Number(r.match_weight);
        const probability = weightToProbability(clampWeight(weight));
        return {
          leftId: Number(r.left_id),
          // Each pool has its own row-id space starting at zero, so both ids
          // are already pool-local: the key table's side column — not an id
          // offset — is what separates the pools.
          rightId: Number(r.right_id),
          score: probability,
          probability,
          weight,
        };
      }),
      timing: { blockingMs, comparisonMs, emMs: Math.round(emMs) },
      stats: {
        inputRows: args.inputRows,
        blockedPairs: blockedRows,
        scoredPairs: scoredRows.length,
      },
    };
  } finally {
    await dropAll(backend, tables);
  }
}

// ─── Blocking-key materialisation ─────────────────────────────────

/** One pass's resolved second-stage rerank, as the SQL renderer needs it. */
interface SqlRerankPass {
  /** Prepared vector table name, or `undefined` when no record has a text. */
  table: string | undefined;
  /** Index of the text-field list in the prepared vector tables. */
  readonly setIndex: number;
  /** First-stage neighbours kept per left record (>= topK). */
  readonly pool: number;
  /** Reciprocal-rank-fusion constant (> 0). */
  readonly rrfK: number;
}

interface BlockedPairsArgs {
  readonly keyTable: string;
  readonly blockedTable: string;
  readonly passes: readonly BlockingPass[];
  readonly lineage: 'dedupe' | 'linkage';
  readonly totalRecords: number;
  readonly sidePredicate: string;
  /** Resolved rerank options per pass index, when a pass declares one. */
  readonly rerankByPass?: ReadonlyMap<number, SqlRerankPass>;
}

/**
 * Materialise the per-record vectors every reranking pass reads.
 *
 * The provider and budget contract is `prepareBlockingRerank`'s, so the SQL
 * backend bills exactly the texts the in-memory path would. Rows are keyed by
 * `(set, side, row)`, where left rows keep their pool index and right rows keep
 * theirs, because the blocked-pair table keeps the two id spaces separate.
 */
async function buildSqlRerankTable(args: {
  readonly backend: ISqlBackend;
  readonly prepared: PreparedBlockingRerank;
  readonly passes: readonly BlockingPass[];
  readonly leftRecords: readonly Record<string, unknown>[];
  readonly lineage: 'dedupe' | 'linkage';
  readonly stamp: string;
  readonly tables: string[];
}): Promise<{ table: string | undefined; byPass: Map<number, SqlRerankPass> }> {
  const { backend, prepared, passes, leftRecords, lineage, stamp, tables } = args;
  const fieldSets = prepared.stats.fieldSets;
  const byPass = new Map<number, SqlRerankPass>();
  const rows: Record<string, unknown>[] = [];
  const built = new Set<number>();
  const emitSet = (setIndex: number): void => {
    if (built.has(setIndex)) return;
    built.add(setIndex);
    const fields = fieldSets[setIndex]!;
    for (const row of blockingRerankRows(prepared, fields)) {
      if (lineage === 'linkage') {
        if (row.record < leftRecords.length) {
          rows.push({
            s: setIndex,
            side: SIDE_LEFT,
            rid: row.record,
            v: Array.from(row.vector),
            norm: row.norm,
          });
        } else {
          rows.push({
            s: setIndex,
            side: SIDE_RIGHT,
            rid: row.record - leftRecords.length,
            v: Array.from(row.vector),
            norm: row.norm,
          });
        }
      } else {
        rows.push({
          s: setIndex,
          side: SIDE_LEFT,
          rid: row.record,
          v: Array.from(row.vector),
          norm: row.norm,
        });
      }
    }
  };
  // `prepareBlockingRerank` prepared every declared field list, so the key
  // lookup always hits; a miss would be a wiring bug rather than user input.
  const setByKey = new Map<string, number>();
  fieldSets.forEach((fields, i) => setByKey.set(fields.join('\u0001'), i));
  for (let index = 0; index < passes.length; index++) {
    const pass = passes[index]!;
    const spec = pass.rerank;
    if (spec === undefined) continue;
    const setIndex = setByKey.get(spec.textFields.join('\u0001'))!;
    const topK = Math.floor(pass.topK ?? DEFAULT_TOP_K);
    const pool = Math.max(topK, Math.floor(spec.pool));
    const rrfK = spec.rrfK ?? DEFAULT_RRF_K;
    byPass.set(index, { table: undefined, setIndex, pool, rrfK });
    // The built set is read after the table name exists, so only rows are
    // collected here; the table is filled once for every set.
    emitSet(setIndex);
  }
  if (rows.length === 0) return { table: undefined, byPass };
  const rawTable = `__er_rrk_raw_${stamp}`;
  const table = `__er_rrk_${stamp}`;
  tables.push(rawTable, table);
  await backend.createTempTable(rows, {
    name: rawTable,
    columns: ['s', 'side', 'rid', 'v', 'norm'],
  });
  await backend.exec(
    `CREATE TABLE ${table} AS
SELECT CAST(s AS INTEGER) AS s, CAST(side AS INTEGER) AS side, CAST(rid AS BIGINT) AS rid,
       CAST(v AS DOUBLE[]) AS v, CAST(norm AS DOUBLE) AS norm
FROM ${rawTable}`,
  );
  for (const entry of byPass.values()) entry.table = table;
  return { table, byPass };
}

/**
 * Candidate-pair SQL for every pass, as one `CREATE TABLE ... AS`.
 *
 * Plain passes join on the shared key; a `topk` pass instead scores the pairs
 * that share a token with the idf-weighted cosine and keeps the best
 * `topK` neighbours of every left record. In a dedupe pool both directions are
 * scored and folded to `(min, max)` exactly as `topKDedupePairs` does, so the
 * two backends produce one candidate set from one definition.
 */
function renderBlockedPairsSql(args: BlockedPairsArgs): string {
  const ctes: string[] = [
    `k AS (
  SELECT CAST(__row_id AS BIGINT) AS k_row,
         CAST(__pass AS INTEGER) AS k_pass,
         __key AS k_key,
         CAST(__side AS INTEGER) AS k_side
  FROM ${args.keyTable}
)`,
  ];
  const branches: string[] = [];
  const plain: number[] = [];
  args.passes.forEach((pass, index) => {
    if (pass.strategy !== 'topk') {
      plain.push(index);
      return;
    }
    const limit = Math.floor(pass.topK ?? DEFAULT_TOP_K);
    if (!(limit > 0)) return;
    const bm25 = pass.scoring === 'bm25';
    const weight = bm25
      ? bm25IdfSql(args.totalRecords, 'i.d')
      : `ln(${args.totalRecords} * 1.0 / i.d)`;
    ctes.push(
      `idf_${index} AS (
  SELECT k_key, count(*) AS d FROM k WHERE k_pass = ${index} GROUP BY k_key
)`,
      `recw_${index} AS (
  SELECT k_side AS side, k_row AS row_id,
         sum(${weight}) AS sw${bm25 ? ',\n         count(*) AS dl' : ''}
  FROM k JOIN idf_${index} i ON i.k_key = k.k_key
  WHERE k.k_pass = ${index}
  GROUP BY 1, 2
)`,
    );
    if (bm25) {
      const rightSide = args.lineage === 'linkage' ? SIDE_RIGHT : SIDE_LEFT;
      ctes.push(
        `avgdl_${index} AS (
  SELECT avg(dl) AS adl FROM recw_${index} WHERE side = ${rightSide}
)`,
      );
    }
    branches.push(renderTopKPassSql(index, limit, args, pass, args.rerankByPass?.get(index)));
  });
  if (plain.length > 0) {
    branches.push(
      `SELECT l.k_row AS left_id, r.k_row AS right_id
FROM k l JOIN k r ON l.k_pass = r.k_pass AND l.k_key = r.k_key
WHERE ${args.sidePredicate} AND l.k_pass IN (${plain.join(', ')})`,
    );
  }
  const body =
    branches.length === 0
      ? 'SELECT CAST(NULL AS BIGINT) AS left_id, CAST(NULL AS BIGINT) AS right_id WHERE FALSE'
      : branches
          .map((branch) => `SELECT left_id, right_id FROM (${branch}) b`)
          .join('\n  UNION ALL\n  ');
  return `CREATE TABLE ${args.blockedTable} AS
WITH ${ctes.join(',\n')}
SELECT DISTINCT left_id, right_id FROM (
  ${body}
) cand`;
}

/**
 * Smoothed Robertson-Spärck Jones idf over `d` of `total` records.
 *
 * Both ranking functions are expressed as a sum of this weight over the keys
 * a pair shares, so the inner join of a `topk` branch stays one statement and
 * only the idf expression and the normalisation differ.
 */
function bm25IdfSql(total: number, d: string): string {
  return `ln(1.0 + (${total} - ${d} + 0.5) / (${d} + 0.5))`;
}

/**
 * One `topk` pass branch: idf-weighted cosine or BM25, top-`limit` per left
 * record. BM25 normalises by the candidate's key count against the indexed
 * side's mean, which the `avgdl_<index>` CTE carries.
 */
function renderTopKPassSql(
  index: number,
  limit: number,
  args: BlockedPairsArgs,
  pass: BlockingPass,
  rerank: SqlRerankPass | undefined,
): string {
  const bm25 = pass.scoring === 'bm25';
  const linkage = args.lineage === 'linkage';
  const rightSide = linkage ? SIDE_RIGHT : SIDE_LEFT;
  const selfGuard = linkage ? '' : ' AND b.k_row <> a.k_row';
  const weight = bm25
    ? bm25IdfSql(args.totalRecords, 'i.d')
    : `ln(${args.totalRecords} * 1.0 / i.d)`;
  const inner = `SELECT a.k_row AS left_id, b.k_row AS right_id,
       sum(${weight}) AS shared
FROM k a
JOIN idf_${index} i ON i.k_key = a.k_key
JOIN k b ON b.k_key = a.k_key AND b.k_pass = ${index} AND b.k_side = ${rightSide}
WHERE a.k_pass = ${index} AND a.k_side = ${SIDE_LEFT}${selfGuard}
GROUP BY 1, 2`;
  let scored: string;
  if (bm25) {
    const k1 = pass.k1 ?? DEFAULT_BM25_K1;
    const b = pass.b ?? DEFAULT_BM25_B;
    scored = `SELECT p.left_id AS left_id, p.right_id AS right_id,
       CASE WHEN adl.adl > 0
            THEN p.shared * (${k1} + 1) / (${k1} * (1 - ${b} + ${b} * lb.dl / adl.adl) + 1)
            ELSE 0 END AS score
FROM (${inner}) p
JOIN recw_${index} lb ON lb.side = ${rightSide} AND lb.row_id = p.right_id
JOIN avgdl_${index} adl ON TRUE`;
  } else {
    scored = `SELECT p.left_id AS left_id, p.right_id AS right_id,
       CASE WHEN la.sw > 0 AND lb.sw > 0 THEN p.shared / sqrt(la.sw * lb.sw) ELSE 0 END AS score
FROM (${inner}) p
JOIN recw_${index} la ON la.side = ${SIDE_LEFT} AND la.row_id = p.left_id
JOIN recw_${index} lb ON lb.side = ${rightSide} AND lb.row_id = p.right_id`;
  }
  const ranked =
    rerank === undefined
      ? `SELECT left_id, right_id FROM (
  SELECT left_id, right_id,
         row_number() OVER (PARTITION BY left_id ORDER BY round(score, 6) DESC, right_id) AS rn
  FROM (${scored}) s
) r WHERE rn <= ${limit}`
      : renderRerankedTopK(limit, rerank, scored, linkage);
  if (linkage) return ranked;
  return `SELECT DISTINCT least(left_id, right_id) AS left_id, greatest(left_id, right_id) AS right_id
FROM (${ranked}) u`;
}

/**
 * Rerank one `topk` branch inside the engine.
 *
 * Mirrors `selectReranked`: keep the lexical pool by rounded score then right
 * id, rank it by embedding cosine (desc, right id) and by lexical rank (desc
 * order, already known), fuse both by reciprocal rank `1 / (rrfK + rank)` and
 * keep the best `limit`. The cosine reads the same prepared vectors the
 * in-memory pass uses; a missing vector scores 0.
 */
function renderRerankedTopK(
  limit: number,
  rerank: SqlRerankPass,
  scored: string,
  linkage: boolean,
): string {
  const rightSide = linkage ? SIDE_RIGHT : SIDE_LEFT;
  const sim = rerank.table === undefined ? '0.0' : embeddingCosineExpression('lv', 'rv');
  const joins =
    rerank.table === undefined
      ? ''
      : `
LEFT JOIN ${rerank.table} lv ON lv.s = ${rerank.setIndex} AND lv.side = ${SIDE_LEFT} AND lv.rid = p.left_id
LEFT JOIN ${rerank.table} rv ON rv.s = ${rerank.setIndex} AND rv.side = ${rightSide} AND rv.rid = p.right_id`;
  return `SELECT left_id, right_id FROM (
  SELECT left_id, right_id,
         row_number() OVER (
           PARTITION BY left_id
           ORDER BY 1.0 / (${rerank.rrfK} + lex_rank) + 1.0 / (${rerank.rrfK} + sem_rank) DESC,
                    right_id) AS frn
  FROM (
    SELECT left_id, right_id, lex_rank,
           row_number() OVER (PARTITION BY left_id ORDER BY sim DESC, right_id) AS sem_rank
    FROM (
      SELECT p.left_id AS left_id, p.right_id AS right_id, p.lex_rank AS lex_rank,
             ${sim} AS sim
      FROM (
        SELECT left_id, right_id,
               row_number() OVER (
                 PARTITION BY left_id
                 ORDER BY round(score, 6) DESC, right_id) AS lex_rank
        FROM (${scored}) rp
      ) p${joins}
      WHERE p.lex_rank <= ${rerank.pool}
    ) sims
  ) ranked_sim
) fused WHERE frn <= ${limit}`;
}

/**
 * Compute the token vocabulary for each pass over both pools.
 *
 * Pruning must see the whole corpus: a token's document frequency is the reason
 * it is dropped, and computing it per pool would keep a token on one side that
 * the other side considers a stop word.
 */
function buildVocabularies(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  passes: readonly BlockingPass[],
): (TokenVocabulary | undefined)[] {
  const corpus = left === right ? left : [...left, ...right];
  return passes.map((pass) =>
    pass.strategy === 'token' ? buildTokenVocabulary(corpus, pass) : undefined,
  );
}

/**
 * Stream one side's blocking keys into the key table.
 *
 * Keys are generated lazily: a token pass can emit ten keys per record, and
 * materialising them as an array alongside the records would double the
 * pipeline's peak memory for no benefit — the insert batches anyway.
 */
async function streamKeyTable(
  backend: ISqlBackend,
  table: string,
  segments: readonly { records: readonly Record<string, unknown>[]; side: number }[],
  passes: readonly BlockingPass[],
  vocabularies: readonly (TokenVocabulary | undefined)[],
): Promise<void> {
  // Async because the backend's contract streams; the generator itself is pure.
  // eslint-disable-next-line @typescript-eslint/require-await
  async function* keyRows(): AsyncGenerator<KeyRow> {
    for (const segment of segments) {
      const { records, side } = segment;
      for (let i = 0; i < records.length; i++) {
        const record = records[i]!;
        for (let p = 0; p < passes.length; p++) {
          for (const key of buildBlockingKeys(record, passes[p]!, vocabularies[p])) {
            yield { __row_id: i, __pass: p, __key: key, __side: side };
          }
        }
      }
    }
  }
  // Declaring the columns makes an empty key stream materialise an empty table
  // instead of leaving the table uncreated; the next statement would otherwise
  // fail with "table does not exist" when no record yields a usable key (for
  // example every token was below the length floor).
  await backend.streamToTable(
    keyRows(),
    { name: table, columns: ['__row_id', '__pass', '__key', '__side'] },
    20_000,
  );
}

// ─── Level sampling and rendering ─────────────────────────────────

/** Raw score column name for one comparison in a level table. */
function scoreColumn(comparison: ComparisonSpec): string {
  return `${comparisonKey(comparison)}_score`;
}

/**
 * Raw similarity expressions over the evidence columns of a query.
 *
 * Similarity scorers read the `__sim_i` column the evidence query already
 * computes; the `exact` scorer has no similarity column, and its raw score is
 * the trimmed equality test the JavaScript scorer performs (absence scores 0).
 */
function rawScoreExpressions(comparisons: readonly ComparisonSpec[]): string[] {
  return comparisons.map((c, index) =>
    c.scorerName === 'exact' ? `"__raw_${index}"` : `"__sim_${index}"`,
  );
}

/** Read raw comparison scores for a deterministic sample of candidate pairs. */
async function readScoreSample(
  backend: ISqlBackend,
  levelTable: string,
  comparisons: readonly ComparisonSpec[],
  blockedRows: number,
): Promise<number[][]> {
  const limit = Math.min(MAX_TRAINING_PAIRS, Math.max(2, blockedRows));
  const rows = await backend.query(
    `SELECT * FROM ${levelTable}
ORDER BY hash(left_id * 73856093 + right_id * 19349663)
LIMIT ${limit}`,
  );
  return rows.map((r: SqlRow) => comparisons.map((c) => Number(r[scoreColumn(c)] ?? 0)));
}

/**
 * Raw comparison scores for pairs drawn without blocking (the chance sample).
 *
 * The same cross-pool draw `readRandomLevels` uses, projected onto the raw
 * similarity of each comparison instead of its level index. Embedding and
 * corpus comparisons read the same prepared tables.
 */
async function readRandomScores(
  backend: ISqlBackend,
  comparisons: readonly ComparisonSpec[],
  leftTable: string,
  rightTable: string,
  lineage: 'dedupe' | 'linkage',
  rightOffset: number,
  vectorTable: string | undefined,
  embeddingTable: string | undefined,
  tokenTables: ComparisonTokenTables | undefined,
  chanceTable: string,
): Promise<number[][]> {
  const { inner, joins } = renderEvidence(
    comparisons,
    {
      leftId: 'CAST(l.__row_id AS BIGINT)',
      rightId: `CAST(r.__row_id AS BIGINT)${rightOffset === 0 ? '' : ` + ${rightOffset}`}`,
      leftVectorId: 'CAST(l.__row_id AS BIGINT)',
      rightVectorId: `CAST(r.__row_id AS BIGINT)${rightOffset === 0 ? '' : ` + ${rightOffset}`}`,
      ...(vectorTable === undefined ? {} : { vectorTable }),
      ...(embeddingTable === undefined ? {} : { embeddingTable }),
      ...(tokenTables === undefined ? {} : { tokenTables }),
    },
    true,
  );
  const selfPairGuard =
    lineage === 'dedupe' ? ' WHERE CAST(l.__row_id AS BIGINT) <> CAST(r.__row_id AS BIGINT)' : '';
  const selects = rawScoreExpressions(comparisons).map(
    (expression, index) => `${expression} AS "__score_${index}"`,
  );
  const rows = await backend.query(
    `WITH ls AS (${chanceCte('l', leftTable, chanceTable, 0)}),
     rs AS (${chanceCte('r', rightTable, chanceTable, 1)})
SELECT ${selects.join(',\n')}
FROM (
  SELECT ${inner.join(',\n  ')}
  FROM ls l CROSS JOIN rs r
  ${joins.join('\n  ')}
  ${selfPairGuard}
) evidence`,
  );
  return rows.map((r: SqlRow) => comparisons.map((_, index) => Number(r[`__score_${index}`] ?? 0)));
}

/** Read a deterministic sample of level rows for EM. */
async function readLevelSample(
  backend: ISqlBackend,
  levelTable: string,
  comparisons: readonly ComparisonSpec[],
  blockedRows: number,
): Promise<number[][]> {
  const limit = Math.min(MAX_TRAINING_PAIRS, Math.max(2, blockedRows));
  // Hash ordering makes the sample independent of insertion order while
  // staying reproducible: `LIMIT` alone would always take the first blocks,
  // which are the ones the first pass emitted.
  const rows = await backend.query(
    `SELECT * FROM ${levelTable}
ORDER BY hash(left_id * 73856093 + right_id * 19349663)
LIMIT ${limit}`,
  );
  // Column order is resolved from the comparison list, not from the row's key
  // order: `SELECT *` gives no ordering guarantee, and a mismatched order would
  // silently train each field's distribution on another field's levels.
  return rows.map((r: SqlRow) =>
    comparisons.map((c) => Number(r[`${comparisonKey(c)}_level`] ?? NO_LEVEL)),
  );
}

/**
 * Read comparison levels for pairs drawn without blocking.
 *
 * This is the random-sampling estimate of u: the level distribution a pair
 * shows when nothing selected it for agreement.
 */
async function readRandomLevels(
  backend: ISqlBackend,
  comparisons: readonly ComparisonSpec[],
  leftTable: string,
  rightTable: string,
  rightOffset: number,
  chanceTable: string,
  vectorTable?: string,
  embeddingTable?: string,
  tokenTables?: ComparisonTokenTables,
): Promise<number[][]> {
  // The chance-agreement distribution is measured on pairs nothing selected for
  // agreeing, so a corpus-fitted comparison has to be scored here too — leaving
  // it out would tell the estimator that a field only ever agrees by chance.
  const { inner, joins, levels } = renderEvidence(comparisons, {
    leftId: 'CAST(l.__row_id AS BIGINT)',
    rightId: `CAST(r.__row_id AS BIGINT)${rightOffset === 0 ? '' : ` + ${rightOffset}`}`,
    leftVectorId: 'CAST(l.__row_id AS BIGINT)',
    rightVectorId: `CAST(r.__row_id AS BIGINT)${rightOffset === 0 ? '' : ` + ${rightOffset}`}`,
    ...(vectorTable === undefined ? {} : { vectorTable }),
    ...(embeddingTable === undefined ? {} : { embeddingTable }),
    ...(tokenTables === undefined ? {} : { tokenTables }),
  });
  const rows = await backend.query(
    `SELECT ${levels.join(',\n')}
FROM (
  SELECT ${inner.join(',\n  ')}
  FROM ${chanceTable} ch
  JOIN ${leftTable} l ON CAST(l.__row_id AS BIGINT) = CAST(ch.__lid AS BIGINT)
  JOIN ${rightTable} r ON CAST(r.__row_id AS BIGINT) = CAST(ch.__rid AS BIGINT)
  ${joins.join('\n  ')}
) evidence`,
  );
  return rows.map((r: SqlRow) =>
    comparisons.map((c) => Number(r[`${comparisonKey(c)}_level`] ?? NO_LEVEL)),
  );
}

/**
 * Render one comparison's match weight.
 *
 * Levels are mutually exclusive categories — including `not_match`, which the
 * estimator learns like any other level. The previous residual arithmetic
 * (`1 - Σm`) silently produced a −19 weight whenever the levels summed past 1,
 * which is the normal case for a multinomial.
 */
function renderWeightExpr(c: ComparisonSpec, parameters: FSParameters): string {
  const field = esc(comparisonKey(c));
  const levelCases = comparisonLevels(c)
    .map(
      (level, index) =>
        `WHEN ${index} THEN ${formatWeight(levelWeight(c, level.label, parameters))}`,
    )
    .join(' ');
  const missingClause = c.levels.some((level) => level.isNull === true)
    ? ''
    : ` WHEN ${MISSING_LEVEL_INDEX} THEN ${formatWeight(levelWeight(c, MISSING_LEVEL, parameters))}`;
  const notMatch = formatWeight(levelWeight(c, 'not_match', parameters));
  return `CASE ${field}_level ${levelCases}${missingClause} ELSE ${notMatch} END`;
}

function formatWeight(value: number): string {
  return Number.isFinite(value) ? value.toFixed(6) : '0';
}

/**
 * Render the conditional-dependence corrections as an additive SQL term.
 *
 * Mirrors `computeAggregateMatchWeight`: each interaction table contributes a
 * CASE over the two comparisons' level columns, matching labelled cells that
 * the estimator kept; cells absent from the table contribute zero. Tables that
 * name a comparison not present in this run (or carry no usable cell) are
 * skipped, and no interaction leaves the score expression untouched.
 *
 * @internal — exported for unit tests of the generated SQL.
 */
export function renderInteractionSqlExpr(
  comparisons: readonly ComparisonSpec[],
  interactions: readonly FieldPairInteraction[] | undefined,
): string {
  if (interactions === undefined || interactions.length === 0) return '';
  const specByKey = new Map(
    comparisons.map((comparison) => [comparisonKey(comparison), comparison]),
  );
  const indexMaps = new Map<string, Map<string, number>>();
  const indicesOf = (key: string): Map<string, number> | undefined => {
    const cached = indexMaps.get(key);
    if (cached !== undefined) return cached;
    const spec = specByKey.get(key);
    if (spec === undefined) return undefined;
    const map = new Map<string, number>();
    for (const [index, level] of comparisonLevels(spec).entries()) {
      if (!map.has(level.label)) map.set(level.label, index);
    }
    if (!spec.levels.some((level) => level.isNull === true) && !map.has(MISSING_LEVEL)) {
      map.set(MISSING_LEVEL, MISSING_LEVEL_INDEX);
    }
    if (!map.has('not_match')) map.set('not_match', NO_LEVEL);
    indexMaps.set(key, map);
    return map;
  };

  const terms: string[] = [];
  for (const table of interactions) {
    const mapA = indicesOf(table.fieldA);
    const mapB = indicesOf(table.fieldB);
    if (mapA === undefined || mapB === undefined) continue;
    const columnA = `${esc(table.fieldA)}_level`;
    const columnB = `${esc(table.fieldB)}_level`;
    const cases: string[] = [];
    for (const [levelA, row] of table.weights) {
      const indexA = mapA.get(levelA);
      if (indexA === undefined) continue;
      for (const [levelB, weight] of row) {
        const indexB = mapB.get(levelB);
        if (indexB === undefined || weight === 0) continue;
        cases.push(
          `WHEN ${columnA} = ${indexA} AND ${columnB} = ${indexB} THEN ${formatWeight(weight)}`,
        );
      }
    }
    if (cases.length > 0) terms.push(`CASE ${cases.join(' ')} ELSE 0 END`);
  }
  return terms.length === 0 ? '' : ` + (${terms.join(' + ')})`;
}

// ─── SQL expression rendering ─────────────────────────────────────

/** Levels a comparison is scored against. A comparison without levels is
 *  treated as a single exact-ish match at the shared default threshold — the
 *  same default the JS matcher applies. */
const DEFAULT_LEVELS: readonly ComparisonLevel[] = [
  { label: 'match', threshold: DEFAULT_LEVEL_THRESHOLD },
];

function comparisonLevels(c: ComparisonSpec): readonly ComparisonLevel[] {
  return c.levels.length > 0 ? c.levels : DEFAULT_LEVELS;
}

/** Project a pair onto a level index from the columns the inner query computed.
 *
 *  Highest level wins, and `NO_LEVEL` marks "no level matched". The evidence
 *  columns are computed once per comparison in the inner query — `__sim_n` for
 *  a threshold level, `__eq_n` for an exact level, `__null_n` for a null level
 *  — because inlining the similarity into every branch evaluated it once per
 *  level: a three-level token comparison split both titles three times and
 *  re-ran the intersection each time.
 */
function renderLevelExpr(c: ComparisonSpec, index: number): string {
  const f = esc(comparisonKey(c));
  const lvls = comparisonLevels(c);
  // Levels are declared strongest-first and the first matching branch wins, so
  // the CASE must be emitted in declaration order. Emitting it in reverse made
  // the weakest level swallow every pair that cleared its threshold — a
  // 0.95/0.7/0.4 name comparison collapsed to "0.4 and above", losing both
  // stronger levels and leaving EM two categories where it should have four.
  // Missing values are tested first, before any score threshold: an exact
  // comparison of two empty strings must not read as agreement, and a missing
  // value must not fall into a numeric similarity bucket that happens to be 0.
  const explicitNullIndex = lvls.findIndex((level) => level.isNull === true);
  let caseSql = `CASE WHEN "__null_${index}" THEN ${
    explicitNullIndex >= 0 ? explicitNullIndex : MISSING_LEVEL_INDEX
  }`;
  for (let i = 0; i < lvls.length; i++) {
    const l = lvls[i]!;
    if (l.isNull === true) continue;
    if (l.isExact || c.scorerName === 'exact') {
      // Exact comparison: SQL equality beats a similarity function.
      caseSql += ` WHEN "__eq_${index}" THEN ${i}`;
    } else {
      caseSql += ` WHEN "__sim_${index}" >= ${resolveLevelThreshold(l)} THEN ${i}`;
    }
  }
  return `${caseSql} ELSE ${NO_LEVEL} END AS ${f}_level`;
}

/** Which evidence columns a comparison needs in the inner query. */
function levelEvidence(
  c: ComparisonSpec,
  includeRawScores = false,
): { exact: boolean; null: boolean; similarity: boolean } {
  const lvls = comparisonLevels(c);
  const exactScorer = c.scorerName === 'exact';
  return {
    exact: exactScorer || lvls.some((l) => l.isExact === true),
    // Every comparison distinguishes absence from disagreement, so every
    // comparison needs the null evidence column.
    null: true,
    // Raw scores need the similarity column for every non-exact scorer, even
    // when every configured level tests equality instead of a threshold.
    similarity:
      !exactScorer &&
      (includeRawScores || lvls.some((l) => l.isExact !== true && l.isNull !== true)),
  };
}

/** Per-record token lists for the token-set comparisons of one run. */
interface ComparisonTokenTables {
  /** Distinct word/punctuation tokens, as `er_tokens` yields them. */
  readonly tokens?: string;
  /** Distinct two-or-more-digit runs, as `digit_token_set` compares them. */
  readonly digits?: string;
}

/**
 * Materialise one token list per (field, record) for token-set comparisons.
 *
 * The per-pair Jaccard expression used to call `er_tokens` (or the digit-run
 * regex) on both values for every candidate pair. On DBLP-Scholar the word
 * pass produces 2.3M pairs over 66,879 records, so a title present in sixty
 * blocks was tokenised sixty times — the largest single cost of the run. The
 * cache holds the distinct list the expression already reduced each value to,
 * so the arithmetic per pair is unchanged: same inputs, same formula, same
 * levels.
 */
async function buildComparisonTokenTables(args: {
  readonly backend: ISqlBackend;
  readonly comparisons: readonly ComparisonSpec[];
  readonly leftTable: string;
  readonly rightTable: string;
  readonly lineage: 'dedupe' | 'linkage';
  readonly leftCount: number;
  readonly stamp: string;
  readonly tables: string[];
}): Promise<ComparisonTokenTables> {
  const { backend, comparisons, leftTable, rightTable, lineage, leftCount, stamp, tables } = args;
  const fieldsFor = (scorer: string): string[] => [
    ...new Set(comparisons.filter((c) => c.scorerName === scorer).map((c) => c.field)),
  ];
  const build = async (
    name: string,
    fields: readonly string[],
    listExpr: string,
  ): Promise<string | undefined> => {
    if (fields.length === 0) return undefined;
    const projection = (table: string, offset: number): string =>
      fields
        .map(
          (field) => `SELECT ${sqlString(field)} AS f,
         CAST(__row_id AS BIGINT)${offset === 0 ? '' : ` + ${offset}`} AS rid,
         CAST("${esc(field)}" AS VARCHAR) AS txt
       FROM ${table}`,
        )
        .join('\n       UNION ALL\n       ');
    const segments =
      lineage === 'linkage'
        ? [projection(leftTable, 0), projection(rightTable, leftCount)]
        : [projection(leftTable, 0)];
    tables.push(name);
    await backend.exec(
      `CREATE TABLE ${name} AS
SELECT f, rid, ${listExpr} AS toks FROM (
       ${segments.join('\n       UNION ALL\n       ')}
)`,
    );
    return name;
  };
  const tokens = await build(
    `__er_tk_${stamp}`,
    fieldsFor('token_set'),
    'list_distinct(er_tokens(txt))',
  );
  const digits = await build(
    `__er_dk_${stamp}`,
    fieldsFor('digit_token_set'),
    `list_distinct(COALESCE(regexp_extract_all(er_fold(txt), '\\d{2,}', 0), []))`,
  );
  return {
    ...(tokens === undefined ? {} : { tokens }),
    ...(digits === undefined ? {} : { digits }),
  };
}

/** Jaccard similarity of two distinct token lists as a SQL expression. */
function jaccardOfTokenLists(left: string, right: string): string {
  return `len(list_intersect(${left}, ${right}))::DOUBLE / NULLIF(len(list_distinct(list_concat(${left}, ${right}))), 0)`;
}

/**
 * Macros that give the SQL engine the same tokenizer as `comparisonTokens`.
 *
 * The SQL side cannot call the JavaScript tokenizer, so the tokenizer is
 * written once as DuckDB macros (`er_fold` + `er_tokens`) and installed at the
 * start of a run that needs token-level scorers. The pipeline and the mock
 * engine share the dictionary tables from `cjk-dictionaries.ts`, so a
 * Traditional character folds and a CJK run bigrams identically on both sides.
 *
 * Punctuation becomes a separator rather than being deleted: "10/100" has to
 * yield the tokens `10` and `100`, not `10100`. The compatibility fold turns
 * fullwidth ASCII (`ＡＢＣ１２３`) into ASCII, `strip_accents` folds `Müller` to
 * `Muller`, and `translate` folds Traditional Chinese to Simplified.
 */
function tokenizerMacroSql(): string[] {
  const sqlLiteral = (value: string): string => `'${value.replace(/'/g, "''")}'`;
  const translated =
    `translate(CAST(s AS VARCHAR), ` +
    `${sqlLiteral(FULLWIDTH_TO_ASCII_FROM)}, ${sqlLiteral(FULLWIDTH_TO_ASCII_TO)})`;
  // `strip_accents` decomposes kana as well and drops the voicing mark, so a
  // value containing kana skips accent stripping entirely (mirroring
  // `foldComparisonText`). Checking on the translated string catches halfwidth
  // katakana, which NFKC-style fullwidth translation has already widened.
  const baseFold =
    `lower(CASE WHEN regexp_matches(${translated}, '[\\p{Hiragana}\\p{Katakana}]') ` +
    `THEN ${translated} ELSE strip_accents(${translated}) END)`;
  // DuckDB's `translate` builds a lookup over its whole mapping per call, and
  // the OpenCC table holds 3,563 traditional characters: applying it to every
  // value cost ~175 µs per row (1.7 s on 10k rows) even when the value had no
  // traditional character at all. Guarding it with a compiled character-class
  // match keeps the common (Latin/Simplified) path cheap and runs the table
  // only when a traditional character is actually present.
  const traditionalChars = `'[${TRADITIONAL_TO_SIMPLIFIED_FROM}]'`;
  const foldExpr =
    `CASE WHEN regexp_matches(CAST(s AS VARCHAR), ${traditionalChars}) ` +
    `THEN translate(${baseFold}, ${sqlLiteral(TRADITIONAL_TO_SIMPLIFIED_FROM)}, ` +
    `${sqlLiteral(TRADITIONAL_TO_SIMPLIFIED_TO)}) ELSE ${baseFold} END`;
  const hanClass = '[\\p{Han}\\p{Hiragana}\\p{Katakana}\\p{Hangul}]+';
  return [
    `CREATE OR REPLACE MACRO er_fold(s) AS trim(regexp_replace(${foldExpr}, '[^\\p{L}\\p{N}]+', ' ', 'g'))`,
    // `er_fold` is evaluated once per call by binding it in a one-element list
    // and transforming that list: inlining it into both `regexp_replace` and
    // `regexp_extract_all` ran the transliteration and regex twice per value,
    // which dominated the random-pair pass (16 s on the 240-row CJK corpus).
    `CREATE OR REPLACE MACRO er_tokens(s) AS
  CASE WHEN s IS NULL THEN [] ELSE
  list_transform(
    [er_fold(s)],
    f -> list_concat(
      list_filter(
        string_split(trim(regexp_replace(f, '${hanClass}', ' ', 'g')), ' '),
        x -> x <> ''
      ),
      COALESCE(flatten(
        list_transform(
          regexp_extract_all(f, '${hanClass}', 0),
          w -> CASE WHEN length(w) = 1 THEN [w] ELSE list_transform(range(1, length(w)), i -> substr(w, i, 2)) END
        )
      ), [])
    )
  )[1] END`,
  ];
}

/** Token-set Jaccard similarity as a SQL expression, in [0, 1]. */
function tokenJaccard(left: string, right: string): string {
  // Bind each side's distinct token list once in a one-element list. Inlining
  // `er_tokens` into `list_intersect` and `list_concat` tokenised both values
  // twice per pair, and `er_tokens` parses regexes.
  return `list_transform(
    [list_distinct(er_tokens(${left}))],
    a -> list_transform(
      [list_distinct(er_tokens(${right}))],
      b -> len(list_intersect(a, b))::DOUBLE / NULLIF(len(list_distinct(list_concat(a, b))), 0)
    )[1]
  )[1]`;
}

/**
 * Digit-token Jaccard similarity as a SQL expression, in [0, 1].
 *
 * Mirrors `digitTokenSetScorer`: `er_fold` matches the JavaScript fold, the
 * regex extracts the runs of two or more digits, and the two distinct lists are
 * compared with the same intersection-over-union as `tokenJaccard`. A pair with
 * no digit run on either side evaluates to NULL like `tokenJaccard`, which the
 * level builder already treats as no evidence.
 */
function digitTokenJaccard(left: string, right: string): string {
  return `list_transform(
    [list_distinct(COALESCE(regexp_extract_all(er_fold(${left}), '\\d{2,}', 0), []))],
    a -> list_transform(
      [list_distinct(COALESCE(regexp_extract_all(er_fold(${right}), '\\d{2,}', 0), []))],
      b -> len(list_intersect(a, b))::DOUBLE / NULLIF(len(list_distinct(list_concat(a, b))), 0)
    )[1]
  )[1]`;
}

/**
 * IDF-weighted cosine of two pre-materialised token vectors, in [0, 1].
 *
 * Each record's tokens arrive as a `MAP(token → IDF weight)` plus the vector's
 * L2 norm, both computed once per record instead of once per candidate pair.
 * The dot product walks the left map and keeps the keys the right map also
 * has, which is exactly the intersection of the two token sets — the term that
 * makes a shared rare token worth more than a shared common one.
 *
 * A missing vector (a record with no tokens) leaves `norm` NULL, so the
 * division yields NULL and the `COALESCE` turns it into 0: absence is not
 * agreement, the same rule the JavaScript scorer applies.
 */
function idfCosineExpression(leftAlias: string, rightAlias: string): string {
  const l = `${leftAlias}.v`;
  const r = `${rightAlias}.v`;
  return `COALESCE(
      list_sum(list_transform(
        list_filter(map_keys(${l}), k -> map_contains(${r}, k)),
        k -> ${l}[k] * ${r}[k])) / NULLIF(${leftAlias}.norm * ${rightAlias}.norm, 0),
      0)`;
}

/**
 * Cosine of two embedding vectors held in the embedding table.
 *
 * `v` is the JSON list text the JavaScript side loaded; `norm` is the L2 norm
 * computed once per record there. A missing join (a blank value) or a zero-norm
 * vector scores 0, matching `EmbeddingCosineScorer`; the clamp keeps the range
 * [-1, 1] true after floating point, as the JavaScript scorer does.
 */
function embeddingCosineExpression(leftAlias: string, rightAlias: string): string {
  const lv = `${leftAlias}.v`;
  const rv = `${rightAlias}.v`;
  const ln = `${leftAlias}.norm`;
  const rn = `${rightAlias}.norm`;
  return `CASE
      WHEN ${lv} IS NULL OR ${rv} IS NULL THEN 0.0
      WHEN ${ln} = 0 OR ${rn} = 0 THEN 0.0
      ELSE LEAST(GREATEST(list_dot_product(${lv}, ${rv}) / (${ln} * ${rn}), -1.0), 1.0)
    END`;
}

/**
 * Render a scorer as a SQL expression.
 *
 * Token-level scorers need a real expression, not a function name: DuckDB has
 * no token_sort or jaccard-over-strings, and mapping them to jaro_winkler (as
 * the name map used to) throws away word order invariance. On product titles
 * that is the whole signal — "Canon PowerShot SD500" and "SD500 Canon
 * PowerShot" score poorly by character similarity and perfectly by token set.
 */
function renderSimilarity(scorerName: string, left: string, right: string): string {
  const a = `CAST(${left} AS VARCHAR)`;
  const b = `CAST(${right} AS VARCHAR)`;
  switch (scorerName) {
    case 'token_set':
      return tokenJaccard(left, right);
    case 'digit_token_set':
      return digitTokenJaccard(left, right);
    case 'token_sort':
      // Registered by the backend alongside `ensemble_similarity`.
      return `token_sort_similarity(${a},${b})`;
    case 'ensemble':
      return `ensemble_similarity(${a},${b})`;
    case 'cjk_pinyin':
      // Registered as a scalar UDF by the backend from the JavaScript scorer.
      return `cjk_pinyin(${a},${b})`;
    case 'cjk_org':
      // Registered as a scalar UDF by the backend from the JavaScript scorer.
      return `cjk_org(${a},${b})`;
    case 'cjk_stroke':
      // Registered as a scalar UDF by the backend from the JavaScript scorer.
      return `cjk_stroke(${a},${b})`;
    case 'org_ensemble':
      // Registered as a scalar UDF by the backend from the JavaScript scorer.
      return `org_ensemble(${a},${b})`;
    case 'alias_set':
      // Registered as a scalar UDF by the backend from the JavaScript scorer.
      return `alias_set(${a},${b})`;
    case 'levenshtein':
    case 'damerau_levenshtein':
    case 'hamming':
      return normalizedDistanceSimilarity(scorerName, a, b);
    case 'numeric_diff':
    case 'numericDiff':
      return numericDifferenceSimilarity(a, b);
    case 'qgram_jaccard':
    case 'qgram_tfidf':
      // `autoConfigure` recommends this for short alphanumeric codes; without
      // a case here the SQL path rejected a config the product generated
      // itself. Mirrors `qgramJaccardScorer`: lowercase, trim, 1 on equality,
      // 0 below three characters, otherwise trigram-set Jaccard.
      return qgramJaccardSimilarity(a, b);
    case 'date_diff':
    case 'dateDiff':
      // Mirrors `dateDiffScorer`: full score for the same day, linear decay to
      // zero at a year, zero when either side is not a date. DuckDB's own
      // `date_diff(part, a, b)` takes three arguments and returns a distance, so
      // the default function-call path would have failed at parse time — which
      // is what a configured `dateComparisonSpec` did before this case existed.
      return dateDifferenceSimilarity(a, b);
    default:
      return `${dbFn(scorerName)}(${a},${b})`;
  }
}

/**
 * Date agreement as a SQL expression, in [0, 1]: `1 - days / 365`, clamped.
 *
 * `TRY_CAST` rather than `CAST`: an unparseable date is missing evidence, not a
 * query failure, and the JavaScript scorer returns 0 for it.
 */
function dateDifferenceSimilarity(a: string, b: string): string {
  return `
        CASE
          WHEN TRY_CAST(${a} AS DATE) IS NULL OR TRY_CAST(${b} AS DATE) IS NULL THEN 0.0
          WHEN CAST(${a} AS DATE) = CAST(${b} AS DATE) THEN 1.0
          ELSE GREATEST(
            0.0,
            1.0 - ABS(date_diff('day', CAST(${a} AS DATE), CAST(${b} AS DATE))) / 365.0
          )
        END`;
}

/**
 * Relative numeric agreement as a SQL expression, in [0, 1].
 *
 * Mirrors `numericDiffScorer`: `1 - |a - b| / max(|a|, |b|, 1)`. A difference
 * of one is large on a price of two and negligible on a price of two hundred,
 * which is what a price comparison has to mean. Non-numeric values score 0 —
 * a missing price is not a price that agrees.
 */
function numericDifferenceSimilarity(a: string, b: string): string {
  const left = `TRY_CAST(${a} AS DOUBLE)`;
  const right = `TRY_CAST(${b} AS DOUBLE)`;
  return `CASE
      WHEN ${left} IS NULL OR ${right} IS NULL THEN 0.0
      ELSE 1.0 - abs(${left} - ${right}) / GREATEST(abs(${left}), abs(${right}), 1.0)
    END`;
}

/**
 * Trigram-set Jaccard as a SQL expression, in [0, 1].
 *
 * Mirrors `qgramJaccardScorer`. DuckDB builds the trigram set with
 * `list_transform(range(1, length(s) - 1), i -> substr(s, i, 3))`, which
 * yields `length(s) - 2` overlapping trigrams; the union is deduplicated
 * before counting, because the scorer compares *sets*, not multisets.
 */
function qgramJaccardSimilarity(a: string, b: string): string {
  // Normalise once into a subquery-free expression: the trigrams must be built
  // from the lowercased, trimmed value, not from the raw column, or `AB-1234`
  // and `ab-1234` share only their lowercase trigrams by accident.
  const na = `lower(trim(${a}))`;
  const nb = `lower(trim(${b}))`;
  const ga = `list_distinct(list_transform(range(1, length(${na}) - 1), i -> substr(${na}, i, 3)))`;
  const gb = `list_distinct(list_transform(range(1, length(${nb}) - 1), i -> substr(${nb}, i, 3)))`;
  return `CASE
      WHEN ${na} = ${nb} THEN 1.0
      WHEN length(${na}) < 3 OR length(${nb}) < 3 THEN 0.0
      ELSE (
        list_count(list_intersect(${ga}, ${gb}))::DOUBLE /
        GREATEST(list_count(list_distinct(list_concat(${ga}, ${gb}))), 1)::DOUBLE
      )
    END`;
}

/**
 * Edit distance expressed as a similarity in [0, 1].
 *
 * DuckDB's `levenshtein` family returns a *distance*, and comparing it against
 * a "similarity >= 0.8" level threshold inverted the test: every pair with a
 * distance above 0.8 matched, and identical strings never did.
 */
function normalizedDistanceSimilarity(scorerName: string, a: string, b: string): string {
  return `(1.0 - ${scorerName}(${a},${b})::DOUBLE ` + `/ GREATEST(length(${a}), length(${b}), 1))`;
}

/**
 * Quote a value for use in generated SQL.
 *
 * Field names come from the caller's records, and a name with an apostrophe
 * would otherwise terminate the string literal and turn a comparison into a
 * syntax error at scoring time.
 */
function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** Arguments the level query needs. */
interface LevelQueryArgs {
  readonly comparisons: readonly ComparisonSpec[];
  readonly blockedTable: string;
  readonly leftTable: string;
  readonly rightTable: string;
  /** Offset added to right-hand row ids in the vector table. */
  readonly rightOffset: number;
  /** Per-record token vectors, when a comparison is corpus-fitted. */
  readonly vectorTable?: string;
  /** Per-record embedding vectors, when a comparison is embedding-fitted. */
  readonly embeddingTable?: string;
  /** Per-record token lists, when a comparison is token-set based. */
  readonly tokenTables?: ComparisonTokenTables;
  /** Keep each comparison's raw similarity score column beside its level. */
  readonly includeScores?: boolean;
}

/**
 * Materialise per-(field, record) embedding vectors for the run.
 *
 * The vectors are produced on the JavaScript side through the injected
 * provider — the engine receives them, it does not embed — and loaded once as
 * a temp table so the per-pair cosine stays a single expression in the level
 * query. Right-hand row ids are offset past the left pool, matching
 * {@link buildTokenVectorTables}. Returns `undefined` when no record carries a
 * non-blank value, so the caller renders a zero similarity instead of querying
 * a table that was never created.
 */
async function buildEmbeddingTable(args: {
  readonly backend: ISqlBackend;
  readonly comparisons: readonly ComparisonSpec[];
  readonly leftRecords: readonly Record<string, unknown>[];
  readonly rightRecords: readonly Record<string, unknown>[];
  readonly lineage: 'dedupe' | 'linkage';
  readonly embedding: EmbeddingRunOptions | undefined;
  readonly stamp: string;
  readonly tables: string[];
}): Promise<string | undefined> {
  const { backend, comparisons, leftRecords, rightRecords, lineage, embedding, stamp, tables } =
    args;
  const corpus = lineage === 'linkage' ? [...leftRecords, ...rightRecords] : leftRecords;
  // The caller only invokes this when a comparison names `embedding_cosine`,
  // and a run that names it either prepares a scorer or throws; the result is
  // therefore always defined here.
  const prepared = (await prepareEmbeddingScorer(corpus, comparisons, embedding))!;

  // Rows are only produced for the fields the run prepared; `vectorOf` returns
  // `undefined` for blank values, which stay missing instead of joining a
  // zero vector.
  const rows: Record<string, unknown>[] = [];
  const collect = (records: readonly Record<string, unknown>[], offset: number): void => {
    for (const field of prepared.scorer.fields) {
      records.forEach((record, index) => {
        // The vector is looked up under the composed text the scorer prepared
        // (the field alone unless the comparison names `textFields`).
        const vector = prepared.scorer.vectorOf(field, prepared.scorer.textOf(field, record));
        if (vector === undefined) return;
        rows.push({
          f: field,
          rid: offset + index,
          v: Array.from(vector.values),
          norm: vector.norm,
        });
      });
    }
  };
  collect(leftRecords, 0);
  if (lineage === 'linkage') collect(rightRecords, leftRecords.length);

  if (rows.length === 0) return undefined;
  // `createTempTable` writes text columns; the typed table is materialised
  // once so the per-pair expression parses the list text once per record
  // instead of once per candidate pair.
  const rawTable = `__er_emb_raw_${stamp}`;
  const table = `__er_emb_${stamp}`;
  tables.push(rawTable, table);
  await backend.createTempTable(rows, { name: rawTable, columns: ['f', 'rid', 'v', 'norm'] });
  await backend.exec(
    `CREATE TABLE ${table} AS
SELECT f, CAST(rid AS BIGINT) AS rid, CAST(v AS DOUBLE[]) AS v, CAST(norm AS DOUBLE) AS norm
FROM ${rawTable}`,
  );
  return table;
}

/**
 * Materialise one IDF-weighted token vector per (field, record).
 *
 * Three passes over a token table, all inside the engine:
 *   1. `tok` — one row per distinct (field, record, token).
 *   2. `df` / `dn` — how many records use each token, and how many records have
 *      any token in the field at all.
 *   3. `vec` — per record, the token→weight map and the vector's L2 norm.
 *
 * Doing this once per run is the whole point: the weights depend on the corpus,
 * not on a pair, so a cosine over half a million candidate pairs must not
 * recompute them. Right-hand row ids are offset past the left pool so a left
 * record and a right record can never share an identifier in the vector table.
 */
async function buildTokenVectorTables(args: {
  readonly backend: ISqlBackend;
  readonly fields: readonly string[];
  readonly leftTable: string;
  readonly rightTable: string;
  readonly lineage: 'dedupe' | 'linkage';
  readonly leftCount: number;
  readonly stamp: string;
  readonly tables: string[];
}): Promise<string> {
  const { backend, fields, leftTable, rightTable, lineage, leftCount, stamp, tables } = args;
  const tokTable = `__er_tok_${stamp}`;
  const dfTable = `__er_df_${stamp}`;
  const dnTable = `__er_dn_${stamp}`;
  const vecTable = `__er_vec_${stamp}`;
  tables.push(tokTable, dfTable, dnTable, vecTable);

  const projection = (table: string, offset: number): string =>
    fields
      .map(
        (field) => `SELECT ${sqlString(field)} AS f,
         CAST(__row_id AS BIGINT)${offset === 0 ? '' : ` + ${offset}`} AS rid,
         unnest(er_tokens("${esc(field)}")) AS token
       FROM ${table}`,
      )
      .join('\n       UNION ALL\n       ');

  const segments =
    lineage === 'linkage'
      ? [projection(leftTable, 0), projection(rightTable, leftCount)]
      : [projection(leftTable, 0)];

  await backend.exec(
    `CREATE TABLE ${tokTable} AS
SELECT DISTINCT f, rid, token FROM (
       ${segments.join('\n       UNION ALL\n       ')}
) WHERE token <> ''`,
  );

  await backend.exec(
    `CREATE TABLE ${dfTable} AS
SELECT f, token, COUNT(DISTINCT rid) AS df FROM ${tokTable} GROUP BY f, token`,
  );

  await backend.exec(
    `CREATE TABLE ${dnTable} AS
SELECT f, COUNT(DISTINCT rid) AS n FROM ${tokTable} GROUP BY f`,
  );

  // `ln((n + 1) / (df + 0.5))` is the same smoothed IDF the JavaScript side
  // computes in `inverseDocumentFrequency`; the parity test compares the two to
  // ten decimal places.
  const weight = `ln((d.n + 1.0) / (c.df + 0.5))`;
  await backend.exec(
    `CREATE TABLE ${vecTable} AS
SELECT t.f AS f,
       t.rid AS rid,
       map(list(t.token), list(${weight})) AS v,
       sqrt(sum(pow(${weight}, 2))) AS norm
FROM ${tokTable} t
JOIN ${dfTable} c ON c.f = t.f AND c.token = t.token
JOIN ${dnTable} d ON d.f = t.f
GROUP BY t.f, t.rid, d.n`,
  );

  return vecTable;
}

/**
 * Build the query that projects each candidate pair onto comparison levels.
 *
 * The inner query computes each comparison's evidence exactly once — a
 * similarity, an equality flag or a null flag — and the outer query turns that
 * evidence into the level index the estimator consumes. Splitting it this way
 * keeps an expensive similarity (a token intersection, a corpus-fitted cosine)
 * out of every level branch.
 */
function buildLevelQuery(args: LevelQueryArgs): string {
  const { comparisons, blockedTable, leftTable, rightTable } = args;
  const includeScores = args.includeScores === true;

  const { inner, joins, levels } = renderEvidence(
    comparisons,
    {
      leftId: 'b.left_id',
      rightId: 'b.right_id',
      leftVectorId: 'b.left_id',
      rightVectorId: `b.right_id${args.rightOffset === 0 ? '' : ` + ${args.rightOffset}`}`,
      ...(args.vectorTable === undefined ? {} : { vectorTable: args.vectorTable }),
      ...(args.embeddingTable === undefined ? {} : { embeddingTable: args.embeddingTable }),
      ...(args.tokenTables === undefined ? {} : { tokenTables: args.tokenTables }),
    },
    includeScores,
  );
  const scores = includeScores
    ? rawScoreExpressions(comparisons).map(
        (expression, index) => `${expression} AS ${esc(comparisonKey(comparisons[index]!))}_score`,
      )
    : [];

  return `SELECT
  ${['left_id', 'right_id', ...levels, ...scores].join(',\n  ')}
FROM (
  SELECT
    ${['b.left_id AS left_id', 'b.right_id AS right_id', ...inner].join(',\n    ')}
  FROM ${blockedTable} b
  JOIN ${leftTable} l ON l.__row_id = b.left_id
  JOIN ${rightTable} r ON r.__row_id = b.right_id
  ${joins.join('\n  ')}
) evidence`;
}

/** How the evidence columns are addressed for one query shape. */
interface EvidenceIds {
  /** SQL expression for the candidate pair's left record id. */
  readonly leftId: string;
  /** SQL expression for the candidate pair's right record id. */
  readonly rightId: string;
  /** SQL expression for that left id as stored in the vector table. */
  readonly leftVectorId: string;
  /** SQL expression for that right id as stored in the vector table. */
  readonly rightVectorId: string;
  /** Vector table, when the query compares a corpus-fitted field. */
  readonly vectorTable?: string;
  /** Embedding table, when the query compares an embedding-fitted field. */
  readonly embeddingTable?: string;
  /** Per-record token lists, when a comparison is token-set based. */
  readonly tokenTables?: ComparisonTokenTables;
}

/**
 * Render the per-comparison evidence columns and the level CASEs over them.
 *
 * Shared by the level table and the random-pair sample that estimates the
 * chance-agreement distribution: both need the same similarity, and a
 * corpus-fitted field would otherwise have to be skipped in one of them.
 */
/** Composed embedding text as SQL, mirroring `embeddingSourceText`.
 *
 *  Values are trimmed, blanks dropped and the rest joined by a single space.
 *  The expression is used for presence and exact checks; the vector itself is
 *  still looked up by the (field, record) key prepared on the JavaScript side.
 */
function composedTextSql(side: 'l' | 'r', fields: readonly string[]): string {
  const parts = fields.map((field) => `NULLIF(trim(CAST(${side}."${esc(field)}" AS VARCHAR)), '')`);
  return `coalesce(concat_ws(' ', ${parts.join(', ')}), '')`;
}

function renderEvidence(
  comparisons: readonly ComparisonSpec[],
  ids: EvidenceIds,
  includeRawScores = false,
): { inner: string[]; joins: string[]; levels: string[] } {
  const inner: string[] = [];
  const joins: string[] = [];
  const levels: string[] = [];

  comparisons.forEach((c, index) => {
    const f = esc(c.field);
    const evidence = levelEvidence(c, includeRawScores);
    // Embedding comparisons may read more than one field: absence and
    // equality are decided on the composed text, matching the JavaScript
    // path, so a record with a title and no description is still present.
    const textFields = requiresEmbedding(c.scorerName) ? embeddingTextFields(c) : undefined;
    const leftText = textFields === undefined ? undefined : composedTextSql('l', textFields);
    const rightText = textFields === undefined ? undefined : composedTextSql('r', textFields);
    // Token-set comparisons reuse the per-record token lists when the run
    // materialised them; without them the inline expression still applies.
    const cachedTokenTable =
      c.scorerName === 'token_set'
        ? ids.tokenTables?.tokens
        : c.scorerName === 'digit_token_set'
          ? ids.tokenTables?.digits
          : undefined;

    if (evidence.exact) {
      inner.push(
        leftText === undefined
          ? `l."${f}" = r."${f}" AS "__eq_${index}"`
          : `${leftText} = ${rightText} AS "__eq_${index}"`,
      );
      if (includeRawScores && c.scorerName === 'exact') {
        // The exact scorer's raw score is trimmed equality with absence
        // scoring zero, matching `generateComparisonVectors`. `exact` never
        // composes text fields, so the column is the record field itself.
        const left = `CAST(l."${f}" AS VARCHAR)`;
        const right = `CAST(r."${f}" AS VARCHAR)`;
        inner.push(
          `CASE WHEN ${left} IS NULL OR trim(${left}) = '' OR ${right} IS NULL OR trim(${right}) = '' ` +
            `THEN 0.0 WHEN trim(${left}) = trim(${right}) THEN 1.0 ELSE 0.0 END AS "__raw_${index}"`,
        );
      }
    }
    if (evidence.null) {
      inner.push(
        leftText === undefined
          ? `(l."${f}" IS NULL OR trim(CAST(l."${f}" AS VARCHAR)) = '' OR r."${f}" IS NULL OR trim(CAST(r."${f}" AS VARCHAR)) = '') AS "__null_${index}"`
          : `(${leftText} = '' OR ${rightText} = '') AS "__null_${index}"`,
      );
    }

    if (evidence.similarity) {
      if (requiresCorpus(c.scorerName)) {
        // The caller builds a vector table exactly when a comparison needs one,
        // so this is an invariant rather than a condition. Asserting it would
        // create a branch nothing can reach; leaving it unchecked keeps the
        // failure loud (a binder error naming the missing table) without
        // pretending the case exists.
        const vectorTable = ids.vectorTable!;
        joins.push(
          `LEFT JOIN ${vectorTable} vl${index} ON vl${index}.f = ${sqlString(c.field)} AND vl${index}.rid = ${ids.leftVectorId}`,
          `LEFT JOIN ${vectorTable} vr${index} ON vr${index}.f = ${sqlString(c.field)} AND vr${index}.rid = ${ids.rightVectorId}`,
        );
        inner.push(`${idfCosineExpression(`vl${index}`, `vr${index}`)} AS "__sim_${index}"`);
      } else if (requiresEmbedding(c.scorerName)) {
        const table = ids.embeddingTable;
        if (table === undefined) {
          // Every value in the field was blank: no vector table exists, and
          // absence is not agreement.
          inner.push(`0.0 AS "__sim_${index}"`);
        } else {
          joins.push(
            `LEFT JOIN ${table} vl${index} ON vl${index}.f = ${sqlString(c.field)} AND vl${index}.rid = ${ids.leftVectorId}`,
            `LEFT JOIN ${table} vr${index} ON vr${index}.f = ${sqlString(c.field)} AND vr${index}.rid = ${ids.rightVectorId}`,
          );
          inner.push(
            `${embeddingCosineExpression(`vl${index}`, `vr${index}`)} AS "__sim_${index}"`,
          );
        }
      } else if (cachedTokenTable !== undefined) {
        // Per-record token lists were materialised once for the run; the pair
        // only intersects two already-distinct lists.
        joins.push(
          `LEFT JOIN ${cachedTokenTable} tl${index} ON tl${index}.f = ${sqlString(c.field)} AND tl${index}.rid = ${ids.leftVectorId}`,
          `LEFT JOIN ${cachedTokenTable} tr${index} ON tr${index}.f = ${sqlString(c.field)} AND tr${index}.rid = ${ids.rightVectorId}`,
        );
        inner.push(
          `${jaccardOfTokenLists(`tl${index}.toks`, `tr${index}.toks`)} AS "__sim_${index}"`,
        );
      } else {
        inner.push(`${renderSimilarity(c.scorerName, `l."${f}"`, `r."${f}"`)} AS "__sim_${index}"`);
      }
    }

    levels.push(renderLevelExpr(c, index));
  });

  return { inner, joins, levels };
}

/**
 * Choose the blocking passes the SQL layer executes.
 *
 * SQL blocking needs at least one pass. An explicit list wins; a blocking
 * config without passes degrades to one lowercase pass per comparison column,
 * which is what makes multi-column datasets resolve at all. Only a corpus with
 * no comparison column falls back to its first column.
 */
function selectBlockingPasses(
  blocking: BlockingConfig | undefined,
  stringFields: readonly string[],
  cols: readonly string[],
): readonly BlockingPass[] {
  const declared = blocking?.passes ?? [];
  // A pass that names a column neither pool has cannot produce a key. Empty keys
  // mean an empty key table, and an empty table is never created — the next
  // statement then fails with "table does not exist" instead of returning the
  // no-candidates result the in-memory path returns for the same config. The
  // declared-but-unusable case therefore resolves to "no passes", not to a
  // crash and not to a silent fallback that ignores what the caller asked for.
  const unusable = (p: BlockingPass): boolean =>
    p.fields.length === 0 || !p.fields.every((f) => cols.includes(f));
  const usable = declared.filter((p) => !unusable(p));
  if (usable.length > 0) return usable;
  if (declared.length > 0) return [];
  if (stringFields.length > 0) {
    return stringFields.map((f) => ({ fields: [f], transforms: ['lowercase'] as const }));
  }
  return [{ fields: [cols[0] ?? '__row_id'], transforms: [] }];
}

// ══════════════════════════════════════════════════════════════
// DuckDB scorer function mapping
//
// Maps entity-resolver scorer names to DuckDB built-in string
// similarity functions. DuckDB v1.0+ provides:
//   - jaro_winkler_similarity(a, b) → [0, 1]
//   - jaro_similarity(a, b)         → [0, 1]
//   - levenshtein(a, b)             → edit distance (int)
//   - damerau_levenshtein(a, b)     → edit distance (int)
//   - hamming(a, b)                 → edit distance (int)
//
// NOTE: DuckDB edit-distance functions return distance, not similarity.
// The SQL comparison layer normalizes them with threshold checks, so
// the VALUES from these functions are compared against thresholds
// rather than used directly as similarity scores.
// ══════════════════════════════════════════════════════════════

const DUCKDB_SCORER_MAP: Readonly<Record<string, string>> = {
  jaro_winkler: 'jaro_winkler_similarity',
  jaro: 'jaro_similarity',
  levenshtein: 'levenshtein',
  damerau_levenshtein: 'damerau_levenshtein',
  hamming: 'hamming',
  exact: '__exact__', // Uses l.f=r.f SQL equality — not a function call
  // Rendered as expressions, not function calls: see `renderSimilarity`.
  ensemble: 'ensemble_similarity',
  token_sort: 'token_sort_similarity',
  token_set: '__token_jaccard__',
  digit_token_set: '__digit_token_jaccard__',
  // Rendered as a trigram-set expression in `renderSimilarity`, not called.
  qgram_jaccard: '__qgram_jaccard__',
  qgram_tfidf: '__qgram_jaccard__',
  cjk_pinyin: 'cjk_pinyin',
  cjk_org: 'cjk_org',
  cjk_stroke: 'cjk_stroke',
  org_ensemble: 'org_ensemble',
  alias_set: 'alias_set',
  numeric_diff: '__numeric_diff__',
};

/**
 * Scorers DuckDB cannot reproduce, and why.
 *
 * `jaccard` and `dice` are character n-gram measures in the JavaScript
 * implementation; DuckDB has neither function for strings. Substituting a
 * token-level measure keeps the name working while changing what it computes,
 * so the comparison silently means something else in SQL than in memory. A
 * name that has no faithful translation is rejected instead.
 */
const UNSUPPORTED_SQL_SCORERS: Readonly<Record<string, string>> = {
  jaccard:
    'its JavaScript form is a character n-gram Jaccard; use token_set for a token-level measure',
  dice: 'its JavaScript form is a character n-gram Dice; use token_set for a token-level measure',
  idf_cosine:
    'it needs corpus statistics, which only the pipeline entry points build; the scoring stage ' +
    'renders it from per-record token vectors',
  embedding_cosine:
    'it needs embeddings, which only the pipeline entry points prepare; the scoring stage ' +
    'renders it from per-record embedding vectors',
};

/** Resolve a scorer name to its DuckDB SQL function name.
 *  Throws if the scorer is not supported in the SQL pipeline. */
export function resolveSqlScorerFn(n: string): string {
  const fn = DUCKDB_SCORER_MAP[n];
  if (!fn) {
    const reason = UNSUPPORTED_SQL_SCORERS[n];
    throw new Error(
      `Scorer "${n}" is not supported in the SQL pipeline` +
        (reason === undefined ? '' : ` (${reason})`) +
        `. Supported scorers: ${Object.keys(DUCKDB_SCORER_MAP).join(', ')}`,
    );
  }
  return fn;
}

function dbFn(n: string): string {
  return resolveSqlScorerFn(n);
}

function esc(n: string): string {
  return n.replace(/"/g, '""');
}

/** Clamp a match weight so `weightToProbability` cannot overflow. */
function clampWeight(weight: number): number {
  if (!Number.isFinite(weight)) return 0;
  return Math.max(-20, Math.min(20, weight));
}

async function dropAll(be: ISqlBackend, ts: string[]): Promise<void> {
  for (const t of ts)
    try {
      await be.dropTempTable(t);
    } catch {
      // Best-effort cleanup: table may not exist
    }
}
