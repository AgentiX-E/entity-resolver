/**
 * SQL path: `qgram_jaccard` must execute and compute what the JavaScript
 * scorer computes.
 *
 * `autoConfigure` classifies a short alphanumeric code column (SKU, model
 * number, product code) as `shortCode` and emits a `qgram_jaccard` comparison.
 * The SQL pipeline had no translation for it, so `runSqlLinkage` with an
 * auto-configured schema threw before scoring a single pair — the same failure
 * mode `sql-date-scorer.test.ts` closed for `date_diff`.
 *
 * These tests run a real in-memory DuckDB, so the trigram expression is
 * executed, not just generated.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { ALL_SCORERS, autoConfigure, runSqlLinkage, runSqlPipeline } from '../../index.js';
import type { FieldMetadata, PipelineConfig } from '../../index.js';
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

const FIELD: FieldMetadata = {
  name: 'sku',
  semanticType: 'string',
  cardinality: 1,
  isNumeric: false,
};

// A constant `group` field is the blocking key, so every cross pair is a
// candidate and the comparison is what decides: the test is about the scorer,
// not about token blocking dropping two-character tokens.
const LEFT = [
  { id: 'l0', group: 'g', sku: 'AB-1234' },
  { id: 'l1', group: 'g', sku: 'AB-1235' },
  { id: 'l2', group: 'g', sku: 'XY-9000' },
  { id: 'l3', group: 'g', sku: 'ab-1234' },
  { id: 'l4', group: 'g', sku: 'QP-5555' },
  { id: 'l5', group: 'g', sku: 'LM-7777' },
  { id: 'l6', group: 'g', sku: 'TZ-8888' },
  { id: 'l7', group: 'g', sku: 'MN-4444' },
];

const RIGHT = [
  { id: 'r0', group: 'g', sku: 'AB-1234' },
  { id: 'r1', group: 'g', sku: 'AB-1236' },
  { id: 'r2', group: 'g', sku: 'ZZ-0000' },
  { id: 'r3', group: 'g', sku: 'AB-12' },
  { id: 'r4', group: 'g', sku: 'QP-5556' },
  { id: 'r5', group: 'g', sku: 'LM-7777' },
  { id: 'r6', group: 'g', sku: 'VW-2222' },
  { id: 'r7', group: 'g', sku: 'KL-3333' },
];

function oneLevelConfig(threshold: number, scorerName = 'qgram_jaccard'): PipelineConfig {
  return {
    comparisons: [
      {
        field: 'sku',
        scorerName,
        levels: [{ label: 'match', threshold }],
      },
    ],
    blocking: { passes: [{ fields: ['group'], transforms: ['lowercase'] }] },
    matchThreshold: 0.5,
  };
}

/** Recover the pairs that cleared the single configured level. */
function matchedPairKeys(result: Awaited<ReturnType<typeof runSqlLinkage>>): Set<string> {
  const weights = [...new Set(result.pairs.map((p) => p.weight))];
  const matchedWeight = Math.max(...weights);
  return new Set(
    result.pairs.filter((p) => p.weight === matchedWeight).map((p) => `${p.leftId}:${p.rightId}`),
  );
}

describe('qgram_jaccard on the SQL path', () => {
  it('agrees with the JavaScript scorer on every candidate pair', async () => {
    const scorer = ALL_SCORERS.qgram_jaccard!;
    const expected = new Set<string>();
    LEFT.forEach((a, i) => {
      RIGHT.forEach((b, j) => {
        if (scorer.score(a.sku, b.sku, FIELD) >= 0.5) expected.add(`${i}:${j}`);
      });
    });
    expect(expected.size).toBeGreaterThan(0);

    const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), create());
    expect([...matchedPairKeys(result)].sort()).toEqual([...expected].sort());
  });

  it('scores an exact value 1 and a sub-trigram value 0', async () => {
    const scorer = ALL_SCORERS.qgram_jaccard!;
    // A three-character string has one trigram, so it can only match itself.
    expect(scorer.score('abc', 'abc', FIELD)).toBe(1);
    expect(scorer.score('ab', 'ab', FIELD)).toBe(1);
    expect(scorer.score('ab', 'abc', FIELD)).toBe(0);

    const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.99), create());
    // AB-1234 against AB-1234 (and its lowercase twin) clear 0.99; the
    // two-character AB-12 has no trigrams to share.
    const matched = matchedPairKeys(result);
    expect(matched.has('0:0')).toBe(true);
    expect(matched.has('3:0')).toBe(true);
    expect(matched.has('0:3')).toBe(false);
  });

  it('is deterministic across runs', async () => {
    const run = async (): Promise<string[]> => {
      const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), create());
      return result.pairs.map((p) => `${p.leftId}:${p.rightId}=${p.weight.toFixed(9)}`).sort();
    };
    expect(await run()).toEqual(await run());
  });

  it('accepts the legacy qgram_tfidf alias', async () => {
    const alias = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5, 'qgram_tfidf'), create());
    const canonical = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), create());
    expect([...matchedPairKeys(alias)].sort()).toEqual([...matchedPairKeys(canonical)].sort());
  });

  it('runs the configuration autoConfigure produces for a short-code column', async () => {
    // The regression that started this: a schema with a mixed alphanumeric
    // code column made the generated config throw on the SQL path.
    const records = [
      { id: '1', title: 'Canon PowerShot camera', code: 'AB_12' },
      { id: '2', title: 'Canon PowerShot camera', code: 'AB_12' },
      { id: '3', title: 'Nikon D40 kit', code: 'CD_99' },
      { id: '4', title: 'Nikon D40 kit', code: 'CD_99' },
    ];
    const { config } = autoConfigure(records);
    expect(config.comparisons.some((c) => c.scorerName === 'qgram_jaccard')).toBe(true);

    const linkage = await runSqlLinkage(records.slice(0, 1), records.slice(1), config, create());
    expect(Array.isArray(linkage.pairs)).toBe(true);

    const dedupe = await runSqlPipeline(records, config, create());
    expect(Array.isArray(dedupe.pairs)).toBe(true);
  });
});
