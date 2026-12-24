/**
 * Embedding comparator study over the WDC Products pair-wise grid.
 *
 * Two questions, one harness. Every cell runs the same records and the same
 * labelled universe three times:
 *   - the shipped lexical configuration (baseline);
 *   - baseline plus a semantic view of the title alone;
 *   - baseline plus a semantic view of the composed `title + description` text
 *     (the specification names both fields through `textFields`).
 * The difference is each comparison's contribution, not a different harness or
 * a different universe.
 *
 * The long composite text has its own cosine distribution (higher mean, wider
 * spread), so it gets its own ladder; reusing the title ladder on it leaves
 * most pairs in one bucket, which is why the early study under-reported it.
 *
 * The provider is the local `Xenova/bge-small-en-v1.5` through the
 * provider-agnostic contract: zero tokens, deterministic, no API key. Vectors
 * are cached across cells and variants by (provider, field, composed text), so
 * the study pays for each distinct text once. Budget guards still apply: the
 * per-run ceiling is explicit.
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

/**
 * Ladder for the composed `title + description` text.
 *
 * A title-plus-description pair embeds at a higher and wider cosine than a
 * title pair: long product boilerplate pulls even unrelated offers above the
 * title ladder's top cuts. These five cuts sit at the pooled high quantiles of
 * the composite cosine distribution on the candidate pairs, so every bucket
 * still carries enough pairs for EM to estimate a weight from.
 */
export const COMPOSITE_EMBEDDING_LEVELS = [
  { label: 'very_strong', threshold: 0.93 },
  { label: 'strong', threshold: 0.88 },
  { label: 'moderate', threshold: 0.82 },
  { label: 'weak', threshold: 0.72 },
  { label: 'distant', threshold: 0.55 },
];

/** Fields composed into the semantic text of the composite variant. */
export const COMPOSITE_TEXT_FIELDS = ['title', 'description'];

/** Per-run ceiling on distinct texts sent to the provider. */
const MAX_TEXTS_PER_RUN = 4096;

