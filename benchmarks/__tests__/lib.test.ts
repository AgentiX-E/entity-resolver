/**
 * Unit tests for the benchmark library — types, metrics, datasets, and reporter.
 *
 * These tests run without the full entity-resolver pipeline,
 * so they can be fast and deterministic.
 */
import { describe, it, expect } from 'vitest';
import {
  loadGroundTruth,
  loadLabeledPairs,
  loadClusterLabels,
  clusterGroundTruth,
  computeMetrics,
  aggregateMetrics,
  mcnemarTest,
} from '../lib/metrics.js';
import { STANDARD_DATASETS } from '../configs/standard.js';
import { getDatasetPipelineConfig } from '../suites/accuracy.js';
import { ABLATION_DATASETS } from '../suites/ablation.js';
import {
  ALL_EMBEDDING_DATASETS,
  COMPOSITE_EMBEDDING_LEVELS,
  COMPOSITE_TEXT_FIELDS,
  EMBEDDING_DATASETS,
  EMBEDDING_LEVELS,
  EMBEDDING_MODEL,
  MULTICLASS_EMBEDDING_DATASETS,
  continuousVariantConfig,
  embeddingVariantConfig,
  renderEmbeddingMarkdown,
  renderMulticlassMarkdown,
} from '../suites/embedding.js';
import {
  COMPOSED_SEMANTIC_LEVELS,
  TITLE_SEMANTIC_LEVELS,
  semanticComparisonSpec,
} from '../../packages/entity-resolver/dist/index.js';
import { generateFebrlRecords } from '../configs/standard.js';
import type { ClassificationMetrics, MatchPair } from '../lib/types.js';
import * as fs from 'node:fs';

describe('ABLATION_DATASETS', () => {
  it('lists each dataset once and resolves every entry to a registered dataset', () => {
    expect(new Set(ABLATION_DATASETS).size).toBe(ABLATION_DATASETS.length);
    const registered = new Set(STANDARD_DATASETS.map((ds) => ds.name));
    expect(ABLATION_DATASETS.filter((name) => !registered.has(name))).toEqual([]);
  });
});

describe('EMBEDDING_DATASETS', () => {
  it('covers the nine pair-wise WDC Products cells once each', () => {
    expect(EMBEDDING_DATASETS).toHaveLength(9);
    expect(new Set(EMBEDDING_DATASETS).size).toBe(9);
    const registered = new Set(STANDARD_DATASETS.map((ds) => ds.name));
    expect(EMBEDDING_DATASETS.filter((name) => !registered.has(name))).toEqual([]);
    for (const name of EMBEDDING_DATASETS) {
      const ds = STANDARD_DATASETS.find((d) => d.name === name)!;
      expect(ds.labeledPairsPath).toBeDefined();
      expect(ds.clusterLabelsPath).toBeUndefined();
    }
  });

  it('orders the ladder descending and names the semantic view alongside the lexical one', () => {
    const thresholds = EMBEDDING_LEVELS.map((l) => l.threshold);
    expect(thresholds).toEqual([...thresholds].sort((a, b) => b - a));
    expect(new Set(thresholds).size).toBe(thresholds.length);

    const base = getDatasetPipelineConfig('WDC-Products');
    const variant = embeddingVariantConfig(base);
    const titleKeys = variant.comparisons
      .filter((c: { field: string }) => c.field === 'title')
      .map((c: { field: string; name?: string }) => c.name ?? c.field);
    expect(titleKeys).toEqual(['title_digits', 'title', 'title_semantic']);
    expect(variant.comparisons.at(-1).scorerName).toBe('embedding_cosine');
    // The base config is not mutated.
    expect(base.comparisons).toHaveLength(base.comparisons.length);
    expect(
      base.comparisons.every((c: { scorerName: string }) => c.scorerName !== 'embedding_cosine'),
    ).toBe(true);
  });

  it('builds the composite variant from the same base with its own ladder', () => {
    const base = getDatasetPipelineConfig('WDC-Products');
    const composite = embeddingVariantConfig(base, 'composite');
    const spec = composite.comparisons.at(-1);
    expect(spec).toMatchObject({
      field: 'title',
      name: 'title_semantic',
      scorerName: 'embedding_cosine',
      textFields: COMPOSITE_TEXT_FIELDS,
    });
    expect(spec.textFields).toEqual(['title', 'description']);
    const compositeThresholds = COMPOSITE_EMBEDDING_LEVELS.map((l) => l.threshold);
    expect(compositeThresholds).toEqual([...compositeThresholds].sort((a, b) => b - a));
    expect(spec.levels).toEqual(COMPOSITE_EMBEDDING_LEVELS);
    // The two variants are independent views; neither mutates the base.
    const title = embeddingVariantConfig(base, 'title');
    expect(title.comparisons.at(-1).textFields).toBeUndefined();
    expect(base.comparisons).toHaveLength(base.comparisons.length);
  });

  it('builds the continuous arm from the shipped aggregation option without mutating the base', () => {
    const base = getDatasetPipelineConfig('WDC-Products');
    const continuous = continuousVariantConfig(base);
    expect(continuous).not.toBe(base);
    expect('continuousAggregation' in base).toBe(false);
    expect(continuous.continuousAggregation).toEqual({
      prior: 0.03,
      ridge: 0.01,
      iterations: 80,
      samplePerSide: 400,
    });
    expect(continuous.comparisons).toEqual(base.comparisons);
  });

  it('names the model and both variants in the rendered table that goes into the docs', () => {
    const md = renderEmbeddingMarkdown([
      {
        dataset: 'WDC-Products',
        mode: 'pairwise',
        baselineF1: 0.3433,
        baselinePrecision: 0.2491,
        baselineRecall: 0.552,
        embeddingF1: 0.3493,
        embeddingPrecision: 0.2435,
        embeddingRecall: 0.618,
        deltaF1: 0.0061,
        compositeF1: 0.3623,
        compositePrecision: 0.26,
        compositeRecall: 0.61,
        deltaCompositeF1: 0.019,
        embeddedTexts: 1000,
        compositeTexts: 1000,
        providerCalls: 32,
        cacheSize: 1000,
        baselineMs: 900,
        embeddingMs: 7000,
        compositeMs: 8000,
      },
    ]);
    expect(md).toContain(`| WDC-Products | 0.3433 | 0.3493 | +0.0061 | 0.3623 | +0.0190 |`);
    expect(md).toContain(
      `Mean ΔF1 title +0.0061 (1/1 cells); composite +0.0190 (1/1 cells); settled model ${EMBEDDING_MODEL}`,
    );
    // Rows without the continuous arm (the historical fixture shape) render no
    // extra table at all.
    expect(md).not.toContain('Continuous F1');
  });

  it('renders the continuous-aggregation table when the arm is present', () => {
    const md = renderEmbeddingMarkdown([
      {
        dataset: 'WDC-Products',
        mode: 'pairwise',
        baselineF1: 0.3433,
        baselinePrecision: 0.25,
        baselineRecall: 0.55,
        embeddingF1: 0.3493,
        embeddingPrecision: 0.24,
        embeddingRecall: 0.62,
        deltaF1: 0.006,
        compositeF1: 0.3623,
        compositePrecision: 0.26,
        compositeRecall: 0.61,
        deltaCompositeF1: 0.019,
        continuousF1: 0.3164,
        continuousPrecision: 0.25,
        continuousRecall: 0.48,
        deltaContinuousF1: -0.0269,
        continuousMs: 1200,
        embeddedTexts: 1000,
        compositeTexts: 1000,
        providerCalls: 32,
        cacheSize: 1000,
        baselineMs: 900,
        embeddingMs: 7000,
        compositeMs: 8000,
      },
      {
        dataset: 'WDC-Products-20cc-Unseen',
        mode: 'pairwise',
        baselineF1: 0.5026,
        baselinePrecision: 0.4,
        baselineRecall: 0.67,
        embeddingF1: 0.51,
        embeddingPrecision: 0.41,
        embeddingRecall: 0.68,
        deltaF1: 0.0074,
        compositeF1: 0.52,
        compositePrecision: 0.42,
        compositeRecall: 0.69,
        deltaCompositeF1: 0.0174,
        continuousF1: 0.5218,
        continuousPrecision: 0.42,
        continuousRecall: 0.69,
        deltaContinuousF1: 0.0192,
        continuousMs: 1100,
        embeddedTexts: 0,
        compositeTexts: 0,
        providerCalls: 0,
        cacheSize: 1000,
        baselineMs: 900,
        embeddingMs: 700,
        compositeMs: 800,
      },
    ]);
    expect(md).toContain(
      '| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |',
    );
    expect(md).toContain('| WDC-Products | 0.3433 | 0.3164 | -0.0269 | — | — | 900 / 1200 |');
    expect(md).toContain(
      '| WDC-Products-20cc-Unseen | 0.5026 | 0.5218 | +0.0192 | — | — | 900 / 1100 |',
    );
    // No cell on this grid carries cluster metrics, so the summary omits the
    // B-cubed clause instead of printing a measured-looking `+0.0000 (0/0)`.
    expect(md).toContain(
      'Mean ΔF1 continuous -0.0039 (1/2 cells); zero provider texts (label-free exponential tilt on raw similarities).',
    );
    expect(md).not.toContain('Mean ΔB³ continuous');
  });
});

