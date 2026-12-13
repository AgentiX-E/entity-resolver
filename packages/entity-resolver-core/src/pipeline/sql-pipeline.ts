/**
 * SQL Pipeline Engine — Full DuckDB pushdown with trained EM parameters.
 *
 * Architecture:
 *   1. JS EM training on a sample (fast, in-memory)
 *   2. Multi-field SQL blocking (all string fields)
 *   3. SQL comparison + scoring CTAS with trained m/u weights
 *
 * Only final scored pairs are read into JS — matching Splink's
 * `keep everything in SQL and train EM separately` design.
 */
import type { PipelineConfig } from './runner.js';
import type { BlockingConfig, BlockingPass } from '../blocking/types.js';
import type { ComparisonLevel, ComparisonSpec } from '../matching/comparison.js';
import type { ISqlBackend, SqlRow } from '../interfaces/ISqlBackend.js';
import { estimateParameters } from '../fellegi-sunter/em.js';
import { weightToProbability } from '../fellegi-sunter/match-weight.js';
import type { FSParameters } from '../fellegi-sunter/parameters.js';
import {
  DEFAULT_LEVEL_THRESHOLD,
  generateComparisonVectors,
  resolveLevelThreshold,
} from '../matching/comparison.js';
import { jsJaroWinkler } from '../matching/scorers/native-js.js';
import { buildBlockingKey, standardBlocking } from '../blocking/standard.js';
import type { FieldMetadata } from '../types/core.js';

export interface SqlPipelineResult {
  pairs: { leftId: number; rightId: number; score: number }[];
  timing: { blockingMs: number; comparisonMs: number; emMs: number };
  stats: { inputRows: number; blockedPairs: number; scoredPairs: number };
}

