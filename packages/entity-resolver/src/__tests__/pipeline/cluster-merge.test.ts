/**
 * Verified-merge clustering on graph shapes that exercise both stages: an
 * already-assigned pair (triangle), a genuine cross-cluster edge, a veto, the
 * representative truncation, and the precision-based safety gate that
 * short-circuits to plain transitive closure.
 */
import { describe, it, expect } from 'vitest';
import { verifiedMergeClustering } from '../../pipeline/cluster.js';
import type { ScoredPair } from '../../types/core.js';

function pair(leftId: number, rightId: number, score: number): ScoredPair {
  return { leftId, rightId, score, probability: score };
}

/** Every record appears exactly once across clusters and singletons. */
function expectPartition(pairs: readonly ScoredPair[], total: number): void {
  const result = verifiedMergeClustering(pairs, total, { precisionEstimate: 0.8 });
  const seen = new Set<number>();
  for (const cluster of result.clusters) {
    for (const id of cluster.members) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  }
  for (const id of result.singletons) {
    expect(seen.has(id)).toBe(false);
    seen.add(id);
  }
  expect(seen.size).toBe(total);
}

function membersOf(result: ReturnType<typeof verifiedMergeClustering>): number[][] {
  return result.clusters.map((c) => [...c.members].sort((a, b) => a - b));
}

