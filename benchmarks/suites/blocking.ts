/**
 * Blocking board on WDC Block small — the public blocking benchmark from the
 * SC-Block paper (Brinkmann, Shraga and Bizer, 2024).
 *
 * WDC Block splits the WDC Products 80cc-20rnd-050un data into two tables A
 * (5,000 offers) and B (5,000 offers), a 25M-pair Cartesian product, and a
 * labelled test set of 4,500 pairs of which 500 are positive. Unlike the
 * accuracy boards, the question here is the candidate set: how many of the
 * 500 positives does blocking keep, and how much of the 25M pairs does it
 * discard?
 *
 * The shipped WDC Products pair-wise blocking passes are the subject; the
 * variants isolate the digit-run pass, a description pass and the token
 * frequency ceiling, so the trade-off is measured rather than asserted. The
 * end-to-end row scores the labelled universe with the shipped comparison set
 * and the same best-operating-point sweep every other board uses.
 *
 * Published baselines from the WDC Block page (Table 4, k tuned for 99.5%
 * recall on the validation split) are carried as a reference block, not
 * recomputed: BM25 (k=50) 96.86% recall at 250k candidates, BM25-3 (k=50)
 * 94.17% at 250k, SC-Block large dev (k=14) 93.50% at 70k, SC-Block medium
 * dev (k=50) 92.60% at 250k, SC-Block small dev (k=50) 71.75% at 250k.
 *
 * Usage:
 *   node --import tsx benchmarks/blocking.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { loadCsvViaPython } from '../lib/csv.js';
import { bestKeyedPoint } from '../lib/metrics.js';
import type { ClassificationMetrics } from '../lib/types.js';
import { getDatasetPipelineConfig } from './accuracy.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, '..', 'output');
const DATASET_DIR = resolve(HERE, '..', 'datasets', 'wdc-block-s');

/** One blocking variant of the shipped product configuration. */
export interface BlockingVariantRow {
  readonly name: string;
  readonly passes: readonly {
    readonly fields: readonly string[];
    readonly transforms: readonly string[];
    readonly strategy: string;
    readonly maxTokenFrequency?: number;
    readonly topK?: number;
    readonly digitTokens?: boolean;
    readonly tokenization?: string;
    readonly scoring?: string;
    readonly k1?: number;
    readonly b?: number;
  }[];
  readonly candidates: number;
  readonly positivePairs: number;
  readonly positiveHits: number;
  readonly recall: number;
  readonly reductionRatio: number;
  readonly blockingMs: number;
}

/** End-to-end scoring of the labelled test universe with the shipped config. */
export interface BlockingEndToEnd {
  readonly labelledUniverse: number;
  readonly labelledInCandidates: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly threshold: number;
  readonly totalMs: number;
}

/** End-to-end scoring of one ranked-retrieval variant on the labelled universe. */
export interface BlockingRetrievalEndToEnd {
  readonly name: string;
  readonly labelledInCandidates: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly threshold: number;
  readonly totalMs: number;
}

/** A published candidate-set measurement carried for reference. */
export interface PublishedBlocker {
  readonly system: string;
  readonly k: number;
  readonly recall: number;
  readonly candidates: number;
}

export interface BlockingBoardReport {
  readonly generatedAt: string;
  readonly dataset: {
    readonly name: string;
    readonly leftRecords: number;
    readonly rightRecords: number;
    readonly cartesianProduct: number;
    readonly testPairs: number;
    readonly positivePairs: number;
  };
  readonly shippedEndToEnd: BlockingEndToEnd;
  readonly retrievalEndToEnd: readonly BlockingRetrievalEndToEnd[];
  readonly variants: readonly BlockingVariantRow[];
  readonly published: readonly PublishedBlocker[];
}

/** Published WDC Block small candidate-set numbers (SC-Block paper, Table 4). */
export const PUBLISHED_BLOCKERS: readonly PublishedBlocker[] = [
  { system: 'BM25', k: 50, recall: 0.9686, candidates: 250_000 },
  { system: 'BM25-3', k: 50, recall: 0.9417, candidates: 250_000 },
  { system: 'SC-Block (large dev)', k: 14, recall: 0.935, candidates: 70_000 },
  { system: 'SC-Block (medium dev)', k: 50, recall: 0.926, candidates: 250_000 },
  { system: 'SC-Block (small dev)', k: 50, recall: 0.7175, candidates: 250_000 },
];

