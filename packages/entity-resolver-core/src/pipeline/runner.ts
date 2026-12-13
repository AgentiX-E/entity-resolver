// Entity Resolver Pipeline — end-to-end orchestration.
// Wires together preprocessing, blocking, matching (FS EM), clustering, and evaluation.

import type {
  RawRecord,
  PipelineResult,
  PipelineStatistics,
  DiagnosticData,
  FieldMetadata,
  FieldMuParams,
} from '../types/core.js';
import type { FSParameters } from '../fellegi-sunter/parameters.js';
import type { BlockingConfig, CandidatePair } from '../blocking/types.js';
import type { ComparisonSpec, ComparisonVector } from '../matching/comparison.js';
import type { ScoredPair } from '../types/core.js';
import type { ClusteringResult } from '../clustering/algorithms.js';
import type { ILogger } from '../interfaces/ILogger.js';
import type { LLMScorerConfig } from '../llm/scorer.js';
import type { ISqlBackend } from '../interfaces/ISqlBackend.js';
import { NoopLogger } from '../interfaces/ILogger.js';
import { ValidationError } from '../errors/hierarchy.js';
import { preprocessRecords } from '../preprocessing/cleaner.js';
import { standardBlocking } from '../blocking/standard.js';
import { estimateParameters } from '../fellegi-sunter/em.js';
import type { EMOptions, EMResult } from '../fellegi-sunter/em.js';
import { computeAggregateMatchWeight } from '../fellegi-sunter/match-weight.js';
import {
  buildTermFrequencies,
  computeTermFrequencyCorrection,
  TFAdjustmentLookup,
} from '../fellegi-sunter/tf-adjust.js';
import { weightToProbability } from '../fellegi-sunter/match-weight.js';
import { generateComparisonVectors } from '../matching/comparison.js';
import {
  buildCorpusStatistics,
  IdfCosineScorer,
  requiresCorpus,
} from '../matching/corpus-stats.js';
import { connectedComponents } from '../clustering/algorithms.js';

/** Pipeline configuration. */
export interface PipelineConfig {
  /** Blocking strategy configuration. */
  readonly blocking: BlockingConfig;
  /** Comparison specs for matching. */
  readonly comparisons: readonly ComparisonSpec[];
  /** Match threshold for clustering. */
  readonly matchThreshold: number;
  /** Fields to use for term frequency adjustment. */
  readonly tfFields?: readonly string[];
  /** Whether to run auto-configure (simplified in I5). */
  readonly autoConfigure?: boolean;
  /**
   * I43: LLM re-ranking configuration.
   * When set, ambiguous boundary pairs are sent to an LLM for
   * semantic judgment, improving precision on hard cases.
   */
  readonly llmRerank?: LLMRerankConfig;
}

/** I43: Configuration for LLM-based pair re-ranking. */
export interface LLMRerankConfig {
  /** API key for the LLM provider. MUST be injected, never hardcoded. */
  readonly apiKey: string;
  /** LLM provider (default: deepseek). */
  readonly provider?: 'deepseek' | 'openai' | 'custom';
  /** Model name (provider-dependent default). */
  readonly model?: string;
  /** API base URL. */
  readonly apiBaseUrl?: string;
  /** Top-K boundary pairs to send to LLM (default: 20). */
  readonly topK?: number;
  /** Minimum string-similarity score to qualify for LLM review (default: 0.3). */
  readonly minCandidateScore?: number;
  /** Score band [lo, hi] — pairs with scores in this range are boundary. */
  readonly candidateLo?: number;
  readonly candidateHi?: number;
  /** Use ComEM-style selecting instead of binary matching (default: true). */
  readonly useSelecting?: boolean;
}

/** Pipeline execution options. */
export interface PipelineOptions {
  /** Maximum EM iterations. */
  readonly maxEmIterations?: number;
  /** EM convergence epsilon. */
  readonly emEpsilon?: number;
  /**
   * If true, preprocess records in-place without cloning.
   * Faster and uses less memory, but mutates the input array.
   * Default: true (in-place). Set false to preserve input.
   */
  readonly mutateInput?: boolean;
  /**
   * Maximum number of candidate pairs to process in the pipeline.
   * When set, candidates beyond this limit are deterministically
   * sampled. Critical for large datasets where blocking produces
   * O(N²) pairs.
   * Default: undefined (no cap).
   */
  readonly maxPairs?: number;
  /**
   * Maximum number of pairs to use for EM parameter estimation.
   * Deterministic hash-based sampling for reproducibility.
   * Default: undefined (no cap — uses all pairs).
   */
  readonly maxEmPairs?: number;
  /** Structured logger for pipeline stage instrumentation. Default: NoopLogger. */
  readonly logger?: ILogger;
  /**
   * Optional SQL backend for EM parameter estimation.
   * When provided, comparison vectors are stored in SQL temp tables
   * and EM iterations use the database engine for data access,
   * reducing JS memory pressure on large datasets (100K+ pairs).
   * Falls back to in-memory EM if not provided.
   */
  readonly sqlBackend?: ISqlBackend;
}

