/**
 * Chance-agreement sampling shared by the in-memory estimator.
 *
 * The sample has to be deterministic, uniform over record ids and independent
 * of file order; and it has to skip self-pairs in dedupe while offsetting the
 * right pool in linkage, or `u` would be measured on pairs that are not
 * "nothing selected for agreement".
 */
import { describe, it, expect } from 'vitest';
import { chanceLevelRows, sampleChancePairs } from '../../pipeline/chance-sample.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
import type { RawRecord } from '../../types/core.js';

const specs: ComparisonSpec[] = [
  {
    field: 'name',
    scorerName: 'jaro_winkler',
    levels: [
      { label: 'exact_match', threshold: 0.99 },
      { label: 'weak_match', threshold: 0.5 },
    ],
  },
];

describe('sampleChancePairs', () => {
  it('returns every pair when the product is smaller than the budget', () => {
    expect(sampleChancePairs(2, 2, 200, true)).toStrictEqual([
      { leftId: 0, rightId: 1 },
      { leftId: 1, rightId: 0 },
    ]);
  });

  it('returns a deterministic, unique sample of the requested size', () => {
    const first = sampleChancePairs(600, 600, 50, true);
    const second = sampleChancePairs(600, 600, 50, true);
    expect(first).toHaveLength(50);
    expect(first).toStrictEqual(second);
    const keys = new Set(first.map((pair) => `${pair.leftId}:${pair.rightId}`));
    expect(keys.size).toBe(50);
    for (const pair of first) {
      expect(pair.leftId).toBeGreaterThanOrEqual(0);
      expect(pair.leftId).toBeLessThan(600);
      expect(pair.rightId).toBeGreaterThanOrEqual(0);
      expect(pair.rightId).toBeLessThan(600);
      expect(pair.leftId).not.toBe(pair.rightId);
    }
  });

  it('draws over the whole product instead of a record-level block', () => {
    const sample = sampleChancePairs(600, 600, 200, true);
    const leftIds = new Set(sample.map((pair) => pair.leftId));
    const rightIds = new Set(sample.map((pair) => pair.rightId));
    // A 200-per-side record cross would touch at most 200 ids per side and
    // correlate them; independent pair draws cover almost all of them.
    expect(leftIds.size).toBeGreaterThan(150);
    expect(rightIds.size).toBeGreaterThan(150);
  });

  it('keeps the independent-pair draw deterministic on small products too', () => {
    const sample = sampleChancePairs(10, 10, 20, false);
    expect(sample).toHaveLength(20);
    expect(new Set(sample.map((pair) => `${pair.leftId}:${pair.rightId}`)).size).toBe(20);
    expect(sampleChancePairs(10, 10, 20, false)).toStrictEqual(sample);
  });

  it('returns no pair when either pool is empty', () => {
    expect(sampleChancePairs(0, 10, 10, false)).toStrictEqual([]);
    expect(sampleChancePairs(10, 0, 10, false)).toStrictEqual([]);
  });
});

describe('chanceLevelRows', () => {
  it('excludes self-pairs in a dedupe pool', () => {
    const records: RawRecord[] = [{ name: 'alpha' }, { name: 'beta' }, { name: 'gamma' }];
    const rows = chanceLevelRows(records, records, specs, undefined, undefined, 0, true);
    // 3 records -> 6 ordered pairs, all distinct.
    expect(rows).toHaveLength(6);
  });

  it('pairs left and right pools with the right offset in linkage', () => {
    const left: RawRecord[] = [{ name: 'alpha' }, { name: 'beta' }];
    const right: RawRecord[] = [{ name: 'alpha' }, { name: 'gamma' }];
    const rows = chanceLevelRows(left, right, specs, undefined, undefined, left.length, false);
    expect(rows).toHaveLength(4);
    // Only the alpha/alpha pair agrees; the other three disagree.
    const exact = rows.filter((row) => row[0] === 0);
    expect(exact).toHaveLength(1);
  });

  it('returns an empty sample when no pair can be drawn', () => {
    const single: RawRecord[] = [{ name: 'only' }];
    expect(chanceLevelRows(single, single, specs, undefined, undefined, 0, true)).toStrictEqual([]);
  });
});
