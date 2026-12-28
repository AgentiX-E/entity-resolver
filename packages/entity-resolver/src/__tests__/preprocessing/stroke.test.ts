/**
 * CJK glyph/stroke similarity — the visual signal.
 *
 * The stroke table supplies each character's stroke sequence; these tests pin
 * the sequence lookup boundaries, the character-level Levenshtein similarity
 * on known OCR-confusable pairs (`陈`/`阵`, `侯`/`候`, `未`/`末`), the sliding
 * alignment of different-length strings, script folding, and the blocking
 * expansion that lets a one-stroke pair share a token.
 */
import { describe, expect, it } from 'vitest';
import {
  CJK_STROKE_ALPHABET,
  CJK_STROKE_BLOCK_SIZE,
  CJK_STROKE_BLOCK_START,
  CJK_STROKE_SEQUENCES,
} from '../../preprocessing/cjk-stroke-dictionary.js';
import {
  cjkStrokeSimilarity,
  strokeBlockingText,
  strokeSequence,
} from '../../preprocessing/stroke.js';

describe('stroke dictionary', () => {
  it('covers every code point of the CJK Unified Ideographs block once', () => {
    expect(CJK_STROKE_BLOCK_START).toBe(0x4e00);
    expect(CJK_STROKE_BLOCK_SIZE).toBe(20_992);
    expect(CJK_STROKE_SEQUENCES).toHaveLength(CJK_STROKE_BLOCK_SIZE);
    expect(CJK_STROKE_ALPHABET).toHaveLength(25);
    expect(new Set(CJK_STROKE_ALPHABET).size).toBe(25);
  });

  it('reads known sequences and refuses everything else', () => {
    expect(strokeSequence('未')).toBe('wwaon');
    expect(strokeSequence('末')).toBe('wwaon');
    expect(strokeSequence('未')?.length).toBe(5);
    // More than one code point, an ASCII letter, a code point above the block,
    // a supplementary-plane ideograph and an empty field all have no sequence.
    expect(strokeSequence('陈明')).toBeUndefined();
    expect(strokeSequence('A')).toBeUndefined();
    expect(strokeSequence('🙂')).toBeUndefined();
    expect(strokeSequence('𠀀')).toBeUndefined();
    expect(strokeSequence('龥')).toBeUndefined();
    expect(strokeSequence('')).toBeUndefined();
  });
});

describe('cjkStrokeSimilarity', () => {
  it('returns 1 for identical non-empty values and 0 for missing or empty sides', () => {
    expect(cjkStrokeSimilarity('张伟', '张伟')).toBe(1);
    expect(cjkStrokeSimilarity(' ', ' ')).toBe(1);
    expect(cjkStrokeSimilarity(null, '张伟')).toBe(0);
    expect(cjkStrokeSimilarity('张伟', undefined)).toBe(0);
    expect(cjkStrokeSimilarity('', '张伟')).toBe(0);
    expect(cjkStrokeSimilarity('  ', '张伟')).toBe(0);
    expect(cjkStrokeSimilarity('Zhang', 'Zhang ')).toBe(1);
  });

  it('returns 0 when either side has no Hanzi character', () => {
    expect(cjkStrokeSimilarity('Zhang Wei', 'Zhang Wei')).toBe(1);
    expect(cjkStrokeSimilarity('Zhang Wei', 'Zhang Wai')).toBe(0);
    expect(cjkStrokeSimilarity('张伟', 'Zhang Wei')).toBe(0);
    expect(cjkStrokeSimilarity('🙂', '🙂🙂')).toBe(0);
  });

  it('folds Traditional characters to Simplified before comparing', () => {
    expect(cjkStrokeSimilarity('陈', '陳')).toBe(1);
    expect(cjkStrokeSimilarity('张伟', '張偉')).toBe(1);
  });

  it('scores characters by the edit distance of their stroke sequences', () => {
    // Identical stroke sequences: different characters that look the same.
    expect(cjkStrokeSimilarity('未', '末')).toBe(1);
    expect(cjkStrokeSimilarity('己', '已')).toBe(1);
    // OCR/radical pairs: 陈 (7 strokes) vs 阵 (6 strokes), distance 3/7.
    expect(cjkStrokeSimilarity('陈', '阵')).toBeCloseTo(1 - 3 / 7, 12);
    // One added stroke: 侯 vs 候, distance 1/10.
    expect(cjkStrokeSimilarity('侯', '候')).toBeCloseTo(0.9, 12);
    expect(cjkStrokeSimilarity('王', '玉')).toBeCloseTo(0.8, 12);
    // Word level averages the character scores (1 + 0.9) / 2.
    expect(cjkStrokeSimilarity('张侯', '张候')).toBeCloseTo(0.95, 12);
  });

  it('slides the shorter string to its best alignment in the longer one', () => {
    // 陈明 aligns at offset 1 inside 张陈明: (1 + 1) / 3.
    expect(cjkStrokeSimilarity('陈明', '张陈明')).toBeCloseTo(2 / 3, 12);
    expect(cjkStrokeSimilarity('张陈明', '陈明')).toBeCloseTo(2 / 3, 12);
    // 张伟 aligns at offset 0 inside 张伟明.
    expect(cjkStrokeSimilarity('张伟', '张伟明')).toBeCloseTo(2 / 3, 12);
  });

  it('ignores non-Hanzi characters around and between the Hanzi', () => {
    expect(cjkStrokeSimilarity('陈 明', '陈明')).toBe(1);
    expect(cjkStrokeSimilarity('陈明 (Chen)', '陈明')).toBe(1);
    expect(cjkStrokeSimilarity('张-伟', '张伟')).toBe(1);
    expect(cjkStrokeSimilarity('张伟', '张玮')).toBeCloseTo(0.8125, 12);
  });
});

describe('strokeBlockingText', () => {
  it('returns folded text unchanged when it has no Hanzi', () => {
    expect(strokeBlockingText('Yang Hui')).toBe('yang hui');
    expect(strokeBlockingText('ＡＢＣ')).toBe('abc');
    expect(strokeBlockingText('')).toBe('');
  });

  it('emits the stroke sequence and single-stroke deletions for a character', () => {
    // 一 has one stroke: only the full token, no deletion.
    expect(strokeBlockingText('一')).toBe('一 hzw');
    expect(strokeBlockingText('未末')).toBe('未末 hzwwaon hzwaon hzwwon hzwwan hzwwao');
    expect(strokeBlockingText('张伟')).toBe(
      '张伟 hzqwjowsn hzwjowsn hzqjowsn hzqwowsn hzqwjwsn hzqwjosn hzqwjown hzqwjows ' +
        'hzoawwga hzawwga hzowwga hzoawga hzoawwa hzoawwg',
    );
  });

  it('lets a one-stroke pair share a token without sharing a character', () => {
    const left = strokeBlockingText('张侯').split(' ');
    const right = strokeBlockingText('张候').split(' ');
    const shared = left.filter((token) => right.includes(token));
    // 侯's full sequence is one of 候's single-stroke deletions.
    expect(shared).toContain(`hz${strokeSequence('侯')}`);
    expect(shared).toContain(`hz${strokeSequence('张')}`);
  });

  it('folds width, case and Traditional characters', () => {
    expect(strokeBlockingText('張偉')).toBe(strokeBlockingText('张伟'));
    expect(strokeBlockingText('ＡＢ')).toBe('ab');
  });
});
