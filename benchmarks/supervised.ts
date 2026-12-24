/**
 * Supervised baseline in the same harness.
 *
 * Trains a logistic regression on the published WDC Products development pairs
 * and scores every split with exactly the features the shipped label-free
 * engine emits (see `benchmarks/lib/supervised.ts` for why two feature spaces).
 * Pair-wise splits are scored on the labelled universe; multi-class splits are
 * scored on the shipped blocking's candidate pairs, clustered by connected
 * components at every cut, and reported with both the within-cluster pair F1
 * and the best B-cubed clustering point (the label-free multi-class board's
 * own metric).
 *
 * Protocol, shared with every other row on the board:
 *   - same comparison configuration (`getDatasetPipelineConfig`),
 *   - same labelled universe (4,500 pairs, 500 matches),
 *   - same best-operating-point sweep (threshold chosen to maximise F1),
 *   - the corpus statistics of the IDF-fitted comparisons are the test split's
 *     own, i.e. the same corpus the label-free engine was given. Supervision
 *     changes the weights, not the representation.
 *
 * Cost: zero tokens; the only resource is the published development file.
 *
 * Run:
 *   node --import tsx benchmarks/supervised.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STANDARD_DATASETS } from './configs/standard.js';
import type { DatasetConfig } from './lib/types.js';
import { loadCsvViaPython } from './lib/csv.js';
import {
  loadLabeledPairs,
  loadClusterLabels,
  clusterGroundTruth,
  bestKeyedPoint,
  pairKey,
} from './lib/metrics.js';
import { bestClusterPoint } from './lib/cluster-metrics.js';
import {
  runPipeline,
  buildCorpusStatistics,
  generateComparisonVectors,
  IdfCosineScorer,
  requiresCorpus,
  type ComparisonSpec,
} from '../packages/entity-resolver/dist/index.js';
import { NodeDuckDBBackend } from '../packages/entity-resolver/dist/node/duckdb-backend.js';
import {
  featureNames,
  featureVector,
  trainLogistic,
  probability,
  type FeatureVariant,
  type SupervisedExample,
} from './lib/supervised.js';
import { getDatasetPipelineConfig } from './suites/accuracy.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT = path.join(HERE, 'output', 'supervised-report.json');

/**
 * The ratio's development file: the 80cc development pairs are the 80cc
 * splits' training data, and likewise for 50cc and 20cc. The train small size
 * (2,500 pairs, 500 positives) is the smallest published development set.
 *
 * `--trainDir=<root>` points the study at a larger published development size
 * materialised outside the repository (`<root>/80/train_pairs.csv` and so on),
 * so the size axis is an experiment and never a committed megabyte.
 */
function trainPathFor(name: string): string {
  const ratio = name.includes('50cc') ? '50' : name.includes('20cc') ? '20' : '80';
  if (trainDir !== undefined) return path.join(trainDir, ratio, 'train_pairs.csv');
  const dir = `wdc-products${ratio === '80' ? '' : `-${ratio}cc`}`;
  return path.join(HERE, 'datasets', dir, 'train_pairs.csv');
}

const trainDir = process.argv
  .find((arg) => arg.startsWith('--trainDir='))
  ?.slice('--trainDir='.length);

function parseTrainPairs(file: string): {
  records: { left: Record<string, string>[]; right: Record<string, string>[] };
  labels: number[];
} {
  const rows = loadCsvViaPython(file, 'utf-8');
  const left: Record<string, string>[] = [];
  const right: Record<string, string>[] = [];
  const labels: number[] = [];
  for (const row of rows) {
    left.push({
      title: String(row['title_left'] ?? ''),
      description: String(row['description_left'] ?? ''),
      price: String(row['price_left'] ?? ''),
    });
    right.push({
      title: String(row['title_right'] ?? ''),
      description: String(row['description_right'] ?? ''),
      price: String(row['price_right'] ?? ''),
    });
    labels.push(Number(row['label'] ?? 0) === 1 ? 1 : 0);
  }
  return { records: { left, right }, labels };
}

const ZERO_METRICS = {
  precision: 0,
  recall: 0,
  f1: 0,
  truePositives: 0,
  falsePositives: 0,
  falseNegatives: 0,
  predictedPairs: 0,
  truePairs: 0,
};

