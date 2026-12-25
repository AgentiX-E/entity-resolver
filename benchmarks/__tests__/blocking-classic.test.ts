/**
 * Classic ER blocking board (Abt-Buy, Amazon-Google): dataset registry,
 * published SC-Block baselines, truth-key mapping, variant construction and
 * markdown rendering.
 */
import { describe, expect, it } from 'vitest';
import {
  CLASSIC_DATASETS,
  PUBLISHED_CLASSIC,
  classicVariantPasses,
  positionalTruthKeys,
  renderClassicBlockingMarkdown,
} from '../suites/blocking-classic.js';
import type { ClassicBlockingReport } from '../suites/blocking-classic.js';

describe('classic blocking datasets', () => {
  it('registers Abt-Buy and Amazon-Google with their title fields', () => {
    expect(CLASSIC_DATASETS.map((d) => d.name)).toStrictEqual(['Abt-Buy', 'Amazon-Google']);
    expect(CLASSIC_DATASETS[0]!.field).toBe('name');
    expect(CLASSIC_DATASETS[1]!.field).toBe('title');
    expect(CLASSIC_DATASETS[1]!.renames).toStrictEqual({ name: 'title' });
    expect(CLASSIC_DATASETS[0]!.encoding).toBe('latin1');
  });

  it('carries nine published SC-Block baselines per dataset', () => {
    for (const name of ['Abt-Buy', 'Amazon-Google']) {
      const rows = PUBLISHED_CLASSIC[name]!;
      expect(rows).toHaveLength(9);
      expect(rows.map((r) => r.system)).toContain('SC-Block');
      expect(rows.map((r) => r.system)).toContain('BM25-3');
      expect(rows.filter((r) => r.labels === 'supervised').map((r) => r.system)).toStrictEqual([
        'SC-Block',
        'SBERT',
      ]);
      expect(rows.every((r) => r.candidates > 0 && r.pairCompleteness <= 1)).toBe(true);
    }
    expect(PUBLISHED_CLASSIC['Abt-Buy']![0]).toMatchObject({ k: 5, candidates: 5_405 });
    expect(PUBLISHED_CLASSIC['Amazon-Google']![0]).toMatchObject({ k: 8, candidates: 10_904 });
  });
});

describe('classic blocking truth mapping', () => {
  const left = [{ id: '10' }, { id: '20' }];
  const right = [{ id: 'a' }, { id: 'b' }];

  it('maps dataset ids to row positions and drops unmapped rows', () => {
    const mapping: Record<string, string>[] = [
      { l: '10', r: 'b' },
      { l: '20', r: 'a' },
      { l: '30', r: 'a' },
      { l: '10', r: 'missing' },
      {},
    ];
    expect(positionalTruthKeys(left, right, mapping, 'l', 'r')).toStrictEqual(['0|1', '1|0']);
  });
});

describe('classic blocking variants', () => {
  it('leads with the shipped pass and adds cosine and bm25 top-k passes', () => {
    const variants = classicVariantPasses('Abt-Buy', 'name');
    expect(variants).toHaveLength(13);
    expect(variants[0]!.name).toBe('shipped token blocking');
    expect(variants[0]!.passes[0]).toMatchObject({
      fields: ['name'],
      strategy: 'token',
    });
    const cosine = variants.filter((v) => v.name.includes('cosine'));
    const bm25 = variants.filter((v) => v.name.includes('bm25'));
    expect(cosine.map((v) => v.passes[0]!.topK)).toStrictEqual([5, 8, 10, 20, 50, 100]);
    expect(bm25.map((v) => v.passes[0]!.topK)).toStrictEqual([5, 8, 10, 20, 50, 100]);
    expect(bm25.every((v) => v.passes[0]!.scoring === 'bm25' && v.passes[0]!.digitTokens)).toBe(
      true,
    );
    expect(cosine.every((v) => v.passes[0]!.fields[0] === 'name')).toBe(true);
  });
});

describe('classic blocking markdown', () => {
  const report: ClassicBlockingReport = {
    generatedAt: '2026-12-26T00:00:00.000Z',
    datasets: [
      {
        name: 'Abt-Buy',
        leftRecords: 1081,
        rightRecords: 1092,
        cartesianProduct: 1_180_452,
        positivePairs: 1097,
        rows: [
          {
            name: 'shipped token blocking',
            strategy: 'token',
            candidates: 15_163,
            positivePairs: 1097,
            positiveHits: 976,
            recall: 0.8897,
            reductionRatio: 0.98715,
            blockingMs: 76,
          },
          {
            name: 'topk bm25 k=5 (title words + digit runs)',
            strategy: 'topk',
            scoring: 'bm25',
            topK: 5,
            candidates: 5_402,
            positivePairs: 1097,
            positiveHits: 1054,
            recall: 0.9608,
            reductionRatio: 0.99542,
            blockingMs: 70,
          },
        ],
        published: PUBLISHED_CLASSIC['Abt-Buy']!.slice(0, 2),
      },
    ],
  };

  it('renders dataset, measured and published tables', () => {
    const md = renderClassicBlockingMarkdown(report);
    expect(md).toContain('## Abt-Buy (1,081 × 1,092 = 1,180,452 pairs, 1,097 positives)');
    expect(md).toContain(
      '| shipped token blocking | token | — | 15,163 | 98.715% | 0.8897 | 976/1097 | 76 |',
    );
    expect(md).toContain(
      '| topk bm25 k=5 (title words + digit runs) | bm25 | 5 | 5,402 | 99.542% | 0.9608 | 1054/1097 | 70 |',
    );
    expect(md).toContain('| SC-Block | supervised | 5 | 99.51% | 5,405 |');
    expect(md).toContain('| BM25-3 | none | 13 | 100.00% | 14,053 |');
  });
});
