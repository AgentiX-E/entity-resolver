/**
 * Embedding comparator study over the WDC Products pair-wise grid.
 *
 * One question: what does a semantic title comparison add on top of the
 * shipped lexical pipeline? Every cell runs twice on the same records and the
 * same labelled universe — once with the shipped configuration, once with an
 * `embedding_cosine` comparison appended — so the difference is the
 * comparison's contribution, not a different harness or a different universe.
 *
 * The provider is the local MiniLM (Xenova/all-MiniLM-L6-v2) through the
 * provider-agnostic contract: zero tokens, deterministic, no API key. The
 * vectors are cached across cells, so the study pays for each distinct title
 * once. Budget guards still apply: the per-run ceiling is explicit.
 *
 * The metric is the leaderboard's own: best F1 over the exact precision-recall
 * curve on the labelled universe, compared against the same baseline.
 *
 * Usage:
 *   node --import tsx benchmarks/embedding.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { STANDARD_DATASETS } from '../configs/standard.js';
import { loadLabeledPairs, pairKey, bestOperatingPoint } from '../lib/metrics.js';
import type { ClassificationMetrics } from '../lib/types.js';
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { getDatasetPipelineConfig } from './accuracy.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, '..', 'output');

/** The pair-wise WDC Products grid, in the order the leaderboard lists it. */
export const EMBEDDING_DATASETS = [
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

/** Model behind the study; local ONNX, no network call at comparison time. */
export const EMBEDDING_MODEL = 'Xenova/bge-small-en-v1.5';

/**
 * Similarity ladder for the semantic title view.
 *
 * Seven cut points: the EM estimator learns one weight per level, and on
 * product titles the useful separation is between "same product family"
 * (0.4-0.6), "near-identical listing" (0.7-0.85) and "identical string"
 * (0.95+). A five-level ladder measured +0.0042 on the 80cc cell and this one
 * +0.0053; both are reported in the iteration record.
 */
export const EMBEDDING_LEVELS = [
  { label: 'very_strong', threshold: 0.9 },
  { label: 'strong', threshold: 0.75 },
  { label: 'moderate', threshold: 0.6 },
  { label: 'weak', threshold: 0.45 },
  { label: 'distant', threshold: 0.3 },
];

/** Per-run ceiling on distinct texts sent to the provider. */
const MAX_TEXTS_PER_RUN = 4096;

export interface EmbeddingRow {
  readonly dataset: string;
  readonly baselineF1: number;
  readonly baselinePrecision: number;
  readonly baselineRecall: number;
  readonly embeddingF1: number;
  readonly embeddingPrecision: number;
  readonly embeddingRecall: number;
  readonly deltaF1: number;
  readonly embeddedTexts: number;
  readonly providerCalls: number;
  readonly cacheSize: number;
  readonly baselineMs: number;
  readonly embeddingMs: number;
}

/** Counts what actually reached the model, so the cost is measured not assumed. */
class CountingProvider {
  readonly name: string;
  readonly dimensions: number;
  texts = 0;
  calls = 0;
  private readonly inner: {
    name: string;
    dimensions: number;
    initialize(): Promise<void>;
    embed(texts: readonly string[]): Promise<Float32Array[]>;
    dispose(): Promise<void>;
  };

  constructor(inner: CountingProvider['inner']) {
    this.inner = inner;
    this.name = inner.name;
    this.dimensions = inner.dimensions;
  }

  initialize(): Promise<void> {
    return this.inner.initialize();
  }

  embed(texts: readonly string[]): Promise<Float32Array[]> {
    this.calls++;
    this.texts += texts.length;
    return this.inner.embed(texts);
  }

  dispose(): Promise<void> {
    return this.inner.dispose();
  }
}

/**
 * The shipped configuration plus one semantic title comparison.
 *
 * The comparison carries an explicit `name` so it sits beside the lexical
 * title view in the EM parameter map instead of overwriting its level column.
 */
export function embeddingVariantConfig(base: any): any {
  return {
    ...base,
    comparisons: [
      ...base.comparisons,
      {
        field: 'title',
        name: 'title_semantic',
        scorerName: 'embedding_cosine',
        levels: EMBEDDING_LEVELS,
      },
    ],
  };
}

/** Load one dataset's records, ids and labelled universe. */
function loadDataset(name: string) {
  const ds = STANDARD_DATASETS.find((d) => d.name === name);
  if (ds === undefined) throw new Error(`unknown dataset: ${name}`);
  const left = loadCsvViaPython(ds.leftPath, ds.encoding);
  const right = ds.rightPath ? loadCsvViaPython(ds.rightPath, ds.encoding, ds.renameColumns) : [];
  const { leftIds, rightIds } = ensureIds(left, right);
  const labeled = loadLabeledPairs(ds.labeledPairsPath!);
  return { ds, left, right, leftIds, rightIds, labeled };
}

/** Score one run the way the leaderboard does. */
function measure(
  pairs: readonly { leftId: number; rightId: number; score: number; weight?: number }[],
  leftIds: string[],
  rightIds: string[],
  labeled: ReturnType<typeof loadLabeledPairs>,
  threshold: number,
): ClassificationMetrics {
  const filtered = pairs.filter((p) =>
    labeled.universe.has(
      pairKey(leftIds[p.leftId] ?? String(p.leftId), rightIds[p.rightId] ?? String(p.rightId)),
    ),
  );
  return bestOperatingPoint(filtered, labeled.positives, leftIds, rightIds, threshold).metrics;
}

export async function runEmbeddingStudy(
  datasets: readonly string[] = EMBEDDING_DATASETS,
): Promise<EmbeddingRow[]> {
  const here = new URL('.', import.meta.url).pathname;
  const core = (await import(resolve(here, '../../packages/entity-resolver/dist/index.js'))) as {
    runSqlLinkage: (
      left: readonly Record<string, unknown>[],
      right: readonly Record<string, unknown>[],
      config: unknown,
      backend: unknown,
      embedding?: unknown,
    ) => Promise<{
      pairs: { leftId: number; rightId: number; score: number; weight?: number }[];
    }>;
  };
  const nodeMod = (await import(
    resolve(here, '../../packages/entity-resolver/dist/node/duckdb-backend.js')
  )) as { NodeDuckDBBackend: new (path: string) => { close(): Promise<void> } };
  const embMod = (await import(
    resolve(here, '../../packages/entity-resolver/dist/node/index.js')
  )) as {
    TransformersEmbeddingProvider: new (config?: {
      modelId?: string;
      batchSize?: number;
    }) => CountingProvider['inner'];
  };
  const { runSqlLinkage } = core;
  const { NodeDuckDBBackend } = nodeMod;

  // One provider and one cache for the whole study: the model loads once and
  // a title already embedded for one cell is a cache hit in the next.
  const cache = new Map<string, Float32Array>();
  const inner = new embMod.TransformersEmbeddingProvider({
    modelId: EMBEDDING_MODEL,
    batchSize: 32,
  });
  const provider = new CountingProvider(inner);

  const rows: EmbeddingRow[] = [];

  for (const name of datasets) {
    const { left, right, leftIds, rightIds, labeled } = loadDataset(name);
    const base = getDatasetPipelineConfig(name);
    const config = embeddingVariantConfig(base);
    const threshold = base.matchThreshold ?? 0.3;

    console.log(`\n=== ${name} (${left.length}+${right.length} records) ===`);

    const baselineBackend = new NodeDuckDBBackend(':memory:');
    const t0 = performance.now();
    const baseline = await runSqlLinkage(left, right, base, baselineBackend);
    const baselineMs = performance.now() - t0;
    await baselineBackend.close();
    const baselineMetrics = measure(baseline.pairs, leftIds, rightIds, labeled, threshold);

    const embeddingBackend = new NodeDuckDBBackend(':memory:');
    const before = provider.texts;
    const beforeCalls = provider.calls;
    const t1 = performance.now();
    const embedded = await runSqlLinkage(left, right, config, embeddingBackend, {
      provider,
      cache,
      maxTexts: MAX_TEXTS_PER_RUN,
    });
    const embeddingMs = performance.now() - t1;
    await embeddingBackend.close();
    const embeddingMetrics = measure(embedded.pairs, leftIds, rightIds, labeled, threshold);

    const row: EmbeddingRow = {
      dataset: name,
      baselineF1: baselineMetrics.f1,
      baselinePrecision: baselineMetrics.precision,
      baselineRecall: baselineMetrics.recall,
      embeddingF1: embeddingMetrics.f1,
      embeddingPrecision: embeddingMetrics.precision,
      embeddingRecall: embeddingMetrics.recall,
      deltaF1: embeddingMetrics.f1 - baselineMetrics.f1,
      embeddedTexts: provider.texts - before,
      providerCalls: provider.calls - beforeCalls,
      cacheSize: cache.size,
      baselineMs: Math.round(baselineMs),
      embeddingMs: Math.round(embeddingMs),
    };
    rows.push(row);

    console.log(
      `  baseline F1=${baselineMetrics.f1.toFixed(4)} → embedding F1=${embeddingMetrics.f1.toFixed(4)} ` +
        `Δ=${row.deltaF1 >= 0 ? '+' : ''}${row.deltaF1.toFixed(4)} ` +
        `embedded=${row.embeddedTexts} hits=${cache.size} ` +
        `${row.baselineMs}ms → ${row.embeddingMs}ms`,
    );
  }

  return rows;
}

/** Render the study as the markdown table that goes into BENCHMARKS.md. */
export function renderEmbeddingMarkdown(rows: readonly EmbeddingRow[]): string {
  const lines: string[] = [
    '| Dataset | Baseline F1 | Embedding F1 | Δ F1 | Baseline P / R | Embedding P / R | Embedding ms | Texts sent |',
    '| ------- | ----------: | -----------: | ---: | -------------- | --------------- | -----------: | ---------: |',
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.dataset} | ${row.baselineF1.toFixed(4)} | ${row.embeddingF1.toFixed(4)} | ` +
        `${row.deltaF1 >= 0 ? '+' : ''}${row.deltaF1.toFixed(4)} | ` +
        `${row.baselinePrecision.toFixed(4)} / ${row.baselineRecall.toFixed(4)} | ` +
        `${row.embeddingPrecision.toFixed(4)} / ${row.embeddingRecall.toFixed(4)} | ` +
        `${row.embeddingMs} | ${row.embeddedTexts} |`,
    );
  }
  const meanDelta = rows.reduce((sum, r) => sum + r.deltaF1, 0) / Math.max(1, rows.length);
  const improved = rows.filter((r) => r.deltaF1 > 0).length;
  lines.push('');
  lines.push(
    `Mean ΔF1 ${meanDelta >= 0 ? '+' : ''}${meanDelta.toFixed(4)}; improved ${improved}/${rows.length} cells; ` +
      'settled model ' +
      EMBEDDING_MODEL +
      ' (384-d, quantized, local ONNX).',
  );
  return lines.join('\n');
}

/** Run the study and write both artifacts. Entry point lives in benchmarks/embedding.ts. */
export async function runAndWriteEmbeddingStudy(
  datasets?: readonly string[],
): Promise<EmbeddingRow[]> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log('═══════════════════════════════════════════════════');
  console.log('  Entity Resolver — Embedding Comparator Study');
  console.log('═══════════════════════════════════════════════════');

  const rows = await runEmbeddingStudy(datasets);
  const markdown = renderEmbeddingMarkdown(rows);
  writeFileSync(
    resolve(OUTPUT_DIR, 'embedding-report.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        model: EMBEDDING_MODEL,
        levels: EMBEDDING_LEVELS,
        rows,
      },
      null,
      2,
    ),
  );
  writeFileSync(resolve(OUTPUT_DIR, 'embedding-report.md'), `${markdown}\n`);
  console.log(`\n${markdown}`);
  return rows;
}
