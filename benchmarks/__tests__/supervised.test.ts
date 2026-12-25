/**
 * Unit tests for the supervised baseline (same-harness label-supervised control).
 *
 * The tests pin the two properties the reported numbers depend on:
 *   - the feature encodings (raw scores in spec order; one-hot over the level
 *     ladder with the residual class as the reference);
 *   - the optimizer (deterministic, learns a separable problem, and the L2
 *     penalty actually shrinks weights).
 */
import { describe, it, expect } from 'vitest';
import {
  featureNames,
  featureVector,
  standardiseRows,
  trainLogistic,
  probability,
  logit,
  type SupervisedExample,
} from '../lib/supervised.js';
import type {
  ComparisonSpec,
  ComparisonVector,
} from '../../packages/entity-resolver/src/matching/comparison.js';
import { MISSING_LEVEL } from '../../packages/entity-resolver/src/matching/comparison.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STANDARD_DATASETS } from '../configs/standard.js';
import { getDatasetPipelineConfig } from '../suites/accuracy.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..');

const SPECS: ComparisonSpec[] = [
  {
    field: 'title',
    scorerName: 'idf_cosine',
    levels: [
      { label: 'strong', threshold: 0.95 },
      { label: 'weak', threshold: 0.4 },
    ],
  },
  { field: 'price', scorerName: 'numeric_diff', levels: [{ label: 'close', threshold: 0.9 }] },
];

const vector = (field: string, level: string, score: number): ComparisonVector => ({
  field,
  level,
  score,
  scorer: 'idf_cosine',
});

describe('featureNames', () => {
  it('names raw features by comparison field in spec order', () => {
    expect(featureNames(SPECS, 'raw')).toEqual(['score:title', 'score:price']);
  });

  it('names one column per declared level plus the missing indicator', () => {
    expect(featureNames(SPECS, 'levels')).toEqual([
      'title:strong',
      'title:weak',
      'title:missing',
      'price:close',
      'price:missing',
    ]);
    // 2 title levels + missing + 1 price level + missing
    expect(featureNames(SPECS, 'levels')).toHaveLength(5);
  });
});

describe('featureVector', () => {
  it('keeps the raw similarity scores verbatim', () => {
    const vectors = [vector('title', 'strong', 0.97), vector('price', 'close', 0.91)];
    expect(featureVector(vectors, SPECS, 'raw')).toEqual([0.97, 0.91]);
  });

  it('activates exactly one level column per field', () => {
    const vectors = [vector('title', 'strong', 0.97), vector('price', 'close', 0.91)];
    expect(featureVector(vectors, SPECS, 'levels')).toEqual([1, 0, 0, 1, 0]);
  });

  it('routes a missing field to its missing column', () => {
    const vectors = [vector('title', MISSING_LEVEL, 0), vector('price', 'close', 1)];
    expect(featureVector(vectors, SPECS, 'levels')).toEqual([0, 0, 1, 1, 0]);
  });

  it('leaves the residual not_match bucket all-zero (the reference class)', () => {
    const vectors = [vector('title', 'not_match', 0.1), vector('price', 'not_match', 0.2)];
    expect(featureVector(vectors, SPECS, 'levels')).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('standardiseRows', () => {
  it('centres each column and scales to unit variance', () => {
    const { mean, std } = standardiseRows([
      [1, 5],
      [3, 5],
    ]);
    expect(mean).toEqual([2, 5]);
    expect(std[0]).toBeCloseTo(1, 10);
    // A constant column has no gradient; the divisor is pinned at 1.
    expect(std[1]).toBe(1);
  });
});

describe('trainLogistic', () => {
  const separable: SupervisedExample[] = [
    { key: 'a', label: 1, features: [0.9, 0.9] },
    { key: 'b', label: 1, features: [0.8, 0.85] },
    { key: 'c', label: 0, features: [0.1, 0.2] },
    { key: 'd', label: 0, features: [0.2, 0.1] },
  ];

  it('separates a separable problem and gives both weights the right sign', () => {
    const model = trainLogistic(separable, 'raw');
    expect(model.weights[0]).toBeGreaterThan(0);
    expect(model.weights[1]).toBeGreaterThan(0);
    for (const row of separable) {
      const p = probability(model, row.features);
      expect(row.label === 1 ? p > 0.5 : p < 0.5).toBe(true);
    }
    // Below the 0.693 of a constant predictor; the default L2 term stops the
    // loss short of zero, which is the intended shrinkage.
    expect(model.finalLoss).toBeLessThan(0.1);
  });

  it('rejects an empty training set instead of returning a NaN model', () => {
    expect(() => trainLogistic([], 'raw')).toThrow(/empty training set/);
  });

  it('is deterministic: two fits of the same data are bit-identical', () => {
    const a = trainLogistic(separable, 'raw');
    const b = trainLogistic(separable, 'raw');
    expect(a.weights).toEqual(b.weights);
    expect(a.bias).toBe(b.bias);
    expect(a.iterations).toBe(b.iterations);
  });

  it('shrinks the weight norm when the L2 penalty grows', () => {
    const light = trainLogistic(separable, 'raw', { l2: 0.001 });
    const heavy = trainLogistic(separable, 'raw', { l2: 10 });
    const norm = (model: typeof light) =>
      Math.sqrt(model.weights.reduce((sum, w) => sum + w * w, 0));
    expect(norm(heavy)).toBeLessThan(norm(light));
  });

  it('keeps the logit finite on a fully one-sided feature column', () => {
    const oneSided: SupervisedExample[] = [
      { key: 'a', label: 1, features: [1, 0] },
      { key: 'b', label: 0, features: [1, 0] },
      { key: 'c', label: 1, features: [1, 1] },
    ];
    const model = trainLogistic(oneSided, 'levels');
    expect(Number.isFinite(logit(model, [1, 1]))).toBe(true);
    expect(Number.isFinite(probability(model, [1, 0]))).toBe(true);
  });
});

describe('supervised development data', () => {
  it('ships a train_pairs.csv for each corner-case ratio with 2,500 pairs', () => {
    for (const dir of ['wdc-products', 'wdc-products-50cc', 'wdc-products-20cc']) {
      const file = path.join(REPO, 'benchmarks', 'datasets', dir, 'train_pairs.csv');
      expect(fs.existsSync(file)).toBe(true);
      const lines = fs.readFileSync(file, 'utf-8').trim().split('\n');
      expect(lines[0]).toBe(
        '"label","title_left","title_right","description_left","description_right","price_left","price_right"',
      );
      expect(lines).toHaveLength(2501);
      expect(lines.slice(1).filter((line) => line.startsWith('"1"')).length).toBe(500);
    }
  });

  it('matches the pair-wise WDC configuration the baseline is trained on', () => {
    const ds = STANDARD_DATASETS.find((entry) => entry.name === 'WDC-Products')!;
    const cfg = getDatasetPipelineConfig(ds.name);
    expect(cfg.comparisons.map((c: { field: string; name?: string }) => c.name ?? c.field)).toEqual(
      ['title_digits', 'title', 'description', 'price'],
    );
    expect(featureNames(cfg.comparisons as ComparisonSpec[], 'levels')).toContain(
      'title_digits:missing',
    );
    expect(featureNames(cfg.comparisons as ComparisonSpec[], 'raw')).toEqual([
      'score:title_digits',
      'score:title',
      'score:description',
      'score:price',
    ]);
  });
});
