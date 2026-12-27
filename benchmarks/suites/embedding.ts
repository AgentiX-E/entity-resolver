/**
 * Embedding comparator study over the WDC Products grids.
 *
 * Two task shapes, one harness. Every cell runs the same records four times:
 *   - the shipped lexical configuration (baseline);
 *   - baseline plus a semantic view of the title alone;
 *   - baseline plus a semantic view of the composed `title + description` text
 *     (the specification names both fields through `textFields`);
 *   - baseline plus the shipped label-free continuous aggregation
 *     (`withContinuousAggregation`: an exponential tilt on the raw comparison
 *     scores), which needs no provider texts.
 * The pair-wise grid scores the labelled universe with the exact PR sweep; the
 * multi-class grid scores the same offers as a clustering task and reports the
 * best B-cubed operating point over the same score ranking (see
 * `benchmarks/lib/cluster-metrics.ts`).
 *
 * The specification comes from the product's own `withSemanticView`, so the
 * ladders the study measures are the ladders a caller gets shipped — the study
 * cannot drift from the preset.
 *
 * The long composite text has its own cosine distribution (higher mean, wider
 * spread), so it gets its own ladder; reusing the title ladder on it leaves
 * most pairs in one bucket, which is why the early study under-reported it.
 *
 * The provider is the local `Xenova/bge-small-en-v1.5` through the
 * provider-agnostic contract: zero tokens, deterministic, no API key. Vectors
 * are cached across cells, variants and task shapes by (provider, field,
 * composed text): the multi-class cells hold the same offers as their pair-wise
 * cells, so a text embedded once is a cache hit for every later cell. Budget
 * guards still apply: the per-run ceiling is explicit.
 *
 * Usage:
 *   node --import tsx benchmarks/embedding.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { STANDARD_DATASETS } from '../configs/standard.js';
import {
  bestOperatingPoint,
  clusterGroundTruth,
  loadClusterLabels,
  loadLabeledPairs,
  pairKey,
} from '../lib/metrics.js';
import { bestClusterPoint } from '../lib/cluster-metrics.js';
import type { ClusterPoint } from '../lib/cluster-metrics.js';
import type { ClassificationMetrics } from '../lib/types.js';
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { getDatasetPipelineConfig } from './accuracy.js';
import {
  COMPOSED_SEMANTIC_LEVELS,
  TITLE_SEMANTIC_LEVELS,
  openAICompatibleAdapter,
  withCompositeSemanticView,
  withContinuousAggregation,
  withSemanticView,
} from '../../packages/entity-resolver/dist/index.js';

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

/** The multi-class WDC Products grid: the same offers scored as a clustering task. */
export const MULTICLASS_EMBEDDING_DATASETS = [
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

/** Both grids in one run, pair-wise first so the shared text cache is warm. */
export const ALL_EMBEDDING_DATASETS = [...EMBEDDING_DATASETS, ...MULTICLASS_EMBEDDING_DATASETS];

/** Model behind the study; local ONNX, no network call at comparison time. */
export const EMBEDDING_MODEL = 'Xenova/bge-small-en-v1.5';

/** Provider choices for the embedding comparator study. */
export type EmbeddingStudyProviderKind = 'local' | 'zhipu';

/** Opt-in provider configuration; the default stays the offline local model. */
export interface EmbeddingStudyOptions {
  readonly provider?: EmbeddingStudyProviderKind;
  readonly model?: string;
  readonly apiKey?: string;
  readonly baseUrl?: string;
  readonly dimensions?: number;
}

/** Zhipu Embedding-3 defaults (docs verified 2026-12-27). */
export const ZHIPU_EMBEDDING_MODEL = 'embedding-3';
export const ZHIPU_EMBEDDING_DIMENSIONS = 2048;
export const ZHIPU_EMBEDDING_ENDPOINT = 'https://open.bigmodel.cn/api/paas/v4';
/** Official Zhipu Embedding-3 price: CNY 0.5 per million input tokens. */
export const ZHIPU_EMBEDDING_CNY_PER_MILLION_TOKENS = 0.5;
/**
 * Per-text character ceiling handed to the API provider.
 *
 * Embedding-3 accepts at most 3,072 tokens of one text and answers HTTP 400
 * code 1210 ("parameter error") when a single text crosses it. Measured on
 * the longest WDC Products composite texts: the densest one (12,821 chars,
 * model codes and years) reads 2,626 tokens at 5,000 chars (0.525 tokens per
 * character) and is rejected at 6,000 chars, while the 9,318-char mainboard
 * text reads 2,681 tokens at 6,000 chars. 5,000 characters keeps the densest
 * text 446 tokens under the ceiling; CJK-heavy text, which tokenises denser
 * than Latin, should lower the cap.
 */
export const ZHIPU_MAX_INPUT_CHARS = 5000;
const ZHIPU_MAX_BATCH_SIZE = 64;
const PROVIDER_MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/;

/** A validated provider choice before any client is constructed. */
export interface ResolvedEmbeddingStudyProvider {
  readonly provider: EmbeddingStudyProviderKind;
  readonly model: string;
  readonly dimensions: number;
  readonly apiKey?: string;
  readonly baseUrl?: string;
}

/**
 * Validate the provider selection without touching the network.
 *
 * The local model is fixed to the released archive; the API arm requires an
 * explicit key (read from `ZHIPU_API_KEY` by the caller), a valid model id and
 * a positive integer width. Making these explicit here keeps a typo from
 * turning into a silent fallback to the offline model that is already cached.
 */
export function resolveEmbeddingStudyProvider(
  options: EmbeddingStudyOptions = {},
  env: Readonly<Record<string, string | undefined>> = process.env,
): ResolvedEmbeddingStudyProvider {
  const provider = options.provider ?? 'local';
  if (provider === 'local') {
    return { provider: 'local', model: EMBEDDING_MODEL, dimensions: 384 };
  }
  if (provider !== 'zhipu') {
    throw new Error(`unsupported embedding provider "${String(provider)}": use local or zhipu`);
  }
  const rawModel = options.model ?? ZHIPU_EMBEDDING_MODEL;
  const model = rawModel.trim();
  if (!PROVIDER_MODEL_PATTERN.test(model)) {
    throw new Error(`invalid Zhipu embedding model id "${rawModel}"`);
  }
  const dimensions = options.dimensions ?? ZHIPU_EMBEDDING_DIMENSIONS;
  if (!Number.isInteger(dimensions) || dimensions <= 0) {
    throw new Error(
      `embedding dimensions must be a positive integer, got ${String(options.dimensions)}`,
    );
  }
  const apiKey = options.apiKey ?? env['ZHIPU_API_KEY'];
  if (apiKey === undefined || apiKey.length === 0) {
    throw new Error(
      'ZHIPU_API_KEY is required for --provider=zhipu: the API embedding arm is opt-in',
    );
  }
  const baseUrl = (options.baseUrl ?? ZHIPU_EMBEDDING_ENDPOINT).trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`invalid embedding base URL "${baseUrl}"`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`embedding base URL must use http or https, got "${baseUrl}"`);
  }
  return { provider: 'zhipu', model, dimensions, apiKey, baseUrl };
}

