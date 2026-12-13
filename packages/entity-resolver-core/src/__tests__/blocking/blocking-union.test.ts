/**
 * Blocking union helpers: GoldenMatch-style oversized-block splitting and the
 * coverage gate that decides whether union blocking pays off.
 */
import { describe, it, expect } from 'vitest';
import { estimateBlockingCoverage, splitOversizedBlocks } from '../../blocking/strategies.js';

function pairKey(leftId: number, rightId: number): string {
  return `${leftId}:${rightId}`;
}

describe('splitOversizedBlocks', () => {
  const records = [
    { name: 'ann', city: 'x' },
    { name: 'ann', city: 'y' },
    { name: 'bob', city: 'x' },
    { name: 'bob', city: 'y' },
  ];

  it('enumerates every pair inside a block that fits', () => {
    const pairs = splitOversizedBlocks(records, [[0, 1, 2]], 10);
    expect(pairs.map((p) => pairKey(p.leftId, p.rightId))).toStrictEqual(['0:1', '0:2', '1:2']);
  });

  it('returns nothing for empty or single-member blocks', () => {
    expect(splitOversizedBlocks(records, [], 10)).toStrictEqual([]);
    expect(splitOversizedBlocks(records, [[3]], 10)).toStrictEqual([]);
  });

  it('deduplicates pairs contributed by several blocks', () => {
    const pairs = splitOversizedBlocks(
      records,
      [
        [0, 1],
        [0, 1],
        [1, 0],
      ],
      10,
    );
    expect(pairs).toStrictEqual([{ leftId: 0, rightId: 1 }]);
  });

  it('splits an oversized block on its first field', () => {
    // maxBlockSize 3 forces the split; "name" yields two sub-blocks of two.
    const pairs = splitOversizedBlocks(records, [[0, 1, 2, 3]], 3);
    expect(pairs.map((p) => pairKey(p.leftId, p.rightId))).toStrictEqual(['0:1', '2:3']);
  });

  it('drops sub-blocks that end up with a single member', () => {
    const unique = [{ name: 'ann' }, { name: 'bob' }, { name: 'cid' }, { name: 'dee' }];
    expect(splitOversizedBlocks(unique, [[0, 1, 2, 3]], 3)).toStrictEqual([]);
  });

  it('falls back to the empty field when a record has no keys', () => {
    const empty: Record<string, unknown>[] = [{}, {}, {}];
    const pairs = splitOversizedBlocks(empty, [[0, 1, 2]], 2);
    expect(pairs.map((p) => pairKey(p.leftId, p.rightId))).toStrictEqual(['0:1', '0:2', '1:2']);
  });
});

describe('estimateBlockingCoverage', () => {
  const pass = (fields: string[], transforms: string[] = ['lowercase']) => ({
    fields,
    transforms,
  });

  it('requires at least two records to say anything', () => {
    expect(estimateBlockingCoverage([{ name: 'ann' }], [pass(['name'])])).toBe(false);
  });

  it('reports full coverage when every record shares a key', () => {
    const records = [{ name: 'ANN' }, { name: 'ann ' }, { name: 'ann' }];
    expect(estimateBlockingCoverage(records, [pass(['name'])])).toBe(true);
  });

  it('reports no coverage when every key is unique', () => {
    const records = [{ name: 'ann' }, { name: 'bob' }];
    expect(estimateBlockingCoverage(records, [pass(['name'])])).toBe(false);
  });

  it('compares only the first hundred records', () => {
    // Records 0-99 are unique; 100 and 101 share a key but fall outside the
    // sample window, so the gate must not claim coverage.
    const records = Array.from({ length: 102 }, (_, i) => ({ name: `p${i}` }));
    records[100] = { name: 'pair' };
    records[101] = { name: 'pair' };
    expect(estimateBlockingCoverage(records, [pass(['name'])])).toBe(false);
  });

  it('honours the coverage target', () => {
    const records = [
      { name: 'ann', city: 'x' },
      { name: 'ann', city: 'y' },
      { name: 'cid', city: 'z' },
      { name: 'dee', city: 'w' },
    ];
    // 2 of 4 records share the name key → 0.5.
    expect(estimateBlockingCoverage(records, [pass(['name'])], 0.5)).toBe(true);
    expect(estimateBlockingCoverage(records, [pass(['name'])], 0.51)).toBe(false);
  });

  it('falls through to a later pass when the first one misses', () => {
    const records = [
      { name: 'ann', city: 'x' },
      { name: 'bob', city: 'x' },
    ];
    expect(estimateBlockingCoverage(records, [pass(['name']), pass(['city'])])).toBe(true);
  });

  it('applies every supported transform when building keys', () => {
    const records = [{ name: 'robert' }, { name: 'rupert' }];
    expect(estimateBlockingCoverage(records, [pass(['name'], ['soundex'])])).toBe(true);
    expect(
      estimateBlockingCoverage([{ name: ' x ' }, { name: 'X' }], [pass(['name'], ['strip'])]),
    ).toBe(true);
    expect(
      estimateBlockingCoverage([{ name: 'x' }, { name: 'X' }], [pass(['name'], ['uppercase'])]),
    ).toBe(true);
    // An unknown transform is a no-op, leaving the lowercased key intact.
    expect(
      estimateBlockingCoverage([{ name: 'x' }, { name: 'X' }], [pass(['name'], ['nonsense'])]),
    ).toBe(true);
  });
});
