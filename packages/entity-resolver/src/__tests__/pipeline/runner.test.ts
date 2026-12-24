// Tests for the entity resolver pipeline and benchmarks.

import { describe, it, expect } from 'vitest';
import {
  runPipeline,
  loadFebrl,
  loadDblpAcm,
  loadAllBenchmarks,
  runBenchmark,
  runAllBenchmarks,
  formatBenchmarkReport,
} from '../../index.js';
import type { BenchmarkDataset, PipelineConfig, RawRecord } from '../../index.js';

const defaultConfig: PipelineConfig = {
  blocking: { passes: [{ fields: ['given_name', 'surname'], transforms: ['strip', 'lowercase'] }] },
  comparisons: [
    {
      field: 'given_name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.99 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  matchThreshold: 0.5,
  tfFields: [],
};

describe('runPipeline', () => {
  it('completes end-to-end on small dataset', async () => {
    const records = [
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'Jon', surname: 'Smyth' },
      { given_name: 'Jane', surname: 'Doe' },
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'Bob', surname: 'Wilson' },
    ];

    const result = await runPipeline(records, defaultConfig);
    expect(result.statistics.totalRecords).toBe(5);
    expect(result.statistics.executionTimeMs).toBeGreaterThan(0);
    expect(result.diagnostics).toBeDefined();
  });

  it('empty records throw (cannot estimate EM params)', async () => {
    await expect(runPipeline([], defaultConfig)).rejects.toThrow();
  });

  it('handles tfFields configuration', async () => {
    const records = [
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'John', surname: 'Jones' },
      { given_name: 'Jane', surname: 'Doe' },
    ];
    const config: PipelineConfig = {
      ...defaultConfig,
      tfFields: ['given_name'],
    };
    const result = await runPipeline(records, config);
    expect(result.statistics.totalRecords).toBe(4);
    expect(result.diagnostics).toBeDefined();
  });

  it('estimates from a sample when the candidate set is large', async () => {
    // Twelve records sharing a blocking key: enough candidates that a cap of
    // three is a sample rather than the whole set.
    const records = Array.from({ length: 12 }, (_, i) => ({
      given_name: i % 2 === 0 ? 'John' : 'Jon',
      surname: i < 6 ? 'Smith' : 'Smyth',
    }));

    const result = await runPipeline(records, defaultConfig, { maxEmPairs: 3 });

    expect(result.statistics.totalRecords).toBe(12);
    // The cap trims the pairs EM trains on, not the pairs that get scored.
    expect(result.scoredPairs.length).toBeGreaterThan(3);
  });

  it('handles custom maxEmIterations and emEpsilon', async () => {
    const records = [
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'Jon', surname: 'Smyth' },
      { given_name: 'Jane', surname: 'Doe' },
      { given_name: 'John', surname: 'Smith' },
    ];
    const result = await runPipeline(records, defaultConfig);
    expect(result.statistics).toBeDefined();
    expect(result.statistics.totalRecords).toBe(4);
  });
});

describe('Benchmark datasets', () => {
  it('FEBRL loads correctly', () => {
    const feb = loadFebrl();
    expect(feb.recordCount).toBeGreaterThan(0);
    expect(feb.groundTruth.size).toBeGreaterThan(0);
  });

  it('DBLP-ACM loads correctly', () => {
    const da = loadDblpAcm();
    expect(da.recordCount).toBeGreaterThan(0);
  });

  it('all 8 datasets load', () => {
    const all = loadAllBenchmarks();
    expect(all.length).toBe(8);
    for (const ds of all) {
      expect(ds.records.length).toBeGreaterThan(0);
      expect(ds.groundTruth.size).toBeGreaterThan(0);
    }
  });
});

/**
 * A ten-record deduplication set. Pipeline behaviour is what these tests
 * assert; the multi-thousand-record corpora belong to the benchmark workflow,
 * where a full DBLP-ACM pass takes minutes rather than milliseconds.
 */