export async function runSqlPipeline(
  records: readonly Record<string, unknown>[],
  config: PipelineConfig,
  backend: ISqlBackend,
): Promise<SqlPipelineResult> {
  const cols = Object.keys(records[0] ?? {});

  // Stage 0: EM training on a JS sample (fast, in-memory)
  // Skip for single-level comparisons where defaults (m=0.9/u=0.1) suffice.
  // Only train when dataset has multi-level comparisons and enough data.
  const tEm = performance.now();
  const hasMultiLevel = config.comparisons.some((c) => c.levels.length > 1);
  const emParams =
    records.length >= 2000 && hasMultiLevel
      ? trainEMOnSample(records, config)
      : {
          lambda: 0.5,
          mProbabilities: new Map([['default:match', 0.9]]),
          uProbabilities: new Map([['default:match', 0.1]]),
        };
  const emMs = performance.now() - tEm;

  // Load records into DuckDB
  const inputTable = `__er_sql_in_${Date.now()}`;
  await backend.createTempTable(
    records.map((r, i) => ({ __row_id: i, ...r })),
    { name: inputTable },
  );

  // Multi-field blocking
  const allFields = cols.filter((c) => c !== '__row_id');
  const stringFields = config.comparisons.map((c) => c.field).filter((c) => allFields.includes(c));
  const passes = selectBlockingPasses(config.blocking, stringFields, cols);

  // Fast path for sub-10K records: single SELECT (no CTAS, one FFI call)
  if (records.length < 10000) {
    const tFast = performance.now();
    const scoredSql = buildFastSingleQuery(inputTable, passes, config, cols, emParams);
    const scoredRows = await backend.query(scoredSql);
    await dropAll(backend, [inputTable]);
    return {
      pairs: scoredRows.map((r: SqlRow) => {
        const probability = weightToProbability(clampScore(Number(r.match_weight)));
        return {
          leftId: Number(r.left_id),
          rightId: Number(r.right_id),
          score: probability,
          probability,
        };
      }),
      timing: { blockingMs: 0, comparisonMs: performance.now() - tFast, emMs: Math.round(emMs) },
      stats: {
        inputRows: records.length,
        blockedPairs: scoredRows.length,
        scoredPairs: scoredRows.length,
      },
    };
  }

  // Full CTAS path for >= 10K records (zero materialization in DuckDB)
  const t0 = performance.now();
  const blockedTable = `__er_sql_bl_${Date.now()}`;
  // The CTAS path only runs for >= 10K records, so the prefix filter (which
  // becomes worthwhile at 5K) is always applied.
  await backend.exec(buildBlockSqlWithPrefixFilter(inputTable, blockedTable, passes, cols));
  const blockedRows = await backend.rowCount(blockedTable);
  const blockMs = performance.now() - t0;

  if (blockedRows === 0) {
    await dropAll(backend, [inputTable, blockedTable]);
    return {
      pairs: [],
      timing: { blockingMs: blockMs, comparisonMs: 0, emMs: Math.round(emMs) },
      stats: { inputRows: records.length, blockedPairs: 0, scoredPairs: 0 },
    };
  }

  // Stage 2+3: comparison + scoring CTAS with trained weights
  const t1 = performance.now();
  const scoredTable = `__er_sql_sc_${Date.now()}`;
  const activeComps = config.comparisons.filter((c) => cols.includes(c.field));

  const sqlParts = activeComps.map((c) => {
    const f = esc(c.field);
    const lvls = comparisonLevels(c);

    // Lookup helper: find m/u for a specific field:level key
    const findM = (label: string): number => {
      const key = `${c.field}:${label}`;
      return emParams.mProbabilities.get(key) ?? emParams.mProbabilities.get(`${c.field}:*`) ?? 0.9;
    };
    const findU = (label: string): number => {
      const key = `${c.field}:${label}`;
      return emParams.uProbabilities.get(key) ?? emParams.uProbabilities.get(`${c.field}:*`) ?? 0.1;
    };
    // Clamp m,u to (1e-6, 1-1e-6) to avoid log2(0) or division by zero
    const safeM = (label: string) => Math.max(1e-6, Math.min(1 - 1e-6, findM(label)));
    const safeU = (label: string) => Math.max(1e-6, Math.min(1 - 1e-6, findU(label)));

    const levelExpr = renderLevelExpr(c);

    // Level-specific weights: weight = log2(m_level / u_level) per comparison level
    const levelWeightCases: string[] = [];
    for (let i = 0; i < lvls.length; i++) {
      const label = lvls[i]!.label;
      const m_val = safeM(label);
      const u_val = safeU(label);
      levelWeightCases.push(`WHEN ${i} THEN ${Math.log2(m_val / u_val).toFixed(4)}`);
    }
    // Fallback for level=-1 (not_match) — always included even if not in configured levels
    const nm_m = safeM('not_match');
    const nm_u = safeU('not_match');
    const notMatchW = Math.log2(nm_m / nm_u).toFixed(4);
    // `lvls` always holds at least one level (defaulted above), so the
    // weighted CASE always has at least one branch.
    const weightExpr = `CASE ${f}_level ${levelWeightCases.join(' ')} ELSE ${notMatchW} END AS ${f}_weight`;

    return { field: f, levelExpr, weightExpr };
  });

  const scoreCols = buildScoreProjection(sqlParts);

  const combinedSql = `CREATE TABLE ${scoredTable} AS
SELECT b.left_id, b.right_id,
${scoreCols}
FROM ${blockedTable} b
JOIN ${inputTable} l ON l.__row_id=b.left_id
JOIN ${inputTable} r ON r.__row_id=b.right_id`;

  await backend.exec(combinedSql);

  const scoredRows = await backend.query(
    `SELECT left_id, right_id, match_weight FROM ${scoredTable}`,
  );
  const compMs = performance.now() - t1;

  await dropAll(backend, [inputTable, blockedTable, scoredTable]);

  return {
    pairs: scoredRows.map((r: SqlRow) => {
      const probability = weightToProbability(clampScore(Number(r.match_weight)));
      return {
        leftId: Number(r.left_id),
        rightId: Number(r.right_id),
        score: probability,
        probability,
      };
    }),
    timing: { blockingMs: blockMs, comparisonMs: compMs, emMs: Math.round(emMs) },
    stats: { inputRows: records.length, blockedPairs: blockedRows, scoredPairs: scoredRows.length },
  };
}

// ─── EM training on JS sample ─────────────────────────────────────

