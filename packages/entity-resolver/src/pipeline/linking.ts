// Gazetteer matching — match a set of query records against an indexed record base.
// Record Linking — link records across two different datasets.
//
// Both are stateless pure functions built on the existing pipeline primitives.

import type { RawRecord, ScoredPair, PipelineResult } from '../types/core.js';
import type { ComparisonSpec } from '../matching/comparison.js';
import type { BlockingConfig, CandidatePair } from '../blocking/types.js';
import { preprocessRecords } from '../preprocessing/cleaner.js';
import { generateComparisonVectors } from '../matching/comparison.js';
import { buildCorpusScorer } from './runner.js';
import { computeAggregateMatchWeight } from '../fellegi-sunter/match-weight.js';
import {
  levelRowsFromVectors,
  trainFromLevels,
  uniformParameters,
} from '../fellegi-sunter/level-training.js';
import { chanceLevelRows } from './chance-sample.js';
import { standardBlocking, buildBlockingKeys } from '../blocking/standard.js';
import { topKLinkagePairs } from '../blocking/topk.js';
import { prepareBlockingRerank, resolveTopKRerank } from '../blocking/rerank.js';
import { DEFAULT_TOP_K } from '../blocking/types.js';
import type { EmbeddingRunOptions } from '../matching/embedding-cosine.js';
import { connectedComponents } from '../clustering/algorithms.js';
import type { ConditionalDependenceOption } from '../fellegi-sunter/conditional-dependence.js';
import { pairKey } from '../matching/sql-comparison.js';
import { runBoundaryGate } from './boundary-gate.js';
import type { BoundaryGateConfig, BoundaryGateReport } from './boundary-gate.js';

// ─── Gazetteer Matching ──────────────────────────────────────────

/** Configuration for Gazetteer matching. */
export interface GazetteerConfig {
  /** Comparison specs for matching fields. */
  readonly comparisons: readonly ComparisonSpec[];
  /** Match threshold for accepting a pair as a match. */
  readonly matchThreshold: number;
  /** Blocking pass fields (auto-generated if not provided). */
  readonly blockOnFields?: readonly string[];
  /** Pairwise conditional-dependence extension (see `runPipeline`). */
  readonly conditionalDependence?: ConditionalDependenceOption;
  /**
   * The bounded LLM gate on the scored cross pairs (see `boundary-gate.ts`).
   *
   * Same contract as the dedupe pipeline's gate: a rejected pair is dropped,
   * every survivor keeps its calibrated score, and a failure leaves the
   * unread pairs untouched. Absent, linkage spends zero tokens.
   */
  readonly boundaryGate?: BoundaryGateConfig;
}

/**
 * Run Gazetteer matching: compare each query record against the index records.
 *
 * Unlike deduplication (O(n²) within one set), Gazetteer matching is O(m × n)
 * where m = queryRecords length and n = indexRecords length. Only cross-set
 * pairs are compared — no within-set pairs.
 *
 * Returns a ranked list of scored pairs from query → index, sorted by score descending.
 */
