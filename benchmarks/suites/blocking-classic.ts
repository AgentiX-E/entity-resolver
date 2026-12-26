/**
 * Classic ER blocking board — Abt-Buy, Amazon-Google and Walmart-Amazon.
 *
 * The WDC Block boards cover the large-catalogue regime; these three product
 * benchmarks are the small classics that the blocking literature (SC-Block,
 * BM25, BM25-3, Auto, CTT, SimCLR, Barlow Twins, SBERT) reports on. Abt-Buy
 * and Amazon-Google publish the complete ground-truth mapping, so recall is
 * measured against every true match; Walmart-Amazon is carried at the
 * paper's own test split (193 positives) so its rows are like-for-like with
 * the published Table 4 operating points.
 *
 * Every row runs through the shipped SQL linkage path on the dataset's own
 * `getDatasetPipelineConfig` passes, so the shipped row is the product's
 * blocking and the `topk` rows are its ranked-retrieval pass with cosine and
 * BM25 ranking over word keys (plus embedded digit runs) and BM25 ranking
 * over character tri-grams (the paper's BM25-3 key family).
 *
 * Usage:
 *   node --import tsx benchmarks/blocking-classic.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { getDatasetPipelineConfig } from './accuracy.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, '..', 'output');
const DATASET_ROOT = resolve(HERE, '..', 'datasets');

/** One classic benchmark: two tables and a complete mapping between them. */
export interface ClassicDataset {
  readonly name: string;
  readonly leftPath: string;
  readonly rightPath: string;
  readonly mappingPath: string;
  /** Fields the topk variants draw keys from — the paper's record text. */
  readonly fields: readonly string[];
  /** Whether the mapping covers every true match or only the test split. */
  readonly truth: 'complete-mapping' | 'test-split';
  readonly encoding: 'latin1' | 'utf-8';
  readonly renames?: Record<string, string>;
  readonly mappingLeft: string;
  readonly mappingRight: string;
}

export const CLASSIC_DATASETS: readonly ClassicDataset[] = [
  {
    name: 'Abt-Buy',
    leftPath: resolve(DATASET_ROOT, 'Abt-Buy/Abt.csv'),
    rightPath: resolve(DATASET_ROOT, 'Abt-Buy/Buy.csv'),
    mappingPath: resolve(DATASET_ROOT, 'Abt-Buy/abt_buy_perfectMapping.csv'),
    fields: ['name'],
    truth: 'complete-mapping',
    encoding: 'latin1',
    mappingLeft: 'idAbt',
    mappingRight: 'idBuy',
  },
  {
    name: 'Amazon-Google',
    leftPath: resolve(DATASET_ROOT, 'Amazon-Google/Amazon.csv'),
    rightPath: resolve(DATASET_ROOT, 'Amazon-Google/GoogleProducts.csv'),
    mappingPath: resolve(DATASET_ROOT, 'Amazon-Google/Amzon_GoogleProducts_perfectMapping.csv'),
    fields: ['title'],
    truth: 'complete-mapping',
    encoding: 'latin1',
    renames: { name: 'title' },
    mappingLeft: 'idAmazon',
    mappingRight: 'idGoogleBase',
  },
  {
    name: 'Walmart-Amazon',
    leftPath: resolve(DATASET_ROOT, 'Walmart-Amazon/left.csv'),
    rightPath: resolve(DATASET_ROOT, 'Walmart-Amazon/right.csv'),
    mappingPath: resolve(DATASET_ROOT, 'Walmart-Amazon/positive_mapping.csv'),
    fields: ['title', 'category', 'brand', 'modelno', 'price'],
    truth: 'test-split',
    encoding: 'utf-8',
    mappingLeft: 'id_left',
    mappingRight: 'id_right',
  },
];

/** One measured candidate-set row on a classic benchmark. */
export interface ClassicBlockingRow {
  readonly name: string;
  readonly strategy: string;
  readonly scoring?: string;
  readonly topK?: number;
  readonly candidates: number;
  readonly positivePairs: number;
  readonly positiveHits: number;
  readonly recall: number;
  readonly reductionRatio: number;
  readonly blockingMs: number;
}

/** One published baseline row from the SC-Block paper. */
export interface ClassicPublishedRow {
  readonly system: string;
  readonly k: number | null;
  readonly pairCompleteness: number;
  readonly candidates: number;
  readonly labels: 'none' | 'self-supervised' | 'supervised';
}

