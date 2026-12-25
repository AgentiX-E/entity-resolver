/**
 * SQL path: the term-frequency correction must reach the scoring SELECT.
 *
 * `tfFields` was accepted by `runSqlLinkage`/`runSqlPipeline` and then ignored,
 * so the option silently did nothing on the SQL path while configs that meant
 * to use it reported untouched scores. These tests run against a real in-memory
 * DuckDB and compare the SQL weights with the JavaScript implementation, so the
 * two paths cannot drift.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { runSqlLinkage, runSqlPipeline } from '../../index.js';
import {
  buildTermFrequencies,
  computeTermFrequencyCorrection,
  TFAdjustmentLookup,
} from '../../index.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

const CONFIG = {
  comparisons: [
    {
      field: 'surname',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.99 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  blocking: { passes: [{ fields: ['surname'], transforms: ['lowercase'] }] },
  matchThreshold: 0.5,
} as const;

async function scoreLinkage(
  left: Record<string, unknown>[],
  right: Record<string, unknown>[],
  tfFields?: readonly string[],
) {
  const backend = create();
  const result = await runSqlLinkage(
    left,
    right,
    { ...CONFIG, ...(tfFields === undefined ? {} : { tfFields }) },
    backend,
  );
  return result.pairs;
}

/**
 * The correction the JavaScript implementation would produce for one pair.
 *
 * Derived from the same corpus the SQL path profiles — the two pools together
 * — so the assertion is that the engine reproduces the formula, not that the
 * formula has a particular value.
 */
function correctionFor(
  left: Record<string, unknown>[],
  right: Record<string, unknown>[],
  leftValue: string,
  rightValue: string,
): number {
  const lookup = new TFAdjustmentLookup(buildTermFrequencies([...left, ...right], ['surname']));
  return computeTermFrequencyCorrection(
    lookup.getFrequency('surname', leftValue),
    lookup.getFrequency('surname', rightValue),
    lookup.meanFrequency('surname'),
  );
}

describe('runSqlLinkage — term-frequency correction', () => {
  // `smith` fills both sides, so agreement on it is weak evidence; `uniqua`
  // appears once, so agreement on it is strong.
  const LEFT = [
    { surname: 'smith' },
    { surname: 'smith' },
    { surname: 'smith' },
    { surname: 'uniqua' },
  ];
  const RIGHT = [{ surname: 'smith' }, { surname: 'smith' }, { surname: 'uniqua' }];

  it('subtracts the cross-corpus correction for a common value', async () => {
    const without = await scoreLinkage(LEFT, RIGHT);
    const withTf = await scoreLinkage(LEFT, RIGHT, ['surname']);

    const pair = (pairs: typeof without) => pairs.find((p) => p.leftId === 0 && p.rightId === 0)!;

    const expected = correctionFor(LEFT, RIGHT, 'smith', 'smith');
    expect(pair(withTf).weight - pair(without).weight).toBeCloseTo(expected, 6);
  });

  it('earns the correction for a value rarer than average', async () => {
    const without = await scoreLinkage(LEFT, RIGHT);
    const withTf = await scoreLinkage(LEFT, RIGHT, ['surname']);

    const pair = (pairs: typeof without) => pairs.find((p) => p.leftId === 3 && p.rightId === 2)!;

    const expected = correctionFor(LEFT, RIGHT, 'uniqua', 'uniqua');
    expect(pair(withTf).weight - pair(without).weight).toBeCloseTo(expected, 6);
  });

  it('leaves scores identical when the config names no field', async () => {
    const without = await scoreLinkage(LEFT, RIGHT);
    const empty = await scoreLinkage(LEFT, RIGHT, []);

    expect(empty.map((p) => p.weight)).toStrictEqual(without.map((p) => p.weight));
  });

  it('keeps the probability consistent with the corrected weight', async () => {
    const pairs = await scoreLinkage(LEFT, RIGHT, ['surname']);

    for (const pair of pairs) {
      expect(pair.probability).toBeCloseTo(2 ** pair.weight / (1 + 2 ** pair.weight), 8);
    }
  });
});

describe('runSqlLinkage — one frequency lookup per comparison on a shared field', () => {
  // Abt-Buy compares `name` twice (digit tokens and IDF cosine) and asks for a
  // term-frequency correction on it. The vocabulary used to be pushed once per
  // comparison, so each lookup joined two copies and every candidate pair came
  // back 16 times; F1 hid it because metrics dedupe by pair key.
  const LEFT = [{ name: 'Canon SD500' }, { name: 'Nikon D40' }];
  const RIGHT = [{ name: 'Canon SD500' }, { name: 'Nikon D40' }];

  it('emits each candidate pair exactly once', async () => {
    const backend = create();
    const result = await runSqlLinkage(
      LEFT,
      RIGHT,
      {
        comparisons: [
          {
            field: 'name',
            name: 'name_digits',
            scorerName: 'digit_token_set',
            levels: [{ label: 'shared_codes', threshold: 0.5 }],
          },
          {
            field: 'name',
            scorerName: 'jaro_winkler',
            levels: [
              { label: 'exact_match', threshold: 0.99 },
              { label: 'weak_match', threshold: 0.5 },
            ],
          },
        ],
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
        tfFields: ['name'],
        matchThreshold: 0.5,
      },
      backend,
    );

    expect(result.pairs.length).toBe(result.stats.blockedPairs);
    const keys = result.pairs.map((p) => `${p.leftId}:${p.rightId}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('runSqlPipeline — dedupe path', () => {
  it('applies the same correction when both sides are one pool', async () => {
    const corpus = [
      { surname: 'smith' },
      { surname: 'smith' },
      { surname: 'smith' },
      { surname: 'uniqua' },
      { surname: 'uniqub' },
    ];
    const backend = create();
    const without = await runSqlPipeline(corpus, CONFIG, backend);
    const withTf = await runSqlPipeline(corpus, { ...CONFIG, tfFields: ['surname'] }, backend);

    const pair = (pairs: readonly { leftId: number; rightId: number; weight?: number }[]) =>
      pairs.find((p) => p.leftId === 0 && p.rightId === 1)!;

    const expected = correctionFor(corpus, corpus, 'smith', 'smith');
    expect(pair(withTf.pairs).weight! - pair(without.pairs).weight!).toBeCloseTo(expected, 6);
  });
});
