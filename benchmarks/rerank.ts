/**
 * Does reading the pair beat counting its tokens?
 *
 * The lexical family is exhausted on the product datasets: soft token matching
 * loses on Abt-Buy and buys 1.7 points on Amazon-Google, a second blocking pass
 * buys 0.0001, and at its optimum the measure runs at precision 0.54 / 0.46. What
 * the ranking cannot separate is a product from its accessory — near-total token
 * overlap, different identity.
 *
 * This runs the shipped SQL pipeline, sends its top-N pairs to a model, and
 * reports three curves from the same pairs: the pipeline alone, the pipeline
 * gated by the model's verdict, and the model's scores substituted for the
 * pipeline's. It reports what each cost in tokens, because a reranker that wins
 * two F1 points for a million tokens is a different product.
 *
 * The model's answers are not deterministic; the deltas here carry run-to-run
 * spread, which is why the verdict counts are reported next to the F1.
 *
 * Run:
 *   node --import tsx benchmarks/rerank.ts --dataset Abt-Buy --top 400
 * Needs DEEPSEEK_API_KEY in the environment; without it the run refuses rather
 * than measuring a no-op.
 */
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { STANDARD_DATASETS } from './configs/standard.js';
import { loadCsvViaPython, ensureIds } from './lib/csv.js';
import { loadGroundTruth, bestKeyedPoint } from './lib/metrics.js';
import { applyRerank, summariseUsage, type LlmVerdict, type RankedPair } from './lib/rerank.js';
import { getDatasetPipelineConfig } from './suites/accuracy.js';
import { runSqlLinkage, scoreWithLLM } from '../packages/entity-resolver-core/dist/index.js';
import { NodeDuckDBBackend } from '../packages/entity-resolver-node/dist/duckdb-backend.js';
import type { ClassificationMetrics } from './lib/types.js';

/** Reporting rate for the CNY column; override with RMB_PER_USD. */
const RMB_PER_USD = Number(process.env['RMB_PER_USD'] ?? 7.2);

interface Args {
  readonly dataset: string;
  readonly top: number;
  readonly model?: string;
  readonly out?: string;
  readonly maxNeutralRatio: number;
  readonly maxTokens: number;
  /** Score band to send, `lo,hi`. Defaults to the top-N by score. */
  readonly band?: { readonly lo: number; readonly hi: number };
}

function parseArgs(argv: readonly string[]): Args {
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (!token.startsWith('--')) continue;
    const [name, inline] = token.slice(2).split('=');
    if (inline !== undefined) flags.set(name!, inline);
    else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith('--')) {
      flags.set(name!, argv[i + 1]!);
      i++;
    } else flags.set(name!, 'true');
  }

  const bandFlag = flags.get('band');
  const band =
    bandFlag === undefined
      ? undefined
      : (() => {
          const [lo, hi] = bandFlag.split(',').map(Number);
          if (
            lo === undefined ||
            hi === undefined ||
            !Number.isFinite(lo) ||
            !Number.isFinite(hi)
          ) {
            throw new Error(`--band expects "lo,hi", got "${bandFlag}"`);
          }
          return { lo, hi };
        })();

  return {
    dataset: flags.get('dataset') ?? 'Abt-Buy',
    top: Number(flags.get('top') ?? 400),
    model: flags.get('model'),
    out: flags.get('out'),
    maxNeutralRatio: Number(flags.get('max-neutral-ratio') ?? 0.1),
    maxTokens: Number(flags.get('max-tokens') ?? 200),
    ...(band === undefined ? {} : { band }),
  };
}

function normalizePair(left: string, right: string): string {
  return left <= right ? `${left}|${right}` : `${right}|${left}`;
}

