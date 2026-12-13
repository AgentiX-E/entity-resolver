/**
 * Diagnostics on incomplete inputs.
 *
 * The waterfall and ROC helpers are usually fed trained parameters and fully
 * labelled pairs. These cases cover what happens when a comparison level was
 * never seen during training, when a pair id has no label mapping, and when the
 * ground truth or the score sweep is empty.
 */
import { describe, it, expect } from 'vitest';
import {
  buildWaterfallChart,
  computeROCCurve,
  computeTFAdjustmentSplink,
  extractMUParameters,
} from '../../fellegi-sunter/diagnostics.js';
import type { FSParameters } from '../../fellegi-sunter/parameters.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
import type { ScoredPair } from '../../types/core.js';

const params: FSParameters = {
  lambda: 0.5,
  mProbabilities: new Map([['name:exact', 0.95]]),
  uProbabilities: new Map([['name:exact', 0.02]]),
};

const comparisons: readonly ComparisonSpec[] = [
  {
    field: 'name',
    scorerName: 'jaro_winkler',
    levels: [
      { label: 'exact', threshold: 0.95 },
      { label: 'unseen', threshold: 0.6 },
    ],
  },
];

describe('buildWaterfallChart — untrained levels', () => {
  it('falls back to the neutral m/u prior for a level EM never saw', () => {
    const chart = buildWaterfallChart(
      0,
      1,
      [
        { field: 'name', level: 'exact', score: 1, scorer: 'jaro_winkler' },
        { field: 'name', level: 'unseen', score: 0.7, scorer: 'jaro_winkler' },
      ],
      params,
      0.5,
    );
    expect(chart.bars).toHaveLength(2);
    // log2(0.9 / 0.1) ≈ 3.17 for the untrained level.
    const unseen = chart.bars.find((b) => b.field === 'name' && b.level === 'unseen');
    expect(unseen?.weight).toBeCloseTo(Math.log2(0.9 / 0.1), 2);
  });

  it('reports the trained weight for a known level', () => {
    const chart = buildWaterfallChart(
      0,
      1,
      [{ field: 'name', level: 'exact', score: 1, scorer: 'jaro_winkler' }],
      params,
      0.5,
    );
    expect(chart.bars[0]?.weight).toBeCloseTo(Math.log2(0.95 / 0.02), 2);
  });
});

describe('extractMUParameters', () => {
  it('substitutes the neutral prior for levels missing from the parameters', () => {
    const points = extractMUParameters(params, comparisons);
    const unseen = points.find((p) => p.level === 'unseen');
    expect(unseen?.mProbability).toBeCloseTo(0.9, 6);
    expect(unseen?.uProbability).toBeCloseTo(0.1, 6);
  });
});

describe('computeROCCurve — incomplete labelling', () => {
  const pairs: ScoredPair[] = [
    { leftId: 0, rightId: 1, score: 0.9, probability: 0.9 },
    { leftId: 1, rightId: 2, score: 0.4, probability: 0.4 },
  ];

  it('maps ids through the label lists and falls back to the raw id', () => {
    const curve = computeROCCurve(pairs, new Set(['a|1']), ['a'], []);
    expect(curve.points.length).toBeGreaterThan(0);
    // The 0.9 pair maps to 'a|1', which is in the ground truth.
    expect(curve.points[0]?.truePositiveRate).toBe(1);
  });

  it('treats an empty ground truth as perfect recall and zero precision', () => {
    const curve = computeROCCurve(pairs, new Set<string>(), [], []);
    // No positive exists, so TPR is defined as 1 and every prediction is a FP.
    expect(curve.points.every((p) => p.truePositiveRate === 1)).toBe(true);
    expect(curve.points[0]?.precision).toBe(0);
  });

  it('returns an empty curve for an empty pair list', () => {
    const curve = computeROCCurve([], new Set(['a|b']), ['a'], ['b']);
    expect(curve.points).toStrictEqual([]);
    expect(curve.aucROC).toBe(0);
  });
});

describe('computeTFAdjustmentSplink', () => {
  it('returns a neutral multiplier without a usable frequency', () => {
    expect(computeTFAdjustmentSplink(0, 0, 100, 0.01)).toBe(1);
    expect(computeTFAdjustmentSplink(1, 1, 0, 0.01)).toBe(1);
  });

  it('returns a neutral multiplier when the base u-probability is zero', () => {
    expect(computeTFAdjustmentSplink(50, 40, 100, 0)).toBe(1);
  });

  it('raises u for a common value and clamps at the floor', () => {
    const common = computeTFAdjustmentSplink(90, 80, 100, 0.001);
    expect(common).toBeGreaterThanOrEqual(0.01);
    // Rare value: the adjustment stays near 1 but never below the floor.
    const rare = computeTFAdjustmentSplink(1, 0, 100, 0.001);
    expect(rare).toBeGreaterThanOrEqual(0.01);
    expect(rare).toBeLessThan(common);
  });

  it('honours the left-frequency-only mode', () => {
    expect(computeTFAdjustmentSplink(10, 90, 100, 0.001, { useGreatest: false })).toBeLessThan(
      computeTFAdjustmentSplink(10, 90, 100, 0.001),
    );
  });
});
