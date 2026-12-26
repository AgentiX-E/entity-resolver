/**
 * Classic ER blocking board (Abt-Buy, Amazon-Google, Walmart-Amazon): dataset
 * registry, published SC-Block baselines, truth-key mapping, variant
 * construction and markdown rendering.
 */
import { describe, expect, it } from 'vitest';
import {
  CLASSIC_DATASETS,
  CLASSIC_K_GRID,
  PUBLISHED_CLASSIC,
  classicVariantPasses,
  positionalTruthKeys,
  renderClassicBlockingMarkdown,
} from '../suites/blocking-classic.js';
import type { ClassicBlockingReport } from '../suites/blocking-classic.js';

describe('classic blocking datasets', () => {
  it('registers the three classic benchmarks with their record-text fields', () => {
    expect(CLASSIC_DATASETS.map((d) => d.name)).toStrictEqual([
      'Abt-Buy',
      'Amazon-Google',
      'Walmart-Amazon',
    ]);
    expect(CLASSIC_DATASETS[0]!.fields).toStrictEqual(['name']);
    expect(CLASSIC_DATASETS[1]!.fields).toStrictEqual(['title']);
    expect(CLASSIC_DATASETS[2]!.fields).toStrictEqual([
      'title',
      'category',
      'brand',
      'modelno',
      'price',
    ]);
    expect(CLASSIC_DATASETS[1]!.renames).toStrictEqual({ name: 'title' });
    expect(CLASSIC_DATASETS[0]!.encoding).toBe('latin1');
    expect(CLASSIC_DATASETS[2]!.encoding).toBe('utf-8');
    expect(CLASSIC_DATASETS.map((d) => d.truth)).toStrictEqual([
      'complete-mapping',
      'complete-mapping',
      'test-split',
    ]);
    expect(CLASSIC_DATASETS[2]!.mappingLeft).toBe('id_left');
    expect(CLASSIC_DATASETS[2]!.mappingRight).toBe('id_right');
  });

  it('carries nine published SC-Block baselines per dataset', () => {
    for (const name of ['Abt-Buy', 'Amazon-Google', 'Walmart-Amazon']) {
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
    expect(PUBLISHED_CLASSIC['Walmart-Amazon']![0]).toMatchObject({
      system: 'SC-Block',
      k: 12,
      candidates: 30_648,
    });
    expect(PUBLISHED_CLASSIC['Walmart-Amazon']![1]).toMatchObject({
      system: 'BM25-3',
      k: 12,
      pairCompleteness: 0.9896,
    });
    expect(PUBLISHED_CLASSIC['Walmart-Amazon']![2]).toMatchObject({
      system: 'BM25',
      k: 21,
      candidates: 53_634,
    });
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
  it('leads with the shipped pass and sweeps cosine, bm25 and bm253 top-k passes', () => {
    const variants = classicVariantPasses('Abt-Buy', ['name']);
    expect(variants).toHaveLength(1 + CLASSIC_K_GRID.length * 3);
    expect(variants[0]!.name).toBe('shipped token blocking');
    expect(variants[0]!.passes[0]).toMatchObject({
      fields: ['name'],
      strategy: 'token',
    });
    const cosine = variants.filter((v) => v.name.includes('topk cosine'));
    const bm25 = variants.filter((v) => v.name.includes('topk bm25'));
    const bm253 = variants.filter((v) => v.name.startsWith('bm253 topk'));
    expect(cosine.map((v) => v.passes[0]!.topK)).toStrictEqual([...CLASSIC_K_GRID]);
    expect(bm25.map((v) => v.passes[0]!.topK)).toStrictEqual([...CLASSIC_K_GRID]);
    expect(bm253.map((v) => v.passes[0]!.topK)).toStrictEqual([...CLASSIC_K_GRID]);
    expect(
      cosine.every(
        (v) =>
          v.passes[0]!.scoring === 'cosine' &&
          v.passes[0]!.digitTokens === true &&
          v.passes[0]!.tokenization === undefined,
      ),
    ).toBe(true);
    expect(
      bm25.every(
        (v) =>
          v.passes[0]!.scoring === 'bm25' &&
          v.passes[0]!.digitTokens === true &&
          v.passes[0]!.tokenization === undefined,
      ),
    ).toBe(true);
    expect(
      bm253.every(
        (v) =>
          v.passes[0]!.scoring === 'bm25' &&
          v.passes[0]!.tokenization === 'trigram' &&
          v.passes[0]!.digitTokens === undefined,
      ),
    ).toBe(true);
    expect(bm253.map((v) => v.name)).toContain('bm253 topk k=12 (trigram keys, bm25)');
    expect(cosine.every((v) => v.passes[0]!.fields[0] === 'name')).toBe(true);
    expect(
      classicVariantPasses('Walmart-Amazon', ['title', 'brand'])[1]!.passes[0]!.fields,
    ).toStrictEqual(['title', 'brand']);
  });
});

describe('classic blocking markdown', () => {
  const report: ClassicBlockingReport = {
    generatedAt: '2026-12-26T00:00:00.000Z',
    datasets: [
      {
        name: 'Abt-Buy',
        truth: 'complete-mapping',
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
            name: 'bm253 topk k=12 (trigram keys, bm25)',
            strategy: 'topk',
            scoring: 'bm25',
            topK: 12,
            candidates: 13_019,
            positivePairs: 1097,
            positiveHits: 1080,
            recall: 0.9845,
            reductionRatio: 0.98897,
            blockingMs: 70,
          },
        ],
        published: PUBLISHED_CLASSIC['Abt-Buy']!.slice(0, 2),
      },
      {
        name: 'Walmart-Amazon',
        truth: 'test-split',
        leftRecords: 2554,
        rightRecords: 22074,
        cartesianProduct: 56_376_996,
        positivePairs: 193,
        rows: [
          {
            name: 'topk bm25 k=12 (word keys + digit runs)',
            strategy: 'topk',
            scoring: 'bm25',
            topK: 12,
            candidates: 30_648,
            positivePairs: 193,
            positiveHits: 191,
            recall: 0.9896,
            reductionRatio: 0.99946,
            blockingMs: 2690,
          },
        ],
        published: PUBLISHED_CLASSIC['Walmart-Amazon']!.slice(0, 1),
      },
    ],
  };

  it('renders dataset, measured and published tables', () => {
    const md = renderClassicBlockingMarkdown(report);
    expect(md).toContain('## Abt-Buy (1,081 × 1,092 = 1,180,452 pairs, 1,097 mapped positives)');
    expect(md).toContain(
      '## Walmart-Amazon (2,554 × 22,074 = 56,376,996 pairs, 193 test-split positives)',
    );
    expect(md).toContain(
      '| shipped token blocking | token | — | 15,163 | 98.715% | 0.8897 | 976/1097 | 76 |',
    );
    expect(md).toContain(
      '| bm253 topk k=12 (trigram keys, bm25) | bm25 | 12 | 13,019 | 98.897% | 0.9845 | 1080/1097 | 70 |',
    );
    expect(md).toContain('| SC-Block | supervised | 5 | 99.51% | 5,405 |');
    expect(md).toContain('| BM25-3 | none | 13 | 100.00% | 14,053 |');
    expect(md).toContain('| SC-Block | supervised | 12 | 96.89% | 30,648 |');
    expect(md).toContain('Walmart-Amazon rows use the paper`s own test split');
    expect(md).toContain('character tri-grams');
  });
});