interface TableRow {
  readonly ltable_id: string;
  readonly rtable_id: string;
  readonly label: string;
}

/**
 * Build the blocking variants from the shipped product passes.
 *
 * The first entry is the shipped configuration and is the only one scored
 * end-to-end; the rest answer what the digit-run pass, a description pass and
 * the frequency ceiling each buy on the candidate set.
 */
export function blockingVariants(): readonly { name: string; passes: readonly any[] }[] {
  const shipped: any = (getDatasetPipelineConfig('WDC-Products') as any).blocking.passes;
  const capped = shipped.map((pass: any) => ({ ...pass, maxTokenFrequency: 500 }));
  return [
    { name: 'shipped (title, title digit runs)', passes: shipped },
    { name: 'title word pass only', passes: shipped.slice(0, 1) },
    {
      name: '+ description word pass',
      passes: [
        ...shipped,
        { fields: ['description'], transforms: ['lowercase'], strategy: 'token' },
      ],
    },
    { name: 'frequency ceiling 500', passes: capped },
    {
      name: 'cosine top-k k=50 (title words, no digit runs)',
      passes: [
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 50,
          digitTokens: false,
        },
      ],
    },
    {
      name: 'cosine top-k k=50 (title words + digit runs)',
      passes: [
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 50,
          digitTokens: true,
        },
      ],
    },
    {
      name: 'cosine top-k k=80 (title words + digit runs)',
      passes: [
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 80,
          digitTokens: true,
        },
      ],
    },
    {
      name: 'bm25 top-k k=50 (title words + digit runs)',
      passes: [
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 50,
          digitTokens: true,
          scoring: 'bm25',
        },
      ],
    },
    {
      name: 'bm253 top-k k=50 (trigram keys, bm25)',
      passes: [
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 50,
          scoring: 'bm25',
          tokenization: 'trigram',
        },
      ],
    },
    {
      name: 'bm253 top-k k=100 (trigram keys, bm25)',
      passes: [
        {
          fields: ['title'],
          transforms: ['lowercase'],
          strategy: 'topk',
          topK: 100,
          scoring: 'bm25',
          tokenization: 'trigram',
        },
      ],
    },
  ];
}

/** Candidate-set metrics for one blocking result. */
export function candidateMetrics(
  candidates: ReadonlySet<string>,
  positiveKeys: readonly string[],
): { hits: number; recall: number } {
  let hits = 0;
  for (const key of positiveKeys) if (candidates.has(key)) hits += 1;
  return { hits, recall: positiveKeys.length === 0 ? 0 : hits / positiveKeys.length };
}