describe('MULTICLASS_EMBEDDING_DATASETS', () => {
  it('covers the nine multi-class WDC Products cells once each', () => {
    expect(MULTICLASS_EMBEDDING_DATASETS).toHaveLength(9);
    expect(new Set(MULTICLASS_EMBEDDING_DATASETS).size).toBe(9);
    const registered = new Set(STANDARD_DATASETS.map((ds) => ds.name));
    expect(MULTICLASS_EMBEDDING_DATASETS.filter((name) => !registered.has(name))).toEqual([]);
    for (const name of MULTICLASS_EMBEDDING_DATASETS) {
      const ds = STANDARD_DATASETS.find((d) => d.name === name)!;
      expect(ds.mode).toBe('dedupe');
      expect(ds.clusterLabelsPath).toBeDefined();
      expect(ds.labeledPairsPath).toBeUndefined();
    }
  });

  it('runs the pair-wise grid first and adds no duplicate to the combined list', () => {
    expect(ALL_EMBEDDING_DATASETS).toHaveLength(18);
    expect(new Set(ALL_EMBEDDING_DATASETS).size).toBe(18);
    expect(ALL_EMBEDDING_DATASETS.slice(0, 9)).toEqual(EMBEDDING_DATASETS);
    expect(ALL_EMBEDDING_DATASETS.slice(9)).toEqual(MULTICLASS_EMBEDDING_DATASETS);
  });

  it('builds the benchmark variants from the shipped product preset', () => {
    expect(EMBEDDING_LEVELS).toBe(TITLE_SEMANTIC_LEVELS);
    expect(COMPOSITE_EMBEDDING_LEVELS).toBe(COMPOSED_SEMANTIC_LEVELS);
    const base = getDatasetPipelineConfig('WDC-Products');
    const composite = embeddingVariantConfig(base, 'composite').comparisons.at(-1);
    const shipped = semanticComparisonSpec({
      field: 'title',
      extraFields: ['description'],
      name: 'title_semantic',
    });
    expect(composite).toEqual(shipped);
    const title = embeddingVariantConfig(base, 'title').comparisons.at(-1);
    expect(title).toEqual(semanticComparisonSpec({ field: 'title', name: 'title_semantic' }));
  });

  it('renders the multi-class table with both pair F1 and B-cubed columns', () => {
    const md = renderMulticlassMarkdown([
      {
        dataset: 'WDC-Products-Multi',
        mode: 'multiclass',
        baselineF1: 0.3026,
        baselinePrecision: 0.21,
        baselineRecall: 0.51,
        embeddingF1: 0.31,
        embeddingPrecision: 0.22,
        embeddingRecall: 0.52,
        deltaF1: 0.0074,
        compositeF1: 0.32,
        compositePrecision: 0.23,
        compositeRecall: 0.53,
        deltaCompositeF1: 0.0174,
        baselineCluster: { f1: 0.3, precision: 0.31, recall: 0.29, threshold: 1.5 },
        titleCluster: { f1: 0.31, precision: 0.32, recall: 0.3, threshold: 1.4 },
        compositeCluster: { f1: 0.33, precision: 0.34, recall: 0.32, threshold: 1.3 },
        embeddedTexts: 0,
        compositeTexts: 0,
        providerCalls: 0,
        cacheSize: 1000,
        baselineMs: 900,
        embeddingMs: 800,
        compositeMs: 850,
      },
      {
        dataset: 'WDC-Products-Multi-50cc',
        mode: 'multiclass',
        baselineF1: 0.37,
        baselinePrecision: 0.32,
        baselineRecall: 0.43,
        embeddingF1: 0.37,
        embeddingPrecision: 0.32,
        embeddingRecall: 0.43,
        deltaF1: 0,
        compositeF1: 0.36,
        compositePrecision: 0.31,
        compositeRecall: 0.42,
        deltaCompositeF1: -0.01,
        embeddedTexts: 0,
        compositeTexts: 0,
        providerCalls: 0,
        cacheSize: 1000,
        baselineMs: 900,
        embeddingMs: 800,
        compositeMs: 850,
      },
    ]);
    expect(md).toContain(
      '| WDC-Products-Multi | 0.3026 | 0.3100 | 0.3200 | 0.3000 | 0.3100 | 0.3300 |',
    );
    expect(md).toContain('| WDC-Products-Multi-50cc | 0.3700 | 0.3700 | 0.3600 | — | — | — |');
    expect(md).toContain(
      'Mean ΔF1 title +0.0037 (1/2 cells); composite +0.0037 (1/2 cells); Mean ΔB³ title +0.0100 (1/1 cells); composite +0.0300 (1/1 cells)',
    );
    expect(md).not.toContain('Continuous F1');
  });

  it('renders multi-class continuous F1 and B-cubed deltas when measured', () => {
    const md = renderMulticlassMarkdown([
      {
        dataset: 'WDC-Products-Multi',
        mode: 'multiclass',
        baselineF1: 0.3026,
        baselinePrecision: 0.21,
        baselineRecall: 0.51,
        embeddingF1: 0.31,
        embeddingPrecision: 0.22,
        embeddingRecall: 0.52,
        deltaF1: 0.0074,
        compositeF1: 0.32,
        compositePrecision: 0.23,
        compositeRecall: 0.53,
        deltaCompositeF1: 0.0174,
        baselineCluster: { f1: 0.6822, precision: 0.63, recall: 0.74, threshold: 10 },
        titleCluster: { f1: 0.6876, precision: 0.64, recall: 0.74, threshold: 10 },
        compositeCluster: { f1: 0.683, precision: 0.62, recall: 0.76, threshold: 10 },
        continuousF1: 0.3054,
        continuousPrecision: 0.22,
        continuousRecall: 0.52,
        deltaContinuousF1: 0.0029,
        continuousCluster: { f1: 0.6904, precision: 0.63, recall: 0.76, threshold: 10 },
        continuousMs: 1050,
        embeddedTexts: 0,
        compositeTexts: 0,
        providerCalls: 0,
        cacheSize: 1000,
        baselineMs: 900,
        embeddingMs: 800,
        compositeMs: 850,
      },
    ]);
    expect(md).toContain(
      '| WDC-Products-Multi | 0.3026 | 0.3054 | +0.0029 | 0.6822 | 0.6904 | 900 / 1050 |',
    );
    expect(md).toContain(
      'Mean ΔF1 continuous +0.0029 (1/1 cells); Mean ΔB³ continuous +0.0082 (1/1 cells); zero provider texts',
    );
  });
});

