/**
 * SQL path: the corpus-weighted comparison must compute what the JavaScript
 * scorer computes.
 *
 * A scorer that only exists in one path is the failure mode this whole module
 * was written to avoid: `token_set` used to mean "split on punctuation" in
 * JavaScript and a different thing in SQL, and nothing failed. These tests run
 * the real DuckDB backend and compare level assignments against
 * `IdfCosineScorer`, so a drift between the two is a test failure rather than a
 * leaderboard number nobody can explain.
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  buildCorpusStatistics,
  IdfCosineScorer,
  runSqlLinkage,
  runSqlPipeline,
} from '@agentix-e/entity-resolver-core';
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

const LEFT = [
  { id: 'l0', name: 'Canon PowerShot SD500 silver' },
  { id: 'l1', name: 'Nikon D40 kit lens' },
  { id: 'l2', name: 'Sony Cybershot DSC W55' },
  { id: 'l3', name: 'Canon SD500 battery' },
];

const RIGHT = [
  { id: 'r0', name: 'Canon SD500 PowerShot' },
  { id: 'r1', name: 'Nikon D40 body only' },
  { id: 'r2', name: 'Sony DSCW55 camera' },
  { id: 'r3', name: 'Canon battery pack' },
];

/** A config with one comparison, so the level partition is observable. */
function oneLevelConfig(threshold: number) {
  return {
    comparisons: [
      {
        field: 'name',
        scorerName: 'idf_cosine',
        levels: [{ label: 'match', threshold }],
      },
    ],
    blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }] },
    matchThreshold: 0.5,
  } as const;
}

/**
 * The JavaScript scorer's answer for every candidate pair.
 *
 * Keyed by `leftId:rightId` with the pools' own index spaces, which is what the
 * SQL result also reports.
 */
function jsMatchedPairs(threshold: number): Set<string> {
  const scorer = new IdfCosineScorer(buildCorpusStatistics([...LEFT, ...RIGHT], ['name']));
  const matched = new Set<string>();
  LEFT.forEach((a, i) => {
    RIGHT.forEach((b, j) => {
      if (scorer.score('name', a.name, b.name) >= threshold) matched.add(`${i}:${j}`);
    });
  });
  return matched;
}

describe('idf_cosine on the SQL path', () => {
  it('assigns the same pairs the JavaScript scorer would', async () => {
    const backend = create();
    const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), backend);

    // One comparison with one level means at most two distinct weights: the
    // matched level's weight and the prior. The set that cleared the level is
    // therefore recoverable without reaching into the estimator.
    const weights = [...new Set(result.pairs.map((p) => p.weight))];
    expect(weights.length).toBeLessThanOrEqual(2);

    const matchedWeight = Math.max(...weights);
    const sqlMatched = new Set(
      result.pairs.filter((p) => p.weight === matchedWeight).map((p) => `${p.leftId}:${p.rightId}`),
    );

    const expected = jsMatchedPairs(0.5);
    expect(expected.size).toBeGreaterThan(0);
    expect([...sqlMatched].sort()).toEqual([...expected].sort());
  });

  it('is deterministic across runs', async () => {
    const run = async (): Promise<string[]> => {
      const backend = create();
      const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), backend);
      // Sorted: the engine is free to return rows in any order, and the
      // leaderboard's metrics do not depend on it. The values must not move.
      return result.pairs.map((p) => `${p.leftId}:${p.rightId}=${p.weight.toFixed(9)}`).sort();
    };
    expect(await run()).toEqual(await run());
  });

  it('does not need a vector table when nothing is corpus-fitted', async () => {
    const backend = create();
    await runSqlLinkage(
      LEFT,
      RIGHT,
      {
        comparisons: [
          { field: 'name', scorerName: 'token_set', levels: [{ label: 'match', threshold: 0.5 }] },
        ],
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
    );
    const tables = await backend.query(
      `SELECT table_name FROM information_schema.tables WHERE table_name LIKE '__er_%'`,
    );
    expect(tables.map((t) => String(t.table_name)).filter((n) => n.includes('vec'))).toEqual([]);
  });

  it('works for deduplication, where both sides are the same pool', async () => {
    const records = [...LEFT];
    const backend = create();
    const result = await runSqlPipeline(
      records,
      {
        comparisons: [
          { field: 'name', scorerName: 'idf_cosine', levels: [{ label: 'match', threshold: 0.5 }] },
        ],
        blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
    );
    expect(result.pairs.length).toBeGreaterThan(0);
    // A record cannot be its own match: identical values score 1 against
    // themselves, but the pipeline excludes self-pairs before comparison.
    for (const pair of result.pairs) expect(pair.leftId).not.toBe(pair.rightId);
  });
});