/**
 * Run the full entity resolver pipeline on a set of records.
 *
 * Pipeline stages:
 * 1. Preprocessing — Unicode repair, normalization
 * 2. Blocking — Generate candidate pairs
 * 3. Matching — Generate comparison vectors + FS match weights
 * 4. Clustering — Group pairs into entity clusters
 * 5. Evaluation — Compute 12 metrics (if ground truth provided)
 */
export async function runPipeline(
  records: RawRecord[],
  config: PipelineConfig,
  options?: PipelineOptions,
  _groundTruth?: Map<string, number[]>,
): Promise<PipelineResult> {
  const logger = options?.logger ?? NoopLogger;

  // Full SQL pushdown path (DuckDB/PostgreSQL/Spark)
  if (options?.sqlBackend) {
    const { runSqlPipeline } = await import('./sql-pipeline.js');
    const sqlResult = await runSqlPipeline(records, config, options.sqlBackend);
    // Convert SQL pairs to ScoredPair format for connected components
    const scoredPairs: ScoredPair[] = sqlResult.pairs.map((p) => ({
      leftId: p.leftId,
      rightId: p.rightId,
      score: p.score,
      probability: p.score,
      weight: p.weight,
    }));

    // Union-Find connected components — guarantees transitive closure:
    // (1,2) + (2,3) → single cluster {1,2,3}, not two clusters {1→[2]}+{2→[3]}
    const clustering = connectedComponents(scoredPairs, records.length, config.matchThreshold);

    const matchedCount =
      clustering.metadata.numClusters > 0 ? records.length - clustering.singletons.length : 0;

    return {
      clusters: clustering.clusters,
      scoredPairs,
      singletons: clustering.singletons,
      diagnostics: {
        muParameters: new Map(),
        matchWeightDistribution: [],
        unlinkableCount: 0,
      },
      statistics: {
        totalRecords: records.length,
        matchedRecords: matchedCount,
        // The pushdown path runs before the empty-batch validation below, so
        // this is the one place that can divide by zero.
        matchRate: records.length > 0 ? matchedCount / records.length : 0,
        totalClusters: clustering.metadata.numClusters,
        averageClusterSize: clustering.metadata.averageClusterSize,
        maxClusterSize: clustering.metadata.maxClusterSize,
        executionTimeMs: performance.now(),
      },
    };
  }

  const startTime = Date.now();

  logger.info('Pipeline started', {
    operation: 'runPipeline',
    recordCount: records.length,
  });

  // ── Input validation ──
  if (!Array.isArray(records) || records.length === 0) {
    throw new ValidationError('records must be a non-empty array', {
      operation: 'runPipeline',
      details: { received: typeof records },
    });
  }
  if (!config.comparisons || config.comparisons.length === 0) {
    throw new ValidationError('config.comparisons must be a non-empty array', {
      operation: 'runPipeline',
      details: { received: config.comparisons },
    });
  }
  if (
    typeof config.matchThreshold !== 'number' ||
    config.matchThreshold < 0 ||
    config.matchThreshold > 1
  ) {
    throw new ValidationError(
      `config.matchThreshold must be a number in [0, 1], got ${String(config.matchThreshold)}`,
      {
        operation: 'runPipeline',
      },
    );
  }

  // Stage 1: Preprocessing (in-place by default to avoid structuredClone overhead)
  const mutateInput = options?.mutateInput ?? true;
  const cleaned: RawRecord[] = mutateInput ? records : structuredClone(records);
  preprocessRecords(cleaned);

  logger.debug('Preprocessing complete', {
    operation: 'runPipeline',
    stage: 'preprocessing',
    mutateInput,
    elapsedMs: Date.now() - startTime,
  });

  // Stage 2: Blocking
  const blockingResult = standardBlocking(cleaned, config.blocking);
  let candidates: readonly CandidatePair[] = blockingResult.pairs;

  // Cap candidate pairs for performance on large datasets.
  const maxPairs = options?.maxPairs;
  if (maxPairs && maxPairs > 0 && candidates.length > maxPairs) {
    const sampled: CandidatePair[] = [];
    const ratio = maxPairs / candidates.length;
    for (let i = 0; i < candidates.length; i++) {
      const h = ((i * 2654435761) >>> 0) / 0xffffffff;
      if (h < ratio) sampled.push(candidates[i]!);
    }
    if (sampled.length < 10 && candidates.length >= 10) {
      for (let i = 0; i < Math.min(10, candidates.length); i++) {
        sampled.push(candidates[i]!);
      }
    }
    candidates = sampled;
  }

  logger.debug('Blocking complete', {
    operation: 'runPipeline',
    stage: 'blocking',
    candidateCount: candidates.length,
    reductionRatio: blockingResult.reductionRatio,
    elapsedMs: Date.now() - startTime,
  });

  // Stage 3: Matching — generate comparison vectors
  //
  // A corpus-fitted comparison needs the corpus before it can score a pair, and
  // the corpus is exactly the records this run was handed. Building it here
  // keeps the statistics batch-scoped and the run deterministic.
  const pairVectors = generateComparisonVectorsForPairs(
    cleaned,
    candidates,
    config.comparisons,
    buildCorpusScorer(cleaned, config.comparisons),
  );

  // Parallel block scoring: enriches scores without replacing EM vectors

  // Stage 3b: Estimate FS parameters via EM. A run with a SQL backend never
  // reaches this point — the pushdown path at the top of this function returns
  // its own result — so the estimator here is always the in-memory one.
  const emOpts: EMOptions = {
    maxIterations: options?.maxEmIterations ?? 30,
    epsilon: options?.emEpsilon ?? 1e-6,
    ...(options?.maxEmPairs ? { maxPairs: options.maxEmPairs } : {}),
  };
  const emResult: EMResult = estimateParameters(pairVectors, emOpts);
  const params = emResult.parameters;

  logger.debug('EM parameter estimation complete', {
    operation: 'runPipeline',
    stage: 'em',
    iterations: emResult.iterations,
    converged: emResult.converged,
    logLikelihood: emResult.logLikelihood,
    elapsedMs: Date.now() - startTime,
  });

  // Stage 3c: Compute match weights + TF adjustment
  let tfLookup: TFAdjustmentLookup | undefined;
  if (config.tfFields && config.tfFields.length > 0) {
    const freqs = buildTermFrequencies(cleaned, config.tfFields);
    tfLookup = new TFAdjustmentLookup(freqs);
  }

  const scoredPairs = computeScoredPairs(
    cleaned,
    candidates,
    config.comparisons,
    params,
    tfLookup,
    pairVectors,
  );

  // I43: LLM re-ranking of boundary pairs
  if (config.llmRerank?.apiKey) {
    const llmScored = await rerankWithLLM(
      scoredPairs,
      cleaned.map((r) => r as Record<string, unknown>),
      config.llmRerank,
      logger,
    );
    // Merge LLM scores back into scoredPairs
    for (const pair of scoredPairs) {
      const llmResult = llmScored.get(`${pair.leftId}:${pair.rightId}`);
      if (llmResult !== undefined) {
        (pair as { probability: number; score: number }).probability = llmResult;
        (pair as { probability: number; score: number }).score = llmResult;
      }
    }
  }

  // Stage 4: Clustering
  const clustering = connectedComponents(scoredPairs, records.length, config.matchThreshold);

  logger.info('Pipeline complete', {
    operation: 'runPipeline',
    totalRecords: records.length,
    clusterCount: clustering.metadata.numClusters,
    candidateCount: candidates.length,
    matchCount:
      clustering.metadata.numClusters > 0 ? records.length - clustering.singletons.length : 0,
    totalElapsedMs: Date.now() - startTime,
  });

  // Build final result
  const statistics = buildStatistics(records.length, clustering, emResult, startTime);
  const diagnostics = buildDiagnostics(params, pairVectors);

  const result: PipelineResult = {
    clusters: clustering.clusters,
    scoredPairs,
    singletons: clustering.singletons,
    statistics,
    diagnostics,
  };

  return result;
}

