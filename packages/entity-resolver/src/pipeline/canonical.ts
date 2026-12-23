// Canonical projection of a pipeline result.
//
// A `PipelineResult` is convenient to consume and awkward to compare: clusters
// are a `Map` (which `JSON.stringify` turns into `{}`), diagnostics carry two
// more `Map`s, and `statistics.executionTimeMs` changes on every run. Two runs
// over the same records are otherwise bit-identical, so a deterministic
// projection is all that stands between the result and a reproducible digest.
//
// `toCanonicalResult` returns a plain, JSON-serialisable value with every
// collection in a total order and no wall-clock field. It never mutates the
// input.

import type {
  Cluster,
  MatchWeightBin,
  PipelineResult,
  PipelineStatistics,
  ScoredPair,
} from '../types/core.js';
import type { BoundaryGateReport } from './boundary-gate.js';

/** A cluster as a sorted array entry. */
export interface CanonicalCluster {
  readonly clusterId: string;
  /** Zero-based indices into the input `records` array, ascending. */
  readonly memberIds: readonly number[];
  readonly cohesion: number;
}

/** One `field:level` probability, ordered by key. */
export interface CanonicalParameter {
  readonly key: string;
  readonly value: number;
}

/** Per-field m/u parameters with stable ordering. */
export interface CanonicalFieldParameters {
  readonly field: string;
  readonly m: readonly CanonicalParameter[];
  readonly u: readonly CanonicalParameter[];
}

/** Diagnostics with every map flattened and ordered. */
export interface CanonicalDiagnostics {
  readonly muParameters: readonly CanonicalFieldParameters[];
  readonly matchWeightDistribution: readonly MatchWeightBin[];
  readonly unlinkableCount: number;
}

/** Statistics without the wall-clock field. */
export type CanonicalStatistics = Omit<PipelineStatistics, 'executionTimeMs'>;

/**
 * Deterministic, JSON-serialisable form of a pipeline result.
 *
 * Sorting rules:
 * - `clusters`: by the smallest member index, then by `clusterId`; members
 *   ascending.
 * - `scoredPairs`: by `leftId`, then `rightId`.
 * - `singletons`: ascending.
 * - `diagnostics.muParameters`: by field name; keys inside each field
 *   ascending.
 * - `diagnostics.matchWeightDistribution`: by `minWeight`, then `maxWeight`.
 */
export interface CanonicalPipelineResult {
  readonly clusters: readonly CanonicalCluster[];
  readonly scoredPairs: readonly ScoredPair[];
  readonly singletons: readonly number[];
  readonly statistics: CanonicalStatistics;
  readonly diagnostics: CanonicalDiagnostics;
  readonly boundaryGate?: BoundaryGateReport;
}

function compareNumbers(a: number, b: number): number {
  return a - b;
}

// Code-unit order, not locale order: the canonical form must be identical on
// every machine regardless of ICU data. Written without conditionals so the
// comparator has no untested branch.
function compareStrings(a: string, b: string): number {
  return Number(a > b) - Number(a < b);
}

function canonicalCluster(cluster: Cluster): CanonicalCluster {
  return {
    clusterId: cluster.clusterId,
    memberIds: [...cluster.memberIds].sort(compareNumbers),
    cohesion: cluster.cohesion,
  };
}

function canonicalPair(pair: ScoredPair): ScoredPair {
  // Rebuild with a fixed key order so `JSON.stringify` is stable even when the
  // caller produced the optional fields in a different order.
  return {
    leftId: pair.leftId,
    rightId: pair.rightId,
    score: pair.score,
    ...(pair.probability === undefined ? {} : { probability: pair.probability }),
    ...(pair.weight === undefined ? {} : { weight: pair.weight }),
  };
}

function canonicalParameters(entries: ReadonlyMap<string, number>): readonly CanonicalParameter[] {
  return [...entries.entries()]
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => compareStrings(a.key, b.key));
}

function canonicalFieldParameters(
  field: string,
  params: {
    readonly mProbabilities: ReadonlyMap<string, number>;
    readonly uProbabilities: ReadonlyMap<string, number>;
  },
): CanonicalFieldParameters {
  return {
    field,
    m: canonicalParameters(params.mProbabilities),
    u: canonicalParameters(params.uProbabilities),
  };
}

function canonicalWeightBins(bins: readonly MatchWeightBin[]): readonly MatchWeightBin[] {
  return bins
    .map((bin) => ({ minWeight: bin.minWeight, maxWeight: bin.maxWeight, count: bin.count }))
    .sort(
      (a, b) =>
        compareNumbers(a.minWeight, b.minWeight) || compareNumbers(a.maxWeight, b.maxWeight),
    );
}

function canonicalStatistics(statistics: PipelineStatistics): CanonicalStatistics {
  return {
    totalRecords: statistics.totalRecords,
    totalClusters: statistics.totalClusters,
    matchedRecords: statistics.matchedRecords,
    matchRate: statistics.matchRate,
    averageClusterSize: statistics.averageClusterSize,
    maxClusterSize: statistics.maxClusterSize,
  };
}

/**
 * Project a pipeline result into its deterministic, JSON-serialisable form.
 *
 * ```ts
 * const canonical = toCanonicalResult(result);
 * const digest = JSON.stringify(canonical);
 * ```
 */
export function toCanonicalResult(result: PipelineResult): CanonicalPipelineResult {
  const clusters = [...result.clusters.values()]
    .map(canonicalCluster)
    .sort(
      (a, b) =>
        compareNumbers(
          a.memberIds[0] ?? Number.POSITIVE_INFINITY,
          b.memberIds[0] ?? Number.POSITIVE_INFINITY,
        ) || compareStrings(a.clusterId, b.clusterId),
    );

  const scoredPairs = [...result.scoredPairs]
    .map(canonicalPair)
    .sort((a, b) => compareNumbers(a.leftId, b.leftId) || compareNumbers(a.rightId, b.rightId));

  const singletons = [...result.singletons].sort(compareNumbers);

  const muParameters = [...result.diagnostics.muParameters.entries()]
    .map(([field, params]) => canonicalFieldParameters(field, params))
    .sort((a, b) => compareStrings(a.field, b.field));

  return {
    clusters,
    scoredPairs,
    singletons,
    statistics: canonicalStatistics(result.statistics),
    diagnostics: {
      muParameters,
      matchWeightDistribution: canonicalWeightBins(result.diagnostics.matchWeightDistribution),
      unlinkableCount: result.diagnostics.unlinkableCount,
    },
    ...(result.boundaryGate === undefined ? {} : { boundaryGate: result.boundaryGate }),
  };
}
