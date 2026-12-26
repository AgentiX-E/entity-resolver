/**
 * SQL-backed pipeline runner for entity-resolver.
 *
 * Streams records from IDataSource directly into SQL temp tables
 * via ISqlBackend, then executes blocking + comparison entirely
 * within the SQL engine. This avoids materializing all records
 * in JavaScript memory — suitable for 100K+ record datasets.
 *
 * Architecture:
 *   IDataSource → streamToTable → sqlBlocking → sqlComparison → clustering
 *
 * Falls back gracefully: if no ISqlBackend is provided, uses standard
 * in-memory runPipeline as before.
 */

import type {
  RawRecord,
  PipelineResult,
  PipelineStatistics,
  DiagnosticData,
  ScoredPair,
} from '../types/core.js';
import type { PipelineConfig, PipelineOptions } from './runner.js';
import type { ISqlBackend } from '../interfaces/ISqlBackend.js';
import { NoopLogger } from '../interfaces/ILogger.js';
import {
  buildComparisonQuery,
  pairKey,
  parseComparisonRowsWithIds,
  requiresUdf,
  patchUdfVectors,
  resolveScorerName,
} from '../matching/sql-comparison.js';
import { estimateParameters, levelRanksFromSpecs } from '../fellegi-sunter/em.js';
import {
  CHANCE_PAIR_SAMPLE,
  levelRowsFromVectors,
  trainFromLevels,
  uniformParameters,
} from '../fellegi-sunter/level-training.js';
import type { LevelRow } from '../fellegi-sunter/level-training.js';
import { sampleChancePairs } from './chance-sample.js';
import { preprocessRecords } from '../preprocessing/cleaner.js';
import {
  computeAggregateMatchWeight,
  weightToProbability,
} from '../fellegi-sunter/match-weight.js';
import {
  buildTermFrequencies,
  computeTermFrequencyCorrection,
  TFAdjustmentLookup,
} from '../fellegi-sunter/tf-adjust.js';
import { clusterScoredPairs } from '../clustering/algorithms.js';
import type { MergePolicy } from '../clustering/algorithms.js';
import { getScorer } from '../matching/scorers/registry.js';
import type { CandidatePair } from '../blocking/types.js';
import { comparisonKey } from '../matching/comparison.js';
import type { ComparisonSpec, ComparisonVector } from '../matching/comparison.js';
import type { FSParameters } from '../fellegi-sunter/parameters.js';
import { IOError, ValidationError } from '../errors/hierarchy.js';

const RECORDS_TABLE = '__er_records';
const CANDIDATES_TABLE = '__er_candidates';

/** Configuration for SQL pipeline execution. */
export interface SqlPipelineConfig {
  /** SQL execution backend (DuckDB, PostgreSQL, etc.). */
  readonly backend: ISqlBackend;
  /** Standard pipeline config (comparisons, thresholds, TF fields). */
  readonly pipeline: PipelineConfig;
  /** Blocking rules as SQL WHERE clauses. */
  readonly sqlRules: readonly string[];
  /** Optional pipeline execution options. */
  readonly options?: PipelineOptions;
}

/**
 * Run the entity resolver pipeline using SQL backend for blocking and comparison.
 *
 * Streams records from an IDataSource directly into SQL (O(batch) memory),
 * then executes blocking + comparison natively in the engine.
 * Only materializes the reduced candidate pair set in JS for EM + clustering.
 *
 * @param source — streaming data source (CSV file, API, database)
 * @param config — SQL pipeline configuration
 * @returns PipelineResult with clusters, pairs, and diagnostics
 */