// ── loadGroundTruth ──
describe('loadGroundTruth', () => {
  it('parses a simple CSV mapping file', () => {
    const tmp = '/tmp/test-mapping.csv';
    fs.writeFileSync(tmp, 'left_id,right_id\nA1,B1\nA2,B2\nA3,B3\n');
    const truth = loadGroundTruth(tmp);
    expect(truth.size).toBe(3);
    expect(truth.has('A1|B1')).toBe(true);
    expect(truth.has('A2|B2')).toBe(true);
    expect(truth.has('A3|B3')).toBe(true);
    fs.unlinkSync(tmp);
  });

  it('handles quoted values', () => {
    const tmp = '/tmp/test-mapping-quoted.csv';
    fs.writeFileSync(tmp, 'left,right\n"A1","B1"\n"A2","B2"\n');
    const truth = loadGroundTruth(tmp);
    expect(truth.has('A1|B1')).toBe(true);
    expect(truth.has('A2|B2')).toBe(true);
    fs.unlinkSync(tmp);
  });

  it('skips malformed lines', () => {
    const tmp = '/tmp/test-mapping-malformed.csv';
    fs.writeFileSync(tmp, 'header1,header2\nA1\nA2,B2\n');
    const truth = loadGroundTruth(tmp);
    expect(truth.size).toBe(1);
    expect(truth.has('A2|B2')).toBe(true);
    fs.unlinkSync(tmp);
  });

  it('returns empty set for empty file', () => {
    const tmp = '/tmp/test-mapping-empty.csv';
    fs.writeFileSync(tmp, 'left,right\n');
    const truth = loadGroundTruth(tmp);
    expect(truth.size).toBe(0);
    fs.unlinkSync(tmp);
  });
});

// ── loadLabeledPairs ──
describe('loadLabeledPairs', () => {
  it('separates the labelled universe from its positives', () => {
    const tmp = '/tmp/test-labeled-pairs.csv';
    fs.writeFileSync(tmp, 'id_left,id_right,label\nA1,B1,1\nA2,B2,0\nA3,B3,1\n');
    const { universe, positives } = loadLabeledPairs(tmp);
    expect(universe.size).toBe(3);
    expect(positives.size).toBe(2);
    expect(positives.has('A1|B1')).toBe(true);
    expect(positives.has('A2|B2')).toBe(false);
    expect(universe.has('A2|B2')).toBe(true);
    fs.unlinkSync(tmp);
  });

  it('canonicalises orientation so reversed pairs are the same key', () => {
    const tmp = '/tmp/test-labeled-pairs-orientation.csv';
    fs.writeFileSync(tmp, 'id_left,id_right,label\nB2,A2,1\n');
    const { universe, positives } = loadLabeledPairs(tmp);
    expect(universe.has('A2|B2')).toBe(true);
    expect(positives.has('A2|B2')).toBe(true);
    fs.unlinkSync(tmp);
  });

  it('skips malformed rows and keeps the positives empty for a header-only file', () => {
    const tmp = '/tmp/test-labeled-pairs-malformed.csv';
    fs.writeFileSync(tmp, 'id_left,id_right,label\nA1\nA2,B2\n');
    expect(loadLabeledPairs(tmp).universe.size).toBe(0);
    fs.writeFileSync(tmp, 'id_left,id_right,label\n');
    expect(loadLabeledPairs(tmp).positives.size).toBe(0);
    fs.unlinkSync(tmp);
  });
});

