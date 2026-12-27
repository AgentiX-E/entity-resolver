/**
 * Blocking-key expansions: Hanzi to pinyin (syllables plus a compact token)
 * and compact concatenations of digit-bearing word windows.
 */
import { describe, expect, it } from 'vitest';
import {
  compactBoundaryText,
  pinyinBlockingText,
} from '../../preprocessing/blocking-expansions.js';

describe('pinyinBlockingText', () => {
  it('expands Hanzi runs to syllable tokens and a concatenated token', () => {
    expect(pinyinBlockingText('杨慧')).toBe('yang hui yanghui');
    expect(pinyinBlockingText('北京')).toBe('bei jing beijing');
  });

  it('folds Traditional Chinese, width and case', () => {
    expect(pinyinBlockingText('張偉')).toBe('zhang wei zhangwei');
    expect(pinyinBlockingText('ＡＢＣ')).toBe('abc');
  });

  it('keeps punctuation attached and separates neighbouring Latin letters', () => {
    expect(pinyinBlockingText('杨慧, Inc.')).toBe('yang hui yanghui, inc.');
    expect(pinyinBlockingText('杨慧Technology')).toBe('yang hui yanghui technology');
    expect(pinyinBlockingText('ACME 杨慧')).toBe('acme yang hui yanghui');
    expect(pinyinBlockingText('Yang杨慧')).toBe('yang yang hui yanghui');
  });

  it('returns non-Hanzi text unchanged apart from normalisation', () => {
    expect(pinyinBlockingText('Yang Hui')).toBe('yang hui');
    expect(pinyinBlockingText('Иван')).toBe('иван');
    expect(pinyinBlockingText('')).toBe('');
  });
});

describe('compactBoundaryText', () => {
  it('joins adjacent two- and three-word windows that contain a digit', () => {
    expect(compactBoundaryText('RA NAM 3')).toBe('ra nam 3 nam3 ranam3');
    expect(compactBoundaryText('Ranam 3')).toBe('ranam 3 ranam3');
    expect(compactBoundaryText('navire RA NAM 3')).toBe('navire ra nam 3 nam3 ranam3');
  });

  it('joins two-word windows around several digit codes', () => {
    expect(compactBoundaryText('A1 B2')).toBe('a1 b2 a1b2');
  });

  it('leaves digit-free text and single words unchanged', () => {
    expect(compactBoundaryText('Al Smith')).toBe('al smith');
    expect(compactBoundaryText('Acme')).toBe('acme');
    expect(compactBoundaryText('')).toBe('');
  });

  it('deduplicates repeated windows', () => {
    expect(compactBoundaryText('A1 A1 A1')).toBe('a1 a1 a1 a1a1 a1a1a1');
  });
});
