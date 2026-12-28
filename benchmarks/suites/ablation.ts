/**
 * Module ablation suite.
 *
 * One question, asked the same way for every module: **what does the pipeline
 * lose when this module is removed?** The base is the recommended
 * configuration for the dataset family — the exact config the leaderboard runs
 * — and each variant removes exactly one thing from it.
 *
 * The measurement is the leaderboard's own: best F1 over the exact
 * precision-recall curve, on the published perfect mapping. An ablation that
 * scores at a fixed threshold measures the threshold, not the module.
 *
 * Determinism: the pipeline is deterministic end to end (the leaderboard
 * reports σ = 0.0000 on F1 over three runs), so any spread here is a defect,
 * and the runner reports one when it sees it.
 *
 * Usage:
 *   node --import tsx benchmarks/ablation.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { STANDARD_DATASETS } from '../configs/standard.js';
import {
  loadGroundTruth,
  loadLabeledPairs,
  loadClusterLabels,
  clusterGroundTruth,
  pairKey,
  bestOperatingPoint,
} from '../lib/metrics.js';
import type { ClassificationMetrics } from '../lib/types.js';
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { getDatasetPipelineConfig } from './accuracy.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, '..', 'output');
export const ABLATION_DATASETS = [
  'DBLP-ACM',
  'WDC-Products',
  'WDC-Products-50cc',
  'WDC-Products-20cc',
  'WDC-Products-HalfSeen',
  'WDC-Products-Unseen',
  'WDC-Products-50cc-HalfSeen',
  'WDC-Products-50cc-Unseen',
  'WDC-Products-20cc-HalfSeen',
  'WDC-Products-20cc-Unseen',
  'WDC-Products-Multi',
  'WDC-Products-Multi-50cc',
  'WDC-Products-Multi-20cc',
  'WDC-Products-Multi-HalfSeen',
  'WDC-Products-Multi-Unseen',
  'WDC-Products-Multi-50cc-HalfSeen',
  'WDC-Products-Multi-50cc-Unseen',
  'WDC-Products-Multi-20cc-HalfSeen',
  'WDC-Products-Multi-20cc-Unseen',
  'Walmart-Amazon',
  'iTunes-Amazon',
  'Abt-Buy',
  'Amazon-Google',
  'Chinese-Variants',
  'Chinese-Field-Ambiguity',
  'Chinese-Hospital-Aliases',
  'Chinese-Glyph-Variants',
  'Japanese-Korean-Variants',
  'FEBRL-3',
  'FEBRL-4',
];

/**
 * Select one shard of the ablation dataset list.
 *
 * The CI runs the module ablation as a matrix of parallel shards; the split is
 * a pure function of the declared dataset order (round-robin), so every shard
 * covers disjoint datasets and the union is the full list for any shard count.
 * The declared order interleaves the nine pair-wise and nine multi-class WDC
 * splits, which keeps the per-shard wall clock close without a cost table that
 * would drift as datasets are added.
 */
export function selectShard(datasets: readonly string[], index: number, count: number): string[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`shard count must be a positive integer, got ${String(count)}`);
  }
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new Error(`shard index must be in [0, ${count}), got ${String(index)}`);
  }
  return datasets.filter((_, i) => i % count === index);
}

/** Parse a `--shard=<index>/<count>` argument; undefined when absent. */
export function parseShardArg(
  value: string | undefined,
): { readonly index: number; readonly count: number } | undefined {
  if (value === undefined) return undefined;
  const match = /^(\d+)\/(\d+)$/.exec(value.trim());
  if (match === null) {
    throw new Error(`--shard must look like <index>/<count>, got "${value}"`);
  }
  const index = Number(match[1]);
  const count = Number(match[2]);
  if (count < 1 || index >= count) {
    throw new Error(`--shard index out of range: ${value}`);
  }
  return { index, count };
}

/**
 * Merge sharded ablation rows into the canonical dataset order.
 *
 * The merge is the gate the CI shards end at: it refuses missing or duplicate
 * datasets, duplicate variants and any row whose `spread` is non-zero, so a
 * sharded run cannot report a measurement the serial run would have rejected.
 * Variant order inside a dataset is preserved as produced.
 */