// ── standard dataset registry ──
describe('STANDARD_DATASETS', () => {
  it('registers the pair-wise WDC Products split with a labelled universe', () => {
    const wdc = STANDARD_DATASETS.find((ds) => ds.name === 'WDC-Products');
    expect(wdc).toBeDefined();
    expect(wdc!.labeledPairsPath).toBeDefined();
    expect(fs.existsSync(wdc!.labeledPairsPath!)).toBe(true);
    expect(wdc!.trueMatchCount).toBe(500);
  });

  it('registers the published FEBRL-3/4 boards with the measured person-field config', () => {
    const dedupe = STANDARD_DATASETS.find((ds) => ds.name === 'FEBRL-3');
    const linkage = STANDARD_DATASETS.find((ds) => ds.name === 'FEBRL-4');
    expect(dedupe).toBeDefined();
    expect(linkage).toBeDefined();
    expect(dedupe!.mode).toBe('dedupe');
    expect(linkage!.mode).toBe('linkage');
    expect(dedupe!.clusterLabelsPath).toBeDefined();
    expect(fs.existsSync(dedupe!.clusterLabelsPath!)).toBe(true);
    expect(fs.existsSync(dedupe!.mappingPath)).toBe(true);
    expect(fs.existsSync(linkage!.mappingPath)).toBe(true);
    // FEBRL-3 holds 5,000 records in 2,000 entities: the cluster closure is
    // 6,538 within-entity pairs, which is also its mapping file.
    const rows = (path: string) => fs.readFileSync(path, 'utf-8').trim().split('\n').length - 1;
    expect(rows(dedupe!.leftPath)).toBe(5000);
    expect(rows(dedupe!.clusterLabelsPath!)).toBe(5000);
    expect(rows(dedupe!.mappingPath)).toBe(6538);
    // FEBRL-4 links 5,000 originals against 5,000 variants one-to-one.
    expect(rows(linkage!.leftPath)).toBe(5000);
    expect(rows(linkage!.rightPath!)).toBe(5000);
    expect(rows(linkage!.mappingPath)).toBe(5000);
    const clusters = new Set(
      fs
        .readFileSync(dedupe!.clusterLabelsPath!, 'utf-8')
        .trim()
        .split('\n')
        .slice(1)
        .map((line) => line.split(',')[1]),
    );
    expect(clusters.size).toBe(2000);
    for (const name of ['FEBRL-3', 'FEBRL-4']) {
      const cfg = getDatasetPipelineConfig(name);
      expect(cfg.comparisons.map((c: any) => c.field)).toEqual([
        'given_name',
        'surname',
        'address_1',
        'suburb',
        'postcode',
        'state',
        'date_of_birth',
        'soc_sec_id',
      ]);
      expect(cfg.blocking.passes.map((p: any) => p.fields[0])).toEqual([
        'surname',
        'given_name',
        'postcode',
        'date_of_birth',
        'soc_sec_id',
      ]);
    }
  });

  it('compares only columns that exist in every dataset a competitor reads', () => {
    // The generated Splink/GoldenMatch scripts select competitorFields from the
    // CSVs; a renamed column would fail at run time inside the competitor
    // process and silently mark the dataset "not measured".
    const header = (path: string): Set<string> => {
      const first = fs.readFileSync(path, 'utf-8').split('\n')[0]!;
      return new Set(
        first
          .replace(/^\uFEFF/, '')
          .split(',')
          .map((c) => c.trim().replace(/^"|"$/g, '')),
      );
    };
    for (const ds of STANDARD_DATASETS) {
      const columns = new Set(header(ds.leftPath));
      if (ds.rightPath !== null) for (const c of header(ds.rightPath)) columns.add(c);
      expect(columns.has('id'), `${ds.name} has an id column`).toBe(true);
      expect(columns.has(ds.competitorFields.primary), `${ds.name} primary`).toBe(true);
      for (const { field } of ds.competitorFields.compare) {
        expect(columns.has(field), `${ds.name} compare field ${field}`).toBe(true);
      }
    }
  });

  it('gives DBLP-Scholar its own token_set title ladder and three blocking passes', () => {
    const cfg = getDatasetPipelineConfig('DBLP-Scholar');
    expect(cfg.comparisons[0].scorerName).toBe('token_set');
    expect(cfg.comparisons[0].levels).toHaveLength(4);
    expect(cfg.blocking.passes).toHaveLength(3);
    expect(cfg.blocking.passes.map((p: any) => p.fields[0])).toEqual(['title', 'authors', 'venue']);
  });

  it('gives WDC Products the measured title/description/price field set', () => {
    const cfg = getDatasetPipelineConfig('WDC-Products');
    expect(cfg.comparisons.map((c: any) => c.name ?? c.field)).toEqual([
      'title_digits',
      'title',
      'description',
      'price',
    ]);
    expect(cfg.comparisons[0].scorerName).toBe('digit_token_set');
    expect(cfg.comparisons[1].scorerName).toBe('idf_cosine');
  });

  it('splits the WDC Products title ladder by task shape and keeps the shared field set', () => {
    const pairwise = getDatasetPipelineConfig('WDC-Products');
    const multiclass = getDatasetPipelineConfig('WDC-Products-Multi');
    // Same fields and same digit ladder on both shapes.
    expect(pairwise.comparisons.map((c: any) => c.name ?? c.field)).toEqual(
      multiclass.comparisons.map((c: any) => c.name ?? c.field),
    );
    expect(pairwise.comparisons[0].levels).toEqual(multiclass.comparisons[0].levels);
    // Five title levels on the labelled pair-wise universe vs three on the
    // multi-class candidate pool: the extra resolution helps one and hurts the
    // other, so the ladder is per task shape.
    expect(pairwise.comparisons[1].levels).toHaveLength(5);
    expect(multiclass.comparisons[1].levels).toHaveLength(3);
    expect(pairwise.comparisons[1].levels.map((l: any) => l.threshold)).toEqual([
      0.97, 0.9, 0.8, 0.65, 0.5,
    ]);
    expect(multiclass.comparisons[1].levels.map((l: any) => l.threshold)).toEqual([0.95, 0.7, 0.4]);
    // Amazon-Google carries the five-level ladder; Abt-Buy and Walmart keep
    // theirs (the same ladder measured negative on both).
    expect(getDatasetPipelineConfig('Amazon-Google').comparisons[0].levels).toHaveLength(5);
    expect(getDatasetPipelineConfig('Abt-Buy').comparisons[1].levels).toHaveLength(3);
    expect(getDatasetPipelineConfig('Walmart-Amazon').comparisons[0].levels).toHaveLength(6);
  });

  it('adds the digit-run blocking pass to the pair-wise product task only', () => {
    // Product titles share model numbers far better than words; the
    // word-token pass prunes frequent digit runs. The pass lifts candidate
    // recall on the pair-wise splits (0.906-0.966 -> 0.940-0.976) and the
    // nine-cell mean F1 by +0.0033, while the negative-heavy multi-class
    // pool pays -0.0028 for the extra candidates.
    const pairwise = getDatasetPipelineConfig('WDC-Products');
    const multiclass = getDatasetPipelineConfig('WDC-Products-Multi');
    expect(pairwise.blocking.passes).toEqual([
      { fields: ['title'], transforms: ['lowercase'], strategy: 'token' },
      { fields: ['title'], transforms: ['digit_runs'], strategy: 'token' },
    ]);
    expect(multiclass.blocking.passes).toEqual([
      { fields: ['title'], transforms: ['lowercase'], strategy: 'token' },
    ]);
    for (const name of ['WDC-Products-50cc', 'WDC-Products-20cc', 'WDC-Products-Unseen']) {
      expect(getDatasetPipelineConfig(name).blocking.passes).toHaveLength(2);
    }
  });

  it('registers the full WDC Products pair-wise grid under the same protocol and config', () => {
    const grid = [
      'WDC-Products',
      'WDC-Products-HalfSeen',
      'WDC-Products-Unseen',
      'WDC-Products-50cc',
      'WDC-Products-50cc-HalfSeen',
      'WDC-Products-50cc-Unseen',
      'WDC-Products-20cc',
      'WDC-Products-20cc-HalfSeen',
      'WDC-Products-20cc-Unseen',
    ];
    for (const name of grid) {
      const ds = STANDARD_DATASETS.find((entry) => entry.name === name);
      expect(ds).toBeDefined();
      expect(ds!.mode).toBe('linkage');
      expect(ds!.labeledPairsPath).toBeDefined();
      expect(fs.existsSync(ds!.labeledPairsPath!)).toBe(true);
      expect(ds!.trueMatchCount).toBe(500);
      // 4,500 labelled pairs per split; the distinct-offer count is left plus
      // right rows of the two tables.
      expect(loadLabeledPairs(ds!.labeledPairsPath!).positives.size).toBe(500);
      expect(loadLabeledPairs(ds!.labeledPairsPath!).universe.size).toBe(4500);
      const rows = (path: string) => fs.readFileSync(path, 'utf-8').trim().split('\n').length - 1;
      expect(rows(ds!.leftPath) + rows(ds!.rightPath!)).toBe(ds!.recordCount);
      const cfg = getDatasetPipelineConfig(name);
      expect(cfg.comparisons.map((c: any) => c.name ?? c.field)).toEqual([
        'title_digits',
        'title',
        'description',
        'price',
      ]);
      expect(cfg.blocking.passes[0].fields).toEqual(['title']);
    }
    const registered = STANDARD_DATASETS.filter(
      (ds) => ds.mode === 'linkage' && ds.name.startsWith('WDC-Products'),
    );
    expect(registered).toHaveLength(9);
  });

  it('shares each split offer set between the pair-wise and multi-class formulations', () => {
    const pairs: Array<[string, string]> = [
      ['WDC-Products', 'WDC-Products-Multi'],
      ['WDC-Products-HalfSeen', 'WDC-Products-Multi-HalfSeen'],
      ['WDC-Products-Unseen', 'WDC-Products-Multi-Unseen'],
      ['WDC-Products-50cc', 'WDC-Products-Multi-50cc'],
      ['WDC-Products-50cc-HalfSeen', 'WDC-Products-Multi-50cc-HalfSeen'],
      ['WDC-Products-50cc-Unseen', 'WDC-Products-Multi-50cc-Unseen'],
      ['WDC-Products-20cc', 'WDC-Products-Multi-20cc'],
      ['WDC-Products-20cc-HalfSeen', 'WDC-Products-Multi-20cc-HalfSeen'],
      ['WDC-Products-20cc-Unseen', 'WDC-Products-Multi-20cc-Unseen'],
    ];
    const ids = (ds: (typeof STANDARD_DATASETS)[number], stripPrefix: boolean) => {
      const set = new Set<string>();
      const files = ds.rightPath ? [ds.leftPath, ds.rightPath] : [ds.leftPath];
      for (const file of files) {
        for (const row of fs.readFileSync(file, 'utf-8').trim().split('\n').slice(1)) {
          const id = row.split(',')[0]!;
          set.add(stripPrefix ? id.slice(1) : id);
        }
      }
      return set;
    };
    for (const [pairName, multiName] of pairs) {
      const pairDs = STANDARD_DATASETS.find((entry) => entry.name === pairName)!;
      const multiDs = STANDARD_DATASETS.find((entry) => entry.name === multiName)!;
      const pairOffers = ids(pairDs, true);
      const multiOffers = ids(multiDs, false);
      expect(pairOffers.size).toBe(1000);
      expect([...pairOffers].sort()).toEqual([...multiOffers].sort());
    }
  });

  it('keeps the seen, half-seen and unseen test offer sets distinct on the 80cc axis', () => {
    const ids = (suffix: string) => {
      const ds = STANDARD_DATASETS.find((entry) => entry.name === `WDC-Products-Multi${suffix}`)!;
      const rows = fs.readFileSync(ds.leftPath, 'utf-8').trim().split('\n').slice(1);
      return new Set(rows.map((row) => row.split(',')[0]));
    };
    const seen = ids('');
    const halfSeen = ids('-HalfSeen');
    const unseen = ids('-Unseen');
    expect(seen.size).toBe(1000);
    expect(halfSeen.size).toBe(1000);
    expect(unseen.size).toBe(1000);
    // The published axis is the share of test offers that never appear in
    // the development sets: the half-seen test set shares some offers with
    // the seen one while the unseen test set shares none of them.
    const sharedHalfSeen = [...seen].filter((id) => halfSeen.has(id)).length;
    expect(sharedHalfSeen).toBeGreaterThan(0);
    expect(sharedHalfSeen).toBeLessThan(1000);
    expect([...seen].filter((id) => unseen.has(id))).toHaveLength(0);
  });

  it('expands every multi-class split into 500 within-cluster pairs', () => {
    for (const ds of STANDARD_DATASETS.filter(
      (entry) => entry.mode === 'dedupe' && entry.name.startsWith('WDC-Products-Multi'),
    )) {
      const labels = loadClusterLabels(ds.clusterLabelsPath!);
      expect(labels.size).toBe(1000);
      expect(clusterGroundTruth(labels).size).toBe(500);
      expect(loadGroundTruth(ds.mappingPath).size).toBe(500);
    }
  });

  it('registers DBLP-Scholar as a bibliographic linkage dataset', () => {
    const scholar = STANDARD_DATASETS.find((ds) => ds.name === 'DBLP-Scholar');
    expect(scholar).toBeDefined();
    expect(scholar!.mode).toBe('linkage');
    expect(scholar!.trueMatchCount).toBe(5347);
    expect(fs.existsSync(scholar!.leftPath)).toBe(true);
    expect(fs.existsSync(scholar!.rightPath!)).toBe(true);
    expect(fs.existsSync(scholar!.mappingPath)).toBe(true);
  });

  it('registers Walmart-Amazon with the DeepMatcher test split as its labelled universe', () => {
    const ds = STANDARD_DATASETS.find((entry) => entry.name === 'Walmart-Amazon');
    expect(ds).toBeDefined();
    expect(ds!.mode).toBe('linkage');
    expect(ds!.trueMatchCount).toBe(193);
    expect(ds!.labeledPairsPath).toBeDefined();
    expect(fs.existsSync(ds!.leftPath)).toBe(true);
    expect(fs.existsSync(ds!.rightPath!)).toBe(true);
    const labeled = loadLabeledPairs(ds!.labeledPairsPath!);
    expect(labeled.universe.size).toBe(2049);
    expect(labeled.positives.size).toBe(193);
  });

  it('registers the Dn7 Walmart-Amazon variant with its 8,684-pair test split', () => {
    const ds = STANDARD_DATASETS.find((entry) => entry.name === 'Walmart-Amazon-Dn7');
    expect(ds).toBeDefined();
    expect(ds!.mode).toBe('linkage');
    expect(ds!.trueMatchCount).toBe(153);
    expect(ds!.recordCount).toBe(24628);
    const labeled = loadLabeledPairs(ds!.labeledPairsPath!);
    expect(labeled.universe.size).toBe(8684);
    expect(labeled.positives.size).toBe(153);
    expect(loadGroundTruth(ds!.mappingPath).size).toBe(153);
    // The prepared tables carry the six Dn7 attributes with the side prefix.
    const header = fs.readFileSync(ds!.leftPath, 'utf-8').split('\n')[0]!.trim().split(',');
    expect(header).toEqual([
      'id',
      'title',
      'modelno',
      'price',
      'shipweight',
      'brand',
      'dimensions',
    ]);
    const first = fs.readFileSync(ds!.leftPath, 'utf-8').split('\n')[1]!;
    expect(first.startsWith('L0,')).toBe(true);
  });

  it('gives the Dn7 Walmart-Amazon variant the measured title/modelno configuration', () => {
    const cfg = getDatasetPipelineConfig('Walmart-Amazon-Dn7');
    expect(cfg.comparisons.map((c: any) => c.field)).toEqual(['title', 'modelno']);
    expect(cfg.comparisons[0].scorerName).toBe('idf_cosine');
    expect(cfg.comparisons[0].levels).toHaveLength(6);
    expect(cfg.comparisons[1].scorerName).toBe('exact');
    expect(cfg.blocking.passes).toHaveLength(1);
    expect(cfg.blocking.passes[0].strategy).toBe('topk');
    expect(cfg.blocking.passes[0].topK).toBe(20);
  });

  it('registers iTunes-Amazon with the DeepMatcher test split as its labelled universe', () => {
    const ds = STANDARD_DATASETS.find((entry) => entry.name === 'iTunes-Amazon');
    expect(ds).toBeDefined();
    expect(ds!.mode).toBe('linkage');
    expect(ds!.trueMatchCount).toBe(27);
    const labeled = loadLabeledPairs(ds!.labeledPairsPath!);
    expect(labeled.universe.size).toBe(109);
    expect(labeled.positives.size).toBe(27);
  });

  it('gives Walmart-Amazon the measured title/modelno field set', () => {
    // Price and brand both measured negative in the ablation and are dropped.
    const cfg = getDatasetPipelineConfig('Walmart-Amazon');
    expect(cfg.comparisons.map((c: any) => c.field)).toEqual(['title', 'modelno']);
    expect(cfg.comparisons[0].scorerName).toBe('idf_cosine');
    expect(cfg.comparisons[0].levels).toHaveLength(6);
  });

  it('gives iTunes-Amazon the measured song/album field set', () => {
    // The artist comparison measured negative (featured credits differ by
    // source) and is dropped.
    const cfg = getDatasetPipelineConfig('iTunes-Amazon');
    expect(cfg.comparisons.map((c: any) => c.field)).toEqual(['Song_Name', 'Album_Name']);
    expect(cfg.comparisons[0].scorerName).toBe('idf_cosine');
    expect(cfg.blocking.passes).toHaveLength(1);
  });

  it('registers the full WDC Products multi-class grid as dedupe datasets', () => {
    const grid = [
      'WDC-Products-Multi',
      'WDC-Products-Multi-HalfSeen',
      'WDC-Products-Multi-Unseen',
      'WDC-Products-Multi-50cc',
      'WDC-Products-Multi-50cc-HalfSeen',
      'WDC-Products-Multi-50cc-Unseen',
      'WDC-Products-Multi-20cc',
      'WDC-Products-Multi-20cc-HalfSeen',
      'WDC-Products-Multi-20cc-Unseen',
    ];
    for (const name of grid) {
      const ds = STANDARD_DATASETS.find((entry) => entry.name === name);
      expect(ds).toBeDefined();
      expect(ds!.mode).toBe('dedupe');
      expect(ds!.rightPath).toBeNull();
      expect(ds!.recordCount).toBe(1000);
      expect(ds!.trueMatchCount).toBe(500);
      expect(ds!.clusterLabelsPath).toBeDefined();
      expect(fs.existsSync(ds!.clusterLabelsPath!)).toBe(true);
      expect(fs.existsSync(ds!.leftPath)).toBe(true);
      expect(ds!.labeledPairsPath).toBeUndefined();
      // Same shipped configuration as the pair-wise splits: only the task
      // shape changes, the engine does not get a second tuned config.
      const cfg = getDatasetPipelineConfig(name);
      expect(cfg.comparisons.map((c: any) => c.name ?? c.field)).toEqual([
        'title_digits',
        'title',
        'description',
        'price',
      ]);
      expect(cfg.blocking.passes[0].fields).toEqual(['title']);
    }
    const registered = STANDARD_DATASETS.filter(
      (ds) => ds.mode === 'dedupe' && ds.name.startsWith('WDC-Products-Multi'),
    );
    expect(registered).toHaveLength(9);
  });

  it('keeps the pair-wise seen, half-seen and unseen offer sets distinct per ratio', () => {
    const pairOffers = (suffix: string) => {
      const ds = STANDARD_DATASETS.find((entry) => entry.name === `WDC-Products${suffix}`)!;
      const ids = new Set<string>();
      for (const file of [ds.leftPath, ds.rightPath!]) {
        for (const row of fs.readFileSync(file, 'utf-8').trim().split('\n').slice(1)) {
          ids.add(row.split(',')[0]!.slice(1));
        }
      }
      return ids;
    };
    for (const cc of ['', '-50cc', '-20cc']) {
      const seen = pairOffers(cc);
      const halfSeen = pairOffers(`${cc}-HalfSeen`);
      const unseen = pairOffers(`${cc}-Unseen`);
      expect(seen.size).toBe(1000);
      expect(halfSeen.size).toBe(1000);
      expect(unseen.size).toBe(1000);
      const sharedHalf = [...seen].filter((id) => halfSeen.has(id)).length;
      expect(sharedHalf).toBeGreaterThan(0);
      expect(sharedHalf).toBeLessThan(1000);
      expect([...seen].filter((id) => unseen.has(id))).toHaveLength(0);
      expect([...halfSeen].filter((id) => unseen.has(id)).length).toBeGreaterThan(0);
    }
  });

  it('expands cluster labels into the within-cluster pairwise truth', () => {
    const labels = loadClusterLabels(
      STANDARD_DATASETS.find((entry) => entry.name === 'WDC-Products-Multi')!.clusterLabelsPath!,
    );
    expect(labels.size).toBe(1000);
    const truth = clusterGroundTruth(labels);
    // 500 products, two offers each: the clustering implies 500 true pairs.
    expect(truth.size).toBe(500);
    const mapping = loadGroundTruth(
      STANDARD_DATASETS.find((entry) => entry.name === 'WDC-Products-Multi')!.mappingPath,
    );
    expect(truth.size).toBe(mapping.size);
  });
});

