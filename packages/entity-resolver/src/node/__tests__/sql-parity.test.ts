/**
 * In-memory and SQL pushdown paths must agree on candidates and weights.
 *
 * Two divergences were found on the WDC Products multi-class grid: the SQL
 * path skipped `preprocessRecords`, so Unicode repair created blocking tokens
 * that only the in-memory path saw (17,621 pairs against 17,617), and the two
 * paths estimated the chance distribution `u` from different samples. These
 * tests pin both halves with a real in-memory DuckDB: a pair that can only be
 * blocked after `™` repair, identical candidate sets, and weights that agree
 * to floating-point precision.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { runPipeline, linkRecords, runSqlLinkage, runPipelineFromSqlSource } from '../../index.js';
import type { PipelineConfig } from '../../index.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';
import { DuckDbSqlBackend } from '../storage/duckdb-sql-backend.js';

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

const CONFIG: PipelineConfig = {
  comparisons: [
    {
      field: 'title',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.99 },
        { label: 'strong_match', threshold: 0.85 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
  matchThreshold: 0.5,
};

/** Records where `STRIKER™` and `TM-7000` only share the token `tm` after repair. */
const RECORDS = [
  { id: '0', title: 'STRIKER™ 7sv fishfinder', price: '500' },
  { id: '1', title: 'TM-7000 transducer probe', price: '500' },
  { id: '2', title: 'acme widget pro deluxe', price: '10' },
  { id: '3', title: 'acme widget pro deluxe', price: '10' },
  { id: '4', title: 'acme widget lite edition', price: '12' },
  { id: '5', title: 'acme widget lite edition', price: '12' },
  { id: '6', title: 'northwind kettle steel', price: '30' },
  { id: '7', title: 'northwind kettle steel', price: '30' },
];

interface PairLike {
  leftId: number;
  rightId: number;
  weight?: number;
  score: number;
}

function pairMap(pairs: readonly PairLike[]): Map<string, PairLike> {
  const map = new Map<string, PairLike>();
  for (const pair of pairs) map.set(`${pair.leftId}:${pair.rightId}`, pair);
  return map;
}

describe('in-memory and SQL pushdown parity', () => {
  it('blocks the ™-repaired pair on both paths', async () => {
    const memory = await runPipeline(
      RECORDS.map((r) => ({ ...r })),
      CONFIG,
    );
    const sql = await runPipeline(
      RECORDS.map((r) => ({ ...r })),
      CONFIG,
      {
        sqlBackend: create(),
      },
    );

    const memoryPairs = pairMap(memory.scoredPairs);
    const sqlPairs = pairMap(sql.scoredPairs);
    expect(memoryPairs.has('0:1')).toBe(true);
    expect(sqlPairs.has('0:1')).toBe(true);
    expect([...sqlPairs.keys()].sort()).toStrictEqual([...memoryPairs.keys()].sort());
  });

  it('produces the same weights and clusters on both paths', async () => {
    const memory = await runPipeline(
      RECORDS.map((r) => ({ ...r })),
      CONFIG,
    );
    const sql = await runPipeline(
      RECORDS.map((r) => ({ ...r })),
      CONFIG,
      {
        sqlBackend: create(),
      },
    );

    const sqlPairs = pairMap(sql.scoredPairs);
    for (const pair of memory.scoredPairs) {
      const counterpart = sqlPairs.get(`${pair.leftId}:${pair.rightId}`)!;
      expect(counterpart).toBeDefined();
      expect(counterpart.weight).toBeCloseTo(pair.weight ?? 0, 4);
    }
    expect(sql.statistics.totalClusters).toBe(memory.statistics.totalClusters);
    expect(sql.statistics.maxClusterSize).toBe(memory.statistics.maxClusterSize);
  });

  it('decodes HTML character references before blocking on both paths', async () => {
    const records = [
      { id: '0', title: 'Bj&#246;rn networks survey', price: '10' },
      { id: '1', title: 'Björn networks survey', price: '10' },
      { id: '2', title: 'unrelated topic', price: '10' },
    ];
    const memory = await runPipeline(
      records.map((r) => ({ ...r })),
      CONFIG,
    );
    const sql = await runPipeline(
      records.map((r) => ({ ...r })),
      CONFIG,
      { sqlBackend: create() },
    );
    const memoryPairs = pairMap(memory.scoredPairs);
    const sqlPairs = pairMap(sql.scoredPairs);
    expect(memoryPairs.has('0:1')).toBe(true);
    expect(sqlPairs.has('0:1')).toBe(true);
    expect(sqlPairs.get('0:1')!.weight).toBeCloseTo(memoryPairs.get('0:1')!.weight ?? 0, 4);
  });

  it('links two pools with the same weights on both paths', async () => {
    const left = [
      { id: 'l0', title: 'STRIKER™ 7sv fishfinder', price: '500' },
      { id: 'l1', title: 'acme widget pro deluxe', price: '10' },
      { id: 'l2', title: 'northwind kettle steel', price: '30' },
    ];
    const right = [
      { id: 'r0', title: 'TM-7000 transducer probe', price: '500' },
      { id: 'r1', title: 'acme widget pro deluxe', price: '10' },
      { id: 'r2', title: 'northwind kettle steel', price: '30' },
    ];
    const config: PipelineConfig = { ...CONFIG, matchThreshold: 0.5 };

    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
    );
    const sql = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
      create(),
    );

    // The in-memory result indexes the right pool at its global offset; the SQL
    // linkage rebases right ids to the pool it was passed.
    const memoryPairs = new Map(
      memory.scoredPairs.map((pair) => [`${pair.leftId}:${pair.rightId - left.length}`, pair]),
    );
    const sqlAbove = (sql.pairs as PairLike[]).filter(
      (pair) => pair.score >= config.matchThreshold,
    );
    const sqlPairs = pairMap(sqlAbove);
    expect([...sqlPairs.keys()].sort()).toStrictEqual([...memoryPairs.keys()].sort());
    for (const [key, pair] of memoryPairs) {
      expect(sqlPairs.get(key)!.score).toBeCloseTo(pair.score, 4);
    }
  });
});

