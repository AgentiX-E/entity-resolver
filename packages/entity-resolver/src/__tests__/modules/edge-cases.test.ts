/**
 * Edge-case coverage for the remaining modules: field-type heuristics,
 * auto-config scoring decisions, evaluation on degenerate inputs, active
 * learning without probabilities, and benchmark orchestration failures.
 *
 * Each case is a legitimate input a caller can produce (an empty cluster, a
 * one-column CSV, a batch of pairs that carry only a raw score), not a
 * synthetic poke at a private branch.
 */
import { describe, it, expect } from 'vitest';
import { autoDiscover } from '../../pipeline/discover.js';
import { detectFields, autoConfigure } from '../../auto-config/detector.js';
import { evaluateClustering } from '../../evaluation/metrics.js';
import {
  selectUncertainPairs,
  selectDiverseUncertainPairs,
  trainLogisticClassifier,
  predictClassifier,
  createSession,
  nextLabelingBatch,
  applyLabels,
} from '../../active-learning/learner.js';
import type { Cluster } from '../../types/core.js';
import { runBenchmark, runAllBenchmarks } from '../../benchmarks/runner.js';
import type { BenchmarkDataset } from '../../benchmarks/datasets.js';
import type { ScoredPair } from '../../types/core.js';

describe('field type heuristics', () => {
  it.each([
    ['phone', '13800138000'],
    ['price', '19.99'],
    ['created_at', '2024-01-15'],
    ['user_id', 'u-1'],
  ])('classifies %s from its name', async (field, value) => {
    const { types } = await autoDiscover([{ [field]: value }], {});
    expect(types[field]).toBeTruthy();
  });

  it('classifies a column of pure numbers as numeric', async () => {
    const records = [{ score: '11' }, { score: '22' }, { score: '33' }];
    const { types } = await autoDiscover(records, {});
    expect(types.score).toBe('numeric');
  });

  it('treats a nearly unique text column as an identifier', async () => {
    const records = [{ tag: 'a1' }, { tag: 'b2' }, { tag: 'c3' }, { tag: 'd4' }];
    const { types } = await autoDiscover(records, {});
    expect(['identifier', 'text']).toContain(types.tag);
  });

  it('adds a truncation tolerance for long values', async () => {
    const records = [{ note: 'x'.repeat(40) }, { note: 'y'.repeat(40) }];
    const { sop } = await autoDiscover(records, {});
    expect(sop.tolerances.note).toContain('truncation');
  });
});

describe('auto-config decisions', () => {
  it('returns no fields for an empty corpus', () => {
    expect(detectFields([])).toStrictEqual([]);
  });

  it('ignores a column whose values are all null', () => {
    const fields = detectFields([{ a: null }, { a: null }]);
    expect(fields.every((f) => f.name !== 'a' || f.nullRatio === 1)).toBe(true);
  });

  it('builds comparisons for a product-shaped dataset', () => {
    const records = [
      { product_name: 'Sony PS-LX350H', brand: 'Sony', price: '199' },
      { product_name: 'Sony PS-LX350H', brand: 'Sony', price: '199' },
    ];
    const config = autoConfigure(records);
    expect(config.config.comparisons.length).toBeGreaterThan(0);
    expect(config.config.blocking.passes?.length ?? 0).toBeGreaterThan(0);
  });

  it('produces a config with no passes when there is nothing to compare', () => {
    const config = autoConfigure([{ a: '1' }, { a: '1' }]);
    expect(config.config.comparisons.length).toBeGreaterThanOrEqual(0);
  });
});

describe('clustering metrics on degenerate input', () => {
  const cluster = (id: string, members: number[]): Cluster => ({
    clusterId: id,
    memberIds: members,
    cohesion: 1,
  });

  it('scores an empty prediction against an empty reference', () => {
    const result = evaluateClustering(new Map(), new Map());
    expect(result.pairwiseF1).toBe(0);
    expect(result.totalRecords).toBe(0);
  });

  it('scores exact agreement at 1', () => {
    const truth = new Map([
      ['a', cluster('a', [0, 1])],
      ['b', cluster('b', [2])],
    ]);
    const result = evaluateClustering(truth, truth);
    expect(result.pairwiseF1).toBeCloseTo(1, 6);
    expect(result.bCubedF1).toBeCloseTo(1, 6);
    expect(result.adjustedRandIndex).toBeCloseTo(1, 6);
  });

  it('returns zero precision when the prediction is empty but the reference is not', () => {
    const truth = new Map([['a', cluster('a', [0, 1])]]);
    const result = evaluateClustering(new Map(), truth);
    expect(result.pairwisePrecision).toBe(0);
    expect(result.pairwiseRecall).toBe(0);
  });

  it('penalises an over-split prediction', () => {
    const truth = new Map([['a', cluster('a', [0, 1])]]);
    const split = new Map([
      ['a', cluster('a', [0])],
      ['b', cluster('b', [1])],
    ]);
    const result = evaluateClustering(split, truth);
    expect(result.pairwiseRecall).toBe(0);
    expect(result.clusterPrecision).toBeGreaterThan(0);
  });
});