export async function runPipelineFromSqlSource(
  source: AsyncIterable<Record<string, unknown>>,
  config: SqlPipelineConfig,
): Promise<PipelineResult> {
  const logger = config.options?.logger ?? NoopLogger;
  const startTime = Date.now();

  const requestedPolicy = config.pipeline.mergePolicy as string | undefined;
  if (
    requestedPolicy !== undefined &&
    requestedPolicy !== 'connected' &&
    requestedPolicy !== 'unique'
  ) {
    throw new ValidationError(
      `config.mergePolicy must be "connected" or "unique", got ${requestedPolicy}`,
      { operation: 'runPipelineFromSqlSource' },
    );
  }
  const mergePolicy: MergePolicy = requestedPolicy ?? 'connected';

  if (config.sqlRules.length === 0) {
    // Without a rule the generated statement would be empty, which every
    // engine rejects with an opaque syntax error.
    throw new Error('runPipelineFromSqlSource requires at least one blocking rule');
  }

  logger.info('SQL pipeline started', { operation: 'runPipelineFromSqlSource' });

  // ── Stage 1: Stream records into SQL temp table ──
  const streamStart = Date.now();
  await config.backend.streamToTable(preprocessStream(source), { name: RECORDS_TABLE });
  const totalRecords = await config.backend.rowCount(RECORDS_TABLE);

  if (totalRecords === 0) {
    await config.backend.close();
    return {
      clusters: new Map(),
      scoredPairs: [],
      singletons: [],
      statistics: {
        totalRecords: 0,
        totalClusters: 0,
        matchedRecords: 0,
        matchRate: 0,
        averageClusterSize: 0,
        maxClusterSize: 0,
        executionTimeMs: Date.now() - startTime,
      },
      diagnostics: { muParameters: new Map(), matchWeightDistribution: [], unlinkableCount: 0 },
    };
  }

  logger.debug('Records streamed to SQL', {
    operation: 'runPipelineFromSqlSource',
    stage: 'stream',
    totalRecords,
    elapsedMs: Date.now() - streamStart,
  });

  // ── Stage 2: SQL Blocking ──
  const blockingStart = Date.now();
  const dedupeClause = 'l.__row_id__ < r.__row_id__';

  const ruleQueries = config.sqlRules.map(
    (rule) =>
      `SELECT l.__row_id__ as left_id, r.__row_id__ as right_id
     FROM ${RECORDS_TABLE} l
     INNER JOIN ${RECORDS_TABLE} r ON (${rule})
     WHERE ${dedupeClause}`,
  );

  const blockingSql = ruleQueries.length === 1 ? ruleQueries[0]! : ruleQueries.join(' UNION ');

  const blockingRows = await config.backend.query(blockingSql);
  const candidates: CandidatePair[] = blockingRows.map((row) => ({
    leftId: Number(row.left_id),
    rightId: Number(row.right_id),
  }));

  logger.debug('SQL blocking complete', {
    operation: 'runPipelineFromSqlSource',
    stage: 'blocking',
    candidateCount: candidates.length,
    elapsedMs: Date.now() - blockingStart,
  });

  if (candidates.length === 0) {
    await config.backend.close();
    return {
      clusters: new Map(),
      scoredPairs: [],
      singletons: Array.from({ length: totalRecords }, (_, i) => i),
      statistics: {
        totalRecords,
        totalClusters: 0,
        matchedRecords: 0,
        matchRate: 0,
        averageClusterSize: 0,
        maxClusterSize: 0,
        executionTimeMs: Date.now() - startTime,
      },
      diagnostics: { muParameters: new Map(), matchWeightDistribution: [], unlinkableCount: 0 },
    };
  }

  // ── Stage 3: Materialize candidates table for SQL comparison ──
  await config.backend.exec(`DROP TABLE IF EXISTS ${CANDIDATES_TABLE}`);
  await config.backend.exec(
    `CREATE TEMP TABLE ${CANDIDATES_TABLE} (left_id INTEGER, right_id INTEGER)`,
  );
  const BATCH = 1000;
  for (let i = 0; i < candidates.length; i += BATCH) {
    const chunk = candidates.slice(i, i + BATCH);
    const values = chunk.map((p) => `(${p.leftId}, ${p.rightId})`).join(', ');
    await config.backend.exec(`INSERT INTO ${CANDIDATES_TABLE} VALUES ${values}`);
  }

  // ── Stage 4: SQL Comparison ──
  const compStart = Date.now();
  const compQuery = buildComparisonQuery({
    comparisons: config.pipeline.comparisons,
    recordsTable: RECORDS_TABLE,
    candidatesTable: CANDIDATES_TABLE,
  });
  const sqlRows = await config.backend.query(compQuery);
  // The engine may return rows in any order, so align vectors to candidates by
  // pair identity. Zipping positionally silently attached scores to the wrong
  // pairs and made results depend on the query plan.
  const parsedRows = parseComparisonRowsWithIds(sqlRows, config.pipeline.comparisons);
  if (parsedRows.some((row) => !Number.isFinite(row.leftId) || !Number.isFinite(row.rightId))) {
    // Rows without usable `left_id`/`right_id` cannot be aligned. Continuing
    // would score those pairs with zero evidence and quietly report them as
    // non-matches.
    throw new IOError('SQL comparison rows are missing left_id/right_id columns', {
      operation: 'runPipelineFromSqlSource.comparison',
      details: { rowCount: sqlRows.length },
    });
  }
  const vectorsByPair = new Map<string, ComparisonVector[]>();
  for (const parsed of parsedRows) {
    vectorsByPair.set(pairKey(parsed.leftId, parsed.rightId), parsed.vectors);
  }
  const pairVectors: ComparisonVector[][] = candidates.map((pair) => {
    const vectors = vectorsByPair.get(pairKey(pair.leftId, pair.rightId));
    if (vectors === undefined) {
      // The comparison query inner-joins the candidate table against the record
      // table, so every candidate has a row unless the two disagree about which
      // records exist. Scoring the gap would invent a probability from the
      // prior alone and report an evidence-free match.
      throw new IOError('SQL comparison rows are missing a candidate pair', {
        operation: 'runPipelineFromSqlSource.comparison',
        details: { leftId: pair.leftId, rightId: pair.rightId },
      });
    }
    return vectors;
  });

  // Patch the scorers the engine returned as the sentinel
  const scorers = new Map<string, (a: unknown, b: unknown) => number>();
  for (const spec of config.pipeline.comparisons) {
    if (requiresUdf(spec.scorerName)) {
      // `requiresUdf` is derived from the registry, so a name it accepts has a
      // scorer; a missing entry would leave the sentinel in the evidence, which
      // is worse than failing here. The map is keyed by the spec's spelling so
      // the patch finds it, and the lookup by the registry's.
      const scorer = getScorer(resolveScorerName(spec.scorerName));
      scorers.set(spec.scorerName, (a: unknown, b: unknown) =>
        scorer.score(a, b, {
          name: spec.field,
          semanticType: 'string',
          cardinality: totalRecords,
          isNumeric: false,
        }),
      );
    }
  }

  // Load records for patching
  const records: RawRecord[] = [];
  // For patching UDF vectors, we need records by index.
  // Since we already have them in SQL, we'll load them lazily.
  // For < 10K candidates with UDF fields, loading is acceptable.
  const needsPatch = config.pipeline.comparisons.some((s) => requiresUdf(s.scorerName));
  if (needsPatch && candidates.length > 0) {
    const allRows = await config.backend.query(
      `SELECT *, __row_id__ FROM ${RECORDS_TABLE} ORDER BY __row_id__`,
    );
    for (const row of allRows) {
      const rec: RawRecord = {};
      for (const [k, v] of Object.entries(row)) {
        if (k !== '__row_id__') rec[k] = v;
      }
      records.push(rec);
    }
    patchUdfVectors(pairVectors, candidates, config.pipeline.comparisons, records, scorers);
  }

  logger.debug('SQL comparison complete', {
    operation: 'runPipelineFromSqlSource',
    stage: 'comparison',
    pairCount: pairVectors.length,
    hasUdfPatch: needsPatch,
    elapsedMs: Date.now() - compStart,
  });

  // ── Stage 5: EM parameter estimation ──
  //
  // Same estimator as the other two paths: u from a chance sample drawn
  // without blocking, m from the blocked candidates. The chance pairs are
  // compared by the engine through the same comparison query so corpus-fitted
  // and UDF scorers read the same tables the candidates did.
  const randomRows = await chanceLevelsFromSql({
    backend: config.backend,
    comparisons: config.pipeline.comparisons,
    totalRecords,
    records,
    scorers,
    needsPatch,
  });
  let parameters: FSParameters;
  if (randomRows.length >= 2) {
    const trained = trainFromLevels(
      levelRowsFromVectors(pairVectors, config.pipeline.comparisons),
      config.pipeline.comparisons,
      {
        ...(config.options?.maxEmIterations === undefined
          ? {}
          : { maxIterations: config.options.maxEmIterations }),
        randomRows,
        ...(config.pipeline.conditionalDependence === undefined
          ? {}
          : { conditionalDependence: config.pipeline.conditionalDependence }),
      },
    );
    parameters = trained?.parameters ?? uniformParameters(config.pipeline.comparisons);
  } else {
    // No chance sample came back (a backend that cannot compare unblocked
    // pairs): fall back to the candidate-fitted estimator rather than silence.
    parameters = estimateParameters(pairVectors, {
      maxIterations: config.options?.maxEmIterations ?? 30,
      levelRanks: levelRanksFromSpecs(config.pipeline.comparisons),
      ...(config.pipeline.conditionalDependence === undefined
        ? {}
        : { conditionalDependence: config.pipeline.conditionalDependence }),
    }).parameters;
  }

  // ── Stage 6: Compute match weights ──
  let tfLookup: TFAdjustmentLookup | undefined;
  let tfRecords: RawRecord[] = [];
  if (config.pipeline.tfFields && config.pipeline.tfFields.length > 0) {
    tfRecords = records.length > 0 ? records : await loadRecords(config.backend, RECORDS_TABLE);
    const freqs = buildTermFrequencies(tfRecords, config.pipeline.tfFields);
    tfLookup = new TFAdjustmentLookup(freqs);
  }

  const scoredPairs: ScoredPair[] = candidates.map((pair, idx) => {
    const vecs = pairVectors[idx]!;
    const mw = computeAggregateMatchWeight(vecs, parameters);
    // Term-frequency correction in weight space, exactly as in `runner.ts`:
    // multiplying a probability by a factor below one, once per field, drove
    // confident matches below any fixed threshold. Reading from `records` here
    // was also a no-op whenever the UDF patch had not loaded the corpus; the
    // TF-adjusted scores then silently never applied.
    let weight = mw.totalWeight;
    if (tfLookup !== undefined) {
      const leftRec = tfRecords[pair.leftId]!;
      const rightRec = tfRecords[pair.rightId]!;
      for (const c of config.pipeline.comparisons) {
        const level = vecs.find((v) => v.field === comparisonKey(c))?.level;
        if (level === undefined || level === 'not_match' || level === 'missing') continue;
        weight += computeTermFrequencyCorrection(
          tfLookup.getFrequency(c.field, leftRec[c.field]),
          tfLookup.getFrequency(c.field, rightRec[c.field]),
          tfLookup.meanFrequency(c.field),
        );
      }
    }
    const prob = weightToProbability(weight);
    return { leftId: pair.leftId, rightId: pair.rightId, score: prob, probability: prob, weight };
  });

  // ── Stage 7: Clustering ──
  const clustering = clusterScoredPairs(
    scoredPairs,
    totalRecords,
    config.pipeline.matchThreshold,
    mergePolicy,
  );

  // ── Cleanup ──
  await config.backend.close();

  const elapsed = Date.now() - startTime;

  logger.info('SQL pipeline complete', {
    operation: 'runPipelineFromSqlSource',
    totalRecords,
    clusterCount: clustering.metadata.numClusters,
    candidateCount: candidates.length,
    totalElapsedMs: elapsed,
  });

  const matchCount = totalRecords - clustering.singletons.length;

  const statistics: PipelineStatistics = {
    totalRecords,
    totalClusters: clustering.metadata.numClusters,
    matchedRecords: matchCount,
    matchRate: matchCount / totalRecords,
    averageClusterSize: clustering.metadata.averageClusterSize,
    maxClusterSize: clustering.metadata.maxClusterSize,
    executionTimeMs: elapsed,
  };

  const diagnostics: DiagnosticData = {
    muParameters: new Map(),
    matchWeightDistribution: [],
    unlinkableCount: 0,
  };

  return {
    clusters: clustering.clusters,
    scoredPairs,
    singletons: clustering.singletons,
    statistics,
    diagnostics,
  };
}