// eslint-disable-next-line @typescript-eslint/require-await -- async signature for API consistency; future versions may add async I/O
export async function gazetteerMatch(
  queryRecords: RawRecord[],
  indexRecords: RawRecord[],
  config: GazetteerConfig,
): Promise<PipelineResult & { queryToIndexMatches: ScoredPair[] }> {
  const startTime = Date.now();

  // Preprocess both sets independently
  const queries = structuredClone(queryRecords);
  preprocessRecords(queries);
  const index = structuredClone(indexRecords);
  preprocessRecords(index);

  const allRecords = [...queries, ...index];
  const queryCount = queries.length;
  const indexCount = index.length;
  const totalRecords = queryCount + indexCount;

  // Generate cross-set candidate pairs
  const crossPairs: CandidatePair[] = [];
  for (let qi = 0; qi < queryCount; qi++) {
    for (let ii = 0; ii < indexCount; ii++) {
      crossPairs.push({ leftId: qi, rightId: queryCount + ii });
    }
  }

  // An empty query or index set has no pairs to score. Returning an empty
  // result keeps this consistent with `linkRecords`; letting the empty pair
  // list reach the EM estimator turned a legitimate batch into a convergence
  // error about parameters the caller never asked for.
  if (crossPairs.length === 0) {
    return emptyGazetteerResult(queryCount, indexCount, startTime);
  }

  // Generate comparison vectors grouped by pair for EM
  const corpus = buildCorpusScorer(allRecords, config.comparisons);
  const pairVectors = crossPairs.map((pair) => {
    const a = allRecords[pair.leftId]!;
    const b = allRecords[pair.rightId]!;
    return generateComparisonVectors(a, b, config.comparisons, new Map(), corpus);
  });

  // Estimate FS parameters the same way the SQL path does: u from a
  // chance sample of cross-set pairs, m from the candidate pairs.
  const chanceRows = chanceLevelRows(
    queries,
    index,
    config.comparisons,
    corpus,
    undefined,
    queryCount,
    false,
  );
  const trained = trainFromLevels(
    levelRowsFromVectors(pairVectors, config.comparisons),
    config.comparisons,
    {
      ...(chanceRows.length >= 2 ? { randomRows: chanceRows } : {}),
      initialMatchRate: Math.min(queryCount, indexCount) / crossPairs.length,
      ...(config.conditionalDependence === undefined
        ? {}
        : { conditionalDependence: config.conditionalDependence }),
    },
  );
  const params = trained?.parameters ?? uniformParameters(config.comparisons);

  // Compute match weights for each cross-set pair
  const scoredPairs: ScoredPair[] = [];
  for (let pi = 0; pi < crossPairs.length; pi++) {
    const pair = crossPairs[pi]!;
    const mw = computeAggregateMatchWeight(pairVectors[pi]!, params);
    scoredPairs.push({
      leftId: pair.leftId,
      rightId: pair.rightId,
      score: mw.probability,
      probability: mw.probability,
      weight: mw.totalWeight,
    });
  }

  // Filter and sort by score
  const matches = scoredPairs
    .filter((p) => p.score >= config.matchThreshold)
    .sort((a, b) => b.score - a.score);

  // Build clusters from matches
  const clustering = connectedComponents(matches, totalRecords, config.matchThreshold);

  return {
    clusters: clustering.clusters,
    scoredPairs: matches,
    singletons: clustering.singletons,
    queryToIndexMatches: matches,
    statistics: {
      totalRecords,
      totalClusters: clustering.metadata.numClusters,
      matchedRecords: matches.length * 2,
      matchRate: matches.length / crossPairs.length,
      averageClusterSize: clustering.metadata.averageClusterSize,
      maxClusterSize: clustering.metadata.maxClusterSize,
      executionTimeMs: Date.now() - startTime,
    },
    diagnostics: {
      muParameters: new Map(),
      matchWeightDistribution: [],
      unlinkableCount: crossPairs.length - matches.length,
    },
  };
}

// ─── Record Linking ──────────────────────────────────────────────

/** Configuration for Record Linking. */
export interface RecordLinkConfig {
  /** Comparison specs for matching fields. */
  readonly comparisons: readonly ComparisonSpec[];
  /** Blocking configuration. */
  readonly blocking?: BlockingConfig;
  /** Match threshold for clustering. */
  readonly matchThreshold: number;
  /** Pairwise conditional-dependence extension (see `runPipeline`). */
  readonly conditionalDependence?: ConditionalDependenceOption;
  /**
   * The bounded LLM gate on the scored cross pairs (see `boundary-gate.ts`).
   *
   * Same contract as the dedupe pipeline's gate: a rejected pair is dropped,
   * every survivor keeps its calibrated score, and a failure leaves the
   * unread pairs untouched. Absent, linkage spends zero tokens.
   */
  readonly boundaryGate?: BoundaryGateConfig;
}

/**
 * Link records across two datasets (Left and Right).
 *
 * Compares records from dataset A against dataset B using blocking
 * and Fellegi-Sunter matching. Returns cross-set matched pairs and clusters.
 *
 * This is the standard "record linkage" workflow for joining two tables
 * without a common key.
 */
