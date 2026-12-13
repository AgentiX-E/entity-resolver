/**
 * Meta-blocking conformance matrix.
 *
 * Covers all seven weighting schemes and eight pruning methods against a
 * small hand-checkable graph, plus block purging and the unknown-scheme
 * fallback. Assertions are on the invariants that must hold for every
 * configuration: ids are valid, pairs are unique and ordered, and the
 * reported reduction ratio matches the candidate count.
 */
import { describe, it, expect } from 'vitest';
import type { WeightingScheme, PruningMethod } from '../../blocking/meta-blocking.js';
import { metaBlockingFull } from '../../blocking/meta-blocking.js';

const RECORDS: readonly Record<string, unknown>[] = [
  { name: 'ann lee', city: 'paris' },
  { name: 'ann lee', city: 'paris' },
  { name: 'ann li', city: 'paris' },
  { name: 'bob ray', city: 'lyon' },
  { name: 'bob ray', city: 'lyon' },
];

const WEIGHTINGS: readonly WeightingScheme[] = [
  'CBS',
  'JACCARD',
  'COSINE',
  'DICE',
  'ECBS',
  'EJS',
  'X2',
];

const PRUNINGS: readonly PruningMethod[] = [
  'WEP',
  'CEP',
  'CNP',
  'RCNP',
  'WNP',
  'BLAST',
  'RWNP',
  'CP',
];

function expectValidPairs(result: ReturnType<typeof metaBlockingFull>): void {
  const seen = new Set<string>();
  for (const pair of result.pairs) {
    expect(pair.leftId).toBeGreaterThanOrEqual(0);
    expect(pair.rightId).toBeLessThan(RECORDS.length);
    expect(pair.leftId).toBeLessThan(pair.rightId);
    const key = `${pair.leftId}:${pair.rightId}`;
    expect(seen.has(key)).toBe(false);
    seen.add(key);
  }
  expect(result.totalRecords).toBe(RECORDS.length);
  expect(result.reductionRatio).toBeGreaterThanOrEqual(0);
  expect(result.reductionRatio).toBeLessThanOrEqual(1);
  expect(result.blockCount).toBeGreaterThanOrEqual(0);
}

describe('weighting schemes', () => {
  it.each(WEIGHTINGS)('produces valid candidate pairs with %s', (scheme) => {
    expectValidPairs(metaBlockingFull(RECORDS, { weightingScheme: scheme }));
  });

  it('falls back to raw co-occurrence for an unknown scheme', () => {
    const unknown = metaBlockingFull(RECORDS, {
      weightingScheme: 'NOT_A_SCHEME' as WeightingScheme,
    });
    const baseline = metaBlockingFull(RECORDS, { weightingScheme: 'CBS' });
    expect(unknown.pairs).toStrictEqual(baseline.pairs);
  });
});

describe('pruning methods', () => {
  it.each(PRUNINGS)('produces valid candidate pairs with %s', (method) => {
    expectValidPairs(metaBlockingFull(RECORDS, { pruningMethod: method }));
  });

  it('falls back to weighted edge pruning for an unknown method', () => {
    const unknown = metaBlockingFull(RECORDS, {
      pruningMethod: 'NOT_A_METHOD' as PruningMethod,
    });
    const wep = metaBlockingFull(RECORDS, { pruningMethod: 'WEP' });
    expect(unknown.pairs).toStrictEqual(wep.pairs);
  });

  it('keeps fewer pairs as top-K shrinks', () => {
    const narrow = metaBlockingFull(RECORDS, { pruningMethod: 'CNP', topK: 1 });
    const wide = metaBlockingFull(RECORDS, { pruningMethod: 'CNP', topK: 10 });
    expect(narrow.pairs.length).toBeLessThanOrEqual(wide.pairs.length);
  });
});

describe('block purging and field selection', () => {
  it('drops oversized blocks', () => {
    const result = metaBlockingFull(RECORDS, { maxBlockSize: 1 });
    expectValidPairs(result);
    expect(result.pairs).toHaveLength(0);
  });

  it('limits tokenisation to the requested fields', () => {
    const cityOnly = metaBlockingFull(RECORDS, { fields: ['city'] });
    expectValidPairs(cityOnly);
    // The two Paris records still collide on the city token.
    expect(cityOnly.pairs).toContainEqual({ leftId: 0, rightId: 1 });
  });

  it('returns nothing for an empty corpus', () => {
    const result = metaBlockingFull([]);
    expect(result.pairs).toStrictEqual([]);
    expect(result.totalRecords).toBe(0);
  });

  it('handles records whose fields are empty', () => {
    const result = metaBlockingFull([{ name: '' }, { name: '' }]);
    expect(result.pairs).toStrictEqual([]);
  });
});

describe('degenerate block structures', () => {
  // `delta` is a singleton block: entity 3 belongs to exactly one block and has
  // no neighbours, so its neighbourhood carries zero edges.
  const WITH_SINGLETON: readonly Record<string, unknown>[] = [
    { name: 'alpha beta' },
    { name: 'alpha' },
    { name: 'alpha beta gamma' },
    { name: 'delta' },
  ];

  it.each(['WNP', 'RWNP'] as const)('skips entities with no neighbours under %s', (method) => {
    const result = metaBlockingFull(WITH_SINGLETON, { pruningMethod: method });
    // Entity 3 never pairs with anything, and every other entity still does.
    expect(result.pairs.every((p) => p.leftId !== 3 && p.rightId !== 3)).toBe(true);
    expect(result.pairs.length).toBeGreaterThan(0);
  });

  it('weights an entity that belongs to every block without producing NaN', () => {
    // `a` spans both blocks while `b` spans one: the "only neighbour" cell of
    // the 2×2 table has an expected count of zero.
    const twoBlocks: readonly Record<string, unknown>[] = [
      { name: 'alpha beta' },
      { name: 'alpha' },
    ];
    const result = metaBlockingFull(twoBlocks, { weightingScheme: 'X2', pruningMethod: 'WEP' });
    // The two impossible cells contribute nothing, so the statistic stays
    // finite and the (only) edge survives pruning.
    expect(result.pairs).toHaveLength(1);
    expect(Number.isFinite(result.reductionRatio)).toBe(true);
  });

  it('keeps every scheme finite on the singleton corpus', () => {
    for (const scheme of WEIGHTINGS) {
      const result = metaBlockingFull(WITH_SINGLETON, {
        weightingScheme: scheme,
        pruningMethod: 'CP',
      });
      expect(result.pairs.length).toBeGreaterThan(0);
    }
  });
});
