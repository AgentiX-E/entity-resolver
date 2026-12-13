/**
 * Degenerate-shape coverage for the cluster graph metrics.
 *
 * The interesting inputs are the ones a real partition produces but a tidy
 * fixture does not: single-member clusters (no possible internal edge), members
 * with no edges at all, and pairs that touch entities outside the cluster being
 * measured.
 */
import { describe, it, expect } from 'vitest';
import { computeGraphMetrics, detectBridges } from '../../clustering/graph-metrics.js';
import type { ScoredPair } from '../../types/core.js';

function pair(leftId: number, rightId: number, score = 0.9): ScoredPair {
  return { leftId, rightId, score, probability: score };
}

function clusters(...groups: readonly (readonly number[])[]): Map<string, { memberIds: number[] }> {
  return new Map(groups.map((g, i) => [`c${i}`, { memberIds: [...g] }]));
}

describe('computeGraphMetrics — degenerate clusters', () => {
  it('reports zero density for a single-member cluster', () => {
    const metrics = computeGraphMetrics([pair(0, 1)], clusters([0, 1], [2]), 3);
    const singleton = metrics.clusters.find((c) => c.clusterId === 'c1');
    expect(singleton?.size).toBe(1);
    expect(singleton?.density).toBe(0);
    expect(singleton?.isConnected).toBe(true);
    expect(metrics.singletonCount).toBe(0);
  });

  it('counts members that carry no edge at all', () => {
    // Record 5 is declared in a cluster but appears in no pair, so it has no
    // entry in the adjacency map.
    const metrics = computeGraphMetrics([pair(0, 1)], clusters([0, 1, 5]), 6);
    const node = metrics.nodes.find((n) => n.id === 5);
    expect(node?.degree).toBe(0);
    expect(node?.avgEdgeWeight).toBe(0);
    const clusterMetric = metrics.clusters[0];
    expect(clusterMetric?.density).toBeLessThan(1);
    expect(clusterMetric?.isConnected).toBe(false);
  });

  it('ignores pairs whose endpoints lie outside the cluster', () => {
    // The 2↔3 edge does not belong to the cluster's internal edge count.
    const metrics = computeGraphMetrics([pair(0, 1), pair(2, 3)], clusters([0, 1]), 4);
    expect(metrics.clusters[0]?.density).toBe(1);
    expect(metrics.clusters[0]?.isConnected).toBe(true);
  });

  it('measures centrality by above-average degree', () => {
    // Star: 0 is connected to 1, 2 and 3; the leaves have degree 1.
    const star = [pair(0, 1), pair(0, 2), pair(0, 3)];
    const metrics = computeGraphMetrics(star, clusters([0, 1, 2, 3]), 4);
    // Average degree is 1.5, so only the hub is above average.
    expect(metrics.clusters[0]?.centrality).toBeCloseTo(0.25, 6);
  });

  it('falls back to an empty metric set when nothing is clustered', () => {
    const metrics = computeGraphMetrics([], new Map(), 2);
    expect(metrics.clusters).toStrictEqual([]);
    expect(metrics.clusteredEntities).toBe(0);
    expect(metrics.averageClusterSize).toBe(0);
    expect(metrics.singletonCount).toBe(2);
  });
});

describe('detectBridges', () => {
  it('flags the edge that holds a two-node cluster together', () => {
    const bridges = detectBridges([pair(0, 1), pair(1, 2)], { memberIds: [0, 1] });
    expect(bridges).toStrictEqual([{ leftId: 0, rightId: 1 }]);
  });

  it('finds no bridge inside a cycle', () => {
    const cycle = [pair(0, 1), pair(1, 2), pair(2, 0)];
    expect(detectBridges(cycle, { memberIds: [0, 1, 2] })).toStrictEqual([]);
  });

  it('skips pairs that leave the cluster', () => {
    const bridges = detectBridges([pair(0, 1), pair(0, 9)], { memberIds: [0, 1] });
    expect(bridges).toStrictEqual([{ leftId: 0, rightId: 1 }]);
  });

  it('reports nothing for a single-member cluster', () => {
    expect(detectBridges([pair(0, 1)], { memberIds: [0] })).toStrictEqual([]);
  });

  it('treats a reversed pair as the same undirected edge', () => {
    const bridges = detectBridges([pair(1, 0)], { memberIds: [0, 1] });
    expect(bridges).toStrictEqual([{ leftId: 1, rightId: 0 }]);
  });
});