export async function linkRecords(
  leftRecords: RawRecord[],
  rightRecords: RawRecord[],
  config: RecordLinkConfig,
  options?: { readonly embedding?: EmbeddingRunOptions },
): Promise<PipelineResult & { crossPairs: ScoredPair[] }> {
  const startTime = Date.now();

  const left = structuredClone(leftRecords);
  preprocessRecords(left);
  const right = structuredClone(rightRecords);
  preprocessRecords(right);

  const allRecords = [...left, ...right];
  const leftCount = left.length;
  const totalRecords = leftCount + right.length;

  // Generate candidate pairs via blocking or all cross-set
  let candidates: CandidatePair[];
  if (config.blocking?.passes && config.blocking.passes.length > 0) {
    const passes = config.blocking.passes;
    const topkPasses = passes.filter((pass) => pass.strategy === 'topk');
    const blockPasses = passes.filter((pass) => pass.strategy !== 'topk');
    const crossPairs = new Map<string, CandidatePair>();
    if (blockPasses.length > 0) {
      const blockingResult = standardBlocking(allRecords, {
        ...config.blocking,
        passes: blockPasses,
      });
      // Keep cross-set pairs only. `standardBlocking` emits each pair once with
      // `leftId < rightId`, and the two sets are contiguous halves of the
      // corpus, so this reduces to "the left member is a left-set record". The
      // exclusive test states that without enumerating an orientation that
      // cannot occur.
      for (const p of blockingResult.pairs) {
        if (p.leftId < leftCount !== p.rightId < leftCount) {
          crossPairs.set(`${p.leftId}:${p.rightId}`, p);
        }
      }
    }
    // A topk pass is cross-pool by definition: each left record picks its best
    // right neighbours. Running it over the concatenated pool would let
    // same-side records consume the budget and then be filtered away.
    const preparedRerank = await prepareBlockingRerank(allRecords, passes, options?.embedding);
    for (const pass of topkPasses) {
      const leftKeys = left.map((record) => buildBlockingKeys(record, pass));
      const rightKeys = right.map((record) => buildBlockingKeys(record, pass));
      const base = resolveTopKRerank(pass, preparedRerank);
      // The vectors are indexed over the concatenated pool: a right record at
      // `rj` sits at `leftCount + rj`.
      const rerank =
        base === undefined
          ? undefined
          : {
              ...base,
              similarity: (li: number, rj: number) => base.similarity(li, leftCount + rj),
            };
      for (const p of topKLinkagePairs(leftKeys, rightKeys, pass.topK ?? DEFAULT_TOP_K, {
        scoring: pass.scoring,
        k1: pass.k1,
        b: pass.b,
        rerank,
      })) {
        const pair = { leftId: p.leftId, rightId: leftCount + p.rightId };
        crossPairs.set(`${pair.leftId}:${pair.rightId}`, pair);
      }
    }
    candidates = [...crossPairs.values()].sort(
      (a, b) => a.leftId - b.leftId || a.rightId - b.rightId,
    );
  } else {
    // All cross-set pairs (O(m × n))
    candidates = [];
    for (let li = 0; li < leftCount; li++) {
      for (let ri = 0; ri < right.length; ri++) {
        candidates.push({ leftId: li, rightId: leftCount + ri });
      }
    }
  }

  if (candidates.length === 0) {
    return emptyLinkResult(leftCount, right.length, startTime);
  }

  // Group vectors by pair for EM
  const corpus = buildCorpusScorer(allRecords, config.comparisons);
  const pairVectors = candidates.map((pair) => {
    const a = allRecords[pair.leftId]!;
    const b = allRecords[pair.rightId]!;
    return generateComparisonVectors(a, b, config.comparisons, new Map(), corpus);
  });

  const chanceRows = chanceLevelRows(
    left,
    right,
    config.comparisons,
    corpus,
    undefined,
    leftCount,
    false,
  );
  const trained = trainFromLevels(
    levelRowsFromVectors(pairVectors, config.comparisons),
    config.comparisons,
    {
      ...(chanceRows.length >= 2 ? { randomRows: chanceRows } : {}),
      initialMatchRate: Math.min(leftCount, right.length) / candidates.length,
      ...(config.conditionalDependence === undefined
        ? {}
        : { conditionalDependence: config.conditionalDependence }),
    },
  );
  const params = trained?.parameters ?? uniformParameters(config.comparisons);

  const scoredPairs: ScoredPair[] = [];
  for (let pi = 0; pi < candidates.length; pi++) {
    const pair = candidates[pi]!;
    const mw = computeAggregateMatchWeight(pairVectors[pi]!, params);
    scoredPairs.push({
      leftId: pair.leftId,
      rightId: pair.rightId,
      score: mw.probability,
      probability: mw.probability,
      weight: mw.totalWeight,
    });
  }

  // The boundary gate reads the cross pairs nearest the cut. `runBoundaryGate`
  // keys right ids pool-locally and rebases them onto the appended pool, while
  // these pairs already carry their concatenated-pool ids, so the shift is
  // undone on the way in and redone on the way out.
  let gatedPairs = scoredPairs;
  let gateReport: BoundaryGateReport | undefined;
  if (config.boundaryGate !== undefined) {
    const local = scoredPairs.map((pair) => ({ ...pair, rightId: pair.rightId - leftCount }));
    const gated = await runBoundaryGate(
      local,
      { left, right },
      config.boundaryGate,
      config.matchThreshold,
    );
    const kept = new Set(gated.pairs.map((pair) => pairKey(pair.leftId, pair.rightId)));
    gatedPairs = scoredPairs.filter((pair) =>
      kept.has(pairKey(pair.leftId, pair.rightId - leftCount)),
    );
    gateReport = gated.report;
  }

  const filtered = gatedPairs.filter((p) => p.score >= config.matchThreshold);
  const clustering = connectedComponents(filtered, totalRecords, config.matchThreshold);

  return {
    clusters: clustering.clusters,
    scoredPairs: filtered,
    singletons: clustering.singletons,
    crossPairs: filtered,
    ...(gateReport === undefined ? {} : { boundaryGate: gateReport }),
    statistics: {
      totalRecords,
      totalClusters: clustering.metadata.numClusters,
      matchedRecords: filtered.length * 2,
      matchRate: filtered.length / candidates.length,
      averageClusterSize: clustering.metadata.averageClusterSize,
      maxClusterSize: clustering.metadata.maxClusterSize,
      executionTimeMs: Date.now() - startTime,
    },
    diagnostics: {
      muParameters: new Map(),
      matchWeightDistribution: [],
      unlinkableCount: candidates.length - filtered.length,
    },
  };
}