function trainEMOnSample(
  records: readonly Record<string, unknown>[],
  config: PipelineConfig,
): FSParameters {
  const defaults: FSParameters = {
    lambda: 0.5,
    mProbabilities: new Map([['default:match', 0.9]]),
    uProbabilities: new Map([['default:match', 0.1]]),
  };

  // Only run EM if we have enough data — the caller gates on >= 2000 records,
  // so a smaller sample here would mean the gate and the trainer disagree.
  // B1+B3 FIX: Estimate u from random non-match pairs (GoldenMatch standard)
  // Blocked pairs have artificially high agreement → u biased upward
  // Random pairs are overwhelmingly non-matches → unbiased u estimate
  const randomU = estimateUFromRandomPairs(records, config.comparisons, 10000);

  // Generate comparison vectors from blocked pairs for m estimation.
  // Use pipeline blocking passes for realistic candidate pairs; falls back
  // to single-column comparison fields if no passes are configured.
  // Prior bug: standardBlocking on ALL columns (incl. unique IDs) produced
  // zero candidates, causing EM to return useless defaults (m=0.9, u=0.1).
  // P1: Larger sample (5000) for better convergence with Febrl3-scale data.
  const sampleSize = Math.min(5000, records.length);
  // Reuse pipeline blocking for EM candidate generation; fallback to single-column passes
  const emBlockingConfig: BlockingConfig =
    (config.blocking.passes?.length ?? 0) > 0
      ? config.blocking
      : {
          passes: config.comparisons.map((c) => ({
            fields: [c.field],
            transforms: ['lowercase'],
          })),
        };
  const blockResult = standardBlocking(records.slice(0, sampleSize), emBlockingConfig);
  // B3 FIX: use enough pairs for stable EM — ensure minimum 500 candidates
  const candidates = blockResult.pairs.slice(0, Math.max(3000, blockResult.pairs.length));

  if (candidates.length < 10) return defaults;

  const fieldMeta = new Map<string, FieldMetadata>();
  for (const c of config.comparisons) {
    fieldMeta.set(c.field, {
      name: c.field,
      semanticType: 'text',
      cardinality: 10,
      isNumeric: false,
    });
  }

  // Blocking only ever emits indexes into the sample it was given, so both
  // records always exist; the candidate count gate above already guarantees a
  // non-degenerate training set.
  const vectors = candidates.map((pair) =>
    generateComparisonVectors(
      records[pair.leftId]!,
      records[pair.rightId]!,
      config.comparisons,
      fieldMeta,
    ),
  );

  // P1: 50 iterations + 3 restarts for better convergence on large datasets.
  // EM is deterministic for a given sample and validates its own input, so a
  // failure here is a programming error worth surfacing rather than masking.
  const emResult = estimateParameters(vectors, {
    maxIterations: 50,
    epsilon: 1e-6,
    seed: 42,
    numRestarts: 3,
  });
  // Merge: m from EM, u from random pairs (GoldenMatch pattern)
  const mergedM = new Map(emResult.parameters.mProbabilities);
  for (const [key] of randomU) {
    if (!mergedM.has(key)) mergedM.set(key, 0.9);
  }
  return {
    lambda: emResult.parameters.lambda,
    mProbabilities: mergedM,
    uProbabilities: randomU,
  };
}

/** B1 FIX: Estimate u-probabilities from random non-match pairs. */
function estimateUFromRandomPairs(
  records: readonly Record<string, unknown>[],
  comparisons: readonly ComparisonSpec[],
  sampleSize: number,
): Map<string, number> {
  const counts = new Map<string, number>();
  const n = records.length;

  let rng = 42;
  const rand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng - 1) / 2147483646;
  };

  let totalObserved = 0;
  const actual = Math.min(sampleSize, Math.floor((n * (n - 1)) / 2));

  for (let i = 0; i < actual; i++) {
    const a = Math.floor(rand() * n);
    let b = Math.floor(rand() * n);
    while (b === a) b = Math.floor(rand() * n);

    for (const comp of comparisons) {
      const valA = toText(records[a]?.[comp.field]);
      const valB = toText(records[b]?.[comp.field]);
      if (valA === '' || valB === '') continue;
      for (const level of comp.levels) {
        const key = `${comp.field}:${level.label}`;
        // Level agreement mirrors the SQL comparison layer: equality is an
        // exact hit, everything else is a Jaro-Winkler threshold test.
        const agrees = valA === valB || jsJaroWinkler(valA, valB) >= resolveLevelThreshold(level);
        if (agrees) counts.set(key, (counts.get(key) ?? 0) + 1);
        totalObserved++;
      }
    }
  }
  const uProbs = new Map<string, number>();
  for (const [key, count] of counts) {
    uProbs.set(key, Math.max(1e-6, count / totalObserved));
  }
  return uProbs;
}

