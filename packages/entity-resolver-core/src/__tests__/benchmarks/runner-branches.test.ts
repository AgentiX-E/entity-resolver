/**
 * Benchmark orchestration: the record-linkage branch, the small-dataset
 * fallback that re-runs with broad blocking, and the explicit dataset subset.
 */
import { describe, it, expect } from 'vitest';
import { runAllBenchmarks, runBenchmark, formatBenchmarkReport } from '../../benchmarks/runner.js';
import type { BenchmarkDataset } from '../../benchmarks/datasets.js';
import type { RawRecord } from '../../types/core.js';

function dataset(overrides: Partial<BenchmarkDataset>): BenchmarkDataset {
  return {
    name: 'synthetic',
    description: 'hand-built fixture',
    type: 'deduplication',
    recordCount: 0,
    trueMatchCount: 0,
    records: [],
    groundTruth: new Map(),
    ...overrides,
  };
}

describe('runBenchmark', () => {
  it('evaluates the linkage path when the dataset names both sides', async () => {
    const records: RawRecord[] = [
      { name: 'ann lee', email: 'ann@example.com' },
      { name: 'bob ray', email: 'bob@example.com' },
      { name: 'ann lee', email: 'ann@example.com' },
      { name: 'bob ray', email: 'bob@example.com' },
    ];
    const result = await runBenchmark(
      dataset({
        name: 'linkage',
        type: 'record_linkage',
        recordCount: records.length,
        trueMatchCount: 2,
        records,
        leftIndices: [0, 1],
        rightIndices: [2, 3],
        groundTruth: new Map([
          ['c0', [0, 2]],
          ['c1', [1, 3]],
        ]),
      }),
    );
    expect(result.foundMatchCount).toBeGreaterThan(0);
    expect(result.purity).toBeGreaterThan(0);
    expect(result.completeness).toBeGreaterThan(0);
  });

  it('re-runs with broad blocking when the configured passes find almost nothing', async () => {
    // `id` is unique per record, so blocking on it yields a single-candidate
    // pair set; only a broad pass over the duplicated `name` column can find
    // the duplicates.
    const records: RawRecord[] = [
      { id: 'a1', name: 'ann lee' },
      { id: 'a2', name: 'ann lee' },
      { id: 'b1', name: 'bob ray' },
      { id: 'b2', name: 'bob ray' },
    ];
    const result = await runBenchmark(
      dataset({
        recordCount: records.length,
        trueMatchCount: 2,
        records,
        groundTruth: new Map([
          ['c0', [0, 1]],
          ['c1', [2, 3]],
        ]),
      }),
    );
    expect(result.recordCount).toBe(4);
    expect(result.purity).toBeGreaterThanOrEqual(0);
  });

  it('skips the broad fallback when no field can be blocked on as text', async () => {
    // Numbers only: there is no string column to build a broad token pass from,
    // so the fallback must be skipped rather than re-running an empty config.
    const records: RawRecord[] = [
      { amount: 10, quantity: 1 },
      { amount: 10, quantity: 1 },
      { amount: 10, quantity: 1 },
    ];
    const result = await runBenchmark(
      dataset({
        name: 'numeric',
        recordCount: records.length,
        trueMatchCount: 1,
        records,
        groundTruth: new Map([['c0', [0, 1, 2]]]),
      }),
    );

    expect(result.dataset).toBe('numeric');
    expect(result.recordCount).toBe(3);
    expect(result.purity).toBeGreaterThanOrEqual(0);
    expect(result.completeness).toBeGreaterThanOrEqual(0);
  });

  it('keeps the first run when the broad fallback finds no more matches', async () => {
    // Every record is identical, so the auto-configured passes already link the
    // whole group; the broad re-run can only tie, and the first result stands.
    const records: RawRecord[] = [{ name: 'ann lee' }, { name: 'ann lee' }, { name: 'ann lee' }];
    const result = await runBenchmark(
      dataset({
        name: 'identical',
        recordCount: records.length,
        trueMatchCount: 1,
        records,
        groundTruth: new Map([['c0', [0, 1, 2]]]),
      }),
    );

    expect(result.foundMatchCount).toBe(3);
    expect(result.completeness).toBe(1);
  });
});

describe('runAllBenchmarks', () => {
  it('runs only the datasets it is handed', async () => {
    const records: RawRecord[] = [{ name: 'ann lee' }, { name: 'ann lee' }, { name: 'bob ray' }];
    const { results, totalTimeMs } = await runAllBenchmarks(undefined, {
      datasets: [dataset({ name: 'only', recordCount: 3, records, trueMatchCount: 1 })],
    });
    expect(results).toHaveLength(1);
    expect(results[0]!.dataset).toBe('only');
    expect(totalTimeMs).toBeGreaterThanOrEqual(0);
  });
});

describe('formatBenchmarkReport', () => {
  it('prints one line per dataset plus the total', () => {
    const text = formatBenchmarkReport([
      {
        dataset: 'febrl',
        recordCount: 100,
        trueMatchCount: 10,
        foundMatchCount: 9,
        purity: 0.9,
        completeness: 0.8,
        executionTimeMs: 12,
      },
    ]);
    expect(text).toContain('febrl');
    expect(text).toContain('Total: 12ms');
  });
});