/** A constructed provider plus the measured tokens it reported. */
export interface EmbeddingStudyProviderHandle {
  readonly provider: CountingProvider;
  readonly providerKind: 'local' | 'api';
  readonly model: string;
  readonly dimensions: number;
  readonly tokens: () => number;
}

/**
 * Build the study provider: offline ONNX by default, Zhipu Embedding-3 when
 * opted in. Both satisfy the product's `IEmbeddingProvider` contract; the API
 * arm goes through the shipped `ApiEmbeddingProvider` so batching, headers and
 * usage accounting are the product path, not a benchmark copy.
 */
export async function createEmbeddingStudyProvider(
  options: EmbeddingStudyOptions = {},
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<EmbeddingStudyProviderHandle> {
  const resolved = resolveEmbeddingStudyProvider(options, env);
  if (resolved.provider === 'local') {
    const embMod = (await import(
      new URL('../../packages/entity-resolver/dist/node/index.js', import.meta.url).href
    )) as {
      createLocalEmbeddingProvider: (options?: { batchSize?: number }) => Promise<{
        provider: CountingProvider['inner'];
        asset: { cached: boolean; modelDir: string };
      }>;
    };
    const local = await embMod.createLocalEmbeddingProvider({ batchSize: 32 });
    console.log(
      `Embedding model ${EMBEDDING_MODEL}: ${local.asset.cached ? 'verified cache hit' : 'downloaded and verified'} (${local.asset.modelDir})`,
    );
    const provider = new CountingProvider(local.provider);
    return {
      provider,
      providerKind: 'local',
      model: EMBEDDING_MODEL,
      dimensions: provider.dimensions,
      tokens: () => 0,
    };
  }
  const apiMod = (await import(
    new URL('../../packages/entity-resolver/dist/node/index.js', import.meta.url).href
  )) as {
    ApiEmbeddingProvider: new (config: {
      readonly name: string;
      readonly endpoint: string;
      readonly dimensions: number;
      readonly headers: Record<string, string>;
      readonly buildRequest: ReturnType<typeof openAICompatibleAdapter>['buildRequest'];
      readonly parseResponse: ReturnType<typeof openAICompatibleAdapter>['parseResponse'];
      readonly maxBatchSize?: number;
      readonly timeoutMs?: number;
      readonly maxInputChars?: number;
      readonly onUsage?: (usage: { readonly promptTokens: number }) => void;
    }) => CountingProvider['inner'];
  };
  const adapter = openAICompatibleAdapter(resolved.model);
  let tokens = 0;
  const inner = new apiMod.ApiEmbeddingProvider({
    name: `zhipu:${resolved.model}`,
    endpoint: `${resolved.baseUrl ?? ZHIPU_EMBEDDING_ENDPOINT}/embeddings`,
    dimensions: resolved.dimensions,
    headers: { Authorization: `Bearer ${resolved.apiKey ?? ''}` },
    buildRequest: adapter.buildRequest,
    parseResponse: adapter.parseResponse,
    maxBatchSize: ZHIPU_MAX_BATCH_SIZE,
    timeoutMs: 60_000,
    maxInputChars: ZHIPU_MAX_INPUT_CHARS,
    onUsage: (usage) => {
      tokens += usage.promptTokens;
    },
  });
  const provider = new CountingProvider(inner);
  console.log(
    `Embedding model ${resolved.model}: Zhipu API (${resolved.dimensions}-d, batches of ${ZHIPU_MAX_BATCH_SIZE})`,
  );
  return {
    provider,
    providerKind: 'api',
    model: resolved.model,
    dimensions: resolved.dimensions,
    tokens: () => tokens,
  };
}

/**
 * Calibrated ladder for the semantic title view (single-field text).
 *
 * Ships in the product as `TITLE_SEMANTIC_LEVELS`; re-exported here so the
 * study and the preset are the same array.
 */
export const EMBEDDING_LEVELS = TITLE_SEMANTIC_LEVELS;

/**
 * Calibrated ladder for the composed `title + description` text.
 *
 * Ships in the product as `COMPOSED_SEMANTIC_LEVELS`. A title-plus-description
 * pair embeds at a higher and wider cosine than a title pair; the cuts sit at
 * pooled high quantiles of the composite cosine distribution on the candidate
 * pairs, so every bucket carries enough pairs for EM to estimate a weight.
 */
export const COMPOSITE_EMBEDDING_LEVELS = COMPOSED_SEMANTIC_LEVELS;

/** Fields composed into the semantic text of the composite variant. */
export const COMPOSITE_TEXT_FIELDS = ['title', 'description'];

/** Per-run ceiling on distinct texts sent to the provider. */
const MAX_TEXTS_PER_RUN = 4096;

/** Best clustering cut of one arm, carried on multi-class rows. */
export interface ClusterRowMetrics {
  readonly f1: number;
  readonly precision: number;
  readonly recall: number;
  readonly threshold: number;
}

export interface EmbeddingRow {
  readonly dataset: string;
  /** Task shape: pair-wise labelled universe or multi-class clustering. */
  readonly mode: 'pairwise' | 'multiclass';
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
  /** Best B-cubed clustering point per arm (multi-class rows only). */
  readonly baselineCluster?: ClusterRowMetrics;
  readonly titleCluster?: ClusterRowMetrics;
  readonly compositeCluster?: ClusterRowMetrics;
  /** Label-free continuous-tilt aggregation beside the lexical baseline. */
  readonly continuousF1?: number;
  readonly continuousPrecision?: number;
  readonly continuousRecall?: number;
  readonly deltaContinuousF1?: number;
  readonly continuousCluster?: ClusterRowMetrics;
  readonly continuousMs?: number;
  readonly embeddedTexts: number;
  readonly compositeTexts: number;
  readonly providerCalls: number;
  readonly cacheSize: number;
  readonly baselineMs: number;
  readonly embeddingMs: number;
  readonly compositeMs: number;
  /** Provider that produced the vectors: offline local model or API. */
  readonly provider?: 'local' | 'api';
  readonly model?: string;
  readonly dimensions?: number;
  /** Provider-reported input tokens per arm (zero for the local ONNX model). */
  readonly embeddingTokens?: number;
  readonly compositeTokens?: number;
}

/** Counts what actually reached the model, so the cost is measured not assumed. */
export class CountingProvider {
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
 * Built by the product's `withSemanticView`, so the comparison name, the
 * composed text fields and the calibrated ladder are exactly the preset a
 * caller receives; the `title` variant reads the title alone, the `composite`
 * variant composes the title and description. The base configuration is not
 * mutated.
 */
export function embeddingVariantConfig(base: any, variant: 'title' | 'composite' = 'title'): any {
  return variant === 'composite'
    ? withCompositeSemanticView(base, { name: 'title_semantic' })
    : withSemanticView(base, { field: 'title', name: 'title_semantic' });
}

/**
 * The shipped configuration plus label-free continuous aggregation.
 *
 * Built through the product's `withContinuousAggregation`, so the study measures
 * the option a caller gets rather than a copy of its defaults.
 */
export function continuousVariantConfig(base: any): any {
  return withContinuousAggregation(base);
}

/** Load one dataset's records, ids, labels and scoring universe. */
function loadDataset(name: string) {
  const ds = STANDARD_DATASETS.find((d) => d.name === name);
  if (ds === undefined) throw new Error(`unknown dataset: ${name}`);
  const left = loadCsvViaPython(ds.leftPath, ds.encoding);
  const right = ds.rightPath ? loadCsvViaPython(ds.rightPath, ds.encoding, ds.renameColumns) : [];
  const { leftIds, rightIds } = ensureIds(left, right);
  const multiclass = ds.mode === 'dedupe' && ds.clusterLabelsPath !== undefined;
  const labels = multiclass ? loadClusterLabels(ds.clusterLabelsPath!) : undefined;
  const positives = multiclass
    ? clusterGroundTruth(labels!)
    : loadLabeledPairs(ds.labeledPairsPath!).positives;
  const universe = multiclass ? undefined : loadLabeledPairs(ds.labeledPairsPath!).universe;
  return { ds, left, right, leftIds, rightIds, multiclass, labels, positives, universe };
}

/** Score one run the way the leaderboard does: best F1 over the exact PR curve. */
function measure(
  pairs: readonly {
    leftId: number;
    rightId: number;
    score: number;
    probability?: number;
    weight?: number;
  }[],
  leftIds: string[],
  rightIds: string[],
  positives: Set<string>,
  universe: Set<string> | undefined,
  threshold: number,
): ClassificationMetrics {
  const filtered =
    universe === undefined
      ? pairs
      : pairs.filter((p) =>
          universe.has(
            pairKey(
              leftIds[p.leftId] ?? String(p.leftId),
              rightIds[p.rightId] ?? String(p.rightId),
            ),
          ),
        );
  return bestOperatingPoint(filtered, positives, leftIds, rightIds, threshold).metrics;
}

function toClusterRow(point: ClusterPoint | null): ClusterRowMetrics | undefined {
  if (point === null) return undefined;
  return {
    f1: point.f1,
    precision: point.precision,
    recall: point.recall,
    threshold: point.threshold,
  };
}

export async function runEmbeddingStudy(
  datasets: readonly string[] = ALL_EMBEDDING_DATASETS,
  options: EmbeddingStudyOptions = {},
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
      pairs: {
        leftId: number;
        rightId: number;
        score: number;
        probability?: number;
        weight?: number;
      }[];
    }>;
    runPipeline: (
      records: readonly Record<string, unknown>[],
      config: unknown,
      options: unknown,
    ) => Promise<{
      scoredPairs: {
        leftId: number;
        rightId: number;
        score: number;
        probability?: number;
        weight?: number;
      }[];
    }>;
  };
  const nodeMod = (await import(
    resolve(here, '../../packages/entity-resolver/dist/node/duckdb-backend.js')
  )) as { NodeDuckDBBackend: new (path: string) => { close(): Promise<void> } };
  const { runSqlLinkage, runPipeline } = core;
  const { NodeDuckDBBackend } = nodeMod;

  // One provider and one cache for the whole study: the model loads once and
  // a text already embedded for one cell (in either task shape) is a hit in
  // the next. The default provider is the product's own offline path
  // (`createLocalEmbeddingProvider`): it downloads the released archive,
  // verifies every file against its sha256 descriptor, and runs Transformers.js
  // with remote resolution disabled. The opt-in Zhipu arm goes through the
  // shipped API provider and records the tokens the provider reports.
  const study = await createEmbeddingStudyProvider(options);
  const provider = study.provider;
  const providerTokens = study.tokens;
  const cache = new Map<string, Float32Array>();

  const rows: EmbeddingRow[] = [];

  for (const name of datasets) {
    const { left, right, leftIds, rightIds, multiclass, labels, positives, universe } =
      loadDataset(name);
    const base = getDatasetPipelineConfig(name);
    const config = embeddingVariantConfig(base, 'title');
    const compositeConfig = embeddingVariantConfig(base, 'composite');
    const threshold = base.matchThreshold ?? 0.3;
    const scoreRightIds = multiclass ? leftIds : rightIds;

    console.log(
      `\n=== ${name} (${left.length}+${right.length} records, ${multiclass ? 'multi-class' : 'pair-wise'}) ===`,
    );

    const runConfig = async (
      runConfigSpec: unknown,
      embeddingOptions: unknown,
    ): Promise<{
      pairs: {
        leftId: number;
        rightId: number;
        score: number;
        probability?: number;
        weight?: number;
      }[];
      ms: number;
    }> => {
      const backend = new NodeDuckDBBackend(':memory:');
      const started = performance.now();
      let pairs;
      if (multiclass) {
        const records = left.map((record) => ({ ...record }));
        const result = await runPipeline(records, runConfigSpec, {
          sqlBackend: backend,
          ...(embeddingOptions === undefined ? {} : { embedding: embeddingOptions }),
        });
        pairs = result.scoredPairs;
      } else {
        const result = await runSqlLinkage(left, right, runConfigSpec, backend, embeddingOptions);
        pairs = result.pairs;
      }
      const ms = performance.now() - started;
      await backend.close();
      return { pairs, ms };
    };

    const baselineRun = await runConfig(base, undefined);
    const baselineMetrics = measure(
      baselineRun.pairs,
      leftIds,
      scoreRightIds,
      positives,
      universe,
      threshold,
    );
    const baselineCluster = multiclass
      ? toClusterRow(bestClusterPoint(baselineRun.pairs, left.length, labels!, leftIds))
      : undefined;

    // Continuous tilt on the lexical baseline: no embedding comparison, so no
    // provider texts are needed and the arm adds only local scoring time.
    const continuousRun = await runConfig(continuousVariantConfig(base), undefined);
    const continuousMetrics = measure(
      continuousRun.pairs,
      leftIds,
      scoreRightIds,
      positives,
      universe,
      threshold,
    );
    const continuousCluster = multiclass
      ? toClusterRow(bestClusterPoint(continuousRun.pairs, left.length, labels!, leftIds))
      : undefined;

    const runVariant = async (
      variantConfig: unknown,
    ): Promise<{
      metrics: ClassificationMetrics;
      cluster?: ClusterRowMetrics;
      ms: number;
      texts: number;
      calls: number;
      tokens: number;
    }> => {
      const beforeTexts = provider.texts;
      const beforeCalls = provider.calls;
      const beforeTokens = providerTokens();
      const { pairs, ms } = await runConfig(variantConfig, {
        provider,
        cache,
        maxTexts: MAX_TEXTS_PER_RUN,
      });
      return {
        metrics: measure(pairs, leftIds, scoreRightIds, positives, universe, threshold),
        ...(multiclass
          ? { cluster: toClusterRow(bestClusterPoint(pairs, left.length, labels!, leftIds)) }
          : {}),
        ms,
        texts: provider.texts - beforeTexts,
        calls: provider.calls - beforeCalls,
        tokens: providerTokens() - beforeTokens,
      };
    };

    const titleRun = await runVariant(config);
    const compositeRun = await runVariant(compositeConfig);

    const row: EmbeddingRow = {
      dataset: name,
      mode: multiclass ? 'multiclass' : 'pairwise',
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
      ...(baselineCluster === undefined ? {} : { baselineCluster }),
      ...(titleRun.cluster === undefined ? {} : { titleCluster: titleRun.cluster }),
      ...(compositeRun.cluster === undefined ? {} : { compositeCluster: compositeRun.cluster }),
      continuousF1: continuousMetrics.f1,
      continuousPrecision: continuousMetrics.precision,
      continuousRecall: continuousMetrics.recall,
      deltaContinuousF1: continuousMetrics.f1 - baselineMetrics.f1,
      ...(continuousCluster === undefined ? {} : { continuousCluster }),
      continuousMs: Math.round(continuousRun.ms),
      embeddedTexts: titleRun.texts,
      compositeTexts: compositeRun.texts,
      providerCalls: titleRun.calls + compositeRun.calls,
      cacheSize: cache.size,
      baselineMs: Math.round(baselineRun.ms),
      embeddingMs: Math.round(titleRun.ms),
      compositeMs: Math.round(compositeRun.ms),
      provider: study.providerKind,
      model: study.model,
      dimensions: study.dimensions,
      embeddingTokens: titleRun.tokens,
      compositeTokens: compositeRun.tokens,
    };
    rows.push(row);

    const clusterNote =
      row.baselineCluster === undefined
        ? ''
        : ` | B3 ${row.baselineCluster.f1.toFixed(4)} -> ${row.titleCluster!.f1.toFixed(4)} / ${row.compositeCluster!.f1.toFixed(4)}`;
    console.log(
      `  baseline F1=${baselineMetrics.f1.toFixed(4)} ` +
        `title F1=${titleRun.metrics.f1.toFixed(4)} (` +
        `${row.deltaF1 >= 0 ? '+' : ''}${row.deltaF1.toFixed(4)}) ` +
        `composite F1=${compositeRun.metrics.f1.toFixed(4)} (` +
        `${row.deltaCompositeF1 >= 0 ? '+' : ''}${row.deltaCompositeF1.toFixed(4)})` +
        clusterNote +
        ` continuous F1=${continuousMetrics.f1.toFixed(4)} (` +
        `${continuousMetrics.f1 - baselineMetrics.f1 >= 0 ? '+' : ''}` +
        `${(continuousMetrics.f1 - baselineMetrics.f1).toFixed(4)}) ` +
        `texts=${row.embeddedTexts}/${row.compositeTexts} ` +
        `${row.baselineMs}ms -> ${row.embeddingMs}ms / ${row.compositeMs}ms / ${row.continuousMs}ms`,
    );
  }

  return rows;
}