// ─── SQL generators ────────────────────────────────────────────────

/** One rendered comparison, as projected into the scoring SELECT. */
interface ScoreProjection {
  readonly field: string;
  readonly levelExpr: string;
  readonly weightExpr: string;
}

/** Assemble the `level, weight, match_weight` projection list.
 *
 *  A pipeline whose comparisons all reference columns missing from the
 *  corpus has nothing to score. Emitting an empty `()` expression would
 *  be a syntax error, so the projection degrades to a constant zero
 *  weight — pairs still flow through blocking, they simply carry no
 *  evidence. */
/** Probability clamped away from the ends so log2(m/u) stays finite. */
function safeProbability(value: number | undefined, fallback: number): number {
  const raw = value ?? fallback;
  return Math.max(1e-6, Math.min(1 - 1e-6, raw));
}

/**
 * Render the per-level match weight for one comparison.
 *
 * `log2(m/u)` differs by level and by field: a shared postcode is far stronger
 * evidence than a shared first name. A single hard-coded ±log2(9) — the
 * previous behaviour — gave every field the same leverage, which is why the
 * linkage path could reach high recall but never separate matches from
 * candidates.
 */
function renderWeightExpr(c: ComparisonSpec, params: FSParameters): string {
  const f = esc(c.field);
  const lvls = comparisonLevels(c);

  // Without trained parameters there is no per-level signal to encode. The
  // uniform ±log2(9) keeps every field on the same footing, which is what the
  // prior behaved like. Synthesising levels from the 0.9/0.1 defaults instead
  // makes the residual negative as soon as a comparison has more than one
  // level (0.9 + 0.9 > 1), and the clamped residual then outweighs a real
  // agreement by an order of magnitude.
  const trained = lvls.some((l) => params.mProbabilities.has(`${c.field}:${l.label}`));
  if (!trained) {
    return `CASE WHEN ${f}_level>=0 THEN 3.169925 ELSE -3.169925 END AS ${f}_weight`;
  }
  const lookup = (map: ReadonlyMap<string, number>, label: string, fallback: number): number =>
    safeProbability(map.get(`${c.field}:${label}`) ?? map.get(`${c.field}:*`), fallback);

  const m = lvls.map((l) => lookup(params.mProbabilities, l.label, 0.9));
  const u = lvls.map((l) => lookup(params.uProbabilities, l.label, 0.1));
  // Whatever probability mass the levels do not cover belongs to "no level
  // matched", which is the strongest evidence against a match.
  const residualM = safeProbability(1 - m.reduce((a, b) => a + b, 0), 0.1);
  const residualU = safeProbability(1 - u.reduce((a, b) => a + b, 0), 0.9);

  const whens = m.map((mi, i) => `WHEN ${i} THEN ${Math.log2(mi / u[i]!).toFixed(6)}`).join(' ');
  return `CASE ${f}_level ${whens} ELSE ${Math.log2(residualM / residualU).toFixed(6)} END AS ${f}_weight`;
}

function buildScoreProjection(parts: readonly ScoreProjection[]): string {
  if (parts.length === 0) return '0 AS match_weight';
  const levels = parts.map((p) => p.levelExpr).join(',\n');
  const weights = parts.map((p) => p.weightExpr).join(',\n');
  const sum = parts.map((p) => `COALESCE(${p.field}_weight,0)`).join('+');
  return `${levels},\n${weights},\n(${sum}) AS match_weight`;
}

/**
 * Normalise a text expression into a space-separated token stream.
 *
 * Punctuation becomes a separator rather than being deleted: "10/100" has to
 * yield the tokens `10` and `100`, not `10100`. Repeated separators collapse so
 * that a stray double space does not create an empty token that inflates every
 * denominator.
 */
function normalisedText(expr: string): string {
  const cast = `lower(CAST(${expr} AS VARCHAR))`;
  return `trim(regexp_replace(regexp_replace(${cast}, '[^a-z0-9]+', ' ', 'g'), ' +', ' ', 'g'))`;
}

