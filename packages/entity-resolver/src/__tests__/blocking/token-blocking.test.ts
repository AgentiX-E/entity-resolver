/**
 * Token blocking: multi-key passes, corpus-wide vocabulary pruning, and the
 * single source of truth both blocking backends share.
 *
 * The failures these tests pin down are the ones that made product matching
 * look like a modelling problem: a composite key on a product title keeps 34%
 * of true pairs, and a key builder that silently returns the first of several
 * tokens produces a candidate set that looks plausible and is wrong.
 */
import { describe, it, expect } from 'vitest';
import {
  buildBlockingKey,
  buildBlockingKeys,
  buildTokenVocabulary,
  standardBlocking,
} from '../../blocking/standard.js';
import { analyzeBlockingRule } from '../../blocking/analyzer.js';
import {
  applyBlockingTransforms,
  defaultMaxTokenFrequency,
  splitBlockingTokens,
} from '../../blocking/types.js';
import { BlockingError } from '../../errors/hierarchy.js';

const tokenPass = {
  fields: ['name'],
  transforms: ['lowercase'] as const,
  strategy: 'token' as const,
};

describe('splitBlockingTokens', () => {
  it('splits on any non-alphanumeric run and case-folds', () => {
    expect(splitBlockingTokens('Sony/DVD-Player_2', ['strip'])).toEqual(['sony', 'dvd', 'player']);
  });

  it('drops tokens below the length floor', () => {
    expect(splitBlockingTokens('a b cd efg', [])).toEqual(['cd', 'efg']);
    expect(splitBlockingTokens('a b cd efg', [], 3)).toEqual(['efg']);
  });

  it('deduplicates a repeated token within one record', () => {
    expect(splitBlockingTokens('dvd dvd player', [])).toEqual(['dvd', 'player']);
  });

  it('returns nothing when a transform empties the value', () => {
    expect(splitBlockingTokens('abc', ['digits_only'])).toEqual([]);
  });

  it('keeps each digit run a token of its own under digit_runs', () => {
    // digits_only would concatenate these into one token ("2018") that no
    // other title shares; digit_runs emits "20 1 8", and the token pass's
    // length floor keeps the runs of two or more digits.
    expect(applyBlockingTransforms('Sony FE 20mm f/1.8 G', ['digit_runs'])).toBe('20 1 8');
    expect(splitBlockingTokens('Sony FE 20mm f/1.8 G', ['digit_runs'])).toEqual(['20']);
    // The model code splits into 250 / 2 / 0; single-digit runs are below the
    // token length floor, and the remaining run is deduplicated per record.
    expect(splitBlockingTokens('WD 250GB Blue WDS250G2B0B', ['digit_runs'])).toEqual(['250']);
    expect(splitBlockingTokens('no digits here', ['digit_runs'])).toEqual([]);
  });

  it('blocks two product titles that share a digit run the word pass would prune', () => {
    const left = new Set(splitBlockingTokens('Sony FE 20mm f/1.8 G', ['digit_runs']));
    const right = new Set(
      splitBlockingTokens('Full Frame E-Mount FE20mm F1.8 Wide Angle G Lens', ['digit_runs']),
    );
    expect([...left].filter((token) => right.has(token))).toEqual(['20']);
    // A word-token pass splits the alphanumeric runs and then drops "20" once
    // it exceeds the document-frequency ceiling; the digit pass keeps it.
    expect([...left].filter((token) => right.has(token))).not.toEqual([]);
  });

  it('shares tokens between a Cyrillic and a Latin name under transliterate', () => {
    expect(splitBlockingTokens('Шперов Павел Валентинович', ['transliterate'])).toEqual([
      'shperov',
      'pavel',
      'valentinovich',
    ]);
    expect(splitBlockingTokens('Pavel Valentinovich Shperov', ['transliterate'])).toEqual([
      'pavel',
      'valentinovich',
      'shperov',
    ]);
  });

  it('shares tokens between Traditional and Simplified Chinese spellings', () => {
    expect(splitBlockingTokens('北京華泰建材有限公司', ['cjk_fold'])).toEqual(
      splitBlockingTokens('北京华泰建材有限公司', ['cjk_fold']),
    );
    // The tokenizer supplies overlapping bigrams, matching the comparison.
    expect(splitBlockingTokens('星辰科技', ['cjk_fold'])).toEqual(['星辰', '辰科', '科技']);
  });

  it('folds fullwidth and diacritics in token keys like the comparison does', () => {
    expect(splitBlockingTokens('Ｍüller', ['cjk_fold'])).toEqual(['muller']);
  });

  it('blocks Japanese and Korean script variants on one romanised key', () => {
    expect(splitBlockingTokens('ミナトデンキ', ['cjk_romanize'])).toEqual(['minatodenki']);
    expect(splitBlockingTokens('Minato Denki', ['cjk_romanize'])).toEqual(['minatodenki']);
    expect(splitBlockingTokens('김민수', ['cjk_romanize'])).toEqual(['gimminsu']);
    expect(splitBlockingTokens('Kim Min-su', ['cjk_romanize'])).toEqual(['gimminsu']);
    expect(splitBlockingTokens('서울', ['cjk_romanize'])).toEqual(['seoul']);
    expect(splitBlockingTokens('Seoul', ['cjk_romanize'])).toEqual(['seoul']);
  });

  it('bridges Hanzi and pinyin spellings with pinyin', () => {
    expect(splitBlockingTokens('杨慧', ['pinyin'])).toEqual(['yang', 'hui', 'yanghui']);
    expect(splitBlockingTokens('Yang Hui', ['pinyin'])).toEqual(['yang', 'hui']);
    expect(splitBlockingTokens('北京', ['pinyin'])).toEqual(['bei', 'jing', 'beijing']);
    expect(splitBlockingTokens('Beijing', ['pinyin'])).toEqual(['beijing']);
  });

  it('gives a one-stroke pair a shared stroke token', () => {
    const left = splitBlockingTokens('张侯', ['stroke']);
    const right = splitBlockingTokens('张候', ['stroke']);
    expect(left).toContain('hzoaqwowwon');
    expect(right).toContain('hzoaqwowwon');
    expect(left).toContain('hzqwjowsn');
  });

  it('joins digit-bearing word boundaries with compact_boundaries', () => {
    expect(splitBlockingTokens('RA NAM 3', ['lowercase', 'compact_boundaries'])).toEqual([
      'ra',
      'nam',
      'nam3',
      'ranam3',
    ]);
    expect(splitBlockingTokens('Ranam 3', ['lowercase', 'compact_boundaries'])).toEqual([
      'ranam',
      'ranam3',
    ]);
  });
});