/**
 * Run the pipeline from a streaming data source.
 *
 * Materializes all records into memory first (for blocking/clustering which
 * require full dataset access), but prepares the architecture for future
 * true-streaming stages.
 *
 * Prefer this over runPipeline() when consuming from an IDataSource —
 * it handles the async iteration and provides better memory diagnostics.
 */
export async function runPipelineFromSource(
  source: { read(): AsyncIterable<RawRecord> },
  config: PipelineConfig,
  options?: PipelineOptions,
): Promise<PipelineResult> {
  const records: RawRecord[] = [];
  for await (const record of source.read()) {
    records.push(record);
  }
  return runPipeline(records, config, options);
}

// ══════════════════════════════════════════════════════════════
// Internal helpers
// ══════════════════════════════════════════════════════════════

/**
 * Build the corpus-fitted scorer a configuration needs, or `undefined` when it
 * names none.
 *
 * Only fields named by a corpus-fitted comparison are profiled: a corpus with a
 * thousand free-text columns should not pay to index the ones nothing compares.
 */
export function buildCorpusScorer(
  records: readonly RawRecord[],
  comparisons: readonly ComparisonSpec[],
): IdfCosineScorer | undefined {
  const fields = [
    ...new Set(comparisons.filter((c) => requiresCorpus(c.scorerName)).map((c) => c.field)),
  ];
  if (fields.length === 0) return undefined;
  return new IdfCosineScorer(buildCorpusStatistics(records, fields));
}

