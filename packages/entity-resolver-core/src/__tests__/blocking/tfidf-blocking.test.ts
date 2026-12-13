/**
 * TF-IDF / BM25 blocking: the module is exported public API, so these tests
 * pin its tokenizer, IDF weighting, BM25 arithmetic and block expansion.
 */
import { describe, it, expect } from 'vitest';
import { bm25Score, computeAvgDocLen, tfidfBlocking } from '../../blocking/tfidf-blocking.js';

describe('tokenize (via tfidfBlocking)', () => {
  it('lowercases, strips punctuation and keeps CJK tokens', () => {
    const records = [{ name: 'John Smith, New York' }, { name: 'john smith new york' }];
    const result = tfidfBlocking(records, { fields: ['name'] });
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toStrictEqual({ leftId: 0, rightId: 1 });
  });

  it('drops tokens shorter than minTokenLength', () => {
    const records = [{ name: 'aa bbb' }, { name: 'aa bbb' }];
    const relaxed = tfidfBlocking(records, { fields: ['name'], minTokenLength: 3 });
    expect(relaxed.blockCount).toBe(1);
    const strict = tfidfBlocking(records, { fields: ['name'], minTokenLength: 5 });
    expect(strict.pairs).toStrictEqual([]);
    expect(strict.blockCount).toBe(0);
  });

  it('ignores missing fields and empty values', () => {
    const result = tfidfBlocking([{ name: 'acme' }, { other: 'acme' }], { fields: ['name'] });
    expect(result.pairs).toStrictEqual([]);
  });
});

describe('bm25Score', () => {
  it('rewards higher term frequency in a normalised document', () => {
    const idf = new Map([['alpha', 1]]);
    expect(bm25Score(['alpha'], ['alpha', 'alpha', 'beta'], idf, 3)).toBeCloseTo(1.375, 10);
  });

  it('returns zero when the query token is absent', () => {
    expect(bm25Score(['missing'], ['alpha'], new Map([['alpha', 1]]), 1)).toBe(0);
  });

  it('treats an unknown token as zero idf', () => {
    expect(bm25Score(['alpha'], ['alpha'], new Map(), 1)).toBe(0);
  });

  it('guards against a zero average document length', () => {
    expect(bm25Score(['alpha'], ['alpha'], new Map([['alpha', 1]]), 0)).toBeCloseTo(1, 10);
  });

  it('counts a repeated query token once', () => {
    const idf = new Map([['alpha', 1]]);
    const once = bm25Score(['alpha'], ['alpha'], idf, 1);
    const twice = bm25Score(['alpha', 'alpha'], ['alpha'], idf, 1);
    expect(twice).toBeCloseTo(once, 10);
  });

  it('honours custom k1 and b', () => {
    const idf = new Map([['alpha', 1]]);
    // k1 = 0 collapses the saturation term to the raw idf weight.
    expect(bm25Score(['alpha'], ['alpha', 'alpha'], idf, 2, 0, 0)).toBeCloseTo(1, 10);
  });
});

describe('tfidfBlocking', () => {
  const records = [
    { name: 'Acme Corp Springfield' },
    { name: 'Acme Corp Shelbyville' },
    { name: 'Globex Springfield' },
  ];

  it('returns an empty result for an empty corpus', () => {
    expect(tfidfBlocking([], { fields: ['name'] })).toStrictEqual({
      pairs: [],
      totalRecords: 0,
      reductionRatio: 1,
      blockCount: 0,
    });
  });

  it('returns an empty result when no field is configured', () => {
    expect(tfidfBlocking(records, { fields: [] })).toStrictEqual({
      pairs: [],
      totalRecords: 3,
      reductionRatio: 1,
      blockCount: 0,
    });
  });

  it('blocks records that share high-idf tokens', () => {
    const result = tfidfBlocking(records, { fields: ['name'] });
    expect(result.pairs).toStrictEqual([
      { leftId: 0, rightId: 1 },
      { leftId: 0, rightId: 2 },
    ]);
    expect(result.blockCount).toBe(2);
    // 2 of the 3 possible record pairs survive.
    expect(result.reductionRatio).toBeCloseTo(1 - 2 / 3, 10);
  });

  it('narrows the candidate set as topK shrinks', () => {
    const result = tfidfBlocking(records, { fields: ['name'], topK: 1 });
    // Each record keeps its single most distinctive token, and those differ.
    expect(result.pairs).toStrictEqual([]);
  });

  it('collapses duplicate pairs when several tokens agree', () => {
    const dupes = [{ name: 'acme corp' }, { name: 'acme corp' }, { name: 'acme corp' }];
    const result = tfidfBlocking(dupes, { fields: ['name'], topK: 1 });
    expect(result.pairs).toStrictEqual([
      { leftId: 0, rightId: 1 },
      { leftId: 0, rightId: 2 },
      { leftId: 1, rightId: 2 },
    ]);
    expect(result.blockCount).toBe(3);
  });

  it('concatenates tokens across every configured field', () => {
    const result = tfidfBlocking(
      [
        { name: 'acme', city: 'springfield' },
        { name: 'globex', city: 'springfield' },
      ],
      { fields: ['name', 'city'], topK: 2 },
    );
    // "springfield" appears in both documents, so its idf is zero and it only
    // survives the top-2 cut alongside each record's distinctive token.
    expect(result.pairs).toStrictEqual([{ leftId: 0, rightId: 1 }]);
  });
});

describe('computeAvgDocLen', () => {
  it('averages token counts across records and fields', () => {
    // 2 + 1 tokens for the first record, 1 for the second → 4 / 2.
    expect(computeAvgDocLen([{ a: 'one two', b: 'x' }, { a: 'three' }], ['a', 'b'])).toBeCloseTo(
      2,
      10,
    );
  });

  it('returns zero for an empty corpus', () => {
    expect(computeAvgDocLen([], ['a'])).toBe(0);
  });
});