/** Load all records from a SQL table into JS memory. */
async function loadRecords(backend: ISqlBackend, table: string): Promise<RawRecord[]> {
  const rows = await backend.query(`SELECT * FROM ${table} ORDER BY __row_id__`);
  return rows.map((row) => {
    const rec: RawRecord = {};
    for (const [k, v] of Object.entries(row)) {
      if (k !== '__row_id__') rec[k] = v;
    }
    return rec;
  });
}

/** Normalize each streamed record the way the in-memory pipeline does. */
async function* preprocessStream(
  source: AsyncIterable<Record<string, unknown>>,
): AsyncIterable<Record<string, unknown>> {
  for await (const record of source) {
    const copy = { ...record };
    preprocessRecords([copy]);
    yield copy;
  }
}

/** Async view of the chance pairs for `ISqlBackend.streamToTable`. */
// eslint-disable-next-line @typescript-eslint/require-await -- the backend consumes an async iterable
async function* chancePairStream(
  pairs: readonly { readonly left_id: number; readonly right_id: number }[],
): AsyncGenerator<{ readonly left_id: number; readonly right_id: number }> {
  for (const pair of pairs) yield pair;
}

/**
 * Compare a chance sample of record pairs inside the engine and return them
 * as level rows. An empty list (a single-record corpus) leaves the estimator
 * on its candidate fallback.
 */