function generateComparisonVectorsForPairs(
  records: RawRecord[],
  candidates: readonly CandidatePair[],
  comparisons: readonly ComparisonSpec[],
  corpus: IdfCosineScorer | undefined,
): ComparisonVector[][] {
  const fieldMeta = new Map<string, FieldMetadata>();
  for (const c of comparisons) {
    fieldMeta.set(c.field, {
      name: c.field,
      semanticType: 'string',
      cardinality: records.length,
      isNumeric: false,
    });
  }
  return candidates.map((pair) => {
    const a = records[pair.leftId]!;
    const b = records[pair.rightId]!;
    return generateComparisonVectors(a, b, comparisons, fieldMeta, corpus);
  });
}

function computeScoredPairs(
  records: RawRecord[],
  candidates: readonly CandidatePair[],
  comparisons: readonly ComparisonSpec[],
  params: FSParameters,
  tfLookup: TFAdjustmentLookup | undefined,
  pairVectors: readonly ComparisonVector[][],
): ScoredPair[] {
  const pairs: ScoredPair[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const pair = candidates[i]!;
    const a = records[pair.leftId]!;
    const b = records[pair.rightId]!;
    const mw = computeAggregateMatchWeight(pairVectors[i]!, params);
    const vector = pairVectors[i]!;

    // Term-frequency correction, in weight space.
    //
    // It used to multiply the probability by a factor below one, once per
    // enabled field: four fields at 0.4 turned a 0.99 match into 0.025, so any
    // user who set a fixed threshold saw a confident match disappear. The
    // correction is evidence, and evidence adds in log-odds, so it is added to
    // the weight here and squashed once at the end. It is also skipped for
    // fields that did not agree, because a pair that disagrees on a common
    // value has not earned anything from that value being common.
    let weight = mw.totalWeight;
    if (tfLookup !== undefined) {
      for (const c of comparisons) {
        const v = vector.find((entry) => entry.field === c.field);
        if (v === undefined || v.level === 'not_match') continue;
        weight += computeTermFrequencyCorrection(
          tfLookup.getFrequency(c.field, a[c.field]),
          tfLookup.getFrequency(c.field, b[c.field]),
          tfLookup.meanFrequency(c.field),
        );
      }
    }

    const probability = weightToProbability(weight);
    pairs.push({
      leftId: pair.leftId,
      rightId: pair.rightId,
      score: probability,
      probability,
      weight,
    });
  }

  return pairs;
}

function buildStatistics(
  n: number,
  clustering: ClusteringResult,
  _emResult: { iterations: number; converged: boolean },
  startTime: number,
): PipelineStatistics {
  let matched = 0;
  for (const [, c] of clustering.clusters) matched += c.memberIds.length;
  return {
    totalRecords: n,
    totalClusters: clustering.metadata.numClusters,
    matchedRecords: matched,
    matchRate: matched / n,
    averageClusterSize: clustering.metadata.averageClusterSize,
    maxClusterSize: clustering.metadata.maxClusterSize,
    executionTimeMs: Date.now() - startTime,
  };
}