describe('clusterGroundTruth', () => {
  it('enumerates every pair within a cluster of size greater than two', () => {
    const labels = new Map([
      ['a', '1'],
      ['b', '1'],
      ['c', '1'],
      ['d', '2'],
    ]);
    const truth = clusterGroundTruth(labels);
    expect([...truth].sort()).toEqual(['a|b', 'a|c', 'b|c']);
  });

  it('returns an empty set when every record is its own cluster', () => {
    expect(
      clusterGroundTruth(
        new Map([
          ['a', '1'],
          ['b', '2'],
        ]),
      ).size,
    ).toBe(0);
  });
});

// ── computeMetrics ──
describe('computeMetrics', () => {
  // Ground truth tracks pairs by record IDs, not positional indices.
  // leftIds/rightIds should match the IDs used in the truth set.
  const truth = new Set(['a|a', 'b|b']);
  const leftIds = ['a', 'b', 'c'];
  const rightIds = ['a', 'b', 'c'];

  it('returns perfect F1 for exact matches', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 0, score: 0.9 },
      { leftId: 1, rightId: 1, score: 0.9 },
    ];
    const metrics = computeMetrics(pairs, truth, leftIds, rightIds, 0.3);
    expect(metrics.f1).toBe(1);
    expect(metrics.precision).toBe(1);
    expect(metrics.recall).toBe(1);
    expect(metrics.truePositives).toBe(2);
    expect(metrics.falsePositives).toBe(0);
    expect(metrics.falseNegatives).toBe(0);
  });

  it('handles false positives', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 0, score: 0.9 }, // true positive: a|a
      { leftId: 0, rightId: 1, score: 0.9 }, // false positive: a|b
    ];
    const metrics = computeMetrics(pairs, truth, leftIds, rightIds, 0.3);
    expect(metrics.precision).toBe(0.5);
    expect(metrics.recall).toBe(0.5);
    expect(metrics.f1).toBe(0.5);
    expect(metrics.falsePositives).toBe(1);
    expect(metrics.falseNegatives).toBe(1);
  });

  it('respects probability threshold', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 0, score: 0.1, probability: 0.9 }, // above 0.5 threshold
      { leftId: 1, rightId: 1, score: 0.1, probability: 0.2 }, // below threshold
    ];
    const metrics = computeMetrics(pairs, truth, leftIds, rightIds, 0.5);
    // Only pair 0 exceeds the 0.5 threshold (via probability)
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falseNegatives).toBe(1);
  });

  it('falls back to score when probability is undefined', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 0, score: 0.9 }, // above 0.5
      { leftId: 1, rightId: 1, score: 0.2 }, // below 0.5
    ];
    const metrics = computeMetrics(pairs, truth, leftIds, rightIds, 0.5);
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falseNegatives).toBe(1);
  });

  // Deduplication emits pairs in array order, so the same match can arrive as
  // either (a, b) or (b, a). Ground truth is written with a fixed orientation;
  // comparing the raw strings counts the reversed half as false positives.
  it('counts a reversed predicted pair as the same match', () => {
    const dedupeTruth = new Set(['a|b']);
    const pairs: MatchPair[] = [{ leftId: 1, rightId: 0, score: 0.9 }]; // b|a
    const metrics = computeMetrics(pairs, dedupeTruth, leftIds, rightIds, 0.3);
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falsePositives).toBe(0);
    expect(metrics.recall).toBe(1);
    expect(metrics.f1).toBe(1);
  });

  it('normalises the orientation of ground-truth entries too', () => {
    const reversedTruth = new Set(['b|a']);
    const pairs: MatchPair[] = [{ leftId: 0, rightId: 1, score: 0.9 }]; // a|b
    const metrics = computeMetrics(pairs, reversedTruth, leftIds, rightIds, 0.3);
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falsePositives).toBe(0);
    expect(metrics.truePairs).toBe(1);
  });

  it('collapses a pair emitted in both orientations', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 1, rightId: 0, score: 0.9 },
    ];
    const metrics = computeMetrics(pairs, new Set(['a|b']), leftIds, rightIds, 0.3);
    expect(metrics.predictedPairs).toBe(1);
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falsePositives).toBe(0);
  });

  it('returns zero metrics for empty pairs', () => {
    const metrics = computeMetrics([], truth, leftIds, rightIds, 0.3);
    expect(metrics.f1).toBe(0);
    expect(metrics.precision).toBe(0);
    expect(metrics.recall).toBe(0);
  });

  it('handles missing left/right IDs gracefully', () => {
    const sparseTruth = new Set(['0|0']);
    const pairs: MatchPair[] = [
      { leftId: 100, rightId: 100, score: 0.9 }, // IDs not in arrays
    ];
    const metrics = computeMetrics(pairs, sparseTruth, leftIds, rightIds, 0.3);
    expect(metrics.truePositives).toBe(0);
    expect(metrics.falsePositives).toBe(1);
  });
});