function zeroMetrics(): ClassificationMetrics {
  return {
    precision: 0,
    recall: 0,
    f1: 0,
    truePositives: 0,
    falsePositives: 0,
    falseNegatives: 0,
    predictedPairs: 0,
    truePairs: 0,
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = process.env['DEEPSEEK_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'DEEPSEEK_API_KEY is required: a reranking run without a model measures nothing',
    );
  }

  const dataset = STANDARD_DATASETS.find((d) => d.name === args.dataset);
  if (dataset === undefined) {
    throw new Error(
      `Unknown dataset "${args.dataset}". Available: ${STANDARD_DATASETS.map((d) => d.name).join(', ')}`,
    );
  }
  if (dataset.mode !== 'linkage') {
    throw new Error(`"${dataset.name}" is a ${dataset.mode} dataset; reranking needs linkage keys`);
  }
  const { leftPath, rightPath } = dataset;
  if (leftPath === null || rightPath === null) {
    throw new Error(`"${dataset.name}" is declared as linkage but is missing a side`);
  }

  const leftRecords = loadCsvViaPython(leftPath, dataset.encoding) as Record<string, string>[];
  const rightRecords = loadCsvViaPython(
    rightPath,
    dataset.encoding,
    dataset.renameColumns ?? undefined,
  ) as Record<string, string>[];
  ensureIds(leftRecords, rightRecords);
  const leftIds = leftRecords.map((record) => String(record.id));
  const rightIds = rightRecords.map((record) => String(record.id));

  const truth = new Set<string>();
  for (const entry of loadGroundTruth(dataset.mappingPath)) {
    const [l, r] = entry.split('|');
    if (l !== undefined && r !== undefined) truth.add(normalizePair(l, r));
  }

  // ── The shipped product's own scores ──
  const backend = new NodeDuckDBBackend(':memory:');
  const started = performance.now();
  const baselineResult = await runSqlLinkage(
    leftRecords,
    rightRecords,
    getDatasetPipelineConfig(dataset.name),
    backend,
  );
  const pipelineMs = Math.round(performance.now() - started);
  await backend.close();

  const pairs = (baselineResult.pairs ?? []) as {
    leftId: number;
    rightId: number;
    score: number;
    probability?: number;
  }[];

  const ranked: RankedPair[] = pairs.map((pair) => ({
    key: normalizePair(leftIds[pair.leftId]!, rightIds[pair.rightId]!),
    score: pair.probability ?? pair.score,
  }));

  const baseline = bestKeyedPoint(ranked, truth, zeroMetrics(), 0.5);

  // ── The pairs worth asking about ──
  const rankedWithIndex = pairs
    .map((pair) => ({
      pair,
      key: normalizePair(leftIds[pair.leftId]!, rightIds[pair.rightId]!),
      score: pair.probability ?? pair.score,
    }))
    .sort((a, b) => b.score - a.score);
  // The pairs worth asking about are the ones the ranking cannot separate, and
  // they are not the highest-scoring ones: the top of the curve is where the
  // pipeline is already right. A band around the operating point is where the
  // false positives and the missed matches both live.
  const selected =
    args.band === undefined
      ? rankedWithIndex.slice(0, args.top)
      : rankedWithIndex
          .filter((entry) => entry.score >= args.band!.lo && entry.score <= args.band!.hi)
          // The most ambiguous pairs first: nearest the middle of the band, where
          // a mistake either way is cheapest to make. Capped by --top, because a
          // band can hold thousands of pairs and the bill is per pair.
          .sort((a, b) => {
            const mid = (args.band!.lo + args.band!.hi) / 2;
            return Math.abs(a.score - mid) - Math.abs(b.score - mid);
          })
          .slice(0, args.top);

  // One array for the prompt, both pools in it: the scorer indexes records by
  // the pair's own ids, so the right-hand side is offset rather than copied.
  const promptRecords: Record<string, unknown>[] = [
    ...leftRecords.map((record) => project(record, dataset.name)),
    ...rightRecords.map((record) => project(record, dataset.name)),
  ];

  const promptPairs = selected.map((entry) => ({
    leftId: entry.pair.leftId,
    rightId: leftRecords.length + entry.pair.rightId,
    score: entry.score,
  }));

  const verdictsRaw = await scoreWithLLM(promptPairs, promptRecords, {
    provider: 'deepseek',
    apiKey,
    ...(args.model === undefined ? {} : { model: args.model }),
    candidateLo: 0,
    candidateHi: 1,
    maxTokens: args.maxTokens,
    maxRetries: 2,
  });

  // Map the model's answers back onto the pair keys.
  const verdicts: LlmVerdict[] = verdictsRaw.map((result) => ({
    key: normalizePair(leftIds[result.leftId]!, rightIds[result.rightId - leftRecords.length]!),
    score: result.llmScore,
  }));

  const gated = bestKeyedPoint(applyRerank(ranked, verdicts, 'gate'), truth, zeroMetrics(), 0.5);
  const replaced = bestKeyedPoint(
    applyRerank(ranked, verdicts, 'replace'),
    truth,
    zeroMetrics(),
    0.5,
  );
  const usage = summariseUsage(verdictsRaw);

  const neutralRatio = usage.pairs === 0 ? 1 : usage.neutral / usage.pairs;
  const report = {
    dataset: dataset.name,
    generatedAt: new Date().toISOString(),
    model: args.model ?? 'deepseek default',
    selection:
      args.band === undefined
        ? { kind: 'top', n: args.top }
        : { kind: 'band', lo: args.band.lo, hi: args.band.hi },
    selected: selected.length,
    pairsAvailable: pairs.length,
    pairsSent: usage.pairs,
    pipelineMs,
    baseline: baseline.metrics,
    gated: gated.metrics,
    replaced: replaced.metrics,
    deltaGated: gated.metrics.f1 - baseline.metrics.f1,
    deltaReplaced: replaced.metrics.f1 - baseline.metrics.f1,
    verdicts: {
      accepted: usage.accepted,
      rejected: usage.rejected,
      neutral: usage.neutral,
      neutralCause: {
        unparseable: usage.unparseable,
        circuitOpen: usage.circuitOpen,
        requestFailed: usage.requestFailed,
        declined: usage.declined,
      },
    },
    tokens: {
      prompt: usage.promptTokens,
      completion: usage.completionTokens,
      total: usage.promptTokens + usage.completionTokens,
    },
    cost: {
      usd: usage.costUSD,
      cny: usage.costUSD * RMB_PER_USD,
      usdPerPair: usage.pairs === 0 ? 0 : usage.costUSD / usage.pairs,
      rate: RMB_PER_USD,
    },
    neutralRatio,
  };

  const line = (label: string, metrics: ClassificationMetrics): string =>
    `${label.padEnd(10)} F1 ${metrics.f1.toFixed(4)}  P ${metrics.precision.toFixed(4)}  ` +
    `R ${metrics.recall.toFixed(4)}`;

  console.log(
    `\n=== ${dataset.name} — rerank top ${String(args.top)} of ${String(pairs.length)} pairs ===`,
  );
  console.log(line('baseline', baseline.metrics));
  console.log(
    `${line('gated', gated.metrics)}  Δ ${report.deltaGated >= 0 ? '+' : ''}${report.deltaGated.toFixed(4)}`,
  );
  console.log(
    `${line('replaced', replaced.metrics)}  Δ ${report.deltaReplaced >= 0 ? '+' : ''}${report.deltaReplaced.toFixed(4)}`,
  );
  console.log(
    `verdicts: ${String(usage.accepted)} accepted / ${String(usage.rejected)} rejected / ` +
      `${String(usage.neutral)} neutral   tokens: ${String(report.tokens.total)}   ` +
      `cost: $${usage.costUSD.toFixed(4)} (¥${report.cost.cny.toFixed(2)})`,
  );
  if (usage.neutral > 0) {
    console.log(
      `neutral: ${String(usage.unparseable)} unparseable / ${String(usage.requestFailed)} failed / ` +
        `${String(usage.circuitOpen)} circuit / ${String(usage.declined)} declined`,
    );
  }

  const outPath = args.out ?? `benchmarks/output/rerank-${dataset.name.replace(/\W+/g, '_')}.json`;
  fs.mkdirSync('benchmarks/output', { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`wrote ${outPath}`);

  // A run where the model said nothing usable is not a measurement of the model.
  if (neutralRatio > args.maxNeutralRatio) {
    throw new Error(
      `${(neutralRatio * 100).toFixed(1)}% of verdicts were neutral (>${(args.maxNeutralRatio * 100).toFixed(1)}%): ` +
        'the replies were unparseable or the circuit breaker opened, so the F1 delta is not about the model',
    );
  }
}

/**
 * The fields the model should see.
 *
 * Whole records would send ids and internal columns and triple the token bill
 * for no signal; the comparison fields are what a person would look at.
 */
function project(record: Record<string, string>, datasetName: string): Record<string, unknown> {
  const fields =
    datasetName === 'Amazon-Google'
      ? ['title', 'description', 'price']
      : ['name', 'description', 'price'];
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const value = record[field];
    // Descriptions are long enough to dominate the prompt; the first sentence
    // carries the product type, which is the part that separates an accessory.
    if (field === 'description' && typeof value === 'string') {
      out[field] = value.slice(0, 160);
    } else if (value !== undefined && value !== '') {
      out[field] = value;
    }
  }
  return out;
}

await main();
