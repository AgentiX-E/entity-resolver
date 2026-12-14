/**
 * SQL path: every scorer `autoConfigure` can emit must be executable.
 *
 * `autoConfigure` classifies a column as `date` and emits `dateComparisonSpec`,
 * whose scorer is `date_diff`. The SQL pipeline's scorer map had no entry for
 * it, so `runSqlPipeline(autoConfiguredRecords)` — the natural dedupe call —
 * threw before scoring a single pair. The JS scorer is not the problem: the
 * translation was missing.
 *
 * These tests run a real in-memory DuckDB, so the SQL expression is executed,
 * not just generated.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { autoConfigure, runSqlPipeline } from '@agentix-e/entity-resolver-core';
import type { PipelineConfig } from '@agentix-e/entity-resolver-core';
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

const CONFIG: PipelineConfig = {
  comparisons: [
    {
      field: 'dob',
      scorerName: 'date_diff',
      levels: [
        { label: 'exact_match', threshold: 1 },
        { label: 'within_30_days', threshold: 0.92 },
        { label: 'strong_match', threshold: 0.5 },
      ],
    },
  ],
  // Block on the shared city: the pairs worth comparing differ only in `dob`,
  // and a blocking key has to be equal on both sides.
  blocking: { passes: [{ fields: ['city'], transforms: ['lowercase'] }] },
  matchThreshold: 0.5,
};

const RECORDS = [
  { dob: '1980-03-15', city: 'paris' },
  { dob: '1980-03-15', city: 'paris' }, // identical date
  { dob: '1980-04-14', city: 'paris' }, // 30 days later
  { dob: '1984-06-01', city: 'paris' }, // 1,539 days later
  { dob: 'not a date', city: 'paris' }, // unparseable
];

describe('runSqlPipeline with a date comparison', () => {
  it('scores date agreement without throwing', async () => {
    const result = await runSqlPipeline(RECORDS, CONFIG, create());
    expect(result.pairs.length).toBeGreaterThan(0);
    for (const pair of result.pairs) {
      expect(Number.isFinite(pair.probability)).toBe(true);
      expect(pair.probability).toBeGreaterThanOrEqual(0);
      expect(pair.probability).toBeLessThanOrEqual(1);
    }
  });

  it('ranks an identical date above a month apart, and a month above four years', async () => {
    const result = await runSqlPipeline(RECORDS, CONFIG, create());
    const score = (leftId: number, rightId: number): number => {
      const pair = result.pairs.find(
        (p) =>
          (p.leftId === leftId && p.rightId === rightId) ||
          (p.leftId === rightId && p.rightId === leftId),
      );
      expect(pair, `pair ${String(leftId)}/${String(rightId)} was not scored`).toBeDefined();
      return pair!.probability;
    };

    const identical = score(0, 1);
    const monthApart = score(0, 2);
    const yearsApart = score(0, 3);
    const unparseable = score(0, 4);

    expect(identical).toBeGreaterThan(monthApart);
    expect(monthApart).toBeGreaterThan(yearsApart);
    // An unparseable date is missing evidence, and it must sink the pair rather
    // than fail the query.
    expect(unparseable).toBeLessThan(monthApart);
  });

  it('runs the configuration autoConfigure produces for a date column', async () => {
    // The regression that started this: the natural dedupe call threw because
    // the emitted scorer had no SQL translation.
    const records = [
      { first: 'mary', last: 'nguyen', dob: '1980-03-15' },
      { first: 'marie', last: 'nguyen', dob: '1980-03-16' },
    ];
    const { config } = autoConfigure(records);
    const result = await runSqlPipeline(records, config, create());
    expect(Array.isArray(result.pairs)).toBe(true);
  });
});
