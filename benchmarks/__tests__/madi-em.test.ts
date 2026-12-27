/**
 * MaDI-Bench entity-matching board: dataset registry, gold-mapping projection,
 * pair key orientation and report rendering.
 */
import { describe, expect, it } from 'vitest';
import {
  MADI_COMMIT,
  MADI_DOMAINS,
  MADI_PUBLISHED_EM_F1,
  madiPairKey,
  parsePairCsv,
  projectToTargetSchema,
  renderMadiEmMarkdown,
  scoreSplitAtCut,
} from '../suites/madi-em.js';
import { bestOperatingPoint } from '../lib/metrics.js';
import type { MadiEmReport, MadiMappingRow, PairOutcome } from '../suites/madi-em.js';

describe('MaDI-Bench board registry', () => {
  it('pins the upstream commit and carries the four base domains', () => {
    expect(MADI_COMMIT).toMatch(/^[0-9a-f]{40}$/);
    expect(MADI_DOMAINS.map((d) => d.name)).toStrictEqual([
      'companies',
      'games',
      'music',
      'products',
    ]);
    expect(MADI_DOMAINS.map((d) => d.pairs.length)).toStrictEqual([2, 2, 2, 3]);
  });

  it('records the published P2 and P3 entity-matching F1 per domain', () => {
    for (const domain of MADI_DOMAINS) {
      const row = MADI_PUBLISHED_EM_F1[domain.name]!;
      expect(row.p2).toBeGreaterThan(0.6);
      expect(row.p2).toBeLessThanOrEqual(1);
      expect(row.p3).toBeGreaterThan(0.6);
      expect(row.p3).toBeLessThanOrEqual(1);
    }
    expect(MADI_PUBLISHED_EM_F1.companies!.p2).toBeCloseTo(0.8929, 4);
  });
});

describe('projectToTargetSchema', () => {
  const mapping: MadiMappingRow[] = [
    { source_dataset: 'forbes', source_column: 'forbes_url', target_column: 'id' },
    { source_dataset: 'forbes', source_column: 'company', target_column: 'name' },
    { source_dataset: 'forbes', source_column: 'asset_value', target_column: 'assets' },
    { source_dataset: 'forbes', source_column: 'unused', target_column: null },
    { source_dataset: 'dbpedia', source_column: 'org_name', target_column: 'name' },
  ];

  it('renames mapped columns, folds the id into the aliased key and drops the rest', () => {
    const rows = [
      { forbes_url: 'http://forbes/acme', company: 'Acme', asset_value: 42, unused: 'x' },
    ];
    const projected = projectToTargetSchema(rows, 'forbes', mapping, 'forbes');
    expect(projected).toStrictEqual([
      { id: 'forbes_http://forbes/acme', name: 'Acme', assets: '42' },
    ]);
  });

  it('keeps only the mappings of the requested source', () => {
    const rows = [{ org_name: 'Globex' }];
    const projected = projectToTargetSchema(rows, 'dbpedia', mapping, 'dbpedia');
    expect(projected).toStrictEqual([{ id: 'dbpedia_Globex', name: 'Globex' }]);
  });

  it('resolves the products source names (products_N) for dataset tables', () => {
    const productMapping: MadiMappingRow[] = [
      { source_dataset: 'products_1', source_column: 'product_name', target_column: 'title' },
      { source_dataset: 'products_1', source_column: 'manufacturer', target_column: 'brand' },
    ];
    const rows = [{ product_name: 'RTX 4090', manufacturer: 'NVIDIA' }];
    const projected = projectToTargetSchema(rows, 'products_1', productMapping, 'dataset_1');
    expect(projected).toStrictEqual([
      { id: 'dataset_1_RTX 4090', title: 'RTX 4090', brand: 'NVIDIA' },
    ]);
  });

  it('stringifies numeric and null values without leaking undefined', () => {
    const rows = [{ company: 'Acme', asset_value: null }];
    const [record] = projectToTargetSchema(rows, 'forbes', mapping, 'forbes');
    expect(record!.assets).toBe('');
    expect(record!.id).toBe('forbes_Acme');
  });
});

describe('pair files and keys', () => {
  it('parses header-less rows and skips the id1 header of the products split', () => {
    expect(parsePairCsv('a,b,TRUE\nc,d,FALSE\n')).toStrictEqual([
      { a: 'a', b: 'b', label: true },
      { a: 'c', b: 'd', label: false },
    ]);
    expect(parsePairCsv('id1,id2,label\n1,2,1\n3,4,0\n')).toStrictEqual([
      { a: '1', b: '2', label: true },
      { a: '3', b: '4', label: false },
    ]);
  });

  it('matches both orientations of a source pair through the unordered key', () => {
    const forward = madiPairKey(
      { a: 'dbpedia_4865', b: 'metacritic_14938', label: true },
      'dbpedia',
      'metacritic',
    );
    const reversed = madiPairKey(
      { a: 'metacritic_14938', b: 'dbpedia_4865', label: true },
      'dbpedia',
      'metacritic',
    );
    expect(forward).toBe(reversed);
    expect(forward).toBe('dbpedia_dbpedia_4865|metacritic_metacritic_14938');
  });

  it('prefixes plain ids positionally for tables without a prefix in the id', () => {
    const key = madiPairKey({ a: '7648155', b: '93712089', label: true }, 'dataset_1', 'dataset_2');
    expect(key).toBe('dataset_1_7648155|dataset_2_93712089');
  });
});

