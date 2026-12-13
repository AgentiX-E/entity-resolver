/**
 * Split guards and clustering-graph metrics on degenerate shapes.
 *
 * A split that empties one side would silently report a perfect score, so the
 * split refuses it; the graph metrics have to survive clusters whose members
 * are missing from the pair list and rings that revisit a node.
 */
import { describe, it, expect } from 'vitest';
import { trainTestSplit, crossValidate } from '../../evaluation/cross-validate.js';
import { computeGraphMetrics } from '../../clustering/graph-metrics.js';
import type { PipelineResult } from '../../index.js';
import type { ScoredPair } from '../../types/core.js';

const records = [{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }];
const groundTruth = new Map([
  ['c0', [0, 1]],
  ['c1', [2, 3]],
]);

describe('trainTestSplit — guards', () => {
  it('refuses a split with no test records', () => {
    expect(() => trainTestSplit(records, groundTruth, { testFraction: 0 })).toThrow(
      /Test set is empty/,
    );
  });

  it('refuses a split with no training records', () => {
    expect(() => trainTestSplit(records, groundTruth, { testFraction: 1 })).toThrow(
      /Train set is empty/,
    );
  });

  it('keeps every record on exactly one side', () => {
    const { trainIndices, testIndices } = trainTestSplit(records, groundTruth, {
      testFraction: 0.5,
      seed: 7,
    });
    expect([...trainIndices, ...testIndices].sort()).toEqual([0, 1, 2, 3]);
  });
});

describe('crossValidate', () => {
  const emptyResult = (): PipelineResult => ({
    clusters: new Map([['c', { clusterId: 'c', memberIds: [0, 1], cohesion: 0 }]]),
    scoredPairs: [],
    singletons: [2, 3],
    diagnostics: { muParameters: new Map(), matchWeightDistribution: [], unlinkableCount: 0 },
    statistics: {
      totalRecords: 4,
      matchedRecords: 2,
      matchRate: 0.5,
      totalClusters: 1,
      averageClusterSize: 2,
      maxClusterSize: 2,
      executionTimeMs: 0,
    },
  });

  it('handles a seed of zero without collapsing the shuffle', () => {
    const report = crossValidate(records, groundTruth, emptyResult, { folds: 2, seed: 0 });
    expect(report.folds).toHaveLength(2);
  });

  it('reports a fold whose reference clusters all fall outside the test slice', () => {
    // One cluster per fold: with two clusters and two folds each test slice
    // holds a single cluster, so the other one is filtered out of the reference.
    const report = crossValidate(records, groundTruth, emptyResult, { folds: 2, seed: 3 });
    for (const fold of report.folds) {
      expect(fold.testRecords).toBeGreaterThan(0);
    }
  });
});

describe('computeGraphMetrics', () => {
  it('handles a cluster whose members never appear in a pair', () => {
    const pairs: ScoredPair[] = [{ leftId: 0, rightId: 1, score: 0.9, probability: 0.9 }];
    const metrics = computeGraphMetrics(pairs, new Map([['c0', { memberIds: [0, 1, 2] }]]), 5);
    expect(metrics.clusters).toHaveLength(1);
    expect(metrics.clusters[0]!.size).toBe(3);
    expect(metrics.clusters[0]!.density).toBeLessThanOrEqual(1);
  });

  it('counts a cycle once even though the walk revisits a node', () => {
    const triangle: ScoredPair[] = [
      { leftId: 0, rightId: 1, score: 0.9, probability: 0.9 },
      { leftId: 1, rightId: 2, score: 0.9, probability: 0.9 },
      { leftId: 0, rightId: 2, score: 0.9, probability: 0.9 },
    ];
    const metrics = computeGraphMetrics(triangle, new Map([['c0', { memberIds: [0, 1, 2] }]]), 3);
    expect(metrics.clusters[0]!.isConnected).toBe(true);
    expect(metrics.clusters[0]!.density).toBeCloseTo(1, 5);
  });

  it('treats an empty cluster as having no density or centrality', () => {
    const metrics = computeGraphMetrics([], new Map([['c0', { memberIds: [] }]]), 0);
    expect(metrics.clusters[0]!.size).toBe(0);
    expect(metrics.clusters[0]!.density).toBe(0);
  });
});