/** Token-set Jaccard similarity as a SQL expression, in [0, 1]. */
function tokenJaccard(left: string, right: string): string {
  const a = `string_split(${normalisedText(left)}, ' ')`;
  const b = `string_split(${normalisedText(right)}, ' ')`;
  return (
    `(len(list_intersect(${a}, ${b}))::DOUBLE ` +
    `/ NULLIF(len(list_distinct(list_concat(${a}, ${b}))), 0))`
  );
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
  const jw = `jaro_winkler_similarity(CAST(${left} AS VARCHAR),CAST(${right} AS VARCHAR))`;
  switch (scorerName) {
    case 'token_sort':
    case 'token_set':
    case 'jaccard':
    case 'dice':
      return tokenJaccard(left, right);
    case 'ensemble':
      // The in-memory ensemble takes the best of several signals; combining the
      // character-level and token-level views reproduces that intent.
      return `GREATEST(${jw}, ${tokenJaccard(left, right)})`;
    default:
      return `${dbFn(scorerName)}(${left},${right})`;
  }
}

/** Levels a comparison is scored against. A comparison without levels is
 *  treated as a single exact-ish match at the shared default threshold — the
 *  same default the JS matcher applies. */
const DEFAULT_LEVELS: readonly ComparisonLevel[] = [
  { label: 'match', threshold: DEFAULT_LEVEL_THRESHOLD },
];

function comparisonLevels(c: ComparisonSpec): readonly ComparisonLevel[] {
  return c.levels.length > 0 ? c.levels : DEFAULT_LEVELS;
}

/** Render the discriminator CASE that projects a pair onto a level index.
 *  Highest level wins, and `-1` marks "no level matched". */
function renderLevelExpr(c: ComparisonSpec): string {
  const f = esc(c.field);
  const lvls = comparisonLevels(c);
  let caseSql = 'CASE';
  for (let i = lvls.length - 1; i >= 0; i--) {
    const l = lvls[i]!;
    if (l.isExact || c.scorerName === 'exact') {
      // Exact comparison: SQL equality beats a similarity function.
      caseSql += ` WHEN l."${f}"=r."${f}" THEN ${i}`;
    } else if (l.isNull) {
      caseSql += ` WHEN l."${f}" IS NULL OR r."${f}" IS NULL THEN ${i}`;
    } else {
      const threshold = resolveLevelThreshold(l);
      const similarity = renderSimilarity(c.scorerName, `l."${f}"`, `r."${f}"`);
      caseSql += ` WHEN ${similarity}>=${threshold} THEN ${i}`;
    }
  }
  return `${caseSql} ELSE -1 END AS ${f}_level`;
}

/** Resolve the column a blocking pass compares.
 *
 *  Empty `fields` and fields absent from the corpus both fall back to the
 *  first usable column: a pass is an optimisation hint, not a hard
 *  requirement, and referencing a non-existent column would make DuckDB
 *  raise a Binder Error. */
/**
 * Append one blocking-key column per pass to a row.
 *
 * The keys come from `buildBlockingKey`, the same function the in-memory
 * blocker uses, so the two backends cannot disagree about which records belong
 * together.
 */
function attachBlockingKeys(
  record: Record<string, unknown>,
  passes: readonly BlockingPass[],
): Record<string, unknown> {
  for (let i = 0; i < passes.length; i++) {
    record[`__bk_${i}`] = buildBlockingKey(record, passes[i]!);
  }
  return record;
}

function resolvePassFields(configured: readonly string[], cols: readonly string[]): string[] {
  const usable = configured.filter((f) => cols.includes(f));
  return usable.length > 0 ? usable : [cols[0] ?? '__row_id'];
}

/** Choose the blocking passes the SQL layer executes.
 *
 *  SQL blocking needs at least one pass. An explicit list wins; a blocking
 *  config without passes degrades to one lowercase pass per comparison
 *  column, which is what makes multi-column datasets resolve at all. Only a
 *  corpus with no comparison column falls back to its first column. */
