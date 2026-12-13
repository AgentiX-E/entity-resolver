/**
 * SQL comparison result alignment.
 *
 * Engines return join results in plan-dependent order, so the parser must expose
 * pair identity; anything that zips vectors with a candidate list positionally
 * ends up scoring the wrong pair.
 */
import { describe, it, expect } from 'vitest';
import {
  pairKey,
  parseComparisonRows,
  parseComparisonRowsWithIds,
} from '../../matching/sql-comparison.js';
import type { ComparisonSpec } from '../../matching/comparison.js';

const comparisons: ComparisonSpec[] = [
  {
    field: 'name',
    scorerName: 'exact',
    levels: [
      { label: 'exact_match', threshold: 0.9 },
      { label: 'not_match', threshold: 0 },
    ],
  },
  {
    field: 'city',
    scorerName: 'jaccard',
    levels: [{ label: 'partial', threshold: 0.5 }],
  },
];

describe('pairKey', () => {
  it('encodes both ids so distinct pairs never collide', () => {
    expect(pairKey(1, 2)).toBe('1:2');
    expect(pairKey(1, 2)).not.toBe(pairKey(2, 1));
    expect(pairKey(11, 2)).not.toBe(pairKey(1, 12));
  });
});

describe('parseComparisonRowsWithIds', () => {
  it('keeps the pair ids alongside the parsed vectors', () => {
    const parsed = parseComparisonRowsWithIds(
      [
        {
          left_id: 7,
          right_id: 9,
          name__score: 1,
          name__level: 'exact_match',
          city__score: 0.6,
          city__level: 'partial',
        },
      ],
      comparisons,
    );

    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.leftId).toBe(7);
    expect(parsed[0]!.rightId).toBe(9);
    expect(parsed[0]!.vectors.map((v) => `${v.field}:${v.level}`)).toStrictEqual([
      'name:exact_match',
      'city:partial',
    ]);
    expect(parsed[0]!.vectors[0]!.score).toBe(1);
    expect(parsed[0]!.vectors[0]!.scorer).toBe('exact');
  });

  it('falls back to not_match when the level column is absent', () => {
    const parsed = parseComparisonRowsWithIds(
      [{ left_id: 1, right_id: 2, name__score: 0.4 }],
      [comparisons[0]!],
    );
    expect(parsed[0]!.vectors[0]!.level).toBe('not_match');
  });

  it('coerces non-finite scores to 0', () => {
    const parsed = parseComparisonRowsWithIds(
      [{ left_id: 1, right_id: 2, name__score: Number.NaN, name__level: 'not_match' }],
      [comparisons[0]!],
    );
    expect(parsed[0]!.vectors[0]!.score).toBe(0);
  });

  it('preserves the row order the database returned', () => {
    const parsed = parseComparisonRowsWithIds(
      [
        { left_id: 5, right_id: 6 },
        { left_id: 1, right_id: 2 },
      ],
      [comparisons[0]!],
    );
    expect(parsed.map((p) => pairKey(p.leftId, p.rightId))).toStrictEqual(['5:6', '1:2']);
  });

  it('produces one vector per comparison spec and no extra fields', () => {
    const parsed = parseComparisonRowsWithIds([{ left_id: 0, right_id: 1 }], comparisons);
    expect(parsed[0]!.vectors).toHaveLength(comparisons.length);
  });

  it('returns an empty array for no rows', () => {
    expect(parseComparisonRowsWithIds([], comparisons)).toStrictEqual([]);
  });
});

describe('parseComparisonRows', () => {
  it('returns only the vectors, in row order', () => {
    const rows = parseComparisonRows(
      [
        { left_id: 3, right_id: 4, name__score: 1, name__level: 'exact_match' },
        { left_id: 1, right_id: 2, name__score: 0, name__level: 'not_match' },
      ],
      [comparisons[0]!],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]![0]!.level).toBe('exact_match');
    expect(rows[1]![0]!.level).toBe('not_match');
  });
});
