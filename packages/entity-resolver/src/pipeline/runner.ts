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
import { runBoundaryGate } from './boundary-gate.js';
import type { BoundaryGateConfig, BoundaryGateReport } from './boundary-gate.js';
import type { ISqlBackend } from '../interfaces/ISqlBackend.js';
import { NoopLogger } from '../interfaces/ILogger.js';
import { ConvergenceError, ValidationError } from '../errors/hierarchy.js';
import { preprocessRecords } from '../preprocessing/cleaner.js';
import { standardBlocking } from '../blocking/standard.js';
import type { EMOptions, EMResult } from '../fellegi-sunter/em.js';
import {
  levelRowsFromVectors,
  trainFromLevels,
  uniformParameters,
} from '../fellegi-sunter/level-training.js';
import { chanceLevelRows } from './chance-sample.js';
import { computeAggregateMatchWeight } from '../fellegi-sunter/match-weight.js';
import {
  continuousTiltWeight,
  fitContinuousTilt,
  resolveContinuousAggregation,
  sampleRecordIndices,
} from '../fellegi-sunter/continuous-tilt.js';
import type {
  ContinuousAggregationOptions,
  ContinuousTiltModel,
} from '../fellegi-sunter/continuous-tilt.js';
import {
  buildTermFrequencies,
  computeTermFrequencyCorrection,
  TFAdjustmentLookup,
} from '../fellegi-sunter/tf-adjust.js';
import type { ConditionalDependenceOption } from '../fellegi-sunter/conditional-dependence.js';
import { weightToProbability } from '../fellegi-sunter/match-weight.js';
import { comparisonKey, generateComparisonVectors } from '../matching/comparison.js';
import {
  buildCorpusStatistics,
  IdfCosineScorer,
  requiresCorpus,
} from '../matching/corpus-stats.js';
import { prepareEmbeddingScorer } from '../matching/embedding-cosine.js';
import { prepareBlockingRerank } from '../blocking/rerank.js';
import type { EmbeddingCosineScorer, EmbeddingRunOptions } from '../matching/embedding-cosine.js';
import { clusterScoredPairs } from '../clustering/algorithms.js';
import type { MergePolicy } from '../clustering/algorithms.js';

/** Pipeline configuration. */
export interface PipelineConfig {
  /** Blocking strategy configuration. */
  readonly blocking: BlockingConfig;
  /** Comparison specs for matching. */
  readonly comparisons: readonly ComparisonSpec[];
  /** Match threshold for clustering. */
  readonly matchThreshold: number;
  /**
   * How accepted pairs become clusters (default `connected`).
   *
   * `unique` is greedy one-to-one matching: each record joins at most one
   * cluster and no pair chains. On the WDC Products multi-class grid — where
   * every entity has exactly two offers — it beats connected components by
   * +0.0407 B-cubed mean (9/9). It is opt-in because a dataset whose entities
   * have three or more records needs transitive closure.
   */
  readonly mergePolicy?: MergePolicy;
  /** Fields to use for term frequency adjustment. */
  readonly tfFields?: readonly string[];
  /** Whether to run auto-configure (simplified in I5). */
  readonly autoConfigure?: boolean;
  /**
   * The boundary gate: an optional model read of the pairs nearest the decision
   * threshold. Gating only — rejected pairs are dropped, survivors keep their
   * calibrated score. See `boundary-gate.ts` for what measurement kept and what
   * it retired.
   */
  readonly boundaryGate?: BoundaryGateConfig;
  /**
   * Continuous-score aggregation: an exponential tilt of the chance score
   * distribution, linear in each comparison's raw similarity score. Absent,
   * the discrete Fellegi-Sunter level weights are used. See
   * `fellegi-sunter/continuous-tilt.ts` for the model and BENCHMARKS.md for the
   * measured cells.
   */
  readonly continuousAggregation?: ContinuousAggregationOptions;
  /**
   * Pairwise conditional-dependence extension of the Fellegi-Sunter weights:
   * fit log-linear interaction contrasts between coupled comparisons after EM
   * (see `fellegi-sunter/conditional-dependence.ts`). Absent or false, the
   * model keeps the conditional-independence weights.
   */
  readonly conditionalDependence?: ConditionalDependenceOption;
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
  /**
   * Provider and budget for any `embedding_cosine` comparison. Absent, a
   * configuration that names the scorer fails loudly; a configuration that
   * does not name it never touches the provider.
   */
  readonly embedding?: EmbeddingRunOptions;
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
  const requestedPolicy = config.mergePolicy as string | undefined;
  if (
    requestedPolicy !== undefined &&
    requestedPolicy !== 'connected' &&
    requestedPolicy !== 'unique'
  ) {
    throw new ValidationError(
      `config.mergePolicy must be "connected" or "unique", got ${requestedPolicy}`,
      { operation: 'runPipeline' },
    );
  }
  const mergePolicy: MergePolicy = requestedPolicy ?? 'connected';

