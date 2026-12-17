/**
 * Default-configuration paths for the pyJedAI blocking strategies.
 *
 * Every strategy infers its fields from the first record and falls back to a
 * built-in size/limit when the caller passes nothing, so these tests run each
 * one with an empty config and with a corpus that has no usable field.
 */
import { describe, it, expect } from 'vitest';
import {
  suffixArraysBlocking,
  extendedSuffixArraysBlocking,
  extendedQGramsBlocking,
} from '../../blocking/strategies-pyjedai.js';

const RECORDS: readonly Record<string, unknown>[] = [
  { name: 'john smith', city: 'new york' },
  { name: 'jon smith', city: 'new york' },
  { name: 'jane doe', city: 'boston' },
];

describe('inferred configuration', () => {
  it.each([
    ['suffixArraysBlocking', suffixArraysBlocking],
    ['extendedSuffixArraysBlocking', extendedSuffixArraysBlocking],
    ['extendedQGramsBlocking', extendedQGramsBlocking],
  ] as const)('%s infers its fields from the first record', (_name, run) => {
    const result = run(RECORDS);
    expect(result.totalRecords).toBe(RECORDS.length);
    expect(result.reductionRatio).toBeGreaterThanOrEqual(0);
    expect(result.reductionRatio).toBeLessThanOrEqual(1);
  });

  it('produces no pairs for an empty corpus', () => {
    expect(suffixArraysBlocking([]).pairs).toStrictEqual([]);
    expect(extendedSuffixArraysBlocking([]).pairs).toStrictEqual([]);
    expect(extendedQGramsBlocking([]).pairs).toStrictEqual([]);
  });

  it('honours an explicit minimum length', () => {
    // With a minimum length longer than every token only the whole-token blocks
    // survive, so the pair comes from the shared city alone.
    const short = extendedSuffixArraysBlocking(RECORDS, { minLength: 20 });
    expect(short.pairs).toStrictEqual([{ leftId: 0, rightId: 1 }]);
    // A shorter minimum adds substring blocks and therefore more candidates.
    const long = extendedSuffixArraysBlocking(RECORDS, { minLength: 4 });
    expect(long.pairs.length).toBeGreaterThanOrEqual(short.pairs.length);
  });

  it('stops combining q-grams once the token is exhausted', () => {
    // A short token yields few q-grams, so the level loop hits its bound before
    // the combination budget is spent.
    const tiny: readonly Record<string, unknown>[] = [{ code: 'abcdef' }, { code: 'abcdef' }];
    const result = extendedQGramsBlocking(tiny, {
      qgrams: 3,
      maxCombinations: 50,
      threshold: 1,
    });
    expect(result.pairs).toHaveLength(1);
  });
});
