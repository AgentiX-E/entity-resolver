/**
 * Conditional-dependence extension on the SQL paths.
 *
 * The interaction tables are estimated once in JavaScript from the same level
 * rows on both engines; the SQL pushdown only has to render the additive
 * correction identically to `computeAggregateMatchWeight`. These tests use a
 * real in-memory DuckDB so the CASE expression, the level-column encoding and
 * the candidate sampling are exercised end to end.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { runPipeline, linkRecords, runSqlLinkage, runPipelineFromSqlSource } from '../../index.js';
import type { PipelineConfig } from '../../index.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
import { renderInteractionSqlExpr } from '../../pipeline/sql-pipeline.js';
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

const COMPARISONS: ComparisonSpec[] = [
  {
    field: 'city',
    scorerName: 'exact',
    levels: [{ label: 'match', isExact: true }],
  },
  {
    field: 'county',
    scorerName: 'exact',
    levels: [{ label: 'match', isExact: true }],
  },
  {
    field: 'region',
    scorerName: 'exact',
    levels: [{ label: 'match', isExact: true }],
  },
];

/** Duplicate/intruder groups sharing the `acme` blocking token whose city,
 *  county and region are correlated by construction. */
const RECORDS = [
  { id: '0', title: 'acme one', city: 'Paris', county: 'Ile', region: 'IDF' },
  { id: '1', title: 'acme two', city: 'Paris', county: 'Ile', region: 'IDF' },
  { id: '2', title: 'acme three', city: 'Paris', county: 'Ile', region: 'IDF' },
  { id: '3', title: 'acme four', city: 'Lyon', county: 'Rhone', region: 'ARA' },
  { id: '4', title: 'acme five', city: 'Lyon', county: 'Rhone', region: 'ARA' },
  { id: '5', title: 'acme six', city: 'Lyon', county: 'Rhone', region: 'ARA' },
  { id: '6', title: 'acme seven', city: 'Nice', county: 'Alpes', region: 'PACA' },
  { id: '7', title: 'acme eight', city: 'Nice', county: 'Alpes', region: 'PACA' },
  { id: '8', title: 'acme nine', city: 'Paris', county: 'Rhone', region: 'IDF' },
  { id: '9', title: 'acme ten', city: 'Lyon', county: 'Alpes', region: 'ARA' },
];

const BLOCKING: PipelineConfig['blocking'] = {
  passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }],
};

function buildConfig(withDependence: boolean): PipelineConfig {
  return {
    comparisons: COMPARISONS,
    blocking: BLOCKING,
    matchThreshold: 0.05,
    ...(withDependence ? { conditionalDependence: { priorStrength: 2 } } : {}),
  };
}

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

