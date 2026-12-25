/**
 * Top-k retrieval blocking: the token set a `topk` pass emits, idf-weighted
 * cosine ranking, and the directed/undirected candidate rules both backends
 * implement.
 *
 * The failure these tests pin down is the one the WDC Block small board
 * exposed: a document-frequency ceiling deletes the ubiquitous tokens that
 * carry a product match, and a per-record rarity cap drops them just as
 * surely. Ranking neighbours instead of enumerating blocks keeps the common
 * token while bounding the candidate count by `topK`.
 */
import { describe, it, expect } from 'vitest';
import {
  buildBlockingKeys,
  buildTokenVocabulary,
  standardBlocking,
  buildBlockingKey,
} from '../../blocking/standard.js';
import { topKDedupePairs, topKLinkagePairs } from '../../blocking/topk.js';
import { BlockingError } from '../../errors/hierarchy.js';
import type { BlockingPass } from '../../blocking/types.js';

const topkPass: BlockingPass = {
  fields: ['title'],
  transforms: ['lowercase'],
  strategy: 'topk',
  topK: 1,
  digitTokens: true,
};

describe('topk token keys', () => {
  it('emits word tokens and namespaced digit runs', () => {
    const keys = buildBlockingKeys({ title: 'Sony FE 20mm f/1.8 G' }, topkPass);
    expect(keys).toStrictEqual(['title:sony', 'title:fe', 'title:20mm', 'title:#20']);
  });

  it('keeps every embedded digit run once and honours the length floor', () => {
    const keys = buildBlockingKeys({ title: 'WD 200GB 400GB 400GB' }, topkPass);
    expect(keys.filter((k) => k.startsWith('title:#'))).toStrictEqual(['title:#200', 'title:#400']);
    const strict = buildBlockingKeys({ title: 'WD 200GB 15' }, { ...topkPass, minTokenLength: 3 });
    expect(strict).toStrictEqual(['title:200gb', 'title:#200']);
  });

  it('does not repeat a bare number as a digit token', () => {
    // "16" is already a word token, so the run inside "16GB" adds nothing;
    // "32" is only inside "32GB", so the run becomes a key of its own.
    const keys = buildBlockingKeys({ title: 'Kingston 16GB 32GB 16' }, topkPass);
    expect(keys).toStrictEqual([
      'title:kingston',
      'title:16gb',
      'title:32gb',
      'title:16',
      'title:#32',
    ]);
  });

  it('leaves digit runs out unless the pass asks for them', () => {
    const keys = buildBlockingKeys(
      { title: 'Sony 20mm lens' },
      { ...topkPass, digitTokens: false },
    );
    expect(keys).toStrictEqual(['title:sony', 'title:20mm', 'title:lens']);
  });

  it('applies transforms before extracting keys and skips empty fields', () => {
    const keys = buildBlockingKeys(
      { title: 'ACME 42mm', brand: '   ' },
      {
        fields: ['title', 'brand'],
        transforms: ['lowercase'],
        strategy: 'topk',
        digitTokens: true,
      },
    );
    expect(keys).toStrictEqual(['title:acme', 'title:42mm', 'title:#42']);
  });

  it('drops a token the caller vocabulary excludes', () => {
    const keys = buildBlockingKeys(
      { title: 'acme widget' },
      { fields: ['title'], transforms: ['lowercase'], strategy: 'token' },
      new Set(['acme']),
    );
    expect(keys).toStrictEqual(['title:acme']);
  });

  it('keeps a digit run once even when it repeats in the same title', () => {
    const keys = buildBlockingKeys({ title: 'acme 400gb 400gb' }, topkPass);
    expect(keys.filter((k) => k.startsWith('title:#'))).toStrictEqual(['title:#400']);
  });

  it('rejects a single-key request for a topk pass', () => {
    expect(() => buildBlockingKey({ title: 'x' }, topkPass)).toThrow(BlockingError);
  });
});

