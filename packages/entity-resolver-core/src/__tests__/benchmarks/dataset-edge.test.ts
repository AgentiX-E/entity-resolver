// CSV parsing and datasets edge case tests.
import { describe, it, expect } from 'vitest';
import { runBenchmark, runAllBenchmarks } from '../../benchmarks/runner.js';
import {
  loadDblpAcm,
  loadFebrl,
  loadAllBenchmarks,
  type BenchmarkDataset,
} from '../../benchmarks/datasets.js';
import type { RawRecord } from '../../types/core.js';
import {
  generateFebrlDataset,
  generateCoraDataset,
  generateAbtBuyDataset,
  generateAmazonGoogleDataset,
} from '../../benchmarks/generator.js';

describe('Dataset loader edge cases', () => {
  it('FEBRL generates at correct scale', () => {
    const d = loadFebrl();
    expect(d.records.length).toBeGreaterThan(4000);
    expect(d.trueMatchCount).toBeGreaterThan(0);
  });

  it('DBLP-ACM loads real or fallback data', () => {
    const d = loadDblpAcm();
    expect(d.records.length).toBeGreaterThan(50);
    expect(d.groundTruth.size).toBeGreaterThan(0);
  });

  it('all 8 benchmarks load without error', () => {
    const all = loadAllBenchmarks();
    expect(all.length).toBe(8);
    for (const d of all) {
      expect(d.records.length).toBeGreaterThan(0);
      expect(d.name).toBeTruthy();
    }
  });
});

describe('Generator edge cases', () => {
  it('same seed produces identical FEBRL data', () => {
    const a = generateFebrlDataset({ numEntities: 10, recordsPerEntity: 2, noiseRecords: 3 });
    const b = generateFebrlDataset({ numEntities: 10, recordsPerEntity: 2, noiseRecords: 3 });
    expect(a.records.length).toBe(b.records.length);
    expect(a.records[0]!.given_name).toBe(b.records[0]!.given_name);
  });

  it('different generator produces different records', () => {
    const a = generateFebrlDataset({ numEntities: 10, recordsPerEntity: 2, noiseRecords: 3 });
    const c = generateCoraDataset({ numEntities: 10, recordsPerEntity: 2, noiseRecords: 3 });
    expect(a.records[0]).not.toEqual(c.records[0]);
  });

  it('AbtBuy with 3 variants produces NEW: prefix', () => {
    const a = generateAbtBuyDataset({ numEntities: 3, recordsPerEntity: 3, noiseRecords: 0 });
    const names = a.records.map((r) => String(r.name ?? ''));
    expect(names.some((n) => n.startsWith('NEW:'))).toBe(true);
  });

  it('AmazonGoogle produces exact record count', () => {
    const ag = generateAmazonGoogleDataset({
      numEntities: 3,
      recordsPerEntity: 2,
      noiseRecords: 0,
    });
    expect(ag.records.length).toBe(6);
  });

  it('Cora trueMatchCount equals entities', () => {
    const g = generateCoraDataset({ numEntities: 5, recordsPerEntity: 2, noiseRecords: 0 });
    expect(g.trueMatchCount).toBe(5);
  });

  it('FEBRL 5x3 yields valid ground truth', () => {
    const g = generateFebrlDataset({ numEntities: 5, recordsPerEntity: 3, noiseRecords: 3 });
    expect(g.records.length).toBeGreaterThanOrEqual(15);
    expect(g.groundTruth.size).toBe(5);
  });
});

