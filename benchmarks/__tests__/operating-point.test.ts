/**
 * Tests for the operating-point search.
 *
 * The search replaces a fixed threshold grid, so what has to hold is: it finds
 * the best achievable F1 for a given score distribution, it never splits ties,
 * it collapses duplicate predictions, and it is invariant to the order the
 * pairs arrive in. Each test below is written against a distribution that a
 * grid would mis-score.
 */
import { describe, it, expect } from 'vitest';
import {
  bestOperatingPoint,
  bestKeyedPoint,
  computeMetrics,
  keyedAtThreshold,
  pairKey,
} from '../lib/metrics.js';
import type { MatchPair } from '../lib/types.js';

/** Build a pair list from `[left, right, score]` triples. */
function pairs(rows: Array<[number, number, number]>): MatchPair[] {
  return rows.map(([leftId, rightId, score]) => ({ leftId, rightId, score }));
}

const ids = ['0', '1', '2', '3', '4', '5'];

function truth(...keys: string[]): Set<string> {
  return new Set(keys);
}

describe('bestOperatingPoint', () => {
  it('finds an optimum that a 0.05 grid cannot express', () => {
    // Scores cluster between 0.95 and 1.0, the shape DBLP-ACM's posterior
    // takes. The only useful cuts are inside that band, so every grid point at
    // or below 0.95 yields the same prediction set.
    const gt = truth('0|3', '1|4', '2|5');
    const candidate = pairs([
      [0, 3, 0.9999],
      [1, 4, 0.998],
      [2, 5, 0.99],
      [0, 4, 0.97],
      [1, 5, 0.96],
    ]);

    const point = bestOperatingPoint(candidate, gt, ids, ids, 0.5);

    // Cutting at 0.99 keeps the three true pairs and nothing else...
    expect(point.metrics.f1).toBe(1);
    // ...whereas every grid point at or below 0.95 keeps all five pairs. This
    // is the defect the search replaces: the grid reports 0.75 for a matcher
    // that can reach 1.0.
    expect(computeMetrics(candidate, gt, ids, ids, 0.95).f1).toBeCloseTo(0.75, 6);
    expect(computeMetrics(candidate, gt, ids, ids, 0.1).f1).toBeCloseTo(0.75, 6);
    // The reported cut sits inside the band, not on a grid line.
    expect(point.threshold).toBeGreaterThan(0.98);
    expect(point.threshold).toBeLessThan(1);
  });

  it('never splits a tie group', () => {
    // Two true pairs and two false pairs all score exactly 1.0 — the shape a
    // probability produces after saturating. A cut cannot take half of them,
    // so the reported point includes all four and F1 reflects that.
    const gt = truth('0|3', '1|4');
    const saturated = pairs([
      [0, 3, 1],
      [1, 4, 1],
      [0, 4, 1],
      [1, 5, 1],
    ]);

    const point = bestOperatingPoint(saturated, gt, ids, ids, 0.5);

    expect(point.metrics.predictedPairs).toBe(4);
    expect(point.metrics.f1).toBeCloseTo(0.6667, 4);
  });

  it('keeps full resolution when weights are present', () => {
    // Same ties in probability space, separable in weight space. The search is
    // expected to use the weight, because that is the scale the pipeline
    // actually computes.
    const gt = truth('0|3', '1|4');
    const weighted: MatchPair[] = [
      { leftId: 0, rightId: 3, score: 1, weight: 40 },
      { leftId: 1, rightId: 4, score: 1, weight: 38 },
      { leftId: 0, rightId: 4, score: 1, weight: 30 },
      { leftId: 1, rightId: 5, score: 1, weight: 29 },
    ];

    const point = bestOperatingPoint(weighted, gt, ids, ids, 0.5);

    expect(point.scale).toBe('weight');
    expect(point.threshold).toBe(38);
    expect(point.metrics.f1).toBe(1);
    expect(point.metrics.predictedPairs).toBe(2);
  });

  it('counts a pair emitted in both orientations once', () => {
    const gt = truth('0|3');
    const bothWays = pairs([
      [0, 3, 0.9],
      [3, 0, 0.9],
      [1, 4, 0.5],
    ]);

    const point = bestOperatingPoint(bothWays, gt, ids, ids, 0.3);

    expect(point.metrics.predictedPairs).toBe(1);
    expect(point.metrics.f1).toBe(1);
  });

  it('is invariant to input order', () => {
    const gt = truth('0|3', '1|4');
    const forward = pairs([
      [0, 3, 0.9],
      [1, 4, 0.8],
      [2, 5, 0.7],
    ]);
    const reversed = [...forward].reverse();

    const a = bestOperatingPoint(forward, gt, ids, ids, 0.5);
    const b = bestOperatingPoint(reversed, gt, ids, ids, 0.5);

    expect(a.metrics).toEqual(b.metrics);
    expect(a.threshold).toBe(b.threshold);
  });

  it('falls back to the configured cut when nothing was scored', () => {
    const gt = truth('0|3');
    const point = bestOperatingPoint([], gt, ids, ids, 0.42);

    expect(point.metrics.predictedPairs).toBe(0);
    expect(point.metrics.recall).toBe(0);
    expect(point.threshold).toBe(0.42);
  });

  it('reports zero F1 when the ground truth is empty', () => {
    const point = bestOperatingPoint(pairs([[0, 3, 0.9]]), new Set(), ids, ids, 0.5);
    expect(point.metrics.f1).toBe(0);
  });
});