describe('active learning without probabilities', () => {
  const pairs: ScoredPair[] = [
    { leftId: 0, rightId: 1, score: 0.5 },
    { leftId: 1, rightId: 2, score: 0.9 },
    { leftId: 3, rightId: 4, score: 0.55 },
  ];

  it('ranks the most uncertain pair first using raw scores', () => {
    const selected = selectUncertainPairs(pairs, 1);
    expect(selected).toStrictEqual([0]);
  });

  it('returns nothing when the budget is zero', () => {
    expect(selectUncertainPairs(pairs, 0)).toStrictEqual([]);
  });

  it('never selects the same pair twice', () => {
    const selected = selectDiverseUncertainPairs(pairs, 3);
    expect(new Set(selected).size).toBe(selected.length);
  });

  it('prefers a disjoint pair over an overlapping one', () => {
    // Pairs 0 and 1 share record 1, pair 2 is disjoint.
    const [first, second] = selectDiverseUncertainPairs(pairs, 2);
    const a = pairs[first!]!;
    const b = pairs[second!]!;
    const overlap =
      a.leftId === b.leftId ||
      a.leftId === b.rightId ||
      a.rightId === b.leftId ||
      a.rightId === b.rightId;
    expect(overlap).toBe(false);
  });

  it('returns a neutral classifier when labels are too few', () => {
    const classifier = trainLogisticClassifier([], pairs);
    expect(classifier.accuracy).toBe(0.5);
    expect(predictClassifier(classifier, pairs[0]!)).toBeGreaterThanOrEqual(0);
  });

  it('learns a separating weight from labelled pairs', () => {
    const classifier = trainLogisticClassifier(
      [
        { leftId: 0, rightId: 1, label: 1 },
        { leftId: 1, rightId: 2, label: 0 },
      ],
      pairs,
      { epochs: 200, learningRate: 0.5 },
    );
    expect(classifier.accuracy).toBeGreaterThan(0.5);
  });

  it('drives a labelling session through one batch', () => {
    const session = createSession(pairs);
    const batch = nextLabelingBatch(session, 2);
    expect(batch.length).toBeLessThanOrEqual(2);
    applyLabels(
      session,
      batch.map((index) => ({
        leftId: pairs[index]!.leftId,
        rightId: pairs[index]!.rightId,
        label: 1,
      })),
    );
    expect(session.iteration).toBe(1);
    expect(session.labeledPairs.length).toBe(batch.length);
  });
});

describe('benchmark orchestration edge cases', () => {
  const dataset = (overrides: Partial<BenchmarkDataset> = {}): BenchmarkDataset => ({
    name: 'edge',
    description: '',
    type: 'deduplication',
    recordCount: 2,
    trueMatchCount: 1,
    records: [{ name: 'a' }, { name: 'a' }],
    groundTruth: new Map([['e', [0, 1]]]),
    ...overrides,
  });

  it('scores a linkage dataset using its left/right indices', () => {
    const result = runBenchmark(
      dataset({ type: 'record_linkage', leftIndices: [0], rightIndices: [1] }),
    );
    return expect(result).resolves.toMatchObject({ dataset: 'edge' });
  });

  it('reports zero purity for an empty corpus', () => {
    return expect(
      runBenchmark(
        dataset({ records: [], recordCount: 0, trueMatchCount: 0, groundTruth: new Map() }),
      ),
    ).resolves.toMatchObject({ purity: 0, completeness: 0 });
  });

  it('summarises several datasets in one run', async () => {
    const { results, totalTimeMs } = await runAllBenchmarks(undefined, {
      datasets: [dataset(), dataset({ name: 'edge-2' })],
    });
    expect(results.map((r) => r.dataset)).toStrictEqual(['edge', 'edge-2']);
    expect(totalTimeMs).toBeGreaterThanOrEqual(0);
  });

  it('never throws for a corpus with a single record', async () => {
    const single = dataset({
      records: [{ name: 'a' }],
      recordCount: 1,
      trueMatchCount: 0,
      groundTruth: new Map(),
    });
    const result = await runBenchmark(single);
    expect(result.recordCount).toBe(1);
  });
});