describe('Benchmark runner edge cases', () => {
  it('handles empty dataset with zero scores', async () => {
    const result = await runBenchmark({
      name: 'empty',
      description: '',
      type: 'deduplication' as const,
      recordCount: 0,
      trueMatchCount: 0,
      records: [],
      groundTruth: new Map(),
    });
    expect(result.dataset).toBe('empty');
    expect(result.purity).toBe(0);
    expect(result.completeness).toBe(0);
    expect(result.executionTimeMs).toBeGreaterThanOrEqual(0);
  });

  it('handles single-record dataset with zero scores', async () => {
    const result = await runBenchmark({
      name: 'single',
      description: '',
      type: 'deduplication' as const,
      recordCount: 1,
      trueMatchCount: 0,
      records: [{ name: 'Only' }],
      groundTruth: new Map(),
    });
    expect(result.recordCount).toBe(1);
    expect(result.purity).toBe(0);
    expect(result.completeness).toBe(0);
  });

  it('orchestrates a run over a supplied dataset list', async () => {
    // The unit suite exercises the orchestration only. The full eight-dataset
    // corpus runs for ~15 minutes and belongs to the benchmark workflow.
    const dataset = (name: string, records: RawRecord[]): BenchmarkDataset => ({
      name,
      description: '',
      type: 'deduplication',
      recordCount: records.length,
      trueMatchCount: 1,
      records,
      groundTruth: new Map([['0', [0, 1]]]),
    });
    const small = [
      dataset('tiny-a', [{ name: 'Ann Lee' }, { name: 'Ann Lee' }]),
      dataset('tiny-b', [{ name: 'Bob Ray' }, { name: 'Bob Ray' }]),
    ];
    const { results, totalTimeMs } = await runAllBenchmarks(undefined, { datasets: small });
    expect(results).toHaveLength(small.length);
    expect(totalTimeMs).toBeGreaterThanOrEqual(0);
    for (const r of results) {
      expect(r.purity).toBeGreaterThanOrEqual(0);
      expect(r.completeness).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('CSV parsing edges', () => {
  it('handles escaped quotes within quoted field', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('"He said ""hello"" to me",simple');
    expect(result.length).toBe(2);
    expect(result[0]).toContain('"hello"');
  });

  it('handles commas within quotes', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('"New York, NY",100,active');
    expect(result.length).toBe(3);
    expect(result[0]).toBe('New York, NY');
  });

  it('handles empty line', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('');
    expect(result.length).toBe(1);
    expect(result[0]).toBe('');
  });

  it('handles simple comma separated', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('a,b,c');
    expect(result).toEqual(['a', 'b', 'c']);
  });

  it('handles value containing only quotes', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('"""","normal"');
    expect(result.length).toBe(2);
  });

  it('handles escaped quotes inside quoted fields', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('"say ""hello"" world",simple');
    expect(result).toEqual(['say "hello" world', 'simple']);
  });

  it('handles trailing comma', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('a,b,');
    expect(result).toEqual(['a', 'b', '']);
  });

  it('handles unclosed quotes by treating rest as value', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('"unclosed value,next');
    expect(result.length).toBeGreaterThanOrEqual(1);
  });

  it('handles quoted field with comma inside', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine('"New York, NY",10001');
    expect(result).toEqual(['New York, NY', '10001']);
  });

  it('handles only commas', async () => {
    const { parseCsvLine } = await import('../../benchmarks/datasets.js');
    const result = parseCsvLine(',,');
    expect(result).toEqual(['', '', '']);
  });
});

describe('CSV parsing', () => {
  it('returns nothing for text without a data row', async () => {
    const { parseCsv } = await import('../../benchmarks/datasets.js');
    expect(parseCsv('id,name')).toEqual([]);
    expect(parseCsv('')).toEqual([]);
  });

  it('pads short rows and keeps quoted commas inside one cell', async () => {
    const { parseCsv } = await import('../../benchmarks/datasets.js');
    const rows = parseCsv('id,name,note\n1,"Lee, Ann",ok\n2,"Ray, Bob"\n3,solo,"say ""hi"""');
    expect(rows).toEqual([
      { id: '1', name: 'Lee, Ann', note: 'ok' },
      { id: '2', name: 'Ray, Bob', note: '' },
      { id: '3', name: 'solo', note: 'say "hi"' },
    ]);
  });

  it('keeps every parsed record addressable by header name', async () => {
    const { parseCsv } = await import('../../benchmarks/datasets.js');
    const rows = parseCsv('a,b\n1,2\n3,4');
    expect(rows.map((r) => r.b)).toEqual(['2', '4']);
  });
});
