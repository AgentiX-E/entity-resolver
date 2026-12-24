import { describe, it, expect } from 'vitest';
import { bestClusterPoint } from '../lib/cluster-metrics.js';
import { renderMergePolicyMarkdown } from '../suites/merge-policy.js';
import type { MergePolicyRow } from '../suites/merge-policy.js';

const labels = new Map([
  ['a', 'X'],
  ['b', 'X'],
  ['c', 'Y'],
]);
const ids = ['a', 'b', 'c'];

const pairLabels = new Map([
  ['a', 'X'],
  ['b', 'X'],
  ['c', 'Y'],
  ['d', 'Y'],
]);
const pairIds = ['a', 'b', 'c', 'd'];

describe('bestClusterPoint merge policy', () => {
  // A true pair (0,1) ranked above a false bridge (1,2), and another true pair
  // (2,3) ranked below it. Connected components must either stop before the
  // bridge (losing 2 and 3) or cross it (merging the two entities); greedy
  // matching spends 1 on its true partner and still pairs 2 with 3.
  const bridge = [
    { leftId: 0, rightId: 1, score: 0.95 },
    { leftId: 1, rightId: 2, score: 0.9 },
    { leftId: 2, rightId: 3, score: 0.85 },
  ];

  it('connected components cannot recover both entities past the bridge', () => {
    const point = bestClusterPoint(bridge, 4, pairLabels, pairIds);
    expect(point).not.toBeNull();
    // At cut 0.95: {0,1} is right, 2 and 3 are singletons — recall 0.75.
    expect(point!.threshold).toBe(0.95);
    expect(point!.precision).toBeCloseTo(1, 10);
    expect(point!.recall).toBeCloseTo(0.75, 10);
    expect(point!.f1).toBeCloseTo(6 / 7, 10);
  });

  it('unique matching skips the blocked bridge and still pairs 2 with 3', () => {
    const point = bestClusterPoint(bridge, 4, pairLabels, pairIds, { mergePolicy: 'unique' });
    expect(point).not.toBeNull();
    expect(point!.f1).toBeCloseTo(1, 10);
    expect(point!.threshold).toBe(0.85);
  });

  it('never splits a tie group when greedy matching scans a rank', () => {
    const tied = [
      { leftId: 0, rightId: 1, score: 0.5 },
      { leftId: 0, rightId: 2, score: 0.5 },
    ];
    const point = bestClusterPoint(tied, 3, labels, ids, { mergePolicy: 'unique' });
    expect(point).not.toBeNull();
    expect(point!.threshold).toBe(0.5);
    // One pair accepted, the third record stays a singleton: B³ = 1 here.
    expect(point!.f1).toBeCloseTo(1, 10);
  });

  it('picks the same greedy tie winner regardless of input order', () => {
    const tied = [
      { leftId: 0, rightId: 1, score: 0.5 },
      { leftId: 0, rightId: 2, score: 0.5 },
    ];
    const a = bestClusterPoint(tied, 3, labels, ids, { mergePolicy: 'unique' });
    const b = bestClusterPoint([...tied].reverse(), 3, labels, ids, { mergePolicy: 'unique' });
    expect(b).toStrictEqual(a);
  });
});

describe('renderMergePolicyMarkdown', () => {
  it('renders every cell, the mean delta and the at-cut reading', () => {
    const metrics = { f1: 0.7, precision: 0.8, recall: 0.6 };
    const rows: MergePolicyRow[] = [
      {
        dataset: 'WDC-Products-Multi',
        pairs: 1000,
        baselineBest: { ...metrics, threshold: 2.5 },
        uniqueBest: { ...metrics, f1: 0.75, threshold: 2.4 },
        deltaBestF1: 0.05,
        baselineAtCut: metrics,
        uniqueAtCut: { ...metrics, f1: 0.72 },
        deltaAtCutF1: 0.02,
        cut: 2.5,
        cutProbability: 0.849,
        elapsedMs: 10,
      },
      {
        dataset: 'WDC-Products-Multi-20cc',
        pairs: 2000,
        baselineBest: { ...metrics, threshold: 2.1 },
        uniqueBest: { ...metrics, f1: 0.69, threshold: 2.0 },
        deltaBestF1: -0.01,
        baselineAtCut: metrics,
        uniqueAtCut: { ...metrics, f1: 0.71 },
        deltaAtCutF1: 0.01,
        cut: 2.1,
        cutProbability: 0.811,
        elapsedMs: 20,
      },
    ];
    const md = renderMergePolicyMarkdown(rows);
    expect(md).toContain(
      '| Split | Pairs | CC best B³ | Unique best B³ | Δ best | CC at cut | Unique at cut | Δ at cut | Unique P / R |',
    );
    expect(md).toContain(
      '| WDC-Products-Multi | 1000 | 0.7000 | 0.7500 | +0.0500 | 0.7000 | 0.7200 | +0.0200 | 0.8000 / 0.6000 |',
    );
    expect(md).toContain('Mean ΔB³ best +0.0200 (1/2 cells) and at cut +0.0150 (2/2 cells).');
  });
});