async function chanceLevelsFromSql(args: {
  readonly backend: ISqlBackend;
  readonly comparisons: readonly ComparisonSpec[];
  readonly totalRecords: number;
  readonly records: readonly RawRecord[];
  readonly scorers: Map<string, (a: unknown, b: unknown) => number>;
  readonly needsPatch: boolean;
}): Promise<LevelRow[]> {
  const pairs = sampleChancePairs(
    args.totalRecords,
    args.totalRecords,
    CHANCE_PAIR_SAMPLE,
    true,
  ).map((pair) => ({ left_id: pair.leftId, right_id: pair.rightId }));
  if (pairs.length < 2) return [];
  const chanceTable = '__er_chance';
  await args.backend.exec(`DROP TABLE IF EXISTS ${chanceTable}`);
  await args.backend.streamToTable(chancePairStream(pairs), { name: chanceTable });
  const rows = await args.backend.query(
    buildComparisonQuery({
      comparisons: args.comparisons,
      recordsTable: RECORDS_TABLE,
      candidatesTable: chanceTable,
    }),
  );
  const parsed = parseComparisonRowsWithIds(rows, args.comparisons);
  const vectors = parsed.map((row) => [...row.vectors]);
  if (args.needsPatch) {
    patchUdfVectors(
      vectors,
      parsed.map((row) => ({ leftId: row.leftId, rightId: row.rightId })),
      args.comparisons,
      args.records,
      args.scorers,
    );
  }
  return levelRowsFromVectors(vectors, args.comparisons);
}