describe('topKLinkagePairs', () => {
  it('ranks a short exact title above a longer partial overlap', () => {
    const left = [['a', 'b']];
    const right = [
      ['a', 'x', 'y', 'z'],
      ['a', 'b'],
    ];
    expect(topKLinkagePairs(left, right, 1)).toStrictEqual([{ leftId: 0, rightId: 1 }]);
  });

  it('breaks a score tie by the lower right id', () => {
    const left = [['alpha', 'beta']];
    const right = [
      ['alpha', 'gamma'],
      ['alpha', 'delta'],
    ];
    expect(topKLinkagePairs(left, right, 1)).toStrictEqual([{ leftId: 0, rightId: 0 }]);
  });

  it('returns nothing for a non-positive k or an empty pool', () => {
    expect(topKLinkagePairs([['a']], [['a']], 0)).toStrictEqual([]);
    expect(topKLinkagePairs([], [['a']], 5)).toStrictEqual([]);
    expect(topKLinkagePairs([['a']], [], 5)).toStrictEqual([]);
  });

  it('scores a token shared by every record as zero without producing NaN', () => {
    // df = total = 2, so idf is 0 and both norms are 0. The pair still exists
    // (it shares a token) and its score is the guarded zero, not NaN.
    const pairs = topKLinkagePairs([['all']], [['all']], 1);
    expect(pairs).toStrictEqual([{ leftId: 0, rightId: 0 }]);
  });
});

describe('topKDedupePairs', () => {
  it('unions the directed neighbour lists and folds each pair once', () => {
    const rows = [
      ['alpha', 'beta'],
      ['alpha', 'beta'],
      ['gamma', 'delta'],
      ['gamma', 'delta'],
    ];
    const pairs = topKDedupePairs(rows, 1);
    expect(pairs.map((p) => `${p.leftId}:${p.rightId}`)).toStrictEqual(['0:1', '2:3']);
  });

  it('keeps an asymmetric edge from either direction', () => {
    // Record 0's best neighbour is 1; record 1's best is 2 (a closer match).
    // The union keeps both 0:1 and 1:2, never a self pair.
    const rows = [['a', 'b'], ['a', 'c', 'd', 'e'], ['a', 'c', 'd', 'e'], ['unrelated']];
    const pairs = topKDedupePairs(rows, 1);
    const keys = pairs.map((p) => `${p.leftId}:${p.rightId}`);
    expect(keys).toContain('0:1');
    expect(keys).toContain('1:2');
    expect(
      keys.every((k) => {
        const [l, r] = k.split(':').map(Number);
        return l! < r!;
      }),
    ).toBe(true);
  });

  it('returns nothing for a single record or a non-positive k', () => {
    expect(topKDedupePairs([['a']], 1)).toStrictEqual([]);
    expect(topKDedupePairs([['a'], ['a']], 0)).toStrictEqual([]);
  });

  it('scores a token shared by every record as zero without producing NaN', () => {
    const pairs = topKDedupePairs([['all'], ['all'], ['all']], 1);
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.every((p) => p.leftId < p.rightId)).toBe(true);
  });
});

describe('standardBlocking with a topk pass', () => {
  const records = [
    { title: 'apple wireless charging case' },
    { title: 'apple wireless charging case white' },
    { title: 'northwind kettle steel' },
  ];

  it('emits the top-k neighbour pairs and counts distinct tokens as blocks', () => {
    const result = standardBlocking(records, {
      passes: [{ ...topkPass, topK: 2 }],
    });
    expect(result.pairs.map((p) => `${p.leftId}:${p.rightId}`)).toStrictEqual(['0:1']);
    expect(result.blockCount).toBe(8);
  });

  it('unions a token pass with a topk pass', () => {
    const result = standardBlocking(records, {
      passes: [
        { fields: ['title'], transforms: ['lowercase'], strategy: 'token' },
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 1,
          digitTokens: true,
        },
      ],
    });
    expect(result.pairs.map((p) => `${p.leftId}:${p.rightId}`)).toStrictEqual(['0:1']);
  });

  it('drops a topk pass whose k is not positive', () => {
    const result = standardBlocking(records, {
      passes: [{ ...topkPass, topK: 0 }],
    });
    expect(result.pairs).toStrictEqual([]);
  });

  it('falls back to the default topK when the pass omits it', () => {
    const result = standardBlocking(records, {
      passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk' }],
    });
    expect(result.pairs.map((p) => `${p.leftId}:${p.rightId}`)).toStrictEqual(['0:1']);
  });

  it('enforces the candidate-pair ceiling on a topk pass', () => {
    expect(() =>
      standardBlocking(records, {
        passes: [{ ...topkPass, topK: 2 }],
        maxCandidatePairs: 0,
      }),
    ).toThrow(/would exceed 0 candidate pairs \(topK: 2 over 3 records\)/);
  });
});

