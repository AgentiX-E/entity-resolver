/**
 * Pinyin transliteration matching.
 *
 * The Chinese-variants linkage corpus writes one identity four ways — Hanzi,
 * Traditional characters, pinyin with family name last, and reordered pinyin —
 * plus homophones and misspelled pinyin. These tests pin the phonetic bridge
 * itself: deterministic readings, the two comparison keys (concatenated pinyin
 * and unit set), and the boundaries where there is no evidence.
 */
import { describe, it, expect } from 'vitest';
import { cjkPinyinSimilarity, pinyinReadings } from '../../preprocessing/pinyin.js';

describe('pinyinReadings', () => {
  it('returns the primary reading first', () => {
    expect(pinyinReadings('张')?.[0]).toBe('zhang');
    expect(pinyinReadings('伟')?.[0]).toBe('wei');
  });

  it('keeps alternative readings for polyphonic characters', () => {
    const readings = pinyinReadings('重');
    expect(readings).toContain('zhong');
    expect(readings).toContain('chong');
    expect(readings?.[0]).toBe('zhong');
  });

  it('returns undefined for characters outside the table', () => {
    expect(pinyinReadings('A')).toBeUndefined();
    expect(pinyinReadings('🙂')).toBeUndefined();
  });
});

describe('cjkPinyinSimilarity', () => {
  it('links a name across scripts and name orders', () => {
    expect(cjkPinyinSimilarity('张伟', '張偉')).toBe(1);
    expect(cjkPinyinSimilarity('张伟', 'Zhang Wei')).toBe(1);
    expect(cjkPinyinSimilarity('张伟', 'Wei Zhang')).toBe(1);
    expect(cjkPinyinSimilarity('张伟', 'ZHANG WEI')).toBe(1);
  });

  it('matches homophones and tolerable pinyin typos', () => {
    expect(cjkPinyinSimilarity('张玮', '张伟')).toBe(1);
    expect(cjkPinyinSimilarity('张玮', 'Zhang Wei')).toBe(1);
    // A transliteration typo ("Chengdou" for Chengdu) keeps a high score
    // rather than collapsing to zero.
    expect(cjkPinyinSimilarity('成都', 'Chengdou')).toBeGreaterThan(0.8);
  });

  it('scores different names low', () => {
    expect(cjkPinyinSimilarity('李娜', '张伟')).toBeCloseTo(0.125, 6);
    expect(cjkPinyinSimilarity('张伟', '李娜')).toBeCloseTo(0.125, 6);
  });

  it('is symmetric over a sample of mixed-script pairs', () => {
    const values = [
      '张伟',
      '張偉',
      'Zhang Wei',
      'Wei Zhang',
      '张玮',
      '李娜',
      '北京星辰科技',
      'Beijing Xingchen Keji',
      '---',
      '',
    ];
    for (const a of values) {
      for (const b of values) {
        expect(cjkPinyinSimilarity(a, b)).toBeCloseTo(cjkPinyinSimilarity(b, a), 12);
        const score = cjkPinyinSimilarity(a, b);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      }
    }
  });

  it('returns 1 for identical non-empty values and 0 for empty input', () => {
    expect(cjkPinyinSimilarity('张伟', '张伟')).toBe(1);
    expect(cjkPinyinSimilarity(42, 42)).toBe(1);
    expect(cjkPinyinSimilarity('', '')).toBe(0);
    expect(cjkPinyinSimilarity('   ', '张伟')).toBe(0);
    expect(cjkPinyinSimilarity('张伟', '  ')).toBe(0);
  });

  it('returns 0 when either side is absent', () => {
    expect(cjkPinyinSimilarity(null, '张伟')).toBe(0);
    expect(cjkPinyinSimilarity('张伟', undefined)).toBe(0);
    expect(cjkPinyinSimilarity(undefined, undefined)).toBe(0);
  });

  it('returns 0 when neither side has phonetic units', () => {
    expect(cjkPinyinSimilarity('---', '...')).toBe(0);
    expect(cjkPinyinSimilarity('---', '张伟')).toBe(0);
    expect(cjkPinyinSimilarity('张伟', '---')).toBe(0);
  });

  it('keeps composed Hangul syllables when normalising', () => {
    // Both sides differ so normalisation actually runs on Hangul characters.
    expect(cjkPinyinSimilarity('한국', '한글')).toBeCloseTo(0.5, 6);
  });

  it('treats Latin words and digits as whole phonetic units', () => {
    expect(cjkPinyinSimilarity('John Smith', 'JohnSmith')).toBe(1);
    expect(cjkPinyinSimilarity('ABC 123', '123 ABC')).toBe(1);
    // A word adjacent to Hanzi is flushed before the character unit.
    expect(cjkPinyinSimilarity('Zhang张伟', 'Zhang Wei Zhang')).toBeGreaterThan(0.5);
  });

  it('bounds polyphonic combinations instead of exploding', () => {
    // Four characters with 2-3 readings each would be 36 combinations without
    // the enumeration cap. The primary reading still matches.
    expect(cjkPinyinSimilarity('重长重长', 'zhongzhangzhongzhang')).toBe(1);
    expect(cjkPinyinSimilarity('重长', 'chongzhang')).toBe(1);
  });

  it('folds fullwidth and accented Latin spellings', () => {
    expect(cjkPinyinSimilarity('Ｚｈａｎｇ Ｗｅｉ', 'Zhang Wei')).toBe(1);
    expect(cjkPinyinSimilarity('Müller', 'Muller')).toBe(1);
  });
});