export function mergeAblationShards(shards: readonly (readonly AblationRow[])[]): AblationRow[] {
  const expected = new Set(ABLATION_DATASETS);
  const byDataset = new Map<string, AblationRow[]>();
  const seenVariant = new Set<string>();
  const assigned = new Set<string>();
  for (const shard of shards) {
    const inThisShard = new Set<string>();
    for (const row of shard) {
      if (!expected.has(row.dataset)) {
        throw new Error(`unexpected ablation dataset: ${row.dataset}`);
      }
      if (assigned.has(row.dataset) && !inThisShard.has(row.dataset)) {
        throw new Error(`dataset appears in more than one shard: ${row.dataset}`);
      }
      inThisShard.add(row.dataset);
      const key = `${row.dataset}\u0000${row.variant}`;
      if (seenVariant.has(key)) {
        throw new Error(`duplicate ablation row: ${row.dataset}/${row.variant}`);
      }
      seenVariant.add(key);
      if (row.spread > 0) {
        throw new Error(
          `ablation is not reproducible: ${row.dataset}/${row.variant} spread=${row.spread}`,
        );
      }
      const list = byDataset.get(row.dataset) ?? [];
      list.push(row);
      byDataset.set(row.dataset, list);
    }
    for (const dataset of inThisShard) assigned.add(dataset);
  }
  const missing = ABLATION_DATASETS.filter((d) => !byDataset.has(d));
  if (missing.length > 0) {
    throw new Error(`missing ablation datasets: ${missing.join(', ')}`);
  }
  const rows: AblationRow[] = [];
  for (const dataset of ABLATION_DATASETS) {
    for (const row of byDataset.get(dataset)!) rows.push(row);
  }
  return rows;
}

export interface AblationRow {
  readonly dataset: string;
  readonly variant: string;
  readonly description: string;
  readonly f1: number;
  readonly precision: number;
  readonly recall: number;
  readonly candidatePairs: number;
  readonly ms: number;
  readonly deltaF1: number;
  /** Max minus min F1 across repeats. Non-zero means the run is not reproducible. */
  readonly spread: number;
}

interface Variant {
  readonly name: string;
  readonly description: string;
  readonly config: any;
}

type Comparison = {
  field: string;
  name?: string;
  scorerName?: string;
  levels: Array<Record<string, unknown>>;
};

/**
 * Enumerate the single-module removals for one dataset's base configuration.
 *
 * Every variant is a structural transform of the base, never a hand-written
 * config: a hand-written "baseline" drifts from the shipped configuration the
 * moment someone tunes the latter, and then the ablation measures a config
 * nobody ships.
 */
export function buildVariants(base: any): Variant[] {
  const variants: Variant[] = [
    { name: 'full', description: 'shipped configuration', config: base },
  ];
  const comparisons = base.comparisons as Comparison[];

  for (const comparison of comparisons) {
    // Two comparisons can read one field with two scorers (`title` and
    // `title_digits` on the WDC product family); the name is the comparison's
    // identity, so removing one leaves the other in place.
    const key = comparison.name ?? comparison.field;
    variants.push({
      name: `drop:${key}`,
      description: `no ${key} comparison`,
      config: {
        ...base,
        comparisons: comparisons.filter((c) => (c.name ?? c.field) !== key),
      },
    });
  }

  // Level granularity: collapse every non-exact comparison to a single level.
  // One level means "similarity above the scorer's default" is a single bucket,
  // so the weight matrix loses its ability to tell a near-match from a distant
  // one.
  variants.push({
    name: 'levels:single',
    description: 'one level per comparison instead of a graded scale',
    config: {
      ...base,
      comparisons: comparisons.map((c) => ({
        ...c,
        levels: c.levels.some((l) => l['isExact']) ? c.levels : [{ label: 'match' }],
      })),
    },
  });

  // Blocking breadth: the first pass alone. The bibliographic configs use a
  // second pass (venue or year composite); the product configs use a single
  // token pass.
  if (base.blocking?.passes?.length > 1) {
    variants.push({
      name: 'blocking:first-pass',
      description: 'first blocking pass only',
      config: {
        ...base,
        blocking: { passes: [base.blocking.passes[0]] },
      },
    });
  }

  // Term-frequency adjustment: flipped relative to the shipped configuration,
  // so the row always reports what the module is worth in that direction.
  const tfOn = Array.isArray(base.tfFields) && base.tfFields.length > 0;
  variants.push({
    name: tfOn ? 'tf:off' : 'tf:on',
    description: tfOn
      ? 'term-frequency correction disabled'
      : `term-frequency correction on ${[...new Set(comparisons.map((c) => c.field))].join(', ')}`,
    config: tfOn
      ? { ...base, tfFields: [] }
      : { ...base, tfFields: [...new Set(comparisons.map((c) => c.field))] },
  });

  // Corpus weighting: the IDF-weighted cosine replaced by the unweighted
  // token-set measure over the same tokens. This is the ablation that says what
  // "weight a token by how rare it is" is worth on its own.
  if (comparisons.some((c) => c.scorerName === 'idf_cosine')) {
    variants.push({
      name: 'corpus:unweighted',
      description: 'idf_cosine replaced by unweighted token_set',
      config: {
        ...base,
        comparisons: comparisons.map((c) =>
          c.scorerName === 'idf_cosine' ? { ...c, scorerName: 'token_set' } : c,
        ),
      },
    });
  }

  // Scorer family: the ensemble replaced by its strongest single member.
  if (comparisons.some((c) => c.scorerName === 'ensemble')) {
    variants.push({
      name: 'scorer:jaro',
      description: 'ensemble replaced by jaro_winkler',
      config: {
        ...base,
        comparisons: comparisons.map((c) =>
          c.scorerName === 'ensemble' ? { ...c, scorerName: 'jaro_winkler' } : c,
        ),
      },
    });
  }

  return variants;
}