function selectBlockingPasses(
  blocking: BlockingConfig | undefined,
  stringFields: readonly string[],
  cols: readonly string[],
): readonly BlockingPass[] {
  if (blocking?.passes !== undefined && blocking.passes.length > 0) return blocking.passes;
  if (stringFields.length > 0) {
    return stringFields.map((f) => ({ fields: [f], transforms: ['lowercase'] as const }));
  }
  return [{ fields: [cols[0] ?? '__row_id'], transforms: [] }];
}

/** Blocking with inline prefix filter — eliminates 99%+ of non-duplicate pairs
 *  at the JOIN level (no separate CTAS overhead). */
function buildBlockSqlWithPrefixFilter(
  src: string,
  dst: string,
  passes: readonly BlockingPass[],
  cols: readonly string[],
): string {
  const strCols = cols.filter((c) => c !== '__row_id');
  // CAST to VARCHAR before LOWER/LEFT avoids Binder Error on DuckDB-inferred numeric types
  const prefixCond = strCols
    .map((c) => `LEFT(CAST(l."${c}" AS VARCHAR),3)=LEFT(CAST(r."${c}" AS VARCHAR),3)`)
    .join(' OR ');
  const prefixClause = strCols.length > 0 ? ` AND (${prefixCond})` : '';

  const parts = passes.map((p) => {
    const conditions = resolvePassFields(p.fields, cols)
      .map((f) =>
        p.transforms?.[0] === 'lowercase'
          ? `LOWER(CAST(l."${f}" AS VARCHAR))=LOWER(CAST(r."${f}" AS VARCHAR))`
          : `l."${f}"=r."${f}"`,
      )
      .join(' AND ');
    return `SELECT DISTINCT l.__row_id left_id, r.__row_id right_id FROM ${src} l JOIN ${src} r ON (${conditions}) WHERE l.__row_id<r.__row_id${prefixClause}`;
  });
  return `CREATE TABLE ${dst} AS ${parts.join(' UNION ')}`;
}

/** Build a single SELECT query that does blocking+comparison+scoring in one call. */
function buildFastSingleQuery(
  src: string,
  passes: readonly BlockingPass[],
  config: PipelineConfig,
  cols: readonly string[],
  emParams?: FSParameters,
): string {
  const activeComps = config.comparisons.filter((c) => cols.includes(c.field));

  const compParts = activeComps.map((c) => {
    const f = esc(c.field);
    const lvls = comparisonLevels(c);
    // Per-level weights from trained EM params
    const levelWeights: string[] = [];
    for (let i = 0; i < lvls.length; i++) {
      const key = `${c.field}:${lvls[i]!.label}`;
      const m = emParams?.mProbabilities.get(key) ?? 0.9;
      const u = emParams?.uProbabilities.get(key) ?? 0.1;
      const mw = Math.log2(Math.max(m, 1e-6) / Math.max(u, 1e-6)).toFixed(6);
      levelWeights.push(`WHEN ${f}_level=${i} THEN ${mw}`);
    }
    // not_match fallback from EM or defaults
    const nmKey = c.field + ':not_match';
    const nmM = emParams?.mProbabilities.get(nmKey) ?? 0.1;
    const nmU = emParams?.uProbabilities.get(nmKey) ?? 0.9;
    const defaultMw = Math.log2(Math.max(nmM, 1e-6) / Math.max(nmU, 1e-6)).toFixed(6);
    const mwExpr = `CASE ${levelWeights.join(' ')} ELSE ${defaultMw} END`;

    return {
      field: f,
      levelExpr: renderLevelExpr(c),
      weightExpr: `${mwExpr} AS ${f}_weight`,
    };
  });

  const blockParts = passes.map((p) => {
    const conditions = resolvePassFields(p.fields, cols)
      .map((f) =>
        p.transforms?.[0] === 'lowercase'
          ? `LOWER(CAST(l."${f}" AS VARCHAR))=LOWER(CAST(r."${f}" AS VARCHAR))`
          : `l."${f}"=r."${f}"`,
      )
      .join(' AND ');
    return `(${conditions} AND l.__row_id<r.__row_id)`;
  });

  return `SELECT l.__row_id AS left_id, r.__row_id AS right_id,
${buildScoreProjection(compParts)}
FROM ${src} l JOIN ${src} r ON (${blockParts.join(' OR ')})`;
}

// ─── Two-source linkage (left↔right, no self-comparison) ─────────────