/** Render the board as markdown. */
export function renderBlockingMarkdown(report: BlockingBoardReport): string {
  const lines: string[] = [];
  lines.push('# Blocking board — WDC Block small');
  lines.push('');
  lines.push(
    `Generated: ${report.generatedAt}. Tables A/B: ${report.dataset.leftRecords.toLocaleString('en-US')} × ${report.dataset.rightRecords.toLocaleString('en-US')} = ${report.dataset.cartesianProduct.toLocaleString('en-US')} pairs; test set ${report.dataset.testPairs.toLocaleString('en-US')} pairs, ${report.dataset.positivePairs} positives.`,
  );
  lines.push('');
  lines.push('## Candidate-set variants (shipped WDC Products pair-wise passes)');
  lines.push('');
  lines.push('| Variant | Candidates | Reduction | Recall | Hits | Blocking ms |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const v of report.variants) {
    lines.push(
      `| ${v.name} | ${v.candidates.toLocaleString('en-US')} | ${(v.reductionRatio * 100).toFixed(2)}% | ${v.recall.toFixed(4)} | ${v.positiveHits}/${v.positivePairs} | ${Math.round(v.blockingMs).toLocaleString('en-US')} |`,
    );
  }
  lines.push('');
  lines.push('## End-to-end on the labelled test universe (shipped configuration)');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('| --- | ---: |');
  lines.push(
    `| Labelled universe | ${report.shippedEndToEnd.labelledUniverse.toLocaleString('en-US')} |`,
  );
  lines.push(
    `| Labelled pairs in candidates | ${report.shippedEndToEnd.labelledInCandidates.toLocaleString('en-US')} |`,
  );
  lines.push(`| Precision | ${report.shippedEndToEnd.precision.toFixed(4)} |`);
  lines.push(`| Recall | ${report.shippedEndToEnd.recall.toFixed(4)} |`);
  lines.push(`| F1 | ${report.shippedEndToEnd.f1.toFixed(4)} |`);
  lines.push(`| Cut (bits) | ${report.shippedEndToEnd.threshold.toFixed(4)} |`);
  lines.push(
    `| Total ms | ${Math.round(report.shippedEndToEnd.totalMs).toLocaleString('en-US')} |`,
  );
  lines.push('');
  lines.push('## Ranked-retrieval variants end-to-end on the same universe');
  lines.push('');
  lines.push('| Variant | In universe | Precision | Recall | F1 | Cut (bits) | Total ms |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of report.retrievalEndToEnd) {
    lines.push(
      `| ${r.name} | ${r.labelledInCandidates.toLocaleString('en-US')} | ${r.precision.toFixed(4)} | ${r.recall.toFixed(4)} | ${r.f1.toFixed(4)} | ${r.threshold.toFixed(4)} | ${Math.round(r.totalMs).toLocaleString('en-US')} |`,
    );
  }
  lines.push('');
  lines.push('## Published baseline (WDC Block small, Table 4 of the SC-Block paper)');
  lines.push('');
  lines.push('| Blocker | k | Recall | Candidate set |');
  lines.push('| --- | ---: | ---: | ---: |');
  for (const p of report.published) {
    lines.push(
      `| ${p.system} | ${p.k} | ${(p.recall * 100).toFixed(2)}% | ${p.candidates.toLocaleString('en-US')} |`,
    );
  }
  lines.push('');
  lines.push(
    "Published rows are nearest-neighbour blockers with k tuned for 99.5% recall on the validation split; the shipped rows are token blocking with a document-frequency ceiling, and the `cosine top-k` rows are entity-resolver's own ranked-retrieval pass (`strategy: topk`, idf-weighted cosine over title words plus embedded digit runs, no fitted k). Protocol differs, so the comparison is the operating point (recall at a candidate-set size), not a like-for-like leaderboard row.",
  );
  lines.push('');
  return lines.join('\n');
}

