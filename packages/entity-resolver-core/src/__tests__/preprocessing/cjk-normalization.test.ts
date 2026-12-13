/**
 * CJK / fullwidth normalisation branches.
 *
 * The mapping loops in `normalizeCJK` distinguish five code-point ranges plus
 * astral characters, and NFKC absorbs most of the work — these tests pin the
 * ranges that only appear in real CJK data.
 */
import { describe, it, expect } from 'vitest';
import { normalizeCJK, repairUnicode } from '../../preprocessing/cleaner.js';

describe('normalizeCJK', () => {
  it('folds fullwidth ASCII and the ideographic space', () => {
    expect(normalizeCJK('ＡＢＣ\u3000１２３')).toBe('ABC 123');
  });

  it('folds fullwidth symbols in the currency block', () => {
    expect(normalizeCJK('￠￡')).toBe('¢£');
  });

  it('folds halfwidth katakana to hiragana', () => {
    // NFKC expands halfwidth katakana, then the katakana→hiragana step folds it.
    expect(normalizeCJK('ｱｲｳ')).toBe('あいう');
  });

  it('leaves fullwidth katakana intact as hiragana', () => {
    expect(normalizeCJK('コンピュータ')).toBe('こんぴゅーた');
  });

  it('preserves astral characters instead of splitting surrogates', () => {
    const text = '😀 東京';
    expect(normalizeCJK(text)).toBe('😀 東京');
  });

  it('strips control characters and trims', () => {
    expect(normalizeCJK('\u0000  東京  \u0007')).toBe('東京');
  });

  it('is idempotent', () => {
    const once = normalizeCJK('Ｍｉｃｒｏｓｏｆｔ株式会社');
    expect(normalizeCJK(once)).toBe(once);
  });

  it('returns an empty string unchanged', () => {
    expect(normalizeCJK('')).toBe('');
  });
});

describe('repairUnicode', () => {
  it('drops lone surrogates that cannot round-trip as UTF-8', () => {
    expect(repairUnicode('ab\uD800cd')).toBe('abcd');
    expect(repairUnicode('ab\uDC00cd')).toBe('abcd');
  });

  it('keeps a well-formed surrogate pair intact', () => {
    expect(repairUnicode('a😀b')).toBe('a😀b');
  });

  it('repairs mojibake and drops replacement characters', () => {
    expect(repairUnicode('FranÃ§ois')).toBe('François');
    expect(repairUnicode('a\uFFFDb')).toBe('ab');
  });

  it('keeps well-formed text untouched', () => {
    expect(repairUnicode('東京タワー 😀')).toBe('東京タワー 😀');
  });
});