function buildDiagnostics(
  params: FSParameters,
  _pairVectors: ComparisonVector[][],
): DiagnosticData {
  // Build muParameters map keyed by field name
  const muParams = new Map<
    string,
    { mProbabilities: Map<string, number>; uProbabilities: Map<string, number> }
  >();
  for (const key of params.mProbabilities.keys()) {
    const [field] = key.split(':');
    if (!muParams.has(field!)) {
      muParams.set(field!, { mProbabilities: new Map(), uProbabilities: new Map() });
    }
    muParams.get(field!)!.mProbabilities.set(key, params.mProbabilities.get(key)!);
    muParams.get(field!)!.uProbabilities.set(key, params.uProbabilities.get(key)!);
  }

  // Build match weight histogram with adaptive bin range
  const weightBins: { minWeight: number; maxWeight: number; count: number }[] = [];
  const totalPairs = _pairVectors.length;
  if (totalPairs > 0) {
    // Compute actual min/max weights for adaptive bins
    let minW = Infinity;
    let maxW = -Infinity;
    const weights: number[] = [];
    for (const pair of _pairVectors) {
      let weight = 0;
      for (const v of pair) {
        const key = `${v.field}:${v.level}`;
        const m = params.mProbabilities.get(key);
        const u = params.uProbabilities.get(key);
        if (m && u && u > 0) weight += Math.log2(m / u);
      }
      weights.push(weight);
      if (weight < minW) minW = weight;
      if (weight > maxW) maxW = weight;
    }

    // Pad range by 10% on each side
    const pad = Math.max((maxW - minW) * 0.1, 1);
    const effectiveMin = Math.floor(minW - pad);
    const effectiveMax = Math.ceil(maxW + pad);
    const binWidth = Math.max((effectiveMax - effectiveMin) / 20, 0.5);

    for (let bin = 0; bin < 20; bin++) {
      weightBins.push({
        minWeight: Math.round((effectiveMin + bin * binWidth) * 10) / 10,
        maxWeight: Math.round((effectiveMin + (bin + 1) * binWidth) * 10) / 10,
        count: 0,
      });
    }
    for (const w of weights) {
      const binIdx = Math.min(Math.max(Math.floor((w - effectiveMin) / binWidth), 0), 19);
      if (weightBins[binIdx]) weightBins[binIdx].count++;
    }
  }

  // Convert mutable Maps to ReadonlyMaps for the immutable DiagnosticData return type
  const frozenMuParams = new Map<string, FieldMuParams>();
  for (const [field, params] of muParams) {
    frozenMuParams.set(field, {
      mProbabilities: new Map(params.mProbabilities),
      uProbabilities: new Map(params.uProbabilities),
    });
  }

  return {
    muParameters: frozenMuParams,
    matchWeightDistribution: weightBins,
    unlinkableCount: 0,
  };
}

// ═══════════════════════════════════════════════════════════════
// I43: LLM re-ranking boundary pairs
// ═══════════════════════════════════════════════════════════════

async function rerankWithLLM(
  scoredPairs: ScoredPair[],
  records: Record<string, unknown>[],
  config: LLMRerankConfig,
  logger?: ILogger,
): Promise<Map<string, number>> {
  const result = new Map<string, number>();

  try {
    const llm = await import('../llm/scorer.js');
    const { scoreWithLLM } = llm;

    const lo = config.candidateLo ?? 0.3;
    const hi = config.candidateHi ?? 0.7;
    const topK = config.topK ?? 20;
    const minScore = config.minCandidateScore ?? 0.3;

    const boundary = scoredPairs
      // Every scored pair leaves `computeScoredPairs` with a probability.
      .map((p) => ({ pair: p, score: p.probability! }))
      .filter((s) => s.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    if (boundary.length === 0) return result;

    logger?.info('LLM rerank: selected boundary pairs', {
      operation: 'rerankWithLLM',
      totalPairs: scoredPairs.length,
      boundaryPairs: boundary.length,
    });

    const llmConfig: LLMScorerConfig = {
      apiKey: config.apiKey,
      candidateLo: lo,
      candidateHi: hi,
      ...(config.provider ? { provider: config.provider } : {}),
      ...(config.model ? { model: config.model } : {}),
      ...(config.apiBaseUrl ? { apiBaseUrl: config.apiBaseUrl } : {}),
    };

    const llmResults = await scoreWithLLM(
      boundary.map((b) => b.pair),
      records,
      llmConfig,
      logger,
    );

    for (const r of llmResults) {
      result.set(`${r.leftId}:${r.rightId}`, r.llmScore);
    }
  } catch (err: unknown) {
    logger?.warn('LLM rerank failed, returning original scores', {
      operation: 'rerankWithLLM',
      cause: err instanceof Error ? err.message : String(err),
    });
  }

  return result;
}