describe('standardBlocking candidate-pair ceiling', () => {
  it('enforces the ceiling on a token pass', () => {
    expect(() =>
      standardBlocking([{ title: 'same' }, { title: 'same' }, { title: 'same' }], {
        passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }],
        maxCandidatePairs: 2,
      }),
    ).toThrow(/would exceed 2 candidate pairs \(largest block: 3 of 3 records\)/);
  });
});

describe('buildTokenVocabulary', () => {
  it('skips empty fields and counts a repeated token once per record', () => {
    const vocabulary = buildTokenVocabulary([{ title: '' }, { title: 'dup dup keeper' }], {
      fields: ['title'],
      transforms: ['lowercase'],
      strategy: 'token',
    });
    expect([...vocabulary].sort()).toStrictEqual(['dup', 'keeper']);
  });
});

describe('topk BM25 ranking', () => {
  it('prefers the shorter document under the default length normalisation', () => {
    const left = [['q', 't']];
    // The longer document holds the lower id, so only the length penalty
    // separates the two; at b = 0 they tie and the tie-break takes it.
    const right = [
      ['q', 't', 'p1', 'p2', 'p3', 'p4'],
      ['q', 't'],
    ];
    expect(topKLinkagePairs(left, right, 1, { scoring: 'bm25' })).toStrictEqual([
      { leftId: 0, rightId: 1 },
    ]);
    expect(topKLinkagePairs(left, right, 1, { scoring: 'bm25', b: 0 })).toStrictEqual([
      { leftId: 0, rightId: 0 },
    ]);
  });

  it('defaults k1 to 1.2 and b to 0.75 and honours explicit values', () => {
    const left = [['a', 'b', 'c', 'd']];
    const right = [
      ['a', 'b'],
      ['a', 'b', 'x', 'y', 'z'],
      ['a', 'c'],
    ];
    expect(topKLinkagePairs(left, right, 2, { scoring: 'bm25' })).toStrictEqual(
      topKLinkagePairs(left, right, 2, { scoring: 'bm25', k1: 1.2, b: 0.75 }),
    );
    const steep = topKLinkagePairs(left, right, 2, { scoring: 'bm25', k1: 2, b: 0.5 });
    expect(steep).toHaveLength(2);
    expect(steep.every((p) => p.leftId === 0)).toBe(true);
  });

  it('rejects a negative or non-finite k1 and a b outside [0, 1]', () => {
    const one = [['a']];
    expect(() => topKLinkagePairs(one, one, 1, { scoring: 'bm25', k1: -1 })).toThrow(BlockingError);
    expect(() => topKLinkagePairs(one, one, 1, { scoring: 'bm25', k1: Number.NaN })).toThrow(
      BlockingError,
    );
    expect(() => topKLinkagePairs(one, one, 1, { scoring: 'bm25', b: 1.5 })).toThrow(BlockingError);
    expect(() => topKLinkagePairs(one, one, 1, { scoring: 'bm25', b: -0.1 })).toThrow(
      BlockingError,
    );
    expect(() => topKDedupePairs([['a'], ['a']], 1, { scoring: 'bm25', b: 2 })).toThrow(
      BlockingError,
    );
  });

  it('returns nothing when every indexed record carries no keys', () => {
    expect(topKLinkagePairs([['a']], [[], []], 1, { scoring: 'bm25' })).toStrictEqual([]);
  });

  it('ranks an asymmetric pool the same way a single query would', () => {
    const rows = [['q', 't', 'p1', 'p2', 'p3', 'p4'], ['q', 't'], ['z']];
    expect(
      topKDedupePairs(rows, 1, { scoring: 'bm25' }).map((p) => `${p.leftId}:${p.rightId}`),
    ).toStrictEqual(['0:1']);
    expect(topKDedupePairs([[], []], 1, { scoring: 'bm25' })).toStrictEqual([]);
  });
});

describe('standardBlocking bm25 forwarding', () => {
  it('forwards scoring, k1 and b from the pass to the dedupe ranker', () => {
    const records = [
      { title: 'alpha beta' },
      { title: 'alpha beta gamma delta epsilon zeta' },
      { title: 'alpha beta' },
    ];
    const pass: BlockingPass = {
      fields: ['title'],
      transforms: ['lowercase'],
      strategy: 'topk',
      topK: 1,
      scoring: 'bm25',
      k1: 2,
      b: 0.5,
    };
    const expected = topKDedupePairs(
      records.map((r) => buildBlockingKeys(r, pass)),
      1,
      { scoring: 'bm25', k1: 2, b: 0.5 },
    );
    expect(standardBlocking(records, { passes: [pass] }).pairs).toStrictEqual(expected);
  });
});