export interface ClassicBlockingDatasetReport {
  readonly name: string;
  readonly truth: 'complete-mapping' | 'test-split';
  readonly leftRecords: number;
  readonly rightRecords: number;
  readonly cartesianProduct: number;
  readonly positivePairs: number;
  readonly rows: readonly ClassicBlockingRow[];
  readonly published: readonly ClassicPublishedRow[];
}

export interface ClassicBlockingReport {
  readonly generatedAt: string;
  readonly datasets: readonly ClassicBlockingDatasetReport[];
}

/**
 * Published baselines: SC-Block paper, Table 4 (k tuned for 99.5% pair
 * completeness on the validation split, pair completeness and candidate-set
 * size measured on the test split). Candidate-set sizes are the paper's own
 * reported values.
 */
export const PUBLISHED_CLASSIC: Record<string, readonly ClassicPublishedRow[]> = {
  'Abt-Buy': [
    { system: 'SC-Block', k: 5, pairCompleteness: 0.9951, candidates: 5_405, labels: 'supervised' },
    { system: 'BM25-3', k: 13, pairCompleteness: 1.0, candidates: 14_053, labels: 'none' },
    { system: 'BM25', k: 7, pairCompleteness: 0.9466, candidates: 7_567, labels: 'none' },
    { system: 'JedAI', k: null, pairCompleteness: 0.9709, candidates: 12_511, labels: 'none' },
    {
      system: 'Auto',
      k: 50,
      pairCompleteness: 0.9709,
      candidates: 54_050,
      labels: 'self-supervised',
    },
    {
      system: 'CTT',
      k: 50,
      pairCompleteness: 0.966,
      candidates: 54_050,
      labels: 'self-supervised',
    },
    {
      system: 'Barlow Twins',
      k: 20,
      pairCompleteness: 0.9854,
      candidates: 21_620,
      labels: 'self-supervised',
    },
    {
      system: 'SimCLR',
      k: 29,
      pairCompleteness: 0.9563,
      candidates: 31_349,
      labels: 'self-supervised',
    },
    { system: 'SBERT', k: 26, pairCompleteness: 0.8592, candidates: 28_106, labels: 'supervised' },
  ],
  'Amazon-Google': [
    {
      system: 'SC-Block',
      k: 8,
      pairCompleteness: 0.9957,
      candidates: 10_904,
      labels: 'supervised',
    },
    { system: 'BM25-3', k: 27, pairCompleteness: 1.0, candidates: 36_801, labels: 'none' },
    { system: 'BM25', k: 29, pairCompleteness: 0.9872, candidates: 39_527, labels: 'none' },
    { system: 'JedAI', k: null, pairCompleteness: 0.9786, candidates: 20_360, labels: 'none' },
    {
      system: 'Auto',
      k: 50,
      pairCompleteness: 0.9487,
      candidates: 68_150,
      labels: 'self-supervised',
    },
    {
      system: 'CTT',
      k: 50,
      pairCompleteness: 0.9487,
      candidates: 68_150,
      labels: 'self-supervised',
    },
    {
      system: 'Barlow Twins',
      k: 30,
      pairCompleteness: 0.9786,
      candidates: 40_890,
      labels: 'self-supervised',
    },
    {
      system: 'SimCLR',
      k: 30,
      pairCompleteness: 0.9786,
      candidates: 40_890,
      labels: 'self-supervised',
    },
    { system: 'SBERT', k: 30, pairCompleteness: 0.5085, candidates: 40_890, labels: 'supervised' },
  ],
  'Walmart-Amazon': [
    {
      system: 'SC-Block',
      k: 12,
      pairCompleteness: 0.9689,
      candidates: 30_648,
      labels: 'supervised',
    },
    { system: 'BM25-3', k: 12, pairCompleteness: 0.9896, candidates: 30_648, labels: 'none' },
    { system: 'BM25', k: 21, pairCompleteness: 0.9896, candidates: 53_634, labels: 'none' },
    {
      system: 'JedAI',
      k: null,
      pairCompleteness: 0.9845,
      candidates: 172_250,
      labels: 'none',
    },
    {
      system: 'Auto',
      k: 50,
      pairCompleteness: 0.9326,
      candidates: 127_700,
      labels: 'self-supervised',
    },
    {
      system: 'CTT',
      k: 50,
      pairCompleteness: 0.9223,
      candidates: 127_700,
      labels: 'self-supervised',
    },
    {
      system: 'Barlow Twins',
      k: 26,
      pairCompleteness: 0.9845,
      candidates: 66_404,
      labels: 'self-supervised',
    },
    {
      system: 'SimCLR',
      k: 23,
      pairCompleteness: 0.9637,
      candidates: 58_742,
      labels: 'self-supervised',
    },
    { system: 'SBERT', k: 50, pairCompleteness: 0.4922, candidates: 127_700, labels: 'supervised' },
  ],
};

