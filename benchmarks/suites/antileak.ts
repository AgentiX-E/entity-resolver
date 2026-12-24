/**
 * Anti-leakage synthetic board — product pipeline on freshly minted offers.
 *
 * Each tier (`clean`, `light`, `heavy`, `twin`) is an independently generated
 * board: 500 product entities, 500 matching offers, 500 hard-negative
 * distractors and a labelled universe of 2,500 pairs (500 positives). Nothing
 * in the board can exist in a pretraining corpus because every model code
 * carries a nonce minted from the seed, and `auditAntiLeak` re-checks that
 * binding from the generated data before any score is reported.
 *
 * Two metrics are reported per tier. Pair F1 is the labelled-universe sweep
 * every other board uses. B-cubed is the cluster-level metric over the same
 * ranking: canonical and matching offers of one entity are one reference
 * cluster, each distractor is a singleton, and the sweep unions the scored
 * pairs into connected components. The `twin` tier exists for that metric: its
 * entities are identical except for the last character of the model code, so a
 * clusterer that smooths over a one-character code difference merges twins
 * even when the pair cut looks fine.
 *
 * The matcher under test is the shipped product configuration (the same one
 * the WDC Products grid uses), measured with the same best-operating-point
 * protocol as every other row.
 *
 * Usage:
 *   node --import tsx benchmarks/antileak.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { bestOperatingPoint } from '../lib/metrics.js';
import { bestClusterPoint } from '../lib/cluster-metrics.js';
import {
  ANTI_LEAK_GENERATOR_VERSION,
  ANTI_LEAK_TIERS,
  antiLeakClusterLabel,
  auditAntiLeak,
  generateAntiLeakDataset,
} from '../lib/antileak.js';
import type { AntiLeakTier } from '../lib/antileak.js';
import { getDatasetPipelineConfig } from './accuracy.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, '..', 'output');

/** Seed of the board; changing it mints a new, disjoint universe. */
export const ANTI_LEAK_SEED = 20261224;

/** Entities per tier (and therefore positives and distractors). */
export const ANTI_LEAK_ENTITIES = 500;

/** Negative pairs per tier, four per entity as on the WDC grid. */
export const ANTI_LEAK_NEGATIVES = 2000;

/** One tier's measured row. */
export interface AntiLeakRow {
  readonly dataset: string;
  readonly tier: AntiLeakTier;
  readonly entities: number;
  readonly positives: number;
  readonly negatives: number;
  readonly universe: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  /** Best B-cubed clustering point over the same ranking. */
  readonly b3F1: number;
  readonly b3Precision: number;
  readonly b3Recall: number;
  readonly b3Threshold: number;
  readonly scoredPairs: number;
  readonly elapsedMs: number;
  readonly auditOk: boolean;
  readonly auditIssues: readonly string[];
  readonly digest: string;
  readonly nonce: string;
}