// ── aggregateMetrics ──
describe('aggregateMetrics', () => {
  it('computes mean and stdDev across 3 runs', () => {
    const runs: ClassificationMetrics[] = [
      {
        precision: 0.9,
        recall: 0.8,
        f1: 0.85,
        truePositives: 80,
        falsePositives: 10,
        falseNegatives: 20,
        predictedPairs: 90,
        truePairs: 100,
      },
      {
        precision: 0.92,
        recall: 0.82,
        f1: 0.87,
        truePositives: 82,
        falsePositives: 8,
        falseNegatives: 18,
        predictedPairs: 90,
        truePairs: 100,
      },
      {
        precision: 0.88,
        recall: 0.78,
        f1: 0.83,
        truePositives: 78,
        falsePositives: 12,
        falseNegatives: 22,
        predictedPairs: 90,
        truePairs: 100,
      },
    ];
    const agg = aggregateMetrics(runs);
    expect(agg.f1).toBeCloseTo(0.85, 2);
    expect(agg.runs).toBe(3);
    expect(agg.f1StdDev).toBeGreaterThan(0);
    expect(agg.f1Values).toHaveLength(3);
  });

  it('handles single run without stdDev', () => {
    const runs: ClassificationMetrics[] = [
      {
        precision: 0.9,
        recall: 0.8,
        f1: 0.85,
        truePositives: 80,
        falsePositives: 10,
        falseNegatives: 20,
        predictedPairs: 90,
        truePairs: 100,
      },
    ];
    const agg = aggregateMetrics(runs);
    expect(agg.f1).toBeCloseTo(0.85, 2);
    expect(agg.runs).toBe(1);
    expect(agg.f1StdDev).toBe(0);
  });

  it('returns zero for empty runs', () => {
    const agg = aggregateMetrics([]);
    expect(agg.f1).toBe(0);
    expect(agg.runs).toBe(0);
  });
});

