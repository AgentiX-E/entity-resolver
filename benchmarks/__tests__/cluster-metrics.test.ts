/**
 * Cluster-level evaluation helpers for the multi-class board.
 *
 * The sweep and the product's `evaluateClustering` are two independent paths
 * to the same B-cubed number; the tests pin their agreement, the cut semantics
 * (ties never split, ranking prefers weight), and the edge cases the multi-class
 * datasets rely on (all records labelled, singleton clusters included).
 */
import { describe, it, expect } from 'vitest';
import {
  bCubedScores,
  bestClusterPoint,
  clusterMetricsAt,
  predictedClusters,
  referenceAssignment,
  referenceClusters,
} from '../lib/cluster-metrics.js';
import type { MatchPair } from '../lib/types.js';

const labels = new Map<string, string>([
  ['a', '1'],
  ['b', '1'],
  ['c', '2'],
  ['d', '2'],
]);
const ids = ['a', 'b', 'c', 'd'];

describe('referenceAssignment', () => {
  it('compacts labels in first-seen order and leaves unlabelled records at -1', () => {
    const assignment = referenceAssignment(labels, [...ids, 'e']);
    expect(Array.from(assignment)).toEqual([0, 0, 1, 1, -1]);
  });

  it('returns an empty assignment for an empty id list', () => {
    expect(Array.from(referenceAssignment(labels, []))).toEqual([]);
  });
});

describe('bCubedScores', () => {
  it('scores a perfect partition at one and a split cluster by hand', () => {
    expect(bCubedScores([0, 0, 1, 1], [0, 0, 1, 1], 4)).toEqual({
      precision: 1,
      recall: 1,
      f1: 1,
    });
    // Predicted {0} {1,2,3} against reference {0,1} {2,3}.
    const scores = bCubedScores([0, 1, 1, 1], [0, 0, 1, 1], 4);
    expect(scores.precision).toBeCloseTo((1 + 1 / 3 + 2 / 3 + 2 / 3) / 4, 12);
    expect(scores.recall).toBeCloseTo((1 / 2 + 1 / 2 + 1 + 1) / 4, 12);
    expect(scores.f1).toBeCloseTo(
      (2 * scores.precision * scores.recall) / (scores.precision + scores.recall),
      12,
    );
  });

  it('skips unlabelled records and returns zeros when none are labelled', () => {
    const scores = bCubedScores([0, 0, -1], [0, 0, -1], 3);
    expect(scores.f1).toBe(1);
    expect(bCubedScores([0, 1], [-1, -1], 2)).toEqual({ precision: 0, recall: 0, f1: 0 });
  });
});

describe('bestClusterPoint', () => {
  it('finds the cut that groups true pairs and ignores weaker edges', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 2, rightId: 3, score: 0.8 },
      { leftId: 1, rightId: 2, score: 0.2 },
    ];
    const point = bestClusterPoint(pairs, 4, labels, ids);
    expect(point).not.toBeNull();
    expect(point!.f1).toBe(1);
    expect(point!.threshold).toBe(0.8);
  });

  it('does not split a tie group and ranks on weight when present', () => {
    const tied: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.5 },
      { leftId: 2, rightId: 3, score: 0.5 },
    ];
    expect(bestClusterPoint(tied, 4, labels, ids)!.f1).toBe(1);

    // The weight is the ranking score when the engine exposes it: a pair with
    // a saturated probability but a negative weight must not be merged at a
    // positive cut.
    const weighted: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.99, probability: 0.99, weight: -3 },
      { leftId: 2, rightId: 3, score: 0.99, probability: 0.99, weight: 2 },
    ];
    const clusters = predictedClusters(weighted, 4, 0);
    const grouped = clusters.get('pred_2')?.memberIds ?? [];
    expect(clusters.size).toBe(3);
    expect(
      grouped.length === 2 ||
        [...clusters.values()].some((c) => c.memberIds.length === 2 && c.memberIds.includes(2)),
    ).toBe(true);
    const merged = [...clusters.values()].filter((c) => c.memberIds.length === 2);
    expect(merged).toHaveLength(1);
    expect(merged[0]!.memberIds).toEqual([2, 3]);
  });

  it('ignores out-of-range, self and mirrored pairs', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 1, rightId: 0, score: 0.9 },
      { leftId: 2, rightId: 2, score: 0.9 },
      { leftId: -1, rightId: 3, score: 0.9 },
      { leftId: 4, rightId: 0, score: 0.9 },
    ];
    const point = bestClusterPoint(pairs, 4, labels, ids)!;
    expect(point.precision).toBe(1);
    // The recovered pair makes two of four records exactly right and gives the
    // other two a partial recall of one half.
    expect(point.recall).toBeCloseTo(0.75, 12);
  });

  it('returns null when nothing can be scored', () => {
    expect(bestClusterPoint([], 0, labels, ids)).toBeNull();
    expect(bestClusterPoint([], 4, new Map(), ids)).toBeNull();
    // A wrong merge is penalised, not ignored: one cross-cluster edge leaves
    // precision 0.75 and recall 0.5, so B-cubed F1 is 0.6 rather than a tie
    // with the empty clustering.
    const cross: MatchPair[] = [{ leftId: 0, rightId: 2, score: 0.9 }];
    const point = bestClusterPoint(cross, 4, labels, ids)!;
    expect(point.precision).toBeCloseTo(0.75, 12);
    expect(point.recall).toBeCloseTo(0.5, 12);
    expect(point.f1).toBeCloseTo(0.6, 12);
  });
});

describe('clustering maps and the product metric', () => {
  it('puts every record in exactly one predicted cluster, singletons included', () => {
    const pairs: MatchPair[] = [{ leftId: 0, rightId: 1, score: 0.9 }];
    const clusters = predictedClusters(pairs, 4, 0.5);
    const members = [...clusters.values()].flatMap((c) => c.memberIds).sort((a, b) => a - b);
    expect(members).toEqual([0, 1, 2, 3]);
    expect(clusters.size).toBe(3);
  });

  it('builds reference clusters from labels and skips unlabelled records', () => {
    const clusters = referenceClusters(labels, [...ids, 'z']);
    expect(clusters.size).toBe(2);
    expect([...clusters.values()].map((c) => c.memberIds)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it('agrees with the product evaluator at the same cut', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 1, rightId: 2, score: 0.6 },
      { leftId: 0, rightId: 2, score: 0.6 },
      { leftId: 2, rightId: 3, score: 0.3 },
    ];
    const point = bestClusterPoint(pairs, 4, labels, ids)!;
    const metrics = clusterMetricsAt(pairs, 4, point.threshold, labels, ids);
    expect(metrics.bCubedF1).toBeCloseTo(point.f1, 12);
    expect(metrics.bCubedPrecision).toBeCloseTo(point.precision, 12);
    expect(metrics.bCubedRecall).toBeCloseTo(point.recall, 12);
    expect(metrics.totalRecords).toBe(4);
  });

  it('scores an exact clustering as perfect on the full metric set', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 2, rightId: 3, score: 0.8 },
    ];
    const metrics = clusterMetricsAt(pairs, 4, 0.5, labels, ids);
    expect(metrics.pairwiseF1).toBe(1);
    expect(metrics.bCubedF1).toBe(1);
    expect(metrics.clusterF1).toBe(1);
    expect(metrics.adjustedRandIndex).toBe(1);
  });
});