/** Map a complete ground-truth mapping to `leftIndex|rightIndex` keys. */
export function positionalTruthKeys(
  leftRecords: readonly Record<string, string>[],
  rightRecords: readonly Record<string, string>[],
  mappingRows: readonly Record<string, string>[],
  mappingLeft: string,
  mappingRight: string,
): string[] {
  const leftIndex = new Map(leftRecords.map((r, i) => [String(r.id), i]));
  const rightIndex = new Map(rightRecords.map((r, j) => [String(r.id), j]));
  const keys: string[] = [];
  for (const row of mappingRows) {
    const i = leftIndex.get(String(row[mappingLeft] ?? ''));
    const j = rightIndex.get(String(row[mappingRight] ?? ''));
    if (i !== undefined && j !== undefined) keys.push(`${i}|${j}`);
  }
  return keys;
}

/** Neighbour counts swept by every classic-benchmark variant. */
export const CLASSIC_K_GRID = [5, 8, 10, 12, 20, 50, 100] as const;

/** The candidate-set variants each classic benchmark is measured on. */
export function classicVariantPasses(
  datasetName: string,
  fields: readonly string[],
): readonly { readonly name: string; readonly passes: readonly any[] }[] {
  const shipped: any = (getDatasetPipelineConfig(datasetName as any) as any).blocking.passes;
  const variants: { name: string; passes: readonly any[] }[] = [
    { name: 'shipped token blocking', passes: shipped },
  ];
  for (const k of CLASSIC_K_GRID) {
    variants.push({
      name: `topk cosine k=${k} (word keys + digit runs)`,
      passes: [
        {
          fields,
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: k,
          scoring: 'cosine',
          digitTokens: true,
        },
      ],
    });
    variants.push({
      name: `topk bm25 k=${k} (word keys + digit runs)`,
      passes: [
        {
          fields,
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: k,
          scoring: 'bm25',
          digitTokens: true,
        },
      ],
    });
    variants.push({
      name: `bm253 topk k=${k} (trigram keys, bm25)`,
      passes: [
        {
          fields,
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: k,
          scoring: 'bm25',
          tokenization: 'trigram',
        },
      ],
    });
  }
  return variants;
}

/** Render the classic blocking board as markdown. */
export function renderClassicBlockingMarkdown(report: ClassicBlockingReport): string {
  const lines: string[] = [];
  lines.push('# Blocking board — classic ER benchmarks (Abt-Buy, Amazon-Google, Walmart-Amazon)');
  lines.push('');
  lines.push(
    `Generated: ${report.generatedAt}. Every row runs through the SQL linkage path with the dataset's own blocking passes or a ` +
      '`strategy: topk` pass over word keys (plus embedded digit runs) or character tri-grams.',
  );
  for (const ds of report.datasets) {
    lines.push('');
    lines.push(
      `## ${ds.name} (${ds.leftRecords.toLocaleString('en-US')} × ${ds.rightRecords.toLocaleString('en-US')} = ${ds.cartesianProduct.toLocaleString('en-US')} pairs, ${ds.positivePairs.toLocaleString('en-US')} ${ds.truth === 'test-split' ? 'test-split' : 'mapped'} positives)`,
    );
    lines.push('');
    lines.push('| Variant | Scoring | k | Candidates | Reduction | Recall | Hits | Blocking ms |');
    lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const row of ds.rows) {
      lines.push(
        `| ${row.name} | ${row.scoring ?? row.strategy} | ${row.topK === undefined ? '—' : String(row.topK)} | ${row.candidates.toLocaleString('en-US')} | ${(row.reductionRatio * 100).toFixed(3)}% | ${row.recall.toFixed(4)} | ${row.positiveHits}/${row.positivePairs} | ${Math.round(row.blockingMs).toLocaleString('en-US')} |`,
      );
    }
    lines.push('');
    lines.push('### Published baselines (SC-Block paper, Table 4)');
    lines.push('');
    lines.push('| Blocker | Labels | k | Pair completeness | Candidate set |');
    lines.push('| --- | --- | ---: | ---: | ---: |');
    for (const row of ds.published) {
      lines.push(
        `| ${row.system} | ${row.labels} | ${row.k === null ? '—' : String(row.k)} | ${(row.pairCompleteness * 100).toFixed(2)}% | ${row.candidates.toLocaleString('en-US')} |`,
      );
    }
  }
  lines.push('');
  lines.push(
    'Published rows are the SC-Block paper`s nearest-neighbour blockers with k tuned for 99.5% pair completeness on the validation split and scored on its test split. Abt-Buy and Amazon-Google entity-resolver rows are measured on the complete mapping of the same tables, so for them the comparison is the operating point (recall at a candidate-set size) rather than a like-for-like split; Walmart-Amazon rows use the paper`s own test split (193 positives), so they are like-for-like with the published numbers. SC-Block and SBERT use positive labels; Auto, CTT, SimCLR and Barlow Twins are self-supervised; BM25, BM25-3 and JedAI are label-free.',
  );
  lines.push('');
  return lines.join('\n');
}