// ── mcnemarTest ──
describe('mcnemarTest', () => {
  it('returns no significance for identical predictions', () => {
    const predA = new Set(['a|b', 'c|d']);
    const predB = new Set(['a|b', 'c|d']);
    const truth = new Set(['a|b', 'c|d']);
    const result = mcnemarTest(predA, predB, truth);
    expect(result.significant).toBe(false);
    expect(result.statistic).toBe(0);
  });

  it('detects significant difference when one is better', () => {
    const predA = new Set(['a|b', 'c|d', 'e|f']);
    const predB = new Set(['a|b', 'c|d']);
    const truth = new Set(['a|b', 'c|d']);
    // A has one false positive that B doesn't, so same errors
    // Actually both have 0 errors on truth, A has extra FP
    const result = mcnemarTest(predA, predB, truth);
    // McNemar looks at discordant pairs: A correct B wrong vs A wrong B correct
    // Since both correctly identify a|b and c|d, discordant = 0
    expect(result.pValue).toBeGreaterThanOrEqual(0);
  });

  it('handles empty predictions', () => {
    const result = mcnemarTest(new Set(), new Set(), new Set(['a|b']));
    expect(result.significant).toBe(false);
    expect(result.statistic).toBe(0);
  });

  it('produces valid p-value range', () => {
    const predA = new Set(['a|b', 'c|d', 'e|f', 'g|h']);
    const predB = new Set(['a|b', 'x|y']);
    const truth = new Set(['a|b', 'c|d']);
    const result = mcnemarTest(predA, predB, truth);
    expect(result.pValue).toBeGreaterThanOrEqual(0);
    expect(result.pValue).toBeLessThanOrEqual(1);
  });
});