export async function runAntiLeakSuite(
  options: {
    readonly seed?: number;
    readonly entities?: number;
    readonly negatives?: number;
  } = {},
): Promise<AntiLeakRow[]> {
  const seed = options.seed ?? ANTI_LEAK_SEED;
  const entities = options.entities ?? ANTI_LEAK_ENTITIES;
  const negatives = options.negatives ?? ANTI_LEAK_NEGATIVES;

  const here = new URL('.', import.meta.url).pathname;
  const core = (await import(resolve(here, '../../packages/entity-resolver/dist/index.js'))) as {
    runSqlLinkage: (
      left: readonly Record<string, unknown>[],
      right: readonly Record<string, unknown>[],
      config: unknown,
      backend: unknown,
    ) => Promise<{
      pairs: {
        leftId: number;
        rightId: number;
        score: number;
        probability: number;
        weight: number;
      }[];
    }>;
  };
  const nodeMod = (await import(
    resolve(here, '../../packages/entity-resolver/dist/node/duckdb-backend.js')
  )) as { NodeDuckDBBackend: new (path: string) => { close(): Promise<void> } };
  const { runSqlLinkage } = core;
  const { NodeDuckDBBackend } = nodeMod;
  const config = getDatasetPipelineConfig('WDC-Products');

  const rows: AntiLeakRow[] = [];
  for (const tier of ANTI_LEAK_TIERS) {
    const dataset = generateAntiLeakDataset({ seed, entities, tier, negatives });
    const audit = auditAntiLeak(dataset);
    if (!audit.ok) {
      throw new Error(`anti-leak audit failed for tier ${tier}: ${audit.issues.join('; ')}`);
    }
    const leftIds = dataset.left.map((record) => String(record.id ?? ''));
    const rightIds = dataset.right.map((record) => String(record.id ?? ''));

    const backend = new NodeDuckDBBackend(':memory:');
    const t0 = performance.now();
    const result = await runSqlLinkage(dataset.left, dataset.right, config, backend);
    const elapsedMs = performance.now() - t0;
    await backend.close();

    // Filter to the labelled universe the way every pair-wise row does: pairs
    // outside it are neither predictions nor non-predictions.
    const filtered = result.pairs.filter((pair) =>
      dataset.universe.has(
        `${leftIds[pair.leftId] ?? String(pair.leftId)}|${rightIds[pair.rightId] ?? String(pair.rightId)}`,
      ),
    );
    const point = bestOperatingPoint(
      filtered,
      new Set(dataset.positives),
      leftIds,
      rightIds,
      config.matchThreshold ?? 0.5,
    );

    // Cluster-level score: one pool holds both sides, canonical and matching
    // offers of an entity share a reference label and every distractor is its
    // own singleton. Using every scored pair (not just the labelled universe)
    // mirrors how the multi-class board unions its ranking.
    const combinedIds = [...leftIds, ...rightIds];
    const labels = new Map(combinedIds.map((id) => [id, antiLeakClusterLabel(id)]));
    const combinedPairs = result.pairs.map((pair) => ({
      leftId: pair.leftId,
      rightId: leftIds.length + pair.rightId,
      score: pair.score,
      probability: pair.probability,
      weight: pair.weight,
    }));
    const clusterPoint = bestClusterPoint(combinedPairs, combinedIds.length, labels, combinedIds);
    if (clusterPoint === null) {
      throw new Error(`anti-leak cluster sweep returned no point for tier ${tier}`);
    }

    const row: AntiLeakRow = {
      dataset: `AntiLeak-${tier}`,
      tier,
      entities,
      positives: dataset.positives.size,
      negatives: dataset.universe.size - dataset.positives.size,
      universe: dataset.universe.size,
      precision: point.metrics.precision,
      recall: point.metrics.recall,
      f1: point.metrics.f1,
      b3F1: clusterPoint.f1,
      b3Precision: clusterPoint.precision,
      b3Recall: clusterPoint.recall,
      b3Threshold: clusterPoint.threshold,
      scoredPairs: filtered.length,
      elapsedMs: Math.round(elapsedMs),
      auditOk: audit.ok,
      auditIssues: audit.issues,
      digest: dataset.manifest.digest,
      nonce: dataset.manifest.nonce,
    };
    rows.push(row);
    console.log(
      `${row.dataset}: P=${row.precision.toFixed(4)} R=${row.recall.toFixed(4)} ` +
        `F1=${row.f1.toFixed(4)} B³=${row.b3F1.toFixed(4)} scored=${row.scoredPairs} ` +
        `ms=${row.elapsedMs} nonce=${row.nonce}`,
    );
  }
  return rows;
}

/** Render the board as the markdown table that goes into BENCHMARKS.md. */
export function renderAntiLeakMarkdown(rows: readonly AntiLeakRow[]): string {
  const lines: string[] = [
    '| Dataset | Tier | Universe | Precision | Recall | F1 | B³ | Scored pairs | Elapsed ms |',
    '| ------- | ---- | --------: | --------: | -----: | -: | -: | -----------: | ---------: |',
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.dataset} | ${row.tier} | ${row.universe} | ${row.precision.toFixed(4)} | ` +
        `${row.recall.toFixed(4)} | ${row.f1.toFixed(4)} | ${row.b3F1.toFixed(4)} | ` +
        `${row.scoredPairs} | ${row.elapsedMs} |`,
    );
  }
  const meanF1 = rows.reduce((sum, row) => sum + row.f1, 0) / Math.max(1, rows.length);
  const meanB3 = rows.reduce((sum, row) => sum + row.b3F1, 0) / Math.max(1, rows.length);
  lines.push('');
  lines.push(
    `Mean F1 ${meanF1.toFixed(4)} and B³ ${meanB3.toFixed(4)} across ${rows.length} tiers; ` +
      `generator ${ANTI_LEAK_GENERATOR_VERSION}; every model code carries a seed-minted nonce ` +
      'and every tier passed the audit.',
  );
  return lines.join('\n');
}

/** Run the board and write both artifacts. Entry point lives in benchmarks/antileak.ts. */
export async function runAndWriteAntiLeakSuite(): Promise<AntiLeakRow[]> {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log('═══════════════════════════════════════════════════');
  console.log('  Entity Resolver — Anti-Leakage Synthetic Board');
  console.log('═══════════════════════════════════════════════════');

  const rows = await runAntiLeakSuite();
  const markdown = renderAntiLeakMarkdown(rows);
  writeFileSync(
    resolve(OUTPUT_DIR, 'antileak-report.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        generatorVersion: ANTI_LEAK_GENERATOR_VERSION,
        seed: ANTI_LEAK_SEED,
        entities: ANTI_LEAK_ENTITIES,
        negatives: ANTI_LEAK_NEGATIVES,
        rows,
      },
      null,
      2,
    ),
  );
  writeFileSync(resolve(OUTPUT_DIR, 'antileak-report.md'), `${markdown}\n`);
  console.log(`\n${markdown}`);
  return rows;
}