describe('verifiedMergeClustering', () => {
  describe('stage 1 — center assignment', () => {
    it('skips a pair whose endpoints are already assigned', () => {
      // The triangle closes after the first two edges, so the third is a no-op.
      expectPartition([pair(0, 1, 0.9), pair(1, 2, 0.85), pair(0, 2, 0.8)], 3);
    });

    it('attaches an unassigned left id to an already assigned right id', () => {
      const result = verifiedMergeClustering([pair(4, 5, 0.99), pair(9, 4, 0.9)], 10, {
        precisionEstimate: 0.8,
      });
      expect(membersOf(result)).toStrictEqual([[4, 5, 9]]);
      expect(result.singletons).toStrictEqual([0, 1, 2, 3, 6, 7, 8]);
    });

    it('attaches an unassigned right id to an already assigned left id', () => {
      const result = verifiedMergeClustering([pair(4, 5, 0.99), pair(4, 9, 0.9)], 10, {
        precisionEstimate: 0.8,
      });
      expect(membersOf(result)).toStrictEqual([[4, 5, 9]]);
    });

    it('keeps records that appear in no pair as singletons', () => {
      const result = verifiedMergeClustering([pair(0, 1, 0.9)], 4, { precisionEstimate: 0.8 });
      expect([...result.singletons].sort((a, b) => a - b)).toStrictEqual([2, 3]);
    });

    it('falls back to the raw score when no probability is present', () => {
      const result = verifiedMergeClustering([{ leftId: 0, rightId: 1, score: 0.9 }], 2, {
        precisionEstimate: 0.8,
      });
      expect(membersOf(result)).toStrictEqual([[0, 1]]);
    });

    it('drops self-pairs and out-of-range ids instead of clustering them', () => {
      const result = verifiedMergeClustering(
        [pair(0, 0, 0.99), pair(0, 99, 0.99), pair(-1, 1, 0.99)],
        3,
        { precisionEstimate: 0.8 },
      );
      expect(result.clusters).toStrictEqual([]);
      expect(result.singletons).toStrictEqual([0, 1, 2]);
      expect(result.stats.attemptedMerges).toBe(0);
    });
  });

  describe('stage 2 — verified merge', () => {
    it('merges two clusters when no representative pair is vetoed', () => {
      const result = verifiedMergeClustering(
        [pair(0, 1, 0.9), pair(2, 3, 0.95), pair(1, 2, 0.88)],
        4,
        {
          precisionEstimate: 0.8,
        },
      );
      expect(membersOf(result)).toStrictEqual([[0, 1, 2, 3]]);
      expect(result.stats).toStrictEqual({
        attemptedMerges: 1,
        blockedMerges: 0,
        verifiedMerges: 1,
      });
      expect(result.clusters[0]!.verified).toBe(true);
      expect(result.clusters[0]!.confidence).toBe(1);
      expect(result.clusters[0]!.centroid).toStrictEqual({});
    });

    it('blocks the merge when a cross-cluster representative pair is below threshold', () => {
      const result = verifiedMergeClustering(
        [pair(0, 1, 0.9), pair(2, 3, 0.9), pair(0, 2, 0.3)],
        4,
        {
          precisionEstimate: 0.8,
        },
      );
      expect(membersOf(result)).toStrictEqual([
        [0, 1],
        [2, 3],
      ]);
      expect(result.stats).toStrictEqual({
        attemptedMerges: 1,
        blockedMerges: 1,
        verifiedMerges: 0,
      });
    });

    it('truncates each side to k representatives before verifying', () => {
      // Cluster of four against a pair: only the first k=3 members are scored,
      // which is enough because the weak edge touches member 0.
      const result = verifiedMergeClustering(
        [pair(0, 1, 0.99), pair(1, 2, 0.98), pair(2, 3, 0.97), pair(4, 5, 0.9), pair(0, 4, 0.2)],
        6,
        { precisionEstimate: 0.8 },
      );
      expect(membersOf(result)).toStrictEqual([
        [0, 1, 2, 3],
        [4, 5],
      ]);
      expect(result.stats.blockedMerges).toBe(1);
    });

    it('honours an explicit k that covers the whole cluster', () => {
      const result = verifiedMergeClustering(
        [pair(0, 1, 0.99), pair(1, 2, 0.98), pair(3, 4, 0.9), pair(2, 3, 0.2)],
        5,
        { precisionEstimate: 0.8, k: 10 },
      );
      expect(result.stats.blockedMerges).toBe(1);
      expect(result.clusters).toHaveLength(2);
    });

    it('ignores below-threshold pairs whose endpoints never entered a cluster', () => {
      const result = verifiedMergeClustering([pair(0, 1, 0.9), pair(7, 8, 0.1)], 9, {
        precisionEstimate: 0.8,
      });
      expect(membersOf(result)).toStrictEqual([[0, 1]]);
      expect(result.singletons).toStrictEqual([2, 3, 4, 5, 6, 7, 8]);
    });
  });

  describe('safety gate', () => {
    it('short-circuits to transitive closure when precision is high', () => {
      const result = verifiedMergeClustering([pair(0, 1, 0.9), pair(1, 2, 0.9)], 3, {
        precisionEstimate: 0.95,
      });
      expect(membersOf(result)).toStrictEqual([[0, 1, 2]]);
      expect(result.stats).toStrictEqual({
        attemptedMerges: 0,
        blockedMerges: 0,
        verifiedMerges: 0,
      });
    });

    it('path-compresses a long union-find chain', () => {
      const result = verifiedMergeClustering(
        [pair(0, 1, 0.9), pair(1, 2, 0.9), pair(2, 3, 0.9), pair(3, 4, 0.9)],
        6,
        { precisionEstimate: 0.9 },
      );
      expect(membersOf(result)).toStrictEqual([[0, 1, 2, 3, 4]]);
      expect(result.singletons).toStrictEqual([5]);
      expect(result.clusters[0]!.verified).toBe(false);
    });

    it('leaves sub-threshold pairs unmerged in the transitivity path', () => {
      const result = verifiedMergeClustering([pair(0, 1, 0.3), pair(2, 3, 0.9)], 4, {
        precisionEstimate: 0.99,
      });
      expect(membersOf(result)).toStrictEqual([[2, 3]]);
      expect(result.singletons).toStrictEqual([0, 1]);
    });

    it('keeps verification when autoSafety is disabled', () => {
      // Two disjoint centres joined by a passing cross edge: with autoSafety
      // off the same high precision no longer short-circuits to closure.
      const result = verifiedMergeClustering(
        [pair(0, 1, 0.9), pair(2, 3, 0.9), pair(1, 2, 0.88)],
        4,
        { precisionEstimate: 0.99, autoSafety: false },
      );
      expect(result.stats.verifiedMerges).toBe(1);
      expect(membersOf(result)).toStrictEqual([[0, 1, 2, 3]]);
      expect(result.clusters[0]!.verified).toBe(true);
    });

    it('defaults the precision estimate when none is supplied', () => {
      expectPartition([pair(0, 1, 0.9), pair(2, 3, 0.4)], 4);
    });

    it('supports an explicit threshold', () => {
      const result = verifiedMergeClustering([pair(0, 1, 0.7), pair(2, 3, 0.9)], 4, {
        precisionEstimate: 0.8,
        threshold: 0.8,
      });
      expect(membersOf(result)).toStrictEqual([[2, 3]]);
      expect(result.singletons).toStrictEqual([0, 1]);
    });
  });
});