interface CellResult {
  dataset: string;
  variant: FeatureVariant;
  trainPairs: number;
  trainPositives: number;
  featureCount: number;
  f1: number;
  precision: number;
  recall: number;
  threshold: number;
  iterations: number;
  finalLoss: number;
}

function evaluateCell(ds: DatasetConfig, variant: FeatureVariant): CellResult {
  const leftRecords = loadCsvViaPython(ds.leftPath, ds.encoding);
  const rightRecords = loadCsvViaPython(ds.rightPath!, ds.encoding, ds.renameColumns);
  const leftById = new Map(leftRecords.map((row) => [String(row['id']), row]));
  const rightById = new Map(rightRecords.map((row) => [String(row['id']), row]));

  const comparisons = getDatasetPipelineConfig(ds.name).comparisons as ComparisonSpec[];
  const corpusFields = [
    ...new Set(comparisons.filter((c) => requiresCorpus(c.scorerName)).map((c) => c.field)),
  ];
  // Same corpus the label-free engine saw: the test split's own records.
  const corpus = new IdfCosineScorer(
    buildCorpusStatistics([...leftRecords, ...rightRecords], corpusFields),
  );
  const metadata = new Map();
  const vectorsFor = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    generateComparisonVectors(a, b, comparisons, metadata, corpus);

  const { records, labels } = parseTrainPairs(trainPathFor(ds.name));
  const trainExamples: SupervisedExample[] = records.left.map((record, i) => ({
    key: String(i),
    label: labels[i]!,
    features: featureVector(vectorsFor(record, records.right[i]!), comparisons, variant),
  }));

  const model = trainLogistic(trainExamples, variant);

  // Score the labelled test universe: the same 4,500 pairs the board scores.
  const labelled = loadLabeledPairs(ds.labeledPairsPath!);
  const scored: { key: string; score: number }[] = [];
  for (const key of labelled.universe) {
    const [leftId, rightId] = key.split('|');
    const left = leftById.get(leftId!);
    const right = rightById.get(rightId!);
    if (left === undefined || right === undefined) continue;
    scored.push({
      key: pairKey(leftId!, rightId!),
      score: probability(model, featureVector(vectorsFor(left, right), comparisons, variant)),
    });
  }

  const point = bestKeyedPoint(scored, labelled.positives, ZERO_METRICS, 0.5);
  return {
    dataset: ds.name,
    variant,
    trainPairs: trainExamples.length,
    trainPositives: trainExamples.filter((row) => row.label === 1).length,
    featureCount: featureNames(comparisons, variant).length,
    f1: point.metrics.f1,
    precision: point.metrics.precision,
    recall: point.metrics.recall,
    threshold: point.threshold,
    iterations: model.iterations,
    finalLoss: model.finalLoss,
  };
}

/**
 * Multi-class (clustering) control: the same supervised model over the shipped
 * blocking's candidate pairs of one multi-class split, clustered by connected
 * components at every cut.
 *
 * The label-free board scores these splits with the shipped configuration;
 * this column holds the representation and features fixed and changes only
 * where the weights come from, evaluated with the same pair F1 sweep and the
 * best B-cubed point (see `benchmarks/lib/cluster-metrics.ts`).
 */
interface MultiClassResult {
  readonly dataset: string;
  readonly variant: FeatureVariant;
  readonly candidatePairs: number;
  readonly trainPairs: number;
  readonly trainPositives: number;
  readonly featureCount: number;
  readonly f1: number;
  readonly precision: number;
  readonly recall: number;
  readonly b3F1: number;
  readonly b3Precision: number;
  readonly b3Recall: number;
  readonly iterations: number;
  readonly finalLoss: number;
}

