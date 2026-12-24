/**
 * Merge policy on the multi-class WDC Products grid.
 *
 * The shipped pipeline clusters accepted pairs with connected components
 * (transitive closure). On a grid whose entities have exactly two offers each,
 * one false edge chains two entities into a mega-cluster and B-cubed punishes
 * the whole component. This study asks whether the product's other merge
 * policy — greedy one-to-one matching (`uniqueMapping`, exposed as
 * `mergePolicy: 'unique'`) — keeps the ranking identical and changes only the
 * partition.
 *
 * Every cell runs the official SQL pipeline once, then compares:
 *   - baseline: connected components at their best cut;
 *   - unique: greedy matching at its best cut on the same scored pairs;
 *   - at cut: both product functions applied at the baseline's best cut, with
 *     the log-odds threshold converted by the product's `weightToProbability`.
 * A gain that only appears at best cut would be a threshold move; the at-cut
 * column is what isolates the merge policy itself.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { STANDARD_DATASETS } from '../configs/standard.js';
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { loadClusterLabels } from '../lib/metrics.js';
import { bCubedScores, bestClusterPoint, referenceAssignment } from '../lib/cluster-metrics.js';
import type { ClusterPoint } from '../lib/cluster-metrics.js';
import { getDatasetPipelineConfig } from './accuracy.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, '..', 'output');

/** The full multi-class 3x3 grid, seen-to-unseen. */
export const MERGE_POLICY_DATASETS = [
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

export interface MergePolicyOptions {
  readonly datasets?: readonly string[];
}

interface ClusterScore {
  readonly f1: number;
  readonly precision: number;
  readonly recall: number;
  readonly threshold: number;
}

export interface MergePolicyRow {
  readonly dataset: string;
  readonly pairs: number;
  readonly baselineBest: ClusterScore;
  readonly uniqueBest: ClusterScore;
  readonly deltaBestF1: number;
  readonly baselineAtCut: {
    readonly precision: number;
    readonly recall: number;
    readonly f1: number;
  };
  readonly uniqueAtCut: {
    readonly precision: number;
    readonly recall: number;
    readonly f1: number;
  };
  readonly deltaAtCutF1: number;
  readonly cut: number;
  readonly cutProbability: number;
  readonly elapsedMs: number;
}

type Clustering = {
  readonly clusters: ReadonlyMap<string, { readonly memberIds: readonly number[] }>;
  readonly singletons: readonly number[];
};

function toRow(point: ClusterPoint): ClusterScore {
  return {
    f1: point.f1,
    precision: point.precision,
    recall: point.recall,
    threshold: point.threshold,
  };
}

function clusteringToAssignment(result: Clustering, total: number): Int32Array {
  const assignment = new Int32Array(total).fill(-1);
  let next = 0;
  for (const cluster of result.clusters.values()) {
    const id = next++;
    for (const member of cluster.memberIds) assignment[member] = id;
  }
  for (const singleton of result.singletons) assignment[singleton] = next++;
  return assignment;
}

function loadDataset(name: string) {
  const ds = STANDARD_DATASETS.find((d) => d.name === name);
  if (ds === undefined) throw new Error(`unknown dataset: ${name}`);
  if (ds.mode !== 'dedupe' || ds.clusterLabelsPath === undefined) {
    throw new Error(`merge-policy study needs a multi-class dataset, got: ${name}`);
  }
  const records = loadCsvViaPython(ds.leftPath, ds.encoding) as Array<Record<string, string>>;
  const { leftIds } = ensureIds(records, []);
  const labels = loadClusterLabels(ds.clusterLabelsPath);
  return { ds, records, ids: leftIds, labels };
}

/** Run the merge-policy study through the shipped SQL pipeline. */
export async function runMergePolicyStudy(
  options: MergePolicyOptions = {},
): Promise<{ rows: MergePolicyRow[] }> {
  const datasets = options.datasets ?? MERGE_POLICY_DATASETS;
  const here = new URL('.', import.meta.url).pathname;
  const core = (await import(resolve(here, '../../packages/entity-resolver/dist/index.js'))) as {
    runPipeline: (
      records: readonly Record<string, unknown>[],
      config: unknown,
      opts: unknown,
    ) => Promise<{
      scoredPairs: {
        leftId: number;
        rightId: number;
        score: number;
        probability?: number;
        weight?: number;
      }[];
    }>;
    connectedComponents: (pairs: never, total: number, threshold: number) => Clustering;
    uniqueMapping: (pairs: never, total: number, threshold: number) => Clustering;
    weightToProbability: (weight: number) => number;
  };
  const nodeMod = (await import(
    resolve(here, '../../packages/entity-resolver/dist/node/duckdb-backend.js')
  )) as { NodeDuckDBBackend: new (path: string) => { close(): Promise<void> } };
  const { runPipeline, connectedComponents, uniqueMapping, weightToProbability } = core;
  const { NodeDuckDBBackend } = nodeMod;

  const rows: MergePolicyRow[] = [];
  for (const name of datasets) {
    const { records, ids, labels } = loadDataset(name);
    const base = getDatasetPipelineConfig(name);
    const pool = records.map((record) => ({ ...record }));
    const started = performance.now();
    const backend = new NodeDuckDBBackend(':memory:');
    let result;
    try {
      result = await runPipeline(pool, base, { sqlBackend: backend });
    } finally {
      await backend.close();
    }
    const elapsedMs = performance.now() - started;
    const total = pool.length;
    const pairs = result.scoredPairs;
    const reference = referenceAssignment(labels, ids);

    const baselinePoint = bestClusterPoint(pairs, total, labels, ids);
    const uniquePoint = bestClusterPoint(pairs, total, labels, ids, { mergePolicy: 'unique' });
    if (baselinePoint === null || uniquePoint === null) {
      throw new Error(`no cluster point for ${name}`);
    }
    const cut = baselinePoint.threshold;
    const cutProbability = weightToProbability(cut);
    const baselineAtCut = bCubedScores(
      clusteringToAssignment(connectedComponents(pairs as never, total, cutProbability), total),
      reference,
      total,
    );
    const uniqueAtCut = bCubedScores(
      clusteringToAssignment(uniqueMapping(pairs as never, total, cutProbability), total),
      reference,
      total,
    );

    const row: MergePolicyRow = {
      dataset: name,
      pairs: pairs.length,
      baselineBest: toRow(baselinePoint),
      uniqueBest: toRow(uniquePoint),
      deltaBestF1: uniquePoint.f1 - baselinePoint.f1,
      baselineAtCut,
      uniqueAtCut,
      deltaAtCutF1: uniqueAtCut.f1 - baselineAtCut.f1,
      cut,
      cutProbability,
      elapsedMs: Math.round(elapsedMs),
    };
    rows.push(row);
    console.log(
      `${name}: pairs=${row.pairs} CC=${baselinePoint.f1.toFixed(4)} ` +
        `unique=${uniquePoint.f1.toFixed(4)} Δbest=${row.deltaBestF1 >= 0 ? '+' : ''}` +
        `${row.deltaBestF1.toFixed(4)} atCut Δ=${row.deltaAtCutF1 >= 0 ? '+' : ''}` +
        `${row.deltaAtCutF1.toFixed(4)}`,
    );
  }
  return { rows };
}

const signed = (value: number): string => `${value >= 0 ? '+' : ''}${value.toFixed(4)}`;

/** Markdown table for the report artifact. */
export function renderMergePolicyMarkdown(rows: readonly MergePolicyRow[]): string {
  const lines: string[] = [
    '| Split | Pairs | CC best B³ | Unique best B³ | Δ best | CC at cut | Unique at cut | Δ at cut | Unique P / R |',
    '| ----- | ----: | ---------: | -------------: | -----: | --------: | ------------: | -------: | ------------ |',
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.dataset} | ${row.pairs} | ${row.baselineBest.f1.toFixed(4)} | ` +
        `${row.uniqueBest.f1.toFixed(4)} | ${signed(row.deltaBestF1)} | ` +
        `${row.baselineAtCut.f1.toFixed(4)} | ${row.uniqueAtCut.f1.toFixed(4)} | ` +
        `${signed(row.deltaAtCutF1)} | ${row.uniqueAtCut.precision.toFixed(4)} / ` +
        `${row.uniqueAtCut.recall.toFixed(4)} |`,
    );
  }
  const count = Math.max(1, rows.length);
  const meanBest = rows.reduce((sum, row) => sum + row.deltaBestF1, 0) / count;
  const meanCut = rows.reduce((sum, row) => sum + row.deltaAtCutF1, 0) / count;
  const winsBest = rows.filter((row) => row.deltaBestF1 > 0).length;
  const winsCut = rows.filter((row) => row.deltaAtCutF1 > 0).length;
  lines.push('');
  lines.push(
    `Mean ΔB³ best ${signed(meanBest)} (${winsBest}/${rows.length} cells) and at cut ` +
      `${signed(meanCut)} (${winsCut}/${rows.length} cells). Baseline is the shipped connected ` +
      'components; unique is greedy one-to-one matching (`mergePolicy: "unique"`) on the same ' +
      'ranking. The at-cut column applies both product functions at the baseline best cut, ' +
      'converted from log-odds with `weightToProbability`.',
  );
  return lines.join('\n');
}

/** Write both artifacts under `benchmarks/output/`. */
export function writeMergePolicyReport(rows: readonly MergePolicyRow[]): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    resolve(OUTPUT_DIR, 'merge-policy-report.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2),
  );
  writeFileSync(
    resolve(OUTPUT_DIR, 'merge-policy-report.md'),
    `${renderMergePolicyMarkdown(rows)}\n`,
  );
}