describe('standardBlocking with cjk_romanize', () => {
  it('puts cross-script Japanese and Korean records in the same block', () => {
    const records = [
      { id: 'l', name: 'たなか たろう', city: 'トーキョー' },
      { id: 'r', name: 'Tanaka Taro', city: 'Tokyo' },
      { id: 'x', name: 'すずき はなこ', city: 'トーキョー' },
    ];
    const result = standardBlocking(records, {
      passes: [{ fields: ['name'], transforms: ['cjk_romanize'], strategy: 'token' }],
    });
    expect(result.pairs).toEqual([{ leftId: 0, rightId: 1 }]);
  });
});

describe('defaultMaxTokenFrequency', () => {
  it('keeps one percent of the corpus with a floor for small corpora', () => {
    expect(defaultMaxTokenFrequency(1000)).toBe(32);
    expect(defaultMaxTokenFrequency(10_000)).toBe(100);
  });
});

describe('buildBlockingKeys', () => {
  it('emits one key per token, namespaced by field', () => {
    expect(buildBlockingKeys({ name: 'Sony DVD' }, tokenPass)).toEqual(['name:sony', 'name:dvd']);
  });

  it('namespaces by field so a title token cannot block against a city token', () => {
    const keys = buildBlockingKeys(
      { name: 'Sony', city: 'Sony' },
      { fields: ['name', 'city'], transforms: ['lowercase'], strategy: 'token' },
    );
    expect(keys).toEqual(['name:sony', 'city:sony']);
  });

  it('drops tokens outside the vocabulary', () => {
    const vocabulary = new Set(['dvd']);
    expect(buildBlockingKeys({ name: 'Sony DVD' }, tokenPass, vocabulary)).toEqual(['name:dvd']);
  });

  it('returns a single composite key for a composite pass', () => {
    expect(
      buildBlockingKeys({ name: 'Sony' }, { fields: ['name'], transforms: ['lowercase'] }),
    ).toEqual(['sony']);
  });

  it('returns nothing when the composite key is empty', () => {
    expect(buildBlockingKeys({ name: '  ' }, { fields: ['name'], transforms: ['strip'] })).toEqual(
      [],
    );
  });

  it('refuses to answer with a single key for a token pass', () => {
    // Returning the first token looks like working blocking while discarding
    // every other one.
    expect(() => buildBlockingKey({ name: 'Sony DVD' }, tokenPass)).toThrow(BlockingError);
    expect(() => buildBlockingKey({ name: 'Sony DVD' }, tokenPass)).toThrow(/token blocking/);
  });
});