/** Render the pair-wise study as the markdown table that goes into BENCHMARKS.md. */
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
  const totals = embeddingStudyTotals(rows);
  const providerDetail =
    totals.provider === 'api'
      ? `Zhipu API, texts capped at ${ZHIPU_MAX_INPUT_CHARS} chars); measured provider input tokens ${totals.tokens} (CNY ${totals.costCny.toFixed(4)})`
      : 'quantized, local ONNX); zero provider tokens';
  lines.push(
    `Mean ΔF1 title ${titleMean >= 0 ? '+' : ''}${titleMean.toFixed(4)} (${titleWins}/${rows.length} cells); ` +
      `composite ${compositeMean >= 0 ? '+' : ''}${compositeMean.toFixed(4)} (${compositeWins}/${rows.length} cells); ` +
      `settled model ${totals.model} (${totals.dimensions}-d, ${providerDetail}; composite text = title + description.`,
  );
  const continuousTable = renderContinuousTable(rows);
  if (continuousTable.length > 0) {
    lines.push('', ...continuousTable);
  }
  return lines.join('\n');
}

/** Aggregate provider, measured token and CNY totals from the study rows. */
export function embeddingStudyTotals(rows: readonly EmbeddingRow[]): {
  readonly provider: 'local' | 'api';
  readonly model: string;
  readonly dimensions: number;
  readonly tokens: number;
  readonly costCny: number;
} {
  const first = rows[0];
  const provider = first?.provider ?? 'local';
  const model = first?.model ?? EMBEDDING_MODEL;
  const dimensions = first?.dimensions ?? (provider === 'local' ? 384 : 0);
  const tokens = rows.reduce(
    (sum, row) => sum + (row.embeddingTokens ?? 0) + (row.compositeTokens ?? 0),
    0,
  );
  const costCny =
    provider === 'api'
      ? Number(((tokens * ZHIPU_EMBEDDING_CNY_PER_MILLION_TOKENS) / 1_000_000).toFixed(6))
      : 0;
  return { provider, model, dimensions, tokens, costCny };
}

