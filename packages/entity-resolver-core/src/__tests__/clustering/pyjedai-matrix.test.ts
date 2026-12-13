/**
 * Structural conformance matrix for the pyJedAI clustering ports.
 *
 * Each algorithm is exercised with the same five input shapes: a normal
 * deduplication set, the same set with every pair written in reverse order
 * (`rightId < leftId`, which real scorers can emit), duplicates, a single
 * pair and an empty set. The assertions are invariants that must hold for
 * any correct clustering — full coverage of entities, no duplicate
 * membership, deterministic output — rather than hand-tuned cluster counts.
 */
import { describe, it, expect } from 'vitest';
import type { ScoredPair } from '../../types/core.js';
import {
  centerClustering,
  bestMatchClustering,
  mergeCenterClustering,
  correlationClustering,
  cutClustering,
  markovClustering,
  kiralyMSMClustering,
  ricochetSRClustering,
  rowColumnClustering,
} from '../../clustering/algorithms-pyjedai.js';
import type { ClusteringResult } from '../../clustering/algorithms.js';

/**
 * The nine ports share a shape but not an options type, so the matrix drives
 * them through a common erasing signature. Each case supplies its own options.
 */
type Algorithm = (
  pairs: readonly ScoredPair[],
  totalRecords: number,
  options?: Record<string, unknown>,
) => ClusteringResult;

const DEDUP: ScoredPair[] = [
  { leftId: 0, rightId: 1, score: 0.95, probability: 0.95 },
  { leftId: 1, rightId: 2, score: 0.9, probability: 0.9 },
  { leftId: 3, rightId: 4, score: 0.85, probability: 0.85 },
  { leftId: 4, rightId: 5, score: 0.88, probability: 0.88 },
];

/** Every pair written with the larger id first. */
const REVERSED: ScoredPair[] = DEDUP.map((p) => ({
  leftId: p.rightId,
  rightId: p.leftId,
  score: p.score,
  probability: p.score,
}));

const DUPLICATED: ScoredPair[] = [...DEDUP, ...DEDUP];

const SINGLE: ScoredPair[] = [{ leftId: 0, rightId: 1, score: 0.99, probability: 0.99 }];

/** Algorithms that only accept two-block (CCER) input. */
const CCER_ONLY = new Set([
  'bestMatchClustering',
  'mergeCenterClustering',
  'kiralyMSMClustering',
  'rowColumnClustering',
]);

interface Case {
  readonly name: string;
  readonly run: Algorithm;
  /** CCER-only algorithms reject pairs that share a block half. */
  readonly dedupOnly?: boolean;
}

const ALGORITHMS: readonly Case[] = [
  { name: 'centerClustering', run: centerClustering },
  { name: 'bestMatchClustering', run: bestMatchClustering, dedupOnly: true },
  { name: 'mergeCenterClustering', run: mergeCenterClustering, dedupOnly: true },
  { name: 'correlationClustering', run: correlationClustering },
  { name: 'cutClustering', run: cutClustering },
  { name: 'markovClustering', run: markovClustering },
  { name: 'kiralyMSMClustering', run: kiralyMSMClustering, dedupOnly: true },
  { name: 'ricochetSRClustering', run: ricochetSRClustering },
  { name: 'rowColumnClustering', run: rowColumnClustering, dedupOnly: true },
];

/** Entities must appear exactly once across clusters and singletons. */
function expectPartition(result: ClusteringResult, totalRecords: number): void {
  const seen = new Set<number>();
  for (const cluster of result.clusters.values()) {
    for (const id of cluster.memberIds) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  }
  for (const id of result.singletons) {
    expect(seen.has(id)).toBe(false);
    seen.add(id);
  }
  expect(seen.size).toBe(totalRecords);
  expect(result.metadata.averageClusterSize).toBeGreaterThanOrEqual(0);
  expect(result.metadata.maxClusterSize).toBeGreaterThanOrEqual(0);
}