async function evaluateMultiClassDataset(ds: DatasetConfig): Promise<MultiClassResult[]> {
  const records = loadCsvViaPython(ds.leftPath, ds.encoding);
  const ids = records.map((record) => String(record['id'] ?? ''));
  const labels = loadClusterLabels(ds.clusterLabelsPath!);
  const positives = clusterGroundTruth(labels);
  const comparisons = getDatasetPipelineConfig(ds.name).comparisons as ComparisonSpec[];
  const corpusFields = [
    ...new Set(comparisons.filter((c) => requiresCorpus(c.scorerName)).map((c) => c.field)),
  ];
  // Same corpus the label-free engine saw: the split's own records.
  const corpus = new IdfCosineScorer(buildCorpusStatistics(records, corpusFields));
  const metadata = new Map();
  const vectorsFor = (a: Record<string, unknown>, b: Record<string, unknown>) =>
    generateComparisonVectors(a, b, comparisons, metadata, corpus);

  // Candidate pairs come from the shipped blocking — the same candidate space
  // the label-free multi-class board scores. A copy of the records keeps the
  // shared corpus derived from the untouched strings.
  const backend = new NodeDuckDBBackend(':memory:');
  let candidates: { leftId: number; rightId: number }[];
  try {
    const result = await runPipeline(
      records.map((record) => ({ ...record })),
      getDatasetPipelineConfig(ds.name),
      { sqlBackend: backend },
    );
    candidates = result.scoredPairs.map((pair) => ({ leftId: pair.leftId, rightId: pair.rightId }));
  } finally {
    await backend.close();
  }

  const pairVectors = candidates.map((pair) => ({
    ...pair,
    vectors: vectorsFor(records[pair.leftId]!, records[pair.rightId]!),
  }));
  const { records: train, labels: trainLabels } = parseTrainPairs(trainPathFor(ds.name));
  const trainVectors = train.left.map((record, i) => vectorsFor(record, train.right[i]!));

  const results: MultiClassResult[] = [];
  for (const variant of ['raw', 'levels'] as const) {
    const examples: SupervisedExample[] = trainVectors.map((vectors, i) => ({
      key: String(i),
      label: trainLabels[i]!,
      features: featureVector(vectors, comparisons, variant),
    }));
    const model = trainLogistic(examples, variant);
    const scored = pairVectors.map((pair) => ({
      leftId: pair.leftId,
      rightId: pair.rightId,
      score: probability(model, featureVector(pair.vectors, comparisons, variant)),
    }));
    const point = bestKeyedPoint(
      scored.map((pair) => ({
        key: pairKey(ids[pair.leftId]!, ids[pair.rightId]!),
        score: pair.score,
      })),
      positives,
      ZERO_METRICS,
      0.5,
    );
    const cluster = bestClusterPoint(scored, records.length, labels, ids);
    const result: MultiClassResult = {
      dataset: ds.name,
      variant,
      candidatePairs: candidates.length,
      trainPairs: examples.length,
      trainPositives: examples.filter((row) => row.label === 1).length,
      featureCount: featureNames(comparisons, variant).length,
      f1: point.metrics.f1,
      precision: point.metrics.precision,
      recall: point.metrics.recall,
      b3F1: cluster?.f1 ?? 0,
      b3Precision: cluster?.precision ?? 0,
      b3Recall: cluster?.recall ?? 0,
      iterations: model.iterations,
      finalLoss: model.finalLoss,
    };
    results.push(result);
    console.log(
      `${result.dataset.padEnd(30)} ${variant.padEnd(6)} F1 ${result.f1.toFixed(4)} ` +
        `B3 ${result.b3F1.toFixed(4)} P ${result.precision.toFixed(4)} R ${result.recall.toFixed(4)} ` +
        `pairs ${result.candidatePairs} iters ${result.iterations}`,
    );
  }
  return results;
}

async function main(): Promise<void> {
  const cells = STANDARD_DATASETS.filter(
    (ds) => ds.mode === 'linkage' && ds.name.startsWith('WDC-Products'),
  );
  const results: CellResult[] = [];
  for (const ds of cells) {
    for (const variant of ['raw', 'levels'] as const) {
      const result = evaluateCell(ds, variant);
      results.push(result);
      console.log(
        `${result.dataset.padEnd(30)} ${variant.padEnd(6)} F1 ${result.f1.toFixed(4)} ` +
          `P ${result.precision.toFixed(4)} R ${result.recall.toFixed(4)} ` +
          `features ${result.featureCount} iters ${result.iterations}`,
      );
    }
  }

  const multiclassResults: MultiClassResult[] = [];
  const multiclassCells = STANDARD_DATASETS.filter(
    (ds) => ds.clusterLabelsPath !== undefined && ds.name.startsWith('WDC-Products-Multi'),
  );
  for (const ds of multiclassCells) {
    multiclassResults.push(...(await evaluateMultiClassDataset(ds)));
  }

  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(
    OUTPUT,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        protocol: 'logistic regression trained on the published WDC Products train_small split',
        results,
        multiclass: multiclassResults,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`wrote ${OUTPUT}`);
}

main().catch((error: unknown) => {
  console.error(
    `supervised study failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
