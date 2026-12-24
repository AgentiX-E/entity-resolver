/**
 * Bounded LLM escalation on the multi-class WDC Products grid.
 *
 * The label-free engine scores a 16k–22k candidate pool and clusters it at
 * its best B-cubed cut. Its errors live at the margin of that cut: pairs the
 * lexical model placed just above it. This study asks the shipped boundary
 * gate — through `runPipeline` + `boundaryGate`, the same call a product user
 * makes — to re-read the K weakest pairs at or above the cut, under an
 * explicit token budget, and reports what that bought per 1,000 pairs against
 * the 2026 published escalation prices.
 *
 * Three numbers per cell, all at the same fixed cut:
 *   - baseline: the label-free clustering;
 *   - gated: the same clustering after rejected boundary pairs are removed;
 *   - control: the same number of pairs dropped by score instead of verdicts.
 * If control does as well as gated, the gate is a threshold move and the
 * model did not earn its tokens.
 *
 * Usage (dry run needs no key):
 *   node --import tsx benchmarks/escalation.ts --datasets=WDC-Products-Multi-20cc-Unseen --dry-run
 *   DEEPSEEK_API_KEY=... node --import tsx benchmarks/escalation.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { STANDARD_DATASETS } from '../configs/standard.js';
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { loadClusterLabels } from '../lib/metrics.js';
import { bestClusterPoint } from '../lib/cluster-metrics.js';
import type { ClusterPoint } from '../lib/cluster-metrics.js';
import { ESCALATION_LADDER_2026, bCubedAtCut, dropLowestAtCut } from '../lib/escalation.js';
import { getDatasetPipelineConfig } from './accuracy.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, '..', 'output');

/** Reporting rate for the CNY column; override with RMB_PER_USD. */
const RMB_PER_USD = Number(process.env['RMB_PER_USD'] ?? 7.2);

/** Default cells: the two hardest corners and the 80cc reference, all unseen-heavy. */
export const ESCALATION_DATASETS = [
  'WDC-Products-Multi-20cc-Unseen',
  'WDC-Products-Multi-50cc-HalfSeen',
  'WDC-Products-Multi',
];

export type EscalationProvider = 'deepseek' | 'openai' | 'anthropic' | 'ollama' | 'custom';

export interface EscalationOptions {
  readonly datasets?: readonly string[];
  /** Boundary pairs sent per cell, or a list of caps to sweep in one run. */
  readonly pairsPerRun?: number | readonly number[];
  /** Provider the shipped boundary gate talks to (default `deepseek`). */
  readonly provider?: EscalationProvider;
  /** Token ceiling per request. */
  readonly maxTokensPerPair?: number;
  /** Hard ceiling on prompt + completion tokens per cell. */
  readonly tokenBudget?: number;
  /** Model name; the gate defaults to its provider's chat model. */
  readonly model?: string;
  /** Merge rule applied to the accepted pairs (default `connected`). */
  readonly mergePolicy?: 'connected' | 'unique';
  /** Select and report without calling the provider; no key needed. */
  readonly dryRun?: boolean;
  /** Provider API key; required unless `dryRun`. */
  readonly apiKey?: string;
}

interface ClusterMetricsRow {
  readonly f1: number;
  readonly precision: number;
  readonly recall: number;
  readonly threshold: number;
}

export interface EscalationRow {
  readonly dataset: string;
  readonly mergePolicy: 'connected' | 'unique';
  readonly pairs: number;
  readonly cut: number;
  readonly selected: number;
  readonly pairsPerRun: number;
  readonly baselineBest: ClusterMetricsRow;
  readonly baselineAtCut: {
    readonly precision: number;
    readonly recall: number;
    readonly f1: number;
  };
  readonly gatedBest: ClusterMetricsRow;
  readonly gatedAtCut: { readonly precision: number; readonly recall: number; readonly f1: number };
  readonly controlBest: ClusterMetricsRow;
  readonly controlAtCut: {
    readonly precision: number;
    readonly recall: number;
    readonly f1: number;
  };
  /** `gatedBest.f1 - baselineBest.f1` at the best cut of each arm. */
  readonly deltaBestF1: number;
  /** `gatedAtCut.f1 - baselineAtCut.f1` at the fixed label-free cut. */
  readonly deltaAtCutF1: number;
  /** `controlBest.f1 - baselineBest.f1`: the same-size drop-by-score control. */
  readonly controlDeltaBestF1: number;
  readonly verdicts: {
    readonly accepted: number;
    readonly rejected: number;
    readonly neutral: number;
    readonly unparseable: number;
    readonly circuitOpen: number;
    readonly requestFailed: number;
    readonly declined: number;
  };
  readonly stoppedForBudget: boolean;
  readonly tokens: {
    readonly prompt: number;
    readonly completion: number;
    readonly total: number;
    readonly perPair: number;
  };
  readonly cost: {
    readonly usd: number;
    readonly cny: number;
    readonly usdPer1000Pairs: number;
  };
  readonly elapsedMs: number;
}

