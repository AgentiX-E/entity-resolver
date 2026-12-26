/**
 * Trigram tokenisation for blocking keys — the BM25-3 key family.
 *
 * Elasticsearch's default BM25 baseline tokenises on whitespace, so two
 * product titles that spell a model or brand slightly differently share no
 * key at all ("stradivarius" vs "stradivariuss"). Character tri-grams replace
 * every word by its length-3 substrings, so a misspelling still shares most
 * of its keys. These tests pin the key shape (per word, deduplicated, short
 * words emit nothing), the vocabulary pruning over tri-grams, and the
 * candidate difference against word tokenisation.
 */
import { describe, it, expect } from 'vitest';
import {
  buildBlockingKeys,
  buildTokenVocabulary,
  standardBlocking,
  trigramTokens,
} from '../../blocking/standard.js';
import { topKDedupePairs, topKLinkagePairs } from '../../blocking/topk.js';
import { BlockingError } from '../../errors/hierarchy.js';
import type { BlockingPass } from '../../blocking/types.js';

const trigramTopkPass: BlockingPass = {
  fields: ['title'],
  transforms: ['lowercase'],
  strategy: 'topk',
  topK: 1,
  scoring: 'bm25',
  tokenization: 'trigram',
};

describe('trigramTokens', () => {
  it('emits every length-3 substring of each word in order', () => {
    expect(trigramTokens(['sony', 'fe', '20mm'])).toStrictEqual(['son', 'ony', '20m', '0mm']);
  });

  it('drops words shorter than three characters', () => {
    expect(trigramTokens(['ab', 'cd'])).toStrictEqual([]);
  });

  it('deduplicates a gram repeated inside or across words', () => {
    expect(trigramTokens(['aaaa', 'aaa'])).toStrictEqual(['aaa']);
    expect(trigramTokens(['aban', 'bana'])).toStrictEqual(['aba', 'ban', 'ana']);
  });
});

describe('trigram blocking keys', () => {
  it('replaces each word token by its tri-grams under the field namespace', () => {
    const keys = buildBlockingKeys({ title: 'Sony DVD' }, trigramTopkPass);
    expect(keys).toStrictEqual(['title:son', 'title:ony', 'title:dvd']);
  });

  it('keeps no digit-run keys once the pass tokenises on tri-grams', () => {
    // The digits are already inside the word's tri-grams ("20m", "0mm").
    const keys = buildBlockingKeys(
      { title: 'Sony 20mm' },
      { ...trigramTopkPass, digitTokens: true },
    );
    expect(keys).toStrictEqual(['title:son', 'title:ony', 'title:20m', 'title:0mm']);
  });

  it('leaves a two-character-only record without keys', () => {
    expect(buildBlockingKeys({ title: 'ab cd' }, trigramTopkPass)).toStrictEqual([]);
  });

  it('rejects an unknown tokenisation instead of silently using words', () => {
    const bad = { ...trigramTopkPass, tokenization: 'bigram' } as unknown as BlockingPass;
    expect(() => buildBlockingKeys({ title: 'abc' }, bad)).toThrow(BlockingError);
    expect(() => buildTokenVocabulary([{ title: 'abc' }], bad)).toThrow(BlockingError);
  });

  it('prunes a token pass on tri-gram frequency', () => {
    const pass: BlockingPass = {
      fields: ['name'],
      transforms: ['lowercase'],
      strategy: 'token',
      tokenization: 'trigram',
      maxTokenFrequency: 1,
    };
    const records = [{ name: 'alpha' }, { name: 'alps' }, { name: 'beta' }];
    const vocabulary = buildTokenVocabulary(records, pass);
    // "alp" is shared by two records (over the ceiling of 1); the others are
    // unique. "lph", "pha", "lps" stay, "alp" goes.
    expect([...vocabulary].sort()).toStrictEqual(['bet', 'eta', 'lph', 'lps', 'pha']);
    expect(buildBlockingKeys(records[0]!, pass, vocabulary).sort()).toStrictEqual([
      'name:lph',
      'name:pha',
    ]);
    expect(buildBlockingKeys(records[1]!, pass, vocabulary)).toStrictEqual(['name:lps']);
    expect(buildBlockingKeys(records[2]!, pass, vocabulary).sort()).toStrictEqual([
      'name:bet',
      'name:eta',
    ]);
  });
});

describe('trigram topk blocking', () => {
  it('links a misspelling that word tokenisation misses', () => {
    const left = [{ title: 'stradivarius violin' }];
    const right = [{ title: 'stradivariuss copy' }];
    const word: BlockingPass = {
      fields: ['title'],
      transforms: ['lowercase'],
      strategy: 'topk',
      topK: 1,
      scoring: 'bm25',
    };
    expect(
      topKLinkagePairs(
        left.map((r) => buildBlockingKeys(r, word)),
        right.map((r) => buildBlockingKeys(r, word)),
        1,
        { scoring: 'bm25' },
      ),
    ).toStrictEqual([]);
    const pairs = topKLinkagePairs(
      left.map((r) => buildBlockingKeys(r, trigramTopkPass)),
      right.map((r) => buildBlockingKeys(r, trigramTopkPass)),
      1,
      { scoring: 'bm25' },
    );
    expect(pairs).toStrictEqual([{ leftId: 0, rightId: 0 }]);
  });

  it('forwards tokenization from the pass to the dedupe ranker', () => {
    const records = [
      { title: 'stradivarius violin' },
      { title: 'stradivariuss copy' },
      { title: 'northwind kettle' },
    ];
    const expected = topKDedupePairs(
      records.map((r) => buildBlockingKeys(r, trigramTopkPass)),
      1,
      { scoring: 'bm25' },
    );
    expect(expected).toStrictEqual([{ leftId: 0, rightId: 1 }]);
    expect(standardBlocking(records, { passes: [trigramTopkPass] }).pairs).toStrictEqual(expected);
  });
});