/** Run the board on both datasets and write `blocking-classic-report.{json,md}`. */
export async function runAndWriteClassicBlockingSuite(): Promise<ClassicBlockingReport> {
  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as any;
  const nodeMod = (await import(
    new URL('../../packages/entity-resolver/dist/node/duckdb-backend.js', import.meta.url).href
  )) as any;
  const { runSqlLinkage } = core;
  const { NodeDuckDBBackend } = nodeMod;

  const datasets: ClassicBlockingDatasetReport[] = [];
  for (const set of CLASSIC_DATASETS) {
    const left = loadCsvViaPython(set.leftPath, set.encoding, set.renames) as Record<
      string,
      string
    >[];
    const right = loadCsvViaPython(set.rightPath, set.encoding, set.renames) as Record<
      string,
      string
    >[];
    ensureIds(left, right);
    const mapping = loadCsvViaPython(set.mappingPath, set.encoding) as Record<string, string>[];
    const positiveKeys = positionalTruthKeys(
      left,
      right,
      mapping,
      set.mappingLeft,
      set.mappingRight,
    );
    const config: any = getDatasetPipelineConfig(set.name as any);
    const rows: ClassicBlockingRow[] = [];
    for (const variant of classicVariantPasses(set.name, set.fields)) {
      const backend = new NodeDuckDBBackend(':memory:');
      const result = await runSqlLinkage(
        left.map((r) => ({ ...r })),
        right.map((r) => ({ ...r })),
        {
          ...config,
          comparisons: [],
          blocking: { ...config.blocking, passes: variant.passes },
        },
        backend,
      );
      await backend.close();
      const candidates = new Set<string>(
        result.pairs.map((p: any) => `${String(p.leftId)}|${String(p.rightId)}`),
      );
      let hits = 0;
      for (const key of positiveKeys) if (candidates.has(key)) hits += 1;
      const pass = variant.passes[0]!;
      rows.push({
        name: variant.name,
        strategy: pass.strategy ?? 'composite',
        ...(pass.scoring === undefined ? {} : { scoring: pass.scoring }),
        ...(pass.topK === undefined ? {} : { topK: pass.topK }),
        candidates: candidates.size,
        positivePairs: positiveKeys.length,
        positiveHits: hits,
        recall: positiveKeys.length === 0 ? 0 : hits / positiveKeys.length,
        reductionRatio: 1 - candidates.size / (left.length * right.length),
        blockingMs: result.timing.blockingMs,
      });
    }
    datasets.push({
      name: set.name,
      truth: set.truth,
      leftRecords: left.length,
      rightRecords: right.length,
      cartesianProduct: left.length * right.length,
      positivePairs: positiveKeys.length,
      rows,
      published: PUBLISHED_CLASSIC[set.name] ?? [],
    });
  }

  const report: ClassicBlockingReport = {
    generatedAt: new Date().toISOString(),
    datasets,
  };
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    resolve(OUTPUT_DIR, 'blocking-classic-report.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  writeFileSync(
    resolve(OUTPUT_DIR, 'blocking-classic-report.md'),
    renderClassicBlockingMarkdown(report),
  );
  return report;
}