export interface EmbeddingRow {
  readonly dataset: string;
  readonly baselineF1: number;
  readonly baselinePrecision: number;
  readonly baselineRecall: number;
  /** Title-only semantic variant (iteration 88). */
  readonly embeddingF1: number;
  readonly embeddingPrecision: number;
  readonly embeddingRecall: number;
  readonly deltaF1: number;
  /** Composite `title + description` semantic variant. */
  readonly compositeF1: number;
  readonly compositePrecision: number;
  readonly compositeRecall: number;
  readonly deltaCompositeF1: number;
  readonly embeddedTexts: number;
  readonly compositeTexts: number;
  readonly providerCalls: number;
  readonly cacheSize: number;
  readonly baselineMs: number;
  readonly embeddingMs: number;
  readonly compositeMs: number;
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
 * The shipped configuration plus one semantic comparison.
 *
 * The comparison carries an explicit `name` so it sits beside the lexical view
 * in the EM parameter map instead of overwriting its level column. The
 * `title` variant reads the title alone; the `composite` variant reads the
 * title and description composed through `textFields`.
 */
export function embeddingVariantConfig(base: any, variant: 'title' | 'composite' = 'title'): any {
  const spec =
    variant === 'composite'
      ? {
          field: 'title',
          name: 'title_semantic',
          scorerName: 'embedding_cosine',
          textFields: COMPOSITE_TEXT_FIELDS,
          levels: COMPOSITE_EMBEDDING_LEVELS,
        }
      : {
          field: 'title',
          name: 'title_semantic',
          scorerName: 'embedding_cosine',
          levels: EMBEDDING_LEVELS,
        };
  return { ...base, comparisons: [...base.comparisons, spec] };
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
    const config = embeddingVariantConfig(base, 'title');
    const compositeConfig = embeddingVariantConfig(base, 'composite');
    const threshold = base.matchThreshold ?? 0.3;

    console.log(`\n=== ${name} (${left.length}+${right.length} records) ===`);

    const baselineBackend = new NodeDuckDBBackend(':memory:');
    const t0 = performance.now();
    const baseline = await runSqlLinkage(left, right, base, baselineBackend);
    const baselineMs = performance.now() - t0;
    await baselineBackend.close();
    const baselineMetrics = measure(baseline.pairs, leftIds, rightIds, labeled, threshold);

    const runVariant = async (
      variantConfig: any,
    ): Promise<{
      metrics: ClassificationMetrics;
      ms: number;
      texts: number;
      calls: number;
    }> => {
      const backend = new NodeDuckDBBackend(':memory:');
      const beforeTexts = provider.texts;
      const beforeCalls = provider.calls;
      const started = performance.now();
      const scored = await runSqlLinkage(left, right, variantConfig, backend, {
        provider,
        cache,
        maxTexts: MAX_TEXTS_PER_RUN,
      });
      const ms = performance.now() - started;
      await backend.close();
      return {
        metrics: measure(scored.pairs, leftIds, rightIds, labeled, threshold),
        ms,
        texts: provider.texts - beforeTexts,
        calls: provider.calls - beforeCalls,
      };
    };

    const titleRun = await runVariant(config);
    const compositeRun = await runVariant(compositeConfig);

    const row: EmbeddingRow = {
      dataset: name,
      baselineF1: baselineMetrics.f1,
      baselinePrecision: baselineMetrics.precision,
      baselineRecall: baselineMetrics.recall,
      embeddingF1: titleRun.metrics.f1,
      embeddingPrecision: titleRun.metrics.precision,
      embeddingRecall: titleRun.metrics.recall,
      deltaF1: titleRun.metrics.f1 - baselineMetrics.f1,
      compositeF1: compositeRun.metrics.f1,
      compositePrecision: compositeRun.metrics.precision,
      compositeRecall: compositeRun.metrics.recall,
      deltaCompositeF1: compositeRun.metrics.f1 - baselineMetrics.f1,
      embeddedTexts: titleRun.texts,
      compositeTexts: compositeRun.texts,
      providerCalls: titleRun.calls + compositeRun.calls,
      cacheSize: cache.size,
      baselineMs: Math.round(baselineMs),
      embeddingMs: Math.round(titleRun.ms),
      compositeMs: Math.round(compositeRun.ms),
    };
    rows.push(row);

    console.log(
      `  baseline F1=${baselineMetrics.f1.toFixed(4)} ` +
        `title F1=${titleRun.metrics.f1.toFixed(4)} (` +
        `${row.deltaF1 >= 0 ? '+' : ''}${row.deltaF1.toFixed(4)}) ` +
        `composite F1=${compositeRun.metrics.f1.toFixed(4)} (` +
        `${row.deltaCompositeF1 >= 0 ? '+' : ''}${row.deltaCompositeF1.toFixed(4)}) ` +
        `texts=${row.embeddedTexts}/${row.compositeTexts} ` +
        `${row.baselineMs}ms -> ${row.embeddingMs}ms / ${row.compositeMs}ms`,
    );
  }

  return rows;
}

/** Render the study as the markdown table that goes into BENCHMARKS.md. */
export function renderEmbeddingMarkdown(rows: readonly EmbeddingRow[]): string {
  const lines: string[] = [
    '| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |',
    '| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |',
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.dataset} | ${row.baselineF1.toFixed(4)} | ${row.embeddingF1.toFixed(4)} | ` +
        `${row.deltaF1 >= 0 ? '+' : ''}${row.deltaF1.toFixed(4)} | ` +
        `${row.compositeF1.toFixed(4)} | ` +
        `${row.deltaCompositeF1 >= 0 ? '+' : ''}${row.deltaCompositeF1.toFixed(4)} | ` +
        `${row.embeddedTexts} / ${row.compositeTexts} | ` +
        `${row.embeddingMs} / ${row.compositeMs} |`,
    );
  }
  const mean = (key: 'deltaF1' | 'deltaCompositeF1'): number =>
    rows.reduce((sum, row) => sum + row[key], 0) / Math.max(1, rows.length);
  const titleMean = mean('deltaF1');
  const compositeMean = mean('deltaCompositeF1');
  const titleWins = rows.filter((row) => row.deltaF1 > 0).length;
  const compositeWins = rows.filter((row) => row.deltaCompositeF1 > 0).length;
  lines.push('');
  lines.push(
    `Mean ΔF1 title ${titleMean >= 0 ? '+' : ''}${titleMean.toFixed(4)} (${titleWins}/${rows.length} cells); ` +
      `composite ${compositeMean >= 0 ? '+' : ''}${compositeMean.toFixed(4)} (${compositeWins}/${rows.length} cells); ` +
      'settled model ' +
      EMBEDDING_MODEL +
      ' (384-d, quantized, local ONNX); composite text = title + description.',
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
        compositeLevels: COMPOSITE_EMBEDDING_LEVELS,
        compositeTextFields: COMPOSITE_TEXT_FIELDS,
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