/** Load one dataset's records and ground truth, with stable ids. */
function loadDataset(name: string) {
  const ds = STANDARD_DATASETS.find((d) => d.name === name);
  if (ds === undefined) throw new Error(`unknown dataset: ${name}`);
  const left = loadCsvViaPython(ds.leftPath, ds.encoding);
  const right = ds.rightPath ? loadCsvViaPython(ds.rightPath, ds.encoding, ds.renameColumns) : [];
  const { leftIds, rightIds } = ensureIds(left, right);
  const labeled = ds.labeledPairsPath ? loadLabeledPairs(ds.labeledPairsPath) : null;
  const clusterTruth = ds.clusterLabelsPath
    ? clusterGroundTruth(loadClusterLabels(ds.clusterLabelsPath))
    : null;
  return {
    ds,
    left,
    right,
    leftIds,
    rightIds,
    labeled,
    groundTruth: clusterTruth ?? (labeled ? labeled.positives : loadGroundTruth(ds.mappingPath)),
  };
}

/**
 * Run the suite.
 *
 * @param repeats how many times each variant runs. Two is the floor: one run
 *   cannot tell a real difference from an unreproducible one.
 */
export async function runAblationSuite(
  repeats = 2,
  only?: readonly string[],
): Promise<AblationRow[]> {
  const here = new URL('.', import.meta.url).pathname;
  const core = (await import(resolve(here, '../../packages/entity-resolver/dist/index.js'))) as any;
  const nodeMod = (await import(
    resolve(here, '../../packages/entity-resolver/dist/node/duckdb-backend.js')
  )) as any;
  const { runSqlLinkage, runPipeline } = core;
  const { NodeDuckDBBackend } = nodeMod;

  const rows: AblationRow[] = [];

  for (const name of ABLATION_DATASETS) {
    if (only !== undefined && !only.includes(name)) continue;
    const { ds, left, right, leftIds, rightIds, labeled, groundTruth } = loadDataset(name);
    const base = getDatasetPipelineConfig(name);
    const variants = buildVariants(base);
    const threshold = base.matchThreshold ?? 0.3;

    console.log(
      `\n=== ${name} (${left.length}+${right.length} records, ${groundTruth.size} pairs) ===`,
    );

    let fullF1 = 0;

    for (const variant of variants) {
      const f1s: number[] = [];
      let metrics: ClassificationMetrics | undefined;
      let pairs = 0;
      let ms = 0;

      for (let run = 0; run < repeats; run++) {
        const slug = name.replace(/[^a-zA-Z0-9]/g, '_');
        const vslug = variant.name.replace(/[^a-zA-Z0-9]/g, '_');
        const backend = new NodeDuckDBBackend(`/tmp/er_ablation_${slug}_${vslug}_${run}.db`);
        const t0 = performance.now();
        // Linkage scores cross-source pairs through the SQL path; dedupe runs
        // the clustering pipeline over the single offer table.
        const result =
          ds.mode === 'linkage'
            ? await runSqlLinkage(left, right, variant.config, backend)
            : await runPipeline([...left, ...right], variant.config, { sqlBackend: backend });
        ms += performance.now() - t0;
        await backend.close();

        let scored = (result.pairs ?? result.scoredPairs ?? []) as Array<{
          leftId: number;
          rightId: number;
          score: number;
          probability?: number;
          weight?: number;
        }>;
        if (labeled) {
          scored = scored.filter((p) =>
            labeled.universe.has(
              pairKey(
                leftIds[p.leftId] ?? String(p.leftId),
                rightIds[p.rightId] ?? String(p.rightId),
              ),
            ),
          );
        }
        pairs = scored.length;
        const point = bestOperatingPoint(
          scored,
          groundTruth,
          leftIds,
          ds.mode === 'dedupe' ? leftIds : rightIds,
          threshold,
        );
        metrics = point.metrics;
        f1s.push(point.metrics.f1);
      }

      const f1 = f1s.reduce((a, b) => a + b, 0) / f1s.length;
      if (variant.name === 'full') fullF1 = f1;
      // `full` is measured first, so every later delta has its base.
      const deltaF1 = variant.name === 'full' ? 0 : f1 - fullF1;

      rows.push({
        dataset: name,
        variant: variant.name,
        description: variant.description,
        f1,
        precision: metrics!.precision,
        recall: metrics!.recall,
        candidatePairs: pairs,
        ms: Math.round(ms / repeats),
        deltaF1,
        spread: Math.max(...f1s) - Math.min(...f1s),
      });

      console.log(
        `  ${variant.name.padEnd(20)} F1=${f1.toFixed(4)} P=${metrics!.precision.toFixed(4)} ` +
          `R=${metrics!.recall.toFixed(4)} pairs=${String(pairs).padStart(7)} ` +
          `Δ=${deltaF1 >= 0 ? '+' : ''}${deltaF1.toFixed(4)} ${Math.round(ms / repeats)}ms`,
      );
    }
  }

  return rows;
}