  // Full SQL pushdown path (DuckDB/PostgreSQL/Spark)
  if (options?.sqlBackend) {
    const { runSqlPipeline } = await import('./sql-pipeline.js');
    const sqlResult = await runSqlPipeline(records, config, options.sqlBackend, options.embedding);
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
    const clustering = clusterScoredPairs(
      scoredPairs,
      records.length,
      config.matchThreshold,
      mergePolicy,
    );

    const matchedCount =
      clustering.metadata.numClusters > 0 ? records.length - clustering.singletons.length : 0;

    return {
      clusters: clustering.clusters,
      scoredPairs,
      // The pushdown path runs the gate inside `runSqlPipeline`; its report
      // describes what the gate read, rejected and spent. Dropping it made a
      // budgeted gate on this path unauditable.
      ...(sqlResult.boundaryGate === undefined ? {} : { boundaryGate: sqlResult.boundaryGate }),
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
  //
  // A ranked `topk` pass may declare a second-stage embedding rerank; its
  // vectors are prepared only when such a pass exists, so a run without one
  // never touches the provider.
  const preparedRerank = await prepareBlockingRerank(
    cleaned,
    config.blocking.passes ?? [],
    options?.embedding,
  );
  const blockingResult = standardBlocking(cleaned, config.blocking, { rerank: preparedRerank });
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
  // keeps the statistics batch-scoped and the run deterministic. Embeddings are
  // prepared only after blocking, so a run with no candidates spends nothing.
  const preparedEmbedding = await prepareEmbeddingScorer(
    cleaned,
    config.comparisons,
    options?.embedding,
  );
  const corpusScorer = buildCorpusScorer(cleaned, config.comparisons);
  const pairVectors = generateComparisonVectorsForPairs(
    cleaned,
    candidates,
    config.comparisons,
    corpusScorer,
    preparedEmbedding?.scorer,
  );

  // Parallel block scoring: enriches scores without replacing EM vectors

  // Stage 3b: Aggregate evidence. The default is the discrete Fellegi-Sunter
  // level estimator; continuous aggregation fits the exponential tilt on the
  // raw scores of the candidates and a deterministic random-pair sample.
  let evidenceModel: EvidenceModel;
  if (config.continuousAggregation !== undefined) {
    const resolved = resolveContinuousAggregation(config.continuousAggregation);
    const tilt = fitContinuousTiltFromRecords(
      cleaned,
      config.comparisons,
      corpusScorer,
      preparedEmbedding?.scorer,
      pairVectors,
      resolved.samplePerSide,
      resolved,
    );
    evidenceModel = { kind: 'tilt', model: tilt };
    logger.debug('Continuous tilt fitted', {
      operation: 'runPipeline',
      stage: 'tilt',
      iterations: tilt.iterations,
      converged: tilt.converged,
      elapsedMs: Date.now() - startTime,
    });
  } else {
    if (pairVectors.length === 0) {
      throw new ConvergenceError('Cannot estimate parameters from empty pair set', {
        details: { pairCount: 0 },
      });
    }
    const emOpts: EMOptions = {
      ...(options?.maxEmIterations === undefined ? {} : { maxIterations: options.maxEmIterations }),
      ...(options?.emEpsilon === undefined ? {} : { epsilon: options.emEpsilon }),
      ...(options?.maxEmPairs ? { maxPairs: options.maxEmPairs } : {}),
      ...(config.conditionalDependence === undefined
        ? {}
        : { conditionalDependence: config.conditionalDependence }),
    };
    // Same estimator as the SQL pushdown path: u from chance pairs, m from
    // the blocked candidates, so both paths report one set of weights.
    const chanceRows = chanceLevelRows(
      cleaned,
      cleaned,
      config.comparisons,
      corpusScorer,
      preparedEmbedding?.scorer,
      0,
      true,
    );
    const trained = trainFromLevels(
      levelRowsFromVectors(pairVectors, config.comparisons),
      config.comparisons,
      {
        ...emOpts,
        ...(chanceRows.length >= 2 ? { randomRows: chanceRows } : {}),
      },
    );
    const parameters = trained?.parameters ?? uniformParameters(config.comparisons);
    const emResult: EMResult = {
      parameters,
      iterations: trained?.iterations ?? 0,
      converged: trained?.converged ?? false,
      logLikelihood: trained?.logLikelihood ?? 0,
      logLikelihoodHistory: trained?.logLikelihoodHistory ?? [],
      posteriors: trained?.posteriors ?? [],
    };
    evidenceModel = { kind: 'levels', emResult };
    logger.debug('EM parameter estimation complete', {
      operation: 'runPipeline',
      stage: 'em',
      iterations: emResult.iterations,
      converged: emResult.converged,
      logLikelihood: emResult.logLikelihood,
      elapsedMs: Date.now() - startTime,
    });
  }

  // Stage 3c: Compute match weights + TF adjustment
  let tfLookup: TFAdjustmentLookup | undefined;
  if (config.tfFields && config.tfFields.length > 0) {
    const freqs = buildTermFrequencies(cleaned, config.tfFields);
    tfLookup = new TFAdjustmentLookup(freqs);
  }

  let scoredPairs = computeScoredPairs(
    cleaned,
    candidates,
    config.comparisons,
    evidenceModel,
    tfLookup,
    pairVectors,
  );

  // Stage 3d: the boundary gate, when configured. Fail-open — the report says
  // what it read and what it decided, so precision bought here is auditable.
  let gateReport: BoundaryGateReport | undefined;
  if (config.boundaryGate !== undefined) {
    const gated = await runBoundaryGate(
      scoredPairs,
      { left: cleaned.map((r) => r as Record<string, unknown>) },
      config.boundaryGate,
      config.matchThreshold,
      logger,
    );
    scoredPairs = [...gated.pairs];
    gateReport = gated.report;
  }

  // Stage 4: Clustering
  const clustering = clusterScoredPairs(
    scoredPairs,
    records.length,
    config.matchThreshold,
    mergePolicy,
  );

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
  const statistics = buildStatistics(
    records.length,
    clustering,
    evidenceModel.kind === 'tilt' ? evidenceModel.model : evidenceModel.emResult,
    startTime,
  );
  const diagnostics =
    evidenceModel.kind === 'tilt'
      ? {
          muParameters: new Map<string, FieldMuParams>(),
          matchWeightDistribution: [],
          unlinkableCount: 0,
        }
      : buildDiagnostics(evidenceModel.emResult.parameters, pairVectors);

  const result: PipelineResult = {
    clusters: clustering.clusters,
    scoredPairs,
    ...(gateReport === undefined ? {} : { boundaryGate: gateReport }),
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
  embedding: EmbeddingCosineScorer | undefined,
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
    return generateComparisonVectors(a, b, comparisons, fieldMeta, corpus, embedding);
  });
}

/** Which evidence model `runPipeline` fitted: discrete levels or a continuous tilt. */
type EvidenceModel =
  | { readonly kind: 'levels'; readonly emResult: EMResult }
  | { readonly kind: 'tilt'; readonly model: ContinuousTiltModel };

/**
 * Fit the continuous tilt model for one in-memory run.
 *
 * The chance expectation comes from a deterministic cross product of sampled
 * records; the candidate population is every blocked pair's raw scores. A
 * single-record corpus has no second record to pair, so the sample is empty
 * and the fit fails loudly instead of inventing a distribution.
 */
function fitContinuousTiltFromRecords(
  records: RawRecord[],
  comparisons: readonly ComparisonSpec[],
  corpus: IdfCosineScorer | undefined,
  embedding: EmbeddingCosineScorer | undefined,
  pairVectors: readonly ComparisonVector[][],
  samplePerSide: number,
  options: {
    readonly prior: number;
    readonly ridge: number;
    readonly iterations: number;
    readonly samplePerSide: number;
  },
): ContinuousTiltModel {
  const indices = sampleRecordIndices(records.length, samplePerSide);
  const chancePairs: CandidatePair[] = [];
  for (const leftId of indices) {
    for (const rightId of indices) {
      if (leftId !== rightId) chancePairs.push({ leftId, rightId });
    }
  }
  const chanceVectors = generateComparisonVectorsForPairs(
    records,
    chancePairs,
    comparisons,
    corpus,
    embedding,
  );
  return fitContinuousTilt(
    comparisons.map((comparison) => comparisonKey(comparison)),
    pairVectors.map((vectors) => vectors.map((entry) => entry.score)),
    chanceVectors.map((vectors) => vectors.map((entry) => entry.score)),
    options,
  );
}

function computeScoredPairs(
  records: RawRecord[],
  candidates: readonly CandidatePair[],
  comparisons: readonly ComparisonSpec[],
  evidenceModel: EvidenceModel,
  tfLookup: TFAdjustmentLookup | undefined,
  pairVectors: readonly ComparisonVector[][],
): ScoredPair[] {
  const pairs: ScoredPair[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const pair = candidates[i]!;
    const a = records[pair.leftId]!;
    const b = records[pair.rightId]!;
    const vector = pairVectors[i]!;
    // Aggregation: either the fitted continuous tilt or the discrete level
    // weights. Both return log2 bits, so the TF correction below is additive
    // on either path and the probability is squashed once at the end. The
    // model is a discriminated union, so exactly one branch exists per run.
    const baseWeight =
      evidenceModel.kind === 'tilt'
        ? continuousTiltWeight(
            vector.map((entry) => entry.score),
            evidenceModel.model,
          )
        : computeAggregateMatchWeight(vector, evidenceModel.emResult.parameters).totalWeight;

    // Term-frequency correction, in weight space.
    //
    // It used to multiply the probability by a factor below one, once per
    // enabled field: four fields at 0.4 turned a 0.99 match into 0.025, so any
    // user who set a fixed threshold saw a confident match disappear. The
    // correction is evidence, and evidence adds in log-odds, so it is added to
    // the weight here and squashed once at the end. It is also skipped for
    // fields that did not agree, because a pair that disagrees on a common
    // value has not earned anything from that value being common.
    let weight = baseWeight;
    if (tfLookup !== undefined) {
      for (const c of comparisons) {
        const v = vector.find((entry) => entry.field === comparisonKey(c));
        if (v === undefined || v.level === 'not_match' || v.level === 'missing') continue;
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