describe('bestKeyedPoint', () => {
  const empty = {
    precision: 0,
    recall: 0,
    f1: 0,
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: 0,
    predictedPairs: 0,
    truePairs: 0,
  };

  it('agrees with bestOperatingPoint on the same data', () => {
    const gt = truth('0|3', '1|4');
    const candidate = pairs([
      [0, 3, 0.9],
      [1, 4, 0.6],
      [2, 5, 0.4],
    ]);
    const indexed = bestOperatingPoint(candidate, gt, ids, ids, 0.5);
    const keyed = bestKeyedPoint(
      candidate.map((p) => ({ key: pairKey(ids[p.leftId]!, ids[p.rightId]!), score: p.score })),
      gt,
      empty,
      0.5,
    );

    expect(keyed.metrics).toEqual(indexed.metrics);
    expect(keyed.threshold).toBe(indexed.threshold);
  });

  it('scores a competitor that reports string ids', () => {
    const point = bestKeyedPoint(
      [
        { key: 'B|A', score: 0.99 },
        { key: 'C|A', score: 0.5 },
      ],
      truth('A|B'),
      empty,
      0.0001,
    );

    expect(point.metrics.f1).toBe(1);
    expect(point.metrics.predictedPairs).toBe(1);
  });
});

describe('keyedAtThreshold', () => {
  const truth = new Set(['a|b', 'c|d']);

  it('scores at the cut it was given, not at the best one available', () => {
    // Both true pairs sit far above 0.9; a pair at 0.6 is a false positive at
    // 0.5 and does not exist at 0.95. That difference is the whole point: a
    // gate acting at 0.5 cannot be judged by a sweep that decides at 0.95.
    const pairs = [
      { key: 'a|b', score: 0.99 },
      { key: 'c|d', score: 0.98 },
      { key: 'e|f', score: 0.6 },
    ];

    const atHalf = keyedAtThreshold(pairs, truth, 0.5);
    expect(atHalf.truePositives).toBe(2);
    expect(atHalf.falsePositives).toBe(1);
    expect(atHalf.predictedPairs).toBe(3);

    const atNinety = keyedAtThreshold(pairs, truth, 0.95);
    expect(atNinety.falsePositives).toBe(0);
    expect(atNinety.f1).toBe(1);
  });

  it('counts a missing true pair as a false negative at any cut', () => {
    const metrics = keyedAtThreshold([{ key: 'a|b', score: 0.9 }], truth, 0.5);
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falseNegatives).toBe(1);
    expect(metrics.recall).toBe(0.5);
  });

  it('keeps one row per pair when an orientation repeats', () => {
    const metrics = keyedAtThreshold(
      [
        { key: 'a|b', score: 0.9 },
        { key: 'b|a', score: 0.4 },
      ],
      truth,
      0.5,
    );
    // The higher score wins, so the pair is predicted once.
    expect(metrics.predictedPairs).toBe(1);
    expect(metrics.truePositives).toBe(1);
  });
});