/** Render the rows as the markdown table that goes into BENCHMARKS.md. */
export function renderAblationMarkdown(rows: readonly AblationRow[]): string {
  const lines: string[] = [
    '| Dataset | Variant | F1 | Δ F1 | P | R | Candidate pairs | ms |',
    '| ------- | ------- | -: | ---: | -: | -: | --------------: | -: |',
  ];
  for (const row of rows) {
    const delta =
      row.variant === 'full' ? '—' : `${row.deltaF1 >= 0 ? '+' : ''}${row.deltaF1.toFixed(4)}`;
    lines.push(
      `| ${row.dataset} | \`${row.variant}\` | ${row.f1.toFixed(4)} | ${delta} | ${row.precision.toFixed(4)} | ${row.recall.toFixed(4)} | ${row.candidatePairs} | ${row.ms} |`,
    );
  }
  return lines.join('\n');
}

/** Run the suite and write both artifacts. Entry point lives in benchmarks/ablation.ts. */
export async function runAndWriteAblation(
  options: { readonly only?: readonly string[]; readonly suffix?: string } = {},
): Promise<AblationRow[]> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const suffix = options.suffix ?? '';
  console.log('═══════════════════════════════════════════════════');
  console.log('  Entity Resolver — Module Ablation');
  console.log('═══════════════════════════════════════════════════');

  const rows = await runAblationSuite(2, options.only);
  const markdown = renderAblationMarkdown(rows);
  writeFileSync(
    resolve(OUTPUT_DIR, `ablation-report${suffix}.json`),
    JSON.stringify({ generatedAt: new Date().toISOString(), rows }, null, 2),
  );
  writeFileSync(resolve(OUTPUT_DIR, `ablation-report${suffix}.md`), `${markdown}\n`);

  console.log(`\n${markdown}`);

  const unreproducible = rows.filter((r) => r.spread > 0);
  if (unreproducible.length > 0) {
    throw new Error(
      `ablation is not reproducible: ${unreproducible.map((r) => `${r.dataset}/${r.variant} spread=${r.spread}`).join(', ')}`,
    );
  }

  return rows;
}