describe('buildTokenVocabulary', () => {
  it('keeps tokens up to the frequency ceiling', () => {
    const records = [{ name: 'common rare' }, { name: 'common other' }, { name: 'common third' }];
    const vocabulary = buildTokenVocabulary(records, {
      ...tokenPass,
      maxTokenFrequency: 1,
    });
    expect(vocabulary.has('rare')).toBe(true);
    expect(vocabulary.has('common')).toBe(false);
  });

  it('counts a token once per record, not once per occurrence', () => {
    const vocabulary = buildTokenVocabulary([{ name: 'dvd dvd dvd' }], {
      ...tokenPass,
      maxTokenFrequency: 1,
    });
    expect(vocabulary.has('dvd')).toBe(true);
  });

  it('derives the ceiling from the corpus size when none is declared', () => {
    const records = Array.from({ length: 100 }, () => ({ name: 'ubiquitous' }));
    // The default ceiling is one percent of 100 with a floor of 32, so a token
    // present in every record is pruned.
    expect(buildTokenVocabulary(records, tokenPass).has('ubiquitous')).toBe(false);
  });
});

describe('standardBlocking with a token pass', () => {
  it('pairs records that share any token, not just an identical key', () => {
    const result = standardBlocking(
      [{ name: 'Canon PowerShot SD500' }, { name: 'SD500 Digital Camera' }, { name: 'Nikon D90' }],
      { passes: [tokenPass] },
    );
    expect(result.pairs).toEqual([{ leftId: 0, rightId: 1 }]);
  });

  it('counts every surviving token as a block', () => {
    const result = standardBlocking([{ name: 'a1 b2 c3' }, { name: 'a1 b2' }], {
      passes: [{ ...tokenPass, minTokenLength: 2, maxTokenFrequency: 10 }],
    });
    // Three distinct keys survive: a1, b2, c3.
    expect(result.blockCount).toBe(3);
  });

  it('combines a token pass with a composite pass through union', () => {
    const result = standardBlocking(
      [
        { name: 'alpha beta', city: 'oslo' },
        { name: 'gamma', city: 'oslo' },
      ],
      {
        passes: [tokenPass, { fields: ['city'], transforms: ['lowercase'] }],
      },
    );
    expect(result.pairs).toEqual([{ leftId: 0, rightId: 1 }]);
  });
});

describe('analyzeBlockingRule with a token pass', () => {
  it('estimates pair counts from the same vocabulary blocking would use', () => {
    const records = Array.from({ length: 10 }, (_, i) => ({ name: `shared item${i}` }));
    const report = analyzeBlockingRule(records, { ...tokenPass, maxTokenFrequency: 100 });
    // Every record shares "shared", so the block holds all ten.
    expect(report.estimatedPairCount).toBe(45);
    expect(report.maxBlockRatio).toBeGreaterThan(1);
  });
});