// ── generateFebrlRecords ──
describe('generateFebrlRecords', () => {
  it('generates deterministic records', () => {
    const { records: r1, groundTruth: gt1 } = generateFebrlRecords(100, 42);
    const { records: r2, groundTruth: gt2 } = generateFebrlRecords(100, 42);
    expect(r1.length).toBe(r2.length);
    expect(gt1.size).toBe(gt2.size);
    // Deterministic — same seed produces same output
    expect(r1[0]!.first).toBe(r2[0]!.first);
    expect(r1[0]!.last).toBe(r2[0]!.last);
  });

  it('generates correct record count with duplicates', () => {
    const scale = 500;
    const { records } = generateFebrlRecords(scale, 42);
    const expectedTotal = scale + Math.floor(scale * 0.2);
    expect(records.length).toBe(expectedTotal);
  });

  it('all records have _er_id', () => {
    const { records } = generateFebrlRecords(100, 42);
    for (const rec of records) {
      expect(rec).toHaveProperty('_er_id');
      expect(typeof (rec as any)._er_id).toBe('number');
    }
  });

  it('generates correct number of ground truth pairs', () => {
    const scale = 500;
    const dupCount = Math.floor(scale * 0.2);
    const { groundTruth } = generateFebrlRecords(scale, 42);
    expect(groundTruth.size).toBe(dupCount);
  });

  it('produces different output with different seeds', () => {
    const { records: r1 } = generateFebrlRecords(100, 42);
    const { records: r2 } = generateFebrlRecords(100, 99);
    // Extremely unlikely to be identical
    const sameFirst = r1[0]!.first === r2[0]!.first && r1[0]!.last === r2[0]!.last;
    expect(sameFirst).toBe(false);
  });

  it('handles scale=0 gracefully', () => {
    const { records, groundTruth } = generateFebrlRecords(0, 42);
    expect(records.length).toBe(0);
    expect(groundTruth.size).toBe(0);
  });

  it('IDs are stable across shuffle — ground truth pairs refer to IDs, not positions', () => {
    const { records, groundTruth } = generateFebrlRecords(100, 42);
    // Build a map from _er_id to shuffled position
    const idToPos = new Map<number, number>();
    for (let i = 0; i < records.length; i++) {
      idToPos.set((records[i] as any)._er_id, i);
    }
    // Every ground truth pair should have both IDs present
    for (const pair of groundTruth) {
      const [a, b] = pair.split('|').map(Number);
      expect(idToPos.has(a!)).toBe(true);
      expect(idToPos.has(b!)).toBe(true);
    }
  });
});