function emptyGazetteerResult(queryCount: number, indexCount: number, startTime: number) {
  return {
    clusters: new Map(),
    scoredPairs: [] as ScoredPair[],
    singletons: Array.from({ length: queryCount + indexCount }, (_, i) => i),
    queryToIndexMatches: [] as ScoredPair[],
    statistics: {
      totalRecords: queryCount + indexCount,
      totalClusters: 0,
      matchedRecords: 0,
      matchRate: 0,
      averageClusterSize: 0,
      maxClusterSize: 0,
      executionTimeMs: Date.now() - startTime,
    },
    diagnostics: {
      muParameters: new Map(),
      matchWeightDistribution: [],
      unlinkableCount: 0,
    },
  };
}

function emptyLinkResult(leftCount: number, rightCount: number, startTime: number) {
  return {
    clusters: new Map(),
    scoredPairs: [] as ScoredPair[],
    singletons: Array.from({ length: leftCount + rightCount }, (_, i) => i),
    crossPairs: [] as ScoredPair[],
    statistics: {
      totalRecords: leftCount + rightCount,
      totalClusters: 0,
      matchedRecords: 0,
      matchRate: 0,
      averageClusterSize: 0,
      maxClusterSize: 0,
      executionTimeMs: Date.now() - startTime,
    },
    diagnostics: {
      muParameters: new Map(),
      matchWeightDistribution: [],
      unlinkableCount: 0,
    },
  };
}
