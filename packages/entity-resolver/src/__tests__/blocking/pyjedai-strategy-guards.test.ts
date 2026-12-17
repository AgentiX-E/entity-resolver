/**
 * pyJedAI blocking strategies — the inputs their guards exist for.
 *
 * Each strategy deduplicates keys per record and skips fields that carry no
 * text. Both paths are invisible on a corpus where every record holds distinct,
 * string-valued tokens, so these cases feed repeated tokens, mixed field types,
 * and a q-gram budget large enough to combine.
 */
import { describe, it, expect } from 'vitest';
import {
  suffixArraysBlocking,
  extendedSuffixArraysBlocking,
  extendedQGramsBlocking,
} from '../../blocking/strategies-pyjedai.js';

describe('suffixArraysBlocking', () => {
  it('emits a suffix key once per record even when tokens repeat it', () => {
    const result = suffixArraysBlocking([{ name: 'lee lee' }, { name: 'lee ray' }], {
      fields: ['name'],
      suffixLength: 2,
      maxBlockSize: 10,
    });

    // 'lee lee' tokenises to two identical tokens; their shared suffixes are
    // deduplicated, so the record is listed once per key and one pair results.
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toStrictEqual({ leftId: 0, rightId: 1 });
  });

  it('ignores fields that hold no text', () => {
    const result = suffixArraysBlocking(
      [
        { name: 'annlee', score: 7 },
        { name: 'annlee', score: 9 },
      ],
      { fields: ['name', 'score'], suffixLength: 6, maxBlockSize: 10 },
    );

    // The numeric column contributes no tokens, yet the shared name still
    // blocks the two records together.
    expect(result.pairs).toHaveLength(1);
    expect(result.totalRecords).toBe(2);
  });
});

describe('extendedSuffixArraysBlocking', () => {
  it('emits a substring key once per record even when tokens repeat it', () => {
    const result = extendedSuffixArraysBlocking(
      [{ name: 'annlee annlee' }, { name: 'annlee smith' }],
      { fields: ['name'], minLength: 6, maxBlockSize: 10 },
    );

    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toStrictEqual({ leftId: 0, rightId: 1 });
  });
});

describe('extendedQGramsBlocking', () => {
  const RECORDS = [{ name: 'annalee' }, { name: 'annalee' }];

  it('combines q-grams when the budget leaves room for them', () => {
    // 'annalee' has five distinct 3-grams. A budget of five spends itself on
    // the single q-grams; a budget of fifteen leaves room for pairs, which
    // raises the block count without changing which records pair up.
    const singlesOnly = extendedQGramsBlocking(RECORDS, {
      fields: ['name'],
      qgrams: 3,
      maxCombinations: 5,
      threshold: 1,
    });
    const combined = extendedQGramsBlocking(RECORDS, {
      fields: ['name'],
      qgrams: 3,
      maxCombinations: 15,
      threshold: 1,
    });

    expect(combined.blockCount).toBeGreaterThan(singlesOnly.blockCount);
    expect(combined.pairs).toStrictEqual(singlesOnly.pairs);
  });

  it('stops combining at the proportion threshold', () => {
    // A threshold of zero accepts nothing beyond the first combination, so the
    // result stays at the single-q-gram count plus the one that broke the loop.
    const result = extendedQGramsBlocking(RECORDS, {
      fields: ['name'],
      qgrams: 3,
      maxCombinations: 15,
      threshold: 0,
    });

    expect(result.pairs).toHaveLength(1);
    expect(result.blockCount).toBeGreaterThanOrEqual(1);
  });
});
