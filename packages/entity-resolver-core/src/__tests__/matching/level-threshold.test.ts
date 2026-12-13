// Level threshold resolution.
//
// Configs are plain JSON at runtime, so a level can arrive without a numeric
// `threshold`. Both scoring paths must agree on the substitute: previously the
// in-memory matcher compared against `undefined` (never matching) and the SQL
// generator interpolated the literal `undefined` into the query, which DuckDB
// rejected with `Referenced column "undefined" not found in FROM clause`.
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_LEVEL_THRESHOLD,
  resolveLevelThreshold,
  generateComparisonVectors,
} from '../../matching/comparison.js';
import { buildComparisonQuery } from '../../matching/sql-comparison.js';
import type { ComparisonSpec } from '../../matching/comparison.js';

const metadata = new Map();

describe('resolveLevelThreshold', () => {
  it('keeps a declared threshold', () => {
    expect(resolveLevelThreshold({ threshold: 0.93 })).toBe(0.93);
  });

  it('defaults when the threshold is missing', () => {
    expect(resolveLevelThreshold({})).toBe(DEFAULT_LEVEL_THRESHOLD);
  });

  it('defaults when the threshold is not a finite number', () => {
    expect(resolveLevelThreshold({ threshold: Number.NaN })).toBe(DEFAULT_LEVEL_THRESHOLD);
    expect(resolveLevelThreshold({ threshold: Number.POSITIVE_INFINITY })).toBe(
      DEFAULT_LEVEL_THRESHOLD,
    );
    expect(resolveLevelThreshold({ threshold: '0.9' as unknown as number })).toBe(
      DEFAULT_LEVEL_THRESHOLD,
    );
  });

  it('treats a zero threshold as a real threshold', () => {
    expect(resolveLevelThreshold({ threshold: 0 })).toBe(0);
  });
});

describe('threshold-less level', () => {
  const spec = {
    field: 'name',
    scorerName: 'jaro_winkler',
    levels: [{ label: 'match' }],
  } as unknown as ComparisonSpec;

  it('matches in the in-memory path at the default threshold', () => {
    const vectors = generateComparisonVectors(
      { name: 'alice' },
      { name: 'alice' },
      [spec],
      metadata,
    );
    expect(vectors[0]?.level).toBe('match');
  });

  it('does not match clearly dissimilar values', () => {
    const vectors = generateComparisonVectors(
      { name: 'alice' },
      { name: 'zzzzz' },
      [spec],
      metadata,
    );
    expect(vectors[0]?.level).toBe('not_match');
  });

  it('renders the default into SQL instead of the literal undefined', () => {
    const sql = buildComparisonQuery({ comparisons: [spec] });

    expect(sql).not.toContain('undefined');
    expect(sql).toContain(`>= ${DEFAULT_LEVEL_THRESHOLD}`);
  });
});
