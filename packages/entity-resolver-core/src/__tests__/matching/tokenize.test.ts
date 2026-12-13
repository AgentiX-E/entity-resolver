/**
 * The shared tokenisation rule.
 *
 * Every token-level comparison means "the same tokens on both backends" only
 * if there is exactly one rule. These tests pin the rule itself: the SQL side
 * is asserted separately, against this function's output, in
 * `packages/entity-resolver-node/src/__tests__/sql-idf-cosine.test.ts`.
 */
import { describe, it, expect } from 'vitest';
import { comparisonTokens } from '../../matching/tokenize.js';

describe('comparisonTokens', () => {
  it('treats punctuation runs as one separator and keeps the words', () => {
    expect(comparisonTokens('Canon (SD500), "Silver" — 7.1MP')).toEqual([
      'canon',
      'sd500',
      'silver',
      '7',
      '1mp',
    ]);
  });

  it('folds diacritics so one catalogue spelling matches another', () => {
    // DBLP-ACM carries the case that motivated this: one side writes "Müller",
    // the other "Muller", and 470 accented characters appear on one side only.
    expect(comparisonTokens('Müller')).toEqual(['muller']);
    expect(comparisonTokens('Jörg')).toEqual(['jorg']);
    expect(comparisonTokens('Café')).toEqual(['cafe']);
    expect(comparisonTokens('Müller')).toEqual(comparisonTokens('Muller'));
  });

  it('keeps CJK text instead of deleting it', () => {
    // An ASCII rule turned every CJK title into no tokens at all, which read as
    // "no evidence" for a pair the engine simply refused to read.
    expect(comparisonTokens('中文 标题')).toEqual(['中文', '标题']);
    expect(comparisonTokens('Canon 中文 SD500')).toEqual(['canon', '中文', 'sd500']);
  });

  it('keeps digits, including those attached to units', () => {
    expect(comparisonTokens('7.1MP / 2GB')).toEqual(['7', '1mp', '2gb']);
    expect(comparisonTokens('SD-500')).toEqual(['sd', '500']);
  });

  it('returns no tokens for absent or blank values', () => {
    expect(comparisonTokens(null)).toEqual([]);
    expect(comparisonTokens(undefined)).toEqual([]);
    expect(comparisonTokens('')).toEqual([]);
    expect(comparisonTokens('  ,.;  ')).toEqual([]);
  });

  it('stringifies non-string values rather than dropping them', () => {
    expect(comparisonTokens(42)).toEqual(['42']);
    expect(comparisonTokens(true)).toEqual(['true']);
  });

  it('never returns an empty token', () => {
    const tokens = comparisonTokens('  a -- b,,c  ');
    expect(tokens).toEqual(['a', 'b', 'c']);
    expect(tokens).not.toContain('');
  });
});