function loadMulticlassDataset(name: string) {
  const ds = STANDARD_DATASETS.find((d) => d.name === name);
  if (ds === undefined) throw new Error(`unknown dataset: ${name}`);
  if (ds.mode !== 'dedupe' || ds.clusterLabelsPath === undefined) {
    throw new Error(`escalation study needs a multi-class dataset, got: ${name}`);
  }
  const records = loadCsvViaPython(ds.leftPath, ds.encoding) as Array<Record<string, string>>;
  const { leftIds } = ensureIds(records, []);
  const labels = loadClusterLabels(ds.clusterLabelsPath);
  return { ds, records, ids: leftIds, labels };
}

function toRow(point: ClusterPoint): ClusterMetricsRow {
  return {
    f1: point.f1,
    precision: point.precision,
    recall: point.recall,
    threshold: point.threshold,
  };
}

/**
 * Run the study over the given cells, through the product's own pipeline.
 *
 * Returns rows; in `dryRun` mode the rows only say how many pairs the gate
 * would have read and no report is written.
 */
export async function runEscalationStudy(
  options: EscalationOptions = {},
): Promise<{ rows: EscalationRow[]; dryRun: boolean }> {
  const datasets = options.datasets ?? ESCALATION_DATASETS;
  const rawCaps = options.pairsPerRun ?? 200;
  const pairCaps = (Array.isArray(rawCaps) ? [...rawCaps] : [rawCaps]).map(Number);
  if (pairCaps.length === 0 || pairCaps.some((cap) => !Number.isInteger(cap) || cap <= 0)) {
    throw new Error('pairsPerRun must be a positive integer or a non-empty list of them');
  }
  const maxTokensPerPair = options.maxTokensPerPair ?? 200;
  const tokenBudget = options.tokenBudget ?? 150_000;
  const model = options.model ?? 'deepseek-chat';
  const provider = options.provider ?? 'deepseek';
  const mergePolicy = options.mergePolicy ?? 'connected';
  if (mergePolicy !== 'connected' && mergePolicy !== 'unique') {
    throw new Error(`mergePolicy must be "connected" or "unique", got ${String(mergePolicy)}`);
  }
  const dryRun = options.dryRun === true;

  if (!dryRun && (options.apiKey === undefined || options.apiKey === '')) {
    throw new Error('DEEPSEEK_API_KEY is required unless --dry-run is given');
  }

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
      boundaryGate?: {
        evaluated: number;
        accepted: number;
        rejected: number;
        neutral: number;
        unparseable: number;
        circuitOpen: number;
        requestFailed: number;
        declined: number;
        promptTokens: number;
        completionTokens: number;
        costUSD: number;
        stoppedForBudget: boolean;
      };
    }>;
    selectBoundaryPairs: (
      pairs: readonly { leftId: number; rightId: number; score: number; probability?: number }[],
      threshold: number,
      pairsPerRun: number,
    ) => unknown[];
    weightToProbability: (weight: number) => number;
  };
  const nodeMod = (await import(
    resolve(here, '../../packages/entity-resolver/dist/node/duckdb-backend.js')
  )) as { NodeDuckDBBackend: new (path: string) => { close(): Promise<void> } };
  const { runPipeline, selectBoundaryPairs, weightToProbability } = core;
  const { NodeDuckDBBackend } = nodeMod;

  const rows: EscalationRow[] = [];

  for (const name of datasets) {
    const { records, ids, labels } = loadMulticlassDataset(name);
    const base = getDatasetPipelineConfig(name);
    const pool = records.map((record) => ({ ...record }));

    const runBase = async () => {
      const backend = new NodeDuckDBBackend(':memory:');
      try {
        return await runPipeline(
          pool,
          mergePolicy === 'connected' ? base : { ...base, mergePolicy },
          { sqlBackend: backend },
        );
      } finally {
        await backend.close();
      }
    };

    const baseline = await runBase();
    const baselinePoint = bestClusterPoint(baseline.scoredPairs, pool.length, labels, ids, {
      mergePolicy,
    });
    if (baselinePoint === null) throw new Error(`no cluster point for ${name}`);
    // The cluster sweep ranks on the log-odds bits (`weight`); the gate's
    // threshold and the product's matching cut live on the probability scale.
    // Converting once here keeps both sides of the comparison at the same cut.
    const cut = baselinePoint.threshold;
    const cutProbability = weightToProbability(cut);
    const baselineAtCut = bCubedAtCut(
      baseline.scoredPairs,
      pool.length,
      labels,
      ids,
      cut,
      mergePolicy,
    );

    if (dryRun) {
      for (const cap of pairCaps) {
        const selected = selectBoundaryPairs(baseline.scoredPairs, cutProbability, cap).length;
        console.log(
          `[dry-run] ${name}: pairs=${baseline.scoredPairs.length} cut=${cut.toFixed(4)} ` +
            `pCut=${cutProbability.toFixed(4)} baselineB3=${baselinePoint.f1.toFixed(4)} ` +
            `cap=${cap} wouldSend=${selected}/${cap} budget=${tokenBudget} ` +
            `maxTokensPerPair=${maxTokensPerPair} provider=${provider} mergePolicy=${mergePolicy}`,
        );
      }
      continue;
    }

    for (const pairsPerRun of pairCaps) {
      const gateConfig = {
        apiKey: options.apiKey,
        provider,
        model,
        pairsPerRun,
        maxTokensPerPair,
        tokenBudget,
        mode: 'gate',
        circuitBreakerThreshold: 3,
      };
      const started = performance.now();
      const backend = new NodeDuckDBBackend(':memory:');
      let escalated;
      try {
        escalated = await runPipeline(
          pool.map((record) => ({ ...record })),
          {
            ...base,
            ...(mergePolicy === 'connected' ? {} : { mergePolicy }),
            matchThreshold: cutProbability,
            boundaryGate: gateConfig,
          },
          { sqlBackend: backend },
        );
      } finally {
        await backend.close();
      }
      const elapsedMs = performance.now() - started;
      const gate = escalated.boundaryGate;
      if (gate === undefined) throw new Error(`the gate did not run for ${name}`);

      const gatedPoint = bestClusterPoint(escalated.scoredPairs, pool.length, labels, ids, {
        mergePolicy,
      });
      if (gatedPoint === null) throw new Error(`no gated cluster point for ${name}`);
      const gatedAtCut = bCubedAtCut(
        escalated.scoredPairs,
        pool.length,
        labels,
        ids,
        cut,
        mergePolicy,
      );

      const controlPairs = dropLowestAtCut(baseline.scoredPairs, cut, gate.rejected);
      const controlPoint = bestClusterPoint(controlPairs, pool.length, labels, ids, {
        mergePolicy,
      });
      if (controlPoint === null) throw new Error(`no control cluster point for ${name}`);
      const controlAtCut = bCubedAtCut(controlPairs, pool.length, labels, ids, cut, mergePolicy);

      const totalTokens = gate.promptTokens + gate.completionTokens;
      const costUSD = gate.costUSD;
      const row: EscalationRow = {
        dataset: name,
        mergePolicy,
        pairs: baseline.scoredPairs.length,
        cut,
        selected: gate.evaluated,
        pairsPerRun,
        baselineBest: toRow(baselinePoint),
        baselineAtCut,
        gatedBest: toRow(gatedPoint),
        gatedAtCut,
        controlBest: toRow(controlPoint),
        controlAtCut,
        deltaBestF1: gatedPoint.f1 - baselinePoint.f1,
        deltaAtCutF1: gatedAtCut.f1 - baselineAtCut.f1,
        controlDeltaBestF1: controlPoint.f1 - baselinePoint.f1,
        verdicts: {
          accepted: gate.accepted,
          rejected: gate.rejected,
          neutral: gate.neutral,
          unparseable: gate.unparseable,
          circuitOpen: gate.circuitOpen,
          requestFailed: gate.requestFailed,
          declined: gate.declined,
        },
        stoppedForBudget: gate.stoppedForBudget,
        tokens: {
          prompt: gate.promptTokens,
          completion: gate.completionTokens,
          total: totalTokens,
          perPair: gate.evaluated === 0 ? 0 : totalTokens / gate.evaluated,
        },
        cost: {
          usd: costUSD,
          cny: costUSD * RMB_PER_USD,
          usdPer1000Pairs: gate.evaluated === 0 ? 0 : (costUSD / gate.evaluated) * 1000,
        },
        elapsedMs: Math.round(elapsedMs),
      };
      rows.push(row);

      console.log(
        `\n=== ${name} — cap ${pairsPerRun}, ${row.pairs} pairs, cut ${cut.toFixed(4)}, sent ${row.selected} ===\n` +
          `baseline B³ ${baselinePoint.f1.toFixed(4)} (at cut ${baselineAtCut.f1.toFixed(4)})\n` +
          `gated    B³ ${gatedPoint.f1.toFixed(4)} (at cut ${gatedAtCut.f1.toFixed(4)})  ` +
          `Δbest ${row.deltaBestF1 >= 0 ? '+' : ''}${row.deltaBestF1.toFixed(4)}  ` +
          `ΔatCut ${row.deltaAtCutF1 >= 0 ? '+' : ''}${row.deltaAtCutF1.toFixed(4)}\n` +
          `control  B³ ${controlPoint.f1.toFixed(4)}  Δbest ${row.controlDeltaBestF1 >= 0 ? '+' : ''}${row.controlDeltaBestF1.toFixed(4)}\n` +
          `verdicts ${gate.accepted} accepted / ${gate.rejected} rejected / ${gate.neutral} neutral  ` +
          `tokens ${totalTokens} (${row.tokens.perPair.toFixed(0)}/pair)  ` +
          `$${costUSD.toFixed(4)} (¥${row.cost.cny.toFixed(2)})  ` +
          `$${row.cost.usdPer1000Pairs.toFixed(2)}/1k pairs`,
      );
    }
  }

  return { rows, dryRun };
}