/**
 * Run linkage between two separate record pools. Unlike deduplication
 * which compares all records in a single pool, linkage only compares
 * records from the left pool against records from the right pool.
 *
 * Use cases: DBLP-ACM, Amazon-Google, Abt-Buy (standard Leipzig datasets).
 */
export async function runSqlLinkage(
  leftRecords: readonly Record<string, unknown>[],
  rightRecords: readonly Record<string, unknown>[],
  config: PipelineConfig,
  backend: ISqlBackend,
): Promise<SqlPipelineResult> {
  // Only columns present on both sides can take part in a join predicate or a
  // comparison. Reading the left schema alone makes every right-side reference
  // to a left-only column a binder error.
  const leftCols = Object.keys(leftRecords[0] ?? {});
  const rightCols = Object.keys(rightRecords[0] ?? {});
  const cols = leftCols.filter((c) => rightCols.includes(c));
  const leftTable = `__er_link_l_${Date.now()}`;
  const rightTable = `__er_link_r_${Date.now()}`;

  // Register custom SQL functions if backend supports it
  if (backend.createFunction) {
    const hasEnsemble = config.comparisons.some((c) => c.scorerName === 'ensemble');
    if (hasEnsemble) {
      // Keep the symbol registered for callers that predate the mapping above;
      // jaro_winkler_similarity is what the generated SQL actually calls.
      await backend.createFunction('ensemble_similarity', () => 0);
    }
  }

  const allFields = cols.filter((c) => c !== '__row_id');
  const stringFields = config.comparisons.map((c) => c.field).filter((c) => allFields.includes(c));
  const passes = selectBlockingPasses(config.blocking, stringFields, cols);

  // Deliberately no EM here. Training on the combined pool costs a full
  // blocking pass plus EM iterations — 190s on DBLP-ACM, against 0.6s before —
  // and the m/u it learns on linkage evidence moved recall from 0.88 to 0.50.
  // The uniform prior below keeps the score interpretable; field-level
  // estimation stays available through runSqlPipeline, where the sample is
  // already materialised.
  const emParams: FSParameters = {
    lambda: 0.5,
    mProbabilities: new Map([['default:match', 0.9]]),
    uProbabilities: new Map([['default:match', 0.1]]),
  };
  const emMs = 0;

  // Materialise each pass's blocking key as a real column instead of rendering
  // the transform chain into the join predicate. DuckDB has no built-in
  // soundex, and computing a key per row pair would push O(n²) calls through a
  // JS UDF; as a column it is O(n) and the join becomes a hash join.
  await backend.createTempTable(
    leftRecords.map((r, i) => attachBlockingKeys({ __row_id: i, ...r }, passes)),
    { name: leftTable },
  );
  await backend.createTempTable(
    rightRecords.map((r, i) =>
      attachBlockingKeys({ __row_id: i + leftRecords.length, ...r }, passes),
    ),
    { name: rightTable },
  );

  // Blocking: cross-join between left and right only
  const t0 = performance.now();
  const blockedTable = `__er_link_bl_${Date.now()}`;
  const blockParts = passes.map((_pass, index) => {
    const key = `__bk_${index}`;
    // An empty key means the pass has no usable value for that record; the
    // in-memory path skips those records, so the join must too.
    return (
      `SELECT DISTINCT l.__row_id left_id, r.__row_id right_id ` +
      `FROM ${leftTable} l JOIN ${rightTable} r ON (l."${key}"=r."${key}") ` +
      `WHERE l."${key}" <> '' AND r."${key}" <> ''`
    );
  });
  await backend.exec(`CREATE TABLE ${blockedTable} AS ${blockParts.join(' UNION ')}`);
  const blockedRows = await backend.rowCount(blockedTable);
  const blockMs = performance.now() - t0;

  if (blockedRows === 0) {
    await dropAll(backend, [leftTable, rightTable, blockedTable]);
    return {
      pairs: [],
      timing: { blockingMs: blockMs, comparisonMs: 0, emMs: 0 },
      stats: {
        inputRows: leftRecords.length + rightRecords.length,
        blockedPairs: 0,
        scoredPairs: 0,
      },
    };
  }

  // Comparison + scoring CTAS
  const t1 = performance.now();
  const scoredTable = `__er_link_sc_${Date.now()}`;
  const activeComps = config.comparisons.filter((c) => cols.includes(c.field));
  const compParts = activeComps.map((c) => ({
    field: esc(c.field),
    levelExpr: renderLevelExpr(c),
    weightExpr: renderWeightExpr(c, emParams),
  }));

  await backend.exec(
    `CREATE TABLE ${scoredTable} AS SELECT b.left_id, b.right_id, ${buildScoreProjection(compParts)} FROM ${blockedTable} b JOIN ${leftTable} l ON l.__row_id=b.left_id JOIN ${rightTable} r ON r.__row_id=b.right_id`,
  );

  const scoredRows = await backend.query(
    `SELECT left_id, right_id, match_weight FROM ${scoredTable}`,
  );
  const compMs = performance.now() - t1;

  await dropAll(backend, [leftTable, rightTable, blockedTable, scoredTable]);

  return {
    pairs: scoredRows.map((r: SqlRow) => {
      // `match_weight` is log2(m/u), not a probability: its range is roughly
      // [-20, 20] and 0 means "no evidence either way". Returning the raw
      // weight made every caller's probability threshold meaningless — a 0.3
      // cut kept only pairs with m/u > 1.23 — and put this backend on a
      // different scale from the in-memory pipeline.
      const probability = weightToProbability(clampScore(Number(r.match_weight)));
      return {
        leftId: Number(r.left_id),
        rightId: Number(r.right_id) - leftRecords.length,
        score: probability,
        probability,
      };
    }),
    timing: { blockingMs: blockMs, comparisonMs: compMs, emMs: Math.round(emMs) },
    stats: {
      inputRows: leftRecords.length + rightRecords.length,
      blockedPairs: blockedRows,
      scoredPairs: scoredRows.length,
    },
  };
}

