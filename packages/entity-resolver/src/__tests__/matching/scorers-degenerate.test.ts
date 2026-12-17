/**
 * Behaviour at the edges of the native-js scoring module.
 *
 * Two groups matter here. First, the phonetic scorers: `strsimkit` returns an
 * empty code for input it cannot encode, and an empty code must mean "no
 * evidence" rather than "equal to every other unencodable value". Second, the
 * geo scorers, which have to reject malformed and out-of-range coordinates
 * instead of computing a meaningless distance.
 */
import { describe, it, expect } from 'vitest';
import {
  soundexScorer,
  doubleMetaphoneScorer,
  tfidfCosineScorer,
  qgramJaccardScorer,
  radialScorer,
} from '../../matching/scorers/js/scorers.js';
import type { FieldMetadata } from '../../types/core.js';

const FIELD: FieldMetadata = {
  name: 'name',
  semanticType: 'name',
  cardinality: 100,
  isNumeric: false,
};

function score(
  scorer: { score: (a: unknown, b: unknown, f: FieldMetadata) => number },
  a: unknown,
  b: unknown,
): number {
  return scorer.score(a, b, FIELD);
}

describe('phonetic scorers on input the library cannot encode', () => {
  it('does not treat two different CJK names as a phonetic match', () => {
    // Both encode to '', which previously compared equal and scored 1.
    expect(score(soundexScorer, '张三', '李四')).toBe(0);
    expect(score(doubleMetaphoneScorer, '张三', '李四')).toBe(0);
  });

  it('still matches Latin names that share a code', () => {
    expect(score(soundexScorer, 'Robert', 'Rupert')).toBe(1);
    expect(score(doubleMetaphoneScorer, 'Smith', 'Smyth')).toBeGreaterThan(0.5);
  });

  it('returns zero for empty input', () => {
    expect(score(soundexScorer, '', 'Smith')).toBe(0);
    expect(score(doubleMetaphoneScorer, 'Smith', '   ')).toBe(0);
  });

  it('treats an unencodable value against an encodable one as no evidence', () => {
    expect(score(soundexScorer, '张三', 'Smith')).toBe(0);
  });
});

describe('vector scorers on short input', () => {
  it('returns zero for strings shorter than a bigram', () => {
    expect(score(tfidfCosineScorer, 'a', 'b')).toBe(0);
    expect(score(tfidfCosineScorer, '', 'abc')).toBe(0);
  });

  it('scores identical strings as a perfect match', () => {
    expect(score(tfidfCosineScorer, 'alpha', 'alpha')).toBe(1);
    expect(score(qgramJaccardScorer, 'alpha', 'alpha')).toBe(1);
  });

  it('returns zero for strings shorter than a q-gram', () => {
    expect(score(qgramJaccardScorer, 'ab', 'abc')).toBe(0);
  });

  it('keeps bigram cosine within [0, 1]', () => {
    const similar = score(tfidfCosineScorer, 'alpha', 'alpah');
    expect(similar).toBeGreaterThan(0);
    expect(similar).toBeLessThanOrEqual(1);
  });
});

describe('radial scorer — coordinate parsing', () => {
  it('rejects non-string and unstructured input', () => {
    expect(score(radialScorer, 42, '48.8,2.3')).toBe(0);
    expect(score(radialScorer, '48.8', '48.8,2.3')).toBe(0);
  });

  it('rejects non-numeric and out-of-range coordinates', () => {
    expect(score(radialScorer, 'north,east', '48.8,2.3')).toBe(0);
    expect(score(radialScorer, '91,0', '48.8,2.3')).toBe(0);
    expect(score(radialScorer, '0,181', '48.8,2.3')).toBe(0);
  });

  it('scores nearby points above distant ones', () => {
    const paris = '48.8566,2.3522';
    const near = '48.8600,2.3500';
    const far = '40.7128,-74.0060';
    expect(score(radialScorer, paris, near)).toBeGreaterThan(score(radialScorer, paris, far));
    expect(score(radialScorer, paris, paris)).toBe(1);
  });

  it('accepts coordinates separated by spaces', () => {
    expect(score(radialScorer, '48.8566, 2.3522', '48.8566,2.3522')).toBe(1);
  });
});