/**
 * Render the label-free continuous-aggregation arm against the baseline.
 *
 * Uses the same pair-wise F1 sweep as the main table, so the delta is the
 * ranking change of the continuous tilt alone with zero provider texts.
 */
function renderContinuousTable(rows: readonly EmbeddingRow[]): string[] {
  const withArm = rows.filter((row) => row.continuousF1 !== undefined);
  if (withArm.length === 0) return [];
  const lines: string[] = [
    '',
    '| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |',
    '| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |',
  ];
  const b3 = (value: ClusterRowMetrics | undefined): string =>
    value === undefined ? '—' : value.f1.toFixed(4);
  for (const row of withArm) {
    lines.push(
      `| ${row.dataset} | ${row.baselineF1.toFixed(4)} | ${row.continuousF1!.toFixed(4)} | ` +
        `${row.deltaContinuousF1! >= 0 ? '+' : ''}${row.deltaContinuousF1!.toFixed(4)} | ` +
        `${b3(row.baselineCluster)} | ${b3(row.continuousCluster)} | ` +
        `${row.baselineMs} / ${row.continuousMs ?? 0} |`,
    );
  }
  const meanDelta =
    withArm.reduce((sum, row) => sum + (row.deltaContinuousF1 ?? 0), 0) / withArm.length;
  const wins = withArm.filter((row) => (row.deltaContinuousF1 ?? 0) > 0).length;
  const b3Deltas = withArm
    .filter((row) => row.baselineCluster !== undefined && row.continuousCluster !== undefined)
    .map((row) => row.continuousCluster!.f1 - row.baselineCluster!.f1);
  const b3Mean = b3Deltas.reduce((sum, value) => sum + value, 0) / Math.max(1, b3Deltas.length);
  const b3Wins = b3Deltas.filter((value) => value > 0).length;
  // A grid without cluster metrics has no B-cubed mean to report; printing
  // `+0.0000 (0/0 cells)` would read like a measured zero.
  const b3Clause =
    b3Deltas.length === 0
      ? ''
      : `Mean ΔB³ continuous ${b3Mean >= 0 ? '+' : ''}${b3Mean.toFixed(4)} (${b3Wins}/${b3Deltas.length} cells); `;
  lines.push(
    `Mean ΔF1 continuous ${meanDelta >= 0 ? '+' : ''}${meanDelta.toFixed(4)} (${wins}/${withArm.length} cells); ` +
      b3Clause +
      'zero provider texts (label-free exponential tilt on raw similarities).',
  );
  return lines;
}