describe('renderMadiEmMarkdown', () => {
  it('emits one row per source pair with the paper baselines', () => {
    const report: MadiEmReport = {
      commit: MADI_COMMIT,
      domains: [
        {
          name: 'companies',
          pairs: [
            {
              name: 'forbes_dbpedia',
              leftRows: 2000,
              rightRows: 10085,
              positives: 63,
              candidates: 10674,
              positivesInCandidates: 63,
              bestF1: 0.8673,
              bestPrecision: 0.98,
              bestRecall: 0.7778,
              bestThreshold: 1,
              valThreshold: 0.88,
              valF1: 0.85,
              testAtValF1: 0.8077,
              testAtValPrecision: 0.6774,
              testAtValRecall: 1,
              wallMs: 1990,
            },
          ],
          macroBestF1: 0.8673,
          macroTestAtValF1: 0.8077,
          publishedP2: 0.8929,
          publishedP3: 0.9068,
        },
      ],
    };
    const table = renderMadiEmMarkdown(report);
    expect(table).toContain(
      '| companies | forbes_dbpedia | 63 | 10674 | 0.8673 | 0.8077 | 0.8929 | 0.9068 |',
    );
    expect(table).not.toContain('Products normalised arm');
  });

  it('renders the products normalised arm with per-pair delta and macro row', () => {
    const base: PairOutcome = {
      name: 'prod1_prod2',
      leftRows: 812,
      rightRows: 812,
      positives: 100,
      candidates: 640,
      positivesInCandidates: 90,
      bestF1: 0.75,
      bestPrecision: 0.8,
      bestRecall: 0.7,
      bestThreshold: 1,
      valThreshold: 0.9,
      valF1: 0.74,
      testAtValF1: 0.73,
      testAtValPrecision: 0.78,
      testAtValRecall: 0.69,
      wallMs: 1000,
    };
    const normalized: PairOutcome = {
      ...base,
      bestF1: 0.78,
      testAtValF1: 0.76,
      wallMs: 1100,
    };
    const report: MadiEmReport = {
      commit: MADI_COMMIT,
      domains: [
        {
          name: 'products',
          pairs: [base],
          macroBestF1: 0.75,
          macroTestAtValF1: 0.73,
          publishedP2: 0.8548,
          publishedP3: 0.66,
          normalized: {
            pairs: [normalized],
            macroBestF1: 0.78,
            macroTestAtValF1: 0.76,
          },
        },
      ],
    };
    const table = renderMadiEmMarkdown(report);
    expect(table).toContain('## Products normalised arm (bench-side unit/text canonicalisation)');
    expect(table).toContain('| prod1_prod2 | 0.7500 | 0.7800 | +0.0300 | 0.7600 |');
    expect(table).toContain('| **macro** | 0.7500 | 0.7800 | +0.0300 | 0.7600 |');
  });
});

describe('scoreSplitAtCut', () => {
  const leftIds = ['l1', 'l2'];
  const rightIds = ['r1', 'r2'];

  it('applies a validation cut taken on the weight scale to the test split', () => {
    const valPairs = [
      { leftId: 0, rightId: 0, score: 1, probability: 0.999, weight: 10 },
      { leftId: 1, rightId: 1, score: 0.5, probability: 0.5, weight: 2 },
    ];
    const point = bestOperatingPoint(valPairs, new Set(['l1|r1']), leftIds, rightIds, 0.5);
    expect(point.scale).toBe('weight');
    expect(point.threshold).toBe(10);

    const testPairs = [
      { leftId: 0, rightId: 0, score: 1, probability: 0.999, weight: 10 },
      { leftId: 1, rightId: 1, score: 0.5, probability: 0.5, weight: 2 },
    ];
    const atCut = scoreSplitAtCut(
      testPairs,
      new Set(['l1|r1']),
      leftIds,
      rightIds,
      point.threshold,
    );
    expect(atCut.predictedPairs).toBe(1);
    expect(atCut.f1).toBe(1);
    // The probability scale would have compared ~0.999 against a cut of 10
    // bits and predicted nothing; the cut must stay on the weight scale.
    expect(atCut.truePositives).toBe(1);
  });

  it('keeps saturated pairs separable by their raw weight', () => {
    const testPairs = [
      { leftId: 0, rightId: 0, score: 1, probability: 1, weight: 60 },
      { leftId: 1, rightId: 1, score: 1, probability: 1, weight: 200 },
    ];
    const atCut = scoreSplitAtCut(testPairs, new Set(['l1|r1']), leftIds, rightIds, 120);
    expect(atCut.predictedPairs).toBe(1);
    expect(atCut.truePositives).toBe(0);
    expect(atCut.falsePositives).toBe(1);
  });
});