describe('digit_token_set parity', () => {
  it('scores the digit comparison with the same weight on both paths', async () => {
    const left = [
      { id: 'l0', title: 'Tissot T111.417.37.441.05 T-Race watch', price: '100' },
      { id: 'l1', title: 'Garmin Striker 5cv GT-20TM fishfinder', price: '50' },
    ];
    const right = [
      { id: 'r0', title: 'Tissot T111.417.37.441.06 T-Race watch', price: '100' },
      { id: 'r1', title: 'Garmin Striker 5cv GT-20TM fishfinder', price: '50' },
    ];
    const config: PipelineConfig = {
      comparisons: [
        {
          field: 'title',
          name: 'title_digits',
          scorerName: 'digit_token_set',
          levels: [
            { label: 'same_code', threshold: 0.99 },
            { label: 'partial_code', threshold: 0.5 },
          ],
        },
      ],
      blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
      matchThreshold: 0.5,
    };

    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
    );
    const sql = await runSqlLinkage(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
      create(),
    );
    const memoryPairs = new Map(
      memory.scoredPairs.map((pair) => [`${pair.leftId}:${pair.rightId - left.length}`, pair]),
    );
    const sqlPairs = pairMap(
      (sql.pairs as PairLike[]).filter((pair) => pair.score >= config.matchThreshold),
    );
    expect([...sqlPairs.keys()].sort()).toStrictEqual([...memoryPairs.keys()].sort());
    for (const [key, pair] of memoryPairs) {
      expect(sqlPairs.get(key)!.score).toBeCloseTo(pair.score, 4);
    }
  });
});

describe('streamed SQL source parity', () => {
  it('scores the same candidate pairs to the same weights as the in-memory path', async () => {
    const records = [
      { id: '0', title: 'alpha widget', price: '500' },
      { id: '1', title: 'alpha widgets', price: '500' },
      { id: '2', title: 'beta gadget', price: '10' },
      { id: '3', title: 'beta gadgets', price: '10' },
      { id: '4', title: 'gamma thing', price: '30' },
    ];
    const config: PipelineConfig = {
      ...CONFIG,
      blocking: { passes: [{ fields: ['price'], transforms: ['lowercase'] }] },
    };
    const memory = await runPipeline(
      records.map((r) => ({ ...r })),
      config,
    );
    async function* source(): AsyncIterable<Record<string, unknown>> {
      await Promise.resolve();
      for (const record of records) yield { ...record };
    }
    const backend = new DuckDbSqlBackend();
    backends.push(backend as unknown as NodeDuckDBBackend);
    const streamed = await runPipelineFromSqlSource(source(), {
      backend,
      pipeline: config,
      sqlRules: ['l.price = r.price'],
    });
    const memoryPairs = pairMap(memory.scoredPairs);
    const streamedPairs = pairMap(streamed.scoredPairs);
    expect([...streamedPairs.keys()].sort()).toStrictEqual([...memoryPairs.keys()].sort());
    for (const [key, pair] of memoryPairs) {
      expect(streamedPairs.get(key)!.weight).toBeCloseTo(pair.weight ?? 0, 4);
    }
  });
});