/**
 * Render the multi-class study: pair-wise F1 and the best B-cubed clustering
 * point per arm (a clustering score, not a cut of pairs).
 */
export function renderMulticlassMarkdown(rows: readonly EmbeddingRow[]): string {
  const lines: string[] = [
    '| Dataset | Baseline F1 | Title F1 | Composite F1 | Baseline B³ | Title B³ | Composite B³ |',
    '| ------- | ----------: | -------: | -----------: | ----------: | -------: | -----------: |',
  ];
  const b3 = (value: ClusterRowMetrics | undefined): string =>
    value === undefined ? '—' : value.f1.toFixed(4);
  for (const row of rows) {
    lines.push(
      `| ${row.dataset} | ${row.baselineF1.toFixed(4)} | ${row.embeddingF1.toFixed(4)} | ` +
        `${row.compositeF1.toFixed(4)} | ${b3(row.baselineCluster)} | ${b3(row.titleCluster)} | ` +
        `${b3(row.compositeCluster)} |`,
    );
  }
  const signed = (value: number): string => `${value >= 0 ? '+' : ''}${value.toFixed(4)}`;
  const mean = (pick: (row: EmbeddingRow) => number): number =>
    rows.reduce((sum, row) => sum + pick(row), 0) / Math.max(1, rows.length);
  const deltas = (key: 'titleCluster' | 'compositeCluster'): number[] =>
    rows
      .filter((row) => row.baselineCluster !== undefined && row[key] !== undefined)
      .map((row) => row[key]!.f1 - row.baselineCluster!.f1);
  const meanOf = (values: readonly number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const titleB3 = deltas('titleCluster');
  const compositeB3 = deltas('compositeCluster');
  lines.push('');
  lines.push(
    `Mean ΔF1 title ${signed(mean((row) => row.deltaF1))} (${rows.filter((row) => row.deltaF1 > 0).length}/${rows.length} cells); ` +
      `composite ${signed(mean((row) => row.deltaCompositeF1))} (${rows.filter((row) => row.deltaCompositeF1 > 0).length}/${rows.length} cells); ` +
      `Mean ΔB³ title ${signed(meanOf(titleB3))} ` +
      `(${titleB3.filter((value) => value > 0).length}/${titleB3.length} cells); ` +
      `composite ${signed(meanOf(compositeB3))} ` +
      `(${compositeB3.filter((value) => value > 0).length}/${compositeB3.length} cells); ` +
      'B³ = best B-cubed F1 over the same score ranking as the pair F1 sweep.',
  );
  const continuousTable = renderContinuousTable(rows);
  if (continuousTable.length > 0) {
    lines.push('', ...continuousTable);
  }
  return lines.join('\n');
}

/** Run the study and write both artifacts. Entry point lives in benchmarks/embedding.ts. */
export async function runAndWriteEmbeddingStudy(
  datasets?: readonly string[],
  suffix = '',
  options: EmbeddingStudyOptions = {},
): Promise<EmbeddingRow[]> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log('═══════════════════════════════════════════════════');
  console.log('  Entity Resolver — Embedding Comparator Study');
  console.log('═══════════════════════════════════════════════════');

  const rows = await runEmbeddingStudy(datasets, options);
  const pairwise = rows.filter((row) => row.mode === 'pairwise');
  const multiclass = rows.filter((row) => row.mode === 'multiclass');
  const sections: string[] = [];
  if (pairwise.length > 0) sections.push(renderEmbeddingMarkdown(pairwise));
  if (multiclass.length > 0) sections.push(renderMulticlassMarkdown(multiclass));
  const markdown = sections.join('\n\n');
  const totals = embeddingStudyTotals(rows);
  writeFileSync(
    resolve(OUTPUT_DIR, `embedding-report${suffix}.json`),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        model: totals.model,
        provider: {
          kind: totals.provider,
          model: totals.model,
          dimensions: totals.dimensions,
          tokens: totals.tokens,
          costCny: totals.costCny,
        },
        levels: EMBEDDING_LEVELS,
        compositeLevels: COMPOSITE_EMBEDDING_LEVELS,
        compositeTextFields: COMPOSITE_TEXT_FIELDS,
        rows,
      },
      null,
      2,
    ),
  );
  writeFileSync(resolve(OUTPUT_DIR, `embedding-report${suffix}.md`), `${markdown}\n`);
  console.log(`\n${markdown}`);
  return rows;
}