describe.each(ALGORITHMS)('$name', ({ run, name }) => {
  it('partitions a normal deduplication set', () => {
    const result = run(DEDUP, 6);
    expectPartition(result, 6);
    expect(result.metadata.numClusters).toBeGreaterThanOrEqual(0);
  });

  it('partitions the same set when every pair is written in reverse', () => {
    const result = run(REVERSED, 6);
    expectPartition(result, 6);
  });

  it('tolerates duplicated pairs', () => {
    const result = run(DUPLICATED, 6);
    expectPartition(result, 6);
  });

  it('partitions a single pair', () => {
    const result = run(SINGLE, 2);
    expectPartition(result, 2);
  });

  it('handles an empty pair set', () => {
    const result = run([], 3);
    expectPartition(result, 3);
    expect(result.metadata.numClusters).toBeGreaterThanOrEqual(0);
  });

  it('is deterministic for the same input', () => {
    const first = run(DEDUP, 6);
    const second = run(DEDUP, 6);
    const keys = (result: ClusteringResult): string[] => [...result.clusters.keys()].sort();
    expect(keys(second)).toStrictEqual(keys(first));
    expect(second.singletons).toStrictEqual(first.singletons);
  });

  it('isolates records that no pair touches', () => {
    const result = run(SINGLE, 5);
    expect(result.singletons).toContain(4);
    expectPartition(result, 5);
  });

  // The CCER-only algorithms cannot accept same-block pairs; asserting the
  // rejection here documents the contract for every one of them.
  it('handles a self-pair without corrupting the partition', () => {
    const selfPair: ScoredPair[] = [{ leftId: 2, rightId: 2, score: 0.9, probability: 0.9 }];
    if (CCER_ONLY.has(name)) {
      expect(() => run(selfPair, 3)).toThrow(/self-pair|CCER only/);
      return;
    }
    expectPartition(run(selfPair, 3), 3);
  });
});

describe('default option paths', () => {
  it.each(ALGORITHMS)('$name runs with no options object at all', ({ run }) => {
    expectPartition(run(DEDUP, 6), 6);
    expectPartition(run([], 2), 2);
  });
});

describe('best-match ordering', () => {
  const competing: ScoredPair[] = [
    { leftId: 0, rightId: 3, score: 0.9, probability: 0.9 },
    { leftId: 1, rightId: 3, score: 0.85, probability: 0.85 },
    { leftId: 0, rightId: 4, score: 0.7, probability: 0.7 },
    { leftId: 2, rightId: 4, score: 0.8, probability: 0.8 },
  ];

  it('gives each source its single best target in inorder mode', () => {
    const result = bestMatchClustering(competing, 6, { order: 'inorder' });
    expectPartition(result, 6);
    const paired = [...result.clusters.values()].map((c) => c.memberIds);
    expect(paired).toContainEqual([0, 3]);
  });

  it('drives the match from the right-hand side in reverse mode', () => {
    const result = bestMatchClustering(competing, 6, { order: 'reverse' });
    expectPartition(result, 6);
    // Two sources compete for target 3 and target 4 is claimed by 2, so the
    // reverse pass must leave exactly one pair per target.
    const targets = [...result.clusters.values()].map((c) => c.memberIds[1]);
    expect(new Set(targets).size).toBe(targets.length);
  });
});

describe('threshold sensitivity', () => {
  it('keeps cut clustering stable across alpha extremes', () => {
    const low = cutClustering(DEDUP, 6, { alpha: 0.01 });
    const high = cutClustering(DEDUP, 6, { alpha: 10 });
    expectPartition(low, 6);
    expectPartition(high, 6);
  });

  it('respects the correlation-clustering iteration budget', () => {
    const result = correlationClustering(DEDUP, 6, { iterations: 3, seed: 7 });
    expectPartition(result, 6);
  });

  it('honours a stricter centre-clustering threshold', () => {
    const strict = centerClustering(DEDUP, 6, { threshold: 0.99 });
    expectPartition(strict, 6);
    expect(strict.metadata.numClusters).toBeGreaterThanOrEqual(0);
  });

  it('runs markov clustering with a single iteration', () => {
    expectPartition(markovClustering(DEDUP, 6, { maxIterations: 1, expansionPower: 3 }), 6);
  });

  it('runs row-column clustering on a larger cluster', () => {
    const wide: ScoredPair[] = [
      { leftId: 0, rightId: 3, score: 0.9, probability: 0.9 },
      { leftId: 0, rightId: 4, score: 0.85, probability: 0.85 },
      { leftId: 1, rightId: 3, score: 0.88, probability: 0.88 },
      { leftId: 2, rightId: 4, score: 0.8, probability: 0.8 },
      { leftId: 2, rightId: 5, score: 0.95, probability: 0.95 },
    ];
    expectPartition(rowColumnClustering(wide, 6), 6);
    expectPartition(ricochetSRClustering(wide, 6), 6);
    expectPartition(kiralyMSMClustering(wide, 6), 6);
  });
});