/** Run the board and write `blocking-report.{json,md}`. */
export async function runAndWriteBlockingSuite(): Promise<BlockingBoardReport> {
  const coreUrl = new URL('../../packages/entity-resolver/dist/index.js', import.meta.url);
  const nodeBackendUrl = new URL(
    '../../packages/entity-resolver/dist/node/duckdb-backend.js',
    import.meta.url,
  );
  const core = (await import(coreUrl.href)) as any;
  const nodeMod = (await import(nodeBackendUrl.href)) as any;
  const { runSqlLinkage } = core;
  const { NodeDuckDBBackend } = nodeMod;

  const left = loadCsvViaPython(resolve(DATASET_DIR, 'tableA.csv'), 'utf-8');
  const right = loadCsvViaPython(resolve(DATASET_DIR, 'tableB.csv'), 'utf-8');
  const test = loadCsvViaPython(resolve(DATASET_DIR, 'test.csv'), 'utf-8') as unknown as TableRow[];
  const positiveKeys = test
    .filter((r) => Number(r.label) === 1)
    .map((r) => `${String(r.ltable_id)}|${String(r.rtable_id)}`);
  const universe = new Set(test.map((r) => `${String(r.ltable_id)}|${String(r.rtable_id)}`));
  const config = getDatasetPipelineConfig('WDC-Products') as any;

  const variants: BlockingVariantRow[] = [];
  const retrievalEndToEnd: BlockingRetrievalEndToEnd[] = [];
  let shippedResult: any;
  let shippedTotalMs = 0;
  const zero: ClassificationMetrics = {
    precision: 0,
    recall: 0,
    f1: 0,
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: 0,
    predictedPairs: 0,
    truePairs: positiveKeys.length,
  };
  const truth = new Set(positiveKeys);
  for (const variant of blockingVariants()) {
    const backend = new NodeDuckDBBackend(':memory:');
    const t0 = performance.now();
    const scoredEndToEnd =
      variant.name.startsWith('shipped') || variant.name.startsWith('cosine top-k');
    // Variants that only answer the candidate-set question run without
    // comparisons; the shipped row and the ranked-retrieval rows are scored
    // end-to-end on the labelled universe.
    const result = await runSqlLinkage(
      left,
      right,
      scoredEndToEnd
        ? { ...config, blocking: { ...config.blocking, passes: variant.passes } }
        : { ...config, comparisons: [], blocking: { ...config.blocking, passes: variant.passes } },
      backend,
    );
    const totalMs = performance.now() - t0;
    await backend.close();
    if (variant.name.startsWith('shipped')) {
      shippedResult = result;
      shippedTotalMs = totalMs;
    }
    if (variant.name.startsWith('cosine top-k')) {
      const inUniverse = result.pairs.filter((p: any) => universe.has(`${p.leftId}|${p.rightId}`));
      const point = bestKeyedPoint(
        inUniverse.map((p: any) => ({
          key: `${p.leftId}|${p.rightId}`,
          score: p.weight ?? p.score,
        })),
        truth,
        zero,
        config.matchThreshold ?? 0.5,
        true,
      );
      retrievalEndToEnd.push({
        name: variant.name,
        labelledInCandidates: inUniverse.length,
        precision: point.metrics.precision,
        recall: point.metrics.recall,
        f1: point.metrics.f1,
        threshold: point.threshold,
        totalMs,
      });
    }
    const candidates = new Set<string>(result.pairs.map((p: any) => `${p.leftId}|${p.rightId}`));
    const { hits, recall } = candidateMetrics(candidates, positiveKeys);
    variants.push({
      name: variant.name,
      passes: variant.passes.map((p: any) => ({
        fields: p.fields,
        transforms: p.transforms,
        strategy: p.strategy ?? 'composite',
        ...(p.maxTokenFrequency === undefined ? {} : { maxTokenFrequency: p.maxTokenFrequency }),
        ...(p.topK === undefined ? {} : { topK: p.topK }),
        ...(p.digitTokens === undefined ? {} : { digitTokens: p.digitTokens }),
        ...(p.tokenization === undefined ? {} : { tokenization: p.tokenization }),
        ...(p.scoring === undefined ? {} : { scoring: p.scoring }),
        ...(p.k1 === undefined ? {} : { k1: p.k1 }),
        ...(p.b === undefined ? {} : { b: p.b }),
      })),
      candidates: candidates.size,
      positivePairs: positiveKeys.length,
      positiveHits: hits,
      recall,
      reductionRatio: 1 - candidates.size / (left.length * right.length),
      blockingMs: result.timing.blockingMs,
    });
  }

  const inUniverse = shippedResult.pairs.filter((p: any) =>
    universe.has(`${p.leftId}|${p.rightId}`),
  );
  const point = bestKeyedPoint(
    inUniverse.map((p: any) => ({ key: `${p.leftId}|${p.rightId}`, score: p.weight ?? p.score })),
    truth,
    zero,
    config.matchThreshold ?? 0.5,
    true,
  );

  const report: BlockingBoardReport = {
    generatedAt: new Date().toISOString(),
    dataset: {
      name: 'WDC-Block-small',
      leftRecords: left.length,
      rightRecords: right.length,
      cartesianProduct: left.length * right.length,
      testPairs: test.length,
      positivePairs: positiveKeys.length,
    },
    shippedEndToEnd: {
      labelledUniverse: universe.size,
      labelledInCandidates: inUniverse.length,
      precision: point.metrics.precision,
      recall: point.metrics.recall,
      f1: point.metrics.f1,
      threshold: point.threshold,
      totalMs: shippedTotalMs,
    },
    retrievalEndToEnd,
    variants,
    published: PUBLISHED_BLOCKERS,
  };

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    resolve(OUTPUT_DIR, 'blocking-report.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  writeFileSync(resolve(OUTPUT_DIR, 'blocking-report.md'), renderBlockingMarkdown(report));
  return report;
}