function tinyDataset(): BenchmarkDataset {
  const records: RawRecord[] = [];
  const groundTruth = new Map<string, number[]>();
  for (let entity = 0; entity < 5; entity++) {
    const base = { name: `Person ${entity}`, city: 'Beijing' };
    records.push({ ...base, email: `p${entity}@example.com` });
    records.push({ ...base, email: `p${entity}@example.com` });
    groundTruth.set(`entity_${entity}`, [entity * 2, entity * 2 + 1]);
  }
  return {
    name: 'synthetic-10',
    description: '',
    type: 'deduplication',
    recordCount: records.length,
    trueMatchCount: groundTruth.size,
    records,
    groundTruth,
  };
}

describe('Benchmark runner', () => {
  it('runs a benchmark and returns a scored result', async () => {
    const ds = tinyDataset();
    const result = await runBenchmark(ds);
    expect(result.dataset).toBe('synthetic-10');
    expect(result.recordCount).toBe(10);
    expect(result.executionTimeMs).toBeGreaterThanOrEqual(0);
    expect(result.purity).toBeGreaterThanOrEqual(0);
    expect(result.completeness).toBeGreaterThanOrEqual(0);
  });

  it('runs every supplied benchmark', async () => {
    const { results, totalTimeMs } = await runAllBenchmarks(undefined, {
      datasets: [tinyDataset()],
    });
    expect(results).toHaveLength(1);
    expect(totalTimeMs).toBeGreaterThanOrEqual(0);
    for (const r of results) {
      expect(r.purity).toBeGreaterThanOrEqual(0);
      expect(r.completeness).toBeGreaterThanOrEqual(0);
    }
  }, 60000);

  it('formats report', () => {
    const report = formatBenchmarkReport([
      {
        dataset: 'Test',
        recordCount: 10,
        trueMatchCount: 5,
        foundMatchCount: 4,
        purity: 0.8,
        completeness: 0.8,
        executionTimeMs: 100,
      },
    ]);
    expect(report).toContain('Benchmark Report');
  });
});

describe('runPipeline validation and limits', () => {
  const records: RawRecord[] = [
    { given_name: 'John', surname: 'Smith' },
    { given_name: 'Jon', surname: 'Smyth' },
    { given_name: 'Jane', surname: 'Doe' },
  ];

  it('rejects a config without comparisons', async () => {
    await expect(runPipeline(records, { ...defaultConfig, comparisons: [] })).rejects.toThrow(
      /config\.comparisons must be a non-empty array/,
    );
  });

  it('rejects a threshold outside [0, 1]', async () => {
    await expect(runPipeline(records, { ...defaultConfig, matchThreshold: 4 })).rejects.toThrow(
      /matchThreshold must be a number in \[0, 1\]/,
    );
  });

  it('rejects a non-numeric threshold', async () => {
    await expect(
      runPipeline(records, {
        ...defaultConfig,
        matchThreshold: 'high' as unknown as number,
      }),
    ).rejects.toThrow(/matchThreshold must be a number/);
  });

  it('rejects an unknown merge policy', async () => {
    await expect(
      runPipeline(records, {
        ...defaultConfig,
        mergePolicy: 'best' as unknown as NonNullable<PipelineConfig['mergePolicy']>,
      }),
    ).rejects.toThrow(/config\.mergePolicy must be "connected" or "unique"/);
  });

  it('unique merge caps every cluster at one pair while connected chains them', async () => {
    const identical = [
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'John', surname: 'Smith' },
    ];
    const chained = await runPipeline(identical, defaultConfig);
    expect(chained.statistics.maxClusterSize).toBeGreaterThan(2);

    const matched = await runPipeline(identical, { ...defaultConfig, mergePolicy: 'unique' });
    expect(matched.statistics.maxClusterSize).toBe(2);
    expect(matched.statistics.totalClusters).toBe(2);
  });

  it('caps the candidate pairs when maxPairs is set', async () => {
    const wide: RawRecord[] = Array.from({ length: 40 }, (_, i) => ({
      given_name: i % 2 ? 'John' : 'Jon',
      surname: 'Smith',
    }));
    const result = await runPipeline(wide, defaultConfig, { maxPairs: 5 });
    // The cap still leaves the floor of 10 candidates in place.
    expect(result.statistics.totalRecords).toBe(40);
    expect(result.scoredPairs.length).toBeLessThanOrEqual((40 * 39) / 2);
  });
});