describe('in-memory and SQL pushdown conditional scoring', () => {
  it('agrees on candidates and weights with the extension enabled', async () => {
    const conditional = buildConfig(true);
    const base = buildConfig(false);
    const memory = await runPipeline(
      RECORDS.map((r) => ({ ...r })),
      conditional,
    );
    const memoryBase = await runPipeline(
      RECORDS.map((r) => ({ ...r })),
      base,
    );
    const sql = await runPipeline(
      RECORDS.map((r) => ({ ...r })),
      conditional,
      {
        sqlBackend: create(),
      },
    );

    const memoryPairs = pairMap(memory.scoredPairs);
    const basePairs = pairMap(memoryBase.scoredPairs);
    const sqlPairs = pairMap(sql.scoredPairs);
    expect(memoryPairs.size).toBeGreaterThan(0);
    expect([...sqlPairs.keys()].sort()).toStrictEqual([...memoryPairs.keys()].sort());
    for (const [key, pair] of memoryPairs) {
      expect(sqlPairs.get(key)!.weight).toBeCloseTo(pair.weight ?? 0, 4);
    }
    // The option has to change the model, otherwise parity would prove nothing
    // about the rendered interaction CASE.
    let changed = 0;
    for (const [key, pair] of memoryPairs) {
      const before = basePairs.get(key);
      if (before !== undefined && Math.abs((pair.weight ?? 0) - (before.weight ?? 0)) > 1e-3) {
        changed++;
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('agrees between memory and SQL linkage with the extension enabled', async () => {
    const left = [
      { id: 'l0', title: 'acme one', city: 'Paris', county: 'Ile', region: 'IDF' },
      { id: 'l1', title: 'acme two', city: 'Paris', county: 'Ile', region: 'IDF' },
      { id: 'l2', title: 'acme three', city: 'Lyon', county: 'Rhone', region: 'ARA' },
      { id: 'l3', title: 'acme four', city: 'Lyon', county: 'Rhone', region: 'ARA' },
      { id: 'l4', title: 'acme five', city: 'Nice', county: 'Alpes', region: 'PACA' },
      { id: 'l5', title: 'acme six', city: 'Nice', county: 'Alpes', region: 'PACA' },
    ];
    const right = [
      { id: 'r0', title: 'acme one', city: 'Paris', county: 'Ile', region: 'IDF' },
      { id: 'r1', title: 'acme seven', city: 'Paris', county: 'Ile', region: 'IDF' },
      { id: 'r2', title: 'acme eight', city: 'Lyon', county: 'Rhone', region: 'ARA' },
      { id: 'r3', title: 'acme nine', city: 'Lyon', county: 'Rhone', region: 'ARA' },
      { id: 'r4', title: 'acme ten', city: 'Nice', county: 'Alpes', region: 'PACA' },
      { id: 'r5', title: 'acme eleven', city: 'Paris', county: 'Rhone', region: 'IDF' },
    ];
    const config = buildConfig(true);
    const base = buildConfig(false);
    const memory = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      config,
    );
    const memoryBase = await linkRecords(
      left.map((r) => ({ ...r })),
      right.map((r) => ({ ...r })),
      base,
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
    const basePairs = new Map(
      memoryBase.scoredPairs.map((pair) => [`${pair.leftId}:${pair.rightId - left.length}`, pair]),
    );
    const sqlAbove = (sql.pairs as PairLike[]).filter(
      (pair) => pair.score >= config.matchThreshold,
    );
    expect([...pairMap(sqlAbove).keys()].sort()).toStrictEqual([...memoryPairs.keys()].sort());
    for (const [key, pair] of memoryPairs) {
      expect(sqlAbove.find((p) => `${p.leftId}:${p.rightId}` === key)!.score).toBeCloseTo(
        pair.score,
        4,
      );
    }
    let changed = 0;
    for (const [key, pair] of memoryPairs) {
      const before = basePairs.get(key);
      if (before !== undefined && Math.abs(pair.score - before.score) > 1e-3) {
        changed++;
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('scores the streamed SQL source path with the extension', async () => {
    const streamingRecords = RECORDS.map((record) => ({ ...record, city: 'Paris' }));
    const config: PipelineConfig = {
      comparisons: COMPARISONS,
      blocking: { passes: [{ fields: ['city'], transforms: ['lowercase'] }] },
      matchThreshold: 0.05,
      conditionalDependence: { priorStrength: 2 },
    };
    const base: PipelineConfig = {
      comparisons: COMPARISONS,
      blocking: { passes: [{ fields: ['city'], transforms: ['lowercase'] }] },
      matchThreshold: 0.05,
    };
    const memory = await runPipeline(
      streamingRecords.map((r) => ({ ...r })),
      config,
    );
    const memoryBase = await runPipeline(
      streamingRecords.map((r) => ({ ...r })),
      base,
    );
    async function* source(): AsyncIterable<Record<string, unknown>> {
      await Promise.resolve();
      for (const record of streamingRecords) yield { ...record };
    }
    const backend = new DuckDbSqlBackend();
    backends.push(backend as unknown as NodeDuckDBBackend);
    const streamed = await runPipelineFromSqlSource(source(), {
      backend,
      pipeline: config,
      sqlRules: ['l.city = r.city'],
    });
    const memoryPairs = pairMap(memory.scoredPairs);
    const basePairs = pairMap(memoryBase.scoredPairs);
    const streamedPairs = pairMap(streamed.scoredPairs);
    expect([...streamedPairs.keys()].sort()).toStrictEqual([...memoryPairs.keys()].sort());
    let changed = 0;
    for (const [key, pair] of memoryPairs) {
      expect(streamedPairs.get(key)!.weight).toBeCloseTo(pair.weight ?? 0, 4);
      const before = basePairs.get(key);
      if (before !== undefined && Math.abs((pair.weight ?? 0) - (before.weight ?? 0)) > 1e-3) {
        changed++;
      }
    }
    expect(changed).toBeGreaterThan(0);
  });
});

describe('renderInteractionSqlExpr', () => {
  const comparisons: ComparisonSpec[] = [
    {
      field: 'a',
      scorerName: 'exact',
      levels: [
        { label: 'm', isExact: true },
        { label: 'w', threshold: 0.5 },
      ],
    },
    {
      field: 'b',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong', threshold: 0.9 },
        { label: 'null_match', isNull: true },
      ],
    },
  ];

  it('returns an empty term when there are no interactions', () => {
    expect(renderInteractionSqlExpr(comparisons, undefined)).toBe('');
    expect(renderInteractionSqlExpr(comparisons, [])).toBe('');
  });

  it('skips tables for absent comparisons or cells without a rendered level', () => {
    expect(
      renderInteractionSqlExpr(comparisons, [
        { fieldA: 'missing', fieldB: 'b', weights: new Map([['m', new Map([['strong', 1]])]]) },
        { fieldA: 'a', fieldB: 'b', weights: new Map([['unknown', new Map([['strong', 1]])]]) },
        { fieldA: 'a', fieldB: 'b', weights: new Map([['m', new Map([['zero', 1]])]]) },
        { fieldA: 'a', fieldB: 'b', weights: new Map([['m', new Map([['strong', 0]])]]) },
        { fieldA: 'a', fieldB: 'b', weights: new Map([['m', new Map([['strong', 1]])]]) },
      ]),
    ).toBe(' + (CASE WHEN a_level = 0 AND b_level = 0 THEN 1.000000 ELSE 0 END)');
  });

  it('renders multiple tables and maps missing / not_match indices', () => {
    const comparisons2: ComparisonSpec[] = [
      { field: 'a', scorerName: 'exact', levels: [{ label: 'm', isExact: true }] },
      { field: 'b', scorerName: 'exact', levels: [{ label: 'm', isExact: true }] },
      { field: 'c', scorerName: 'jaro_winkler', levels: [{ label: 'strong', threshold: 0.9 }] },
    ];
    const sql = renderInteractionSqlExpr(comparisons2, [
      {
        fieldA: 'a',
        fieldB: 'b',
        weights: new Map([
          ['m', new Map([['m', 1.25]])],
          ['not_match', new Map([['missing', -0.5]])],
        ]),
      },
      {
        fieldA: 'a',
        fieldB: 'c',
        weights: new Map([['missing', new Map([['not_match', 0.75]])]]),
      },
    ]);
    expect(sql).toContain('a_level = 0 AND b_level = 0 THEN 1.250000');
    expect(sql).toContain('a_level = -1 AND b_level = -2 THEN -0.500000');
    expect(sql).toContain('a_level = -2 AND c_level = -1 THEN 0.750000');
    expect(sql).toContain(' ELSE 0 END + CASE WHEN ');
  });

  it('returns an empty term when every table has only unmapped cells', () => {
    expect(
      renderInteractionSqlExpr(comparisons, [
        { fieldA: 'a', fieldB: 'b', weights: new Map([['unknown', new Map([['strong', 1]])]]) },
      ]),
    ).toBe('');
  });

  it('handles an explicit-null comparison through its configured index', () => {
    const sql = renderInteractionSqlExpr(comparisons, [
      {
        fieldA: 'a',
        fieldB: 'b',
        weights: new Map([['m', new Map([['null_match', 2]])]]),
      },
    ]);
    expect(sql).toBe(' + (CASE WHEN a_level = 0 AND b_level = 1 THEN 2.000000 ELSE 0 END)');
  });
});