/** Markdown table for the report artifact. */
export function renderEscalationMarkdown(rows: readonly EscalationRow[]): string {
  const lines: string[] = [
    '| Dataset | Merge | Cap | Pairs | Sent | Baseline B³ | Gated B³ | Δ best | Δ at cut | Control B³ | Rejected / neutral | Tokens | USD/1k pairs |',
    '| ------- | ----- | --: | ----: | ---: | ----------: | -------: | -----: | -------: | ---------: | -----------------: | -----: | -----------: |',
  ];
  for (const row of rows) {
    const signed = (value: number): string => `${value >= 0 ? '+' : ''}${value.toFixed(4)}`;
    lines.push(
      `| ${row.dataset} | ${row.mergePolicy} | ${row.pairsPerRun} | ${row.pairs} | ${row.selected} | ` +
        `${row.baselineBest.f1.toFixed(4)} | ` +
        `${row.gatedBest.f1.toFixed(4)} | ${signed(row.deltaBestF1)} | ${signed(row.deltaAtCutF1)} | ` +
        `${row.controlBest.f1.toFixed(4)} | ${row.verdicts.rejected} / ${row.verdicts.neutral} | ` +
        `${row.tokens.total} | ${row.cost.usdPer1000Pairs.toFixed(2)} |`,
    );
  }
  const ladder = ESCALATION_LADDER_2026.map(
    (entry) => `${entry.name} $${entry.usdPer1000Pairs.toFixed(2)} (F1 ${entry.f1.toFixed(3)})`,
  ).join('; ');
  lines.push('');
  const caps = [...new Set(rows.map((row) => row.pairsPerRun))];
  lines.push(
    `Gate reads at most ${caps.length > 0 ? caps.join(' / ') : 0} boundary pairs per cell under a token budget; ` +
      `2026 published escalation prices per 1,000 pairs: ${ladder}.`,
  );
  return lines.join('\n');
}

/** Write both artifacts under `benchmarks/output/`. */
export function writeEscalationReport(rows: readonly EscalationRow[]): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    resolve(OUTPUT_DIR, 'escalation-report.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        ladder: ESCALATION_LADDER_2026,
        rows,
      },
      null,
      2,
    ),
  );
  writeFileSync(resolve(OUTPUT_DIR, 'escalation-report.md'), `${renderEscalationMarkdown(rows)}\n`);
}
