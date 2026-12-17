/**
 * Degenerate-input coverage for the evaluation metrics.
 *
 * `evaluateClustering` only scores records present in both clusterings, so the
 * interesting corners are the ones where an inner join collapses to a single
 * record, where a cluster references an id the other side never saw, and where
 * the F1 denominators would divide by zero.
 */
import { describe, it, expect } from 'vitest';
import { evaluateClustering } from '../../evaluation/metrics.js';
import type { Cluster } from '../../types/core.js';

function cluster(clusterId: string, memberIds: number[]): Cluster {
  return { clusterId, memberIds, cohesion: 1 };
}

function map(...clusters: Cluster[]): Map<string, Cluster> {
  return new Map(clusters.map((c) => [c.clusterId, c]));
}

describe('evaluateClustering — single record', () => {
  it('reports zero pair-based scores without dividing by zero', () => {
    const metrics = evaluateClustering(map(cluster('p', [0])), map(cluster('r', [0])));
    expect(metrics.totalRecords).toBe(1);
    expect(metrics.adjustedRandIndex).toBe(0);
    // A single record is trivially in the same cluster as itself.
    expect(metrics.pairwisePrecision).toBe(0);
    expect(metrics.pairwiseRecall).toBe(0);
    expect(metrics.bCubedPrecision).toBe(1);
    expect(metrics.bCubedRecall).toBe(1);
  });
});

describe('evaluateClustering — disjoint inputs', () => {
  it('returns empty metrics when no record is shared', () => {
    const metrics = evaluateClustering(map(cluster('p', [0, 1])), map(cluster('r', [2, 3])));
    expect(metrics.totalRecords).toBe(0);
    expect(metrics.numPredictedClusters).toBe(1);
    expect(metrics.numReferenceClusters).toBe(1);
    expect(metrics.pairwiseF1).toBe(0);
    expect(metrics.bCubedF1).toBe(0);
    expect(metrics.clusterF1).toBe(0);
  });

  it('scores nothing when both sides are empty', () => {
    const metrics = evaluateClustering(new Map(), new Map());
    expect(metrics.totalRecords).toBe(0);
    expect(metrics.numPredictedClusters).toBe(0);
  });
});

describe('evaluateClustering — imperfect clusterings', () => {
  it('marks a predicted cluster impure when it references an unknown id', () => {
    // Predicted cluster mixes two reference clusters; 9 is unknown to both.
    const predicted = map(cluster('p1', [0, 1, 9]));
    const reference = map(cluster('r1', [0]), cluster('r2', [1]));
    const metrics = evaluateClustering(predicted, reference);
    // Only 0 and 1 are scored, and they are predicted together but not
    // together in the reference.
    expect(metrics.totalRecords).toBe(2);
    // The predicted cluster is impure; the reference clusters themselves are
    // each recovered exactly by the prediction.
    expect(metrics.clusterPrecision).toBe(0);
    expect(metrics.clusterRecall).toBe(1);
    expect(metrics.pairwisePrecision).toBe(0);
    expect(metrics.pairwiseRecall).toBe(0);
    expect(metrics.adjustedRandIndex).toBeLessThanOrEqual(0);
  });

  it('rewards an exact match with perfect scores', () => {
    const clustering = map(cluster('a', [0, 1]), cluster('b', [2]));
    const metrics = evaluateClustering(clustering, clustering);
    expect(metrics.pairwiseF1).toBe(1);
    expect(metrics.bCubedF1).toBe(1);
    expect(metrics.clusterF1).toBe(1);
    expect(metrics.adjustedRandIndex).toBe(1);
    expect(metrics.vMeasure).toBeCloseTo(1, 6);
  });

  it('reports zero V-measure for a single fully-split cluster', () => {
    const predicted = map(cluster('p1', [0]), cluster('p2', [1]));
    const reference = map(cluster('r1', [0, 1]));
    const metrics = evaluateClustering(predicted, reference);
    expect(metrics.vMeasure).toBeCloseTo(0, 6);
    expect(metrics.clusterHomogeneity).toBeGreaterThan(0);
    expect(metrics.clusterCompleteness).toBeCloseTo(0, 6);
  });
});