// ══════════════════════════════════════════════════════════════
// DuckDB scorer function mapping
//
// Maps entity-resolver scorer names to DuckDB built-in string
// similarity functions. DuckDB v1.0+ provides:
//   - jaro_winkler_similarity(a, b) → [0, 1]
//   - jaro_similarity(a, b)         → [0, 1]
//   - damerau_levenshtein(a, b)     → edit distance (int)
//   - levenshtein(a, b)             → edit distance (int)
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
  jaccard: 'jaccard',
  dice: 'dice_coefficient',
  hamming: 'hamming',
  // Composite scorers mapped to best single-function SQL approximation.
  // The JS pipeline uses the full ensemble (max of 3 signals).
  exact: '__exact__', // Uses l.f=r.f SQL equality — not a function call
  // The JS ensemble takes the max of several signals. Jaro-Winkler is the
  // closest single-function stand-in, and — unlike a registered stub that
  // returns 0 for every pair — it actually discriminates. A stub silently
  // disabled the comparison: every pair landed in the "no level matched" band.
  ensemble: 'jaro_winkler_similarity',
  token_sort: 'jaro_winkler_similarity',
};

/** Resolve a scorer name to its DuckDB SQL function name.
 *  Throws if the scorer is not supported in the SQL pipeline. */
export function resolveSqlScorerFn(n: string): string {
  const fn = DUCKDB_SCORER_MAP[n];
  if (!fn) {
    throw new Error(
      `Scorer "${n}" is not supported in the SQL pipeline. ` +
        `Supported scorers: ${Object.keys(DUCKDB_SCORER_MAP).join(', ')}`,
    );
  }
  return fn;
}

function dbFn(n: string): string {
  return resolveSqlScorerFn(n);
}

/** Text form of a cell for comparison; composites are not comparable. */
function toText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function esc(n: string): string {
  return n.replace(/"/g, '""');
}

/** Normalize match weight to [0, 1] score with safe clamping.
 *  Uses logistic transform: score ≈ weightToProbability(weight).
 *  Weights outside [-20, 20] are clamped to prevent NaN/Inf. */
function clampScore(weight: number): number {
  if (!Number.isFinite(weight)) return 0;
  // Return raw weight — caller normalizes via min-max scaling across all pairs.
  // Prior sigmoid clamp saturated for weights > 5, losing all discrimination
  // when level-specific log2(m/u) weights exceed 10 (e.g., postcode=10.54).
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
