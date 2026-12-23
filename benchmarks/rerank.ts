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
import {
  loadGroundTruth,
  loadLabeledPairs,
  bestKeyedPoint,
  keyedAtThreshold,
} from './lib/metrics.js';
import {
  applyRerank,
  summariseUsage,
  GATE_THRESHOLD,
  type LlmVerdict,
  type RankedPair,
} from './lib/rerank.js';
import { getDatasetPipelineConfig } from './suites/accuracy.js';
import { FEBRL_CONFIGS, generateFebrlRecords } from './configs/standard.js';
import {
  autoConfigure,
  runSqlLinkage,
  runSqlPipeline,
  scoreWithLLM,
} from '../packages/entity-resolver/dist/index.js';
import { NodeDuckDBBackend } from '../packages/entity-resolver/dist/node/duckdb-backend.js';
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
  /**
   * `top` sends the highest-scoring pairs; `around` sends the pairs nearest the
   * F1-optimal cut, which is where the pipeline's errors actually live.
   */
  readonly mode: 'top' | 'around';
  /** Stop after selection: proves the plumbing without spending tokens. */
  readonly dryRun: boolean;
  /**
   * Ask the question through the product instead of through this script:
   * `runSqlLinkage` with a `boundaryGate` attached. The script's own path exists
   * because it can report the same-size re-cut control, which needs the verdicts
   * separately; this path exists because a number the product cannot reproduce is
   * not a product number.
   */
  readonly viaProduct: boolean;
  /**
   * Ask the dedupe entry point (`runSqlPipeline`) instead of the linkage one.
   * The gate ships on three entry points and only two of them had a
   * product-path number; this flag is how the third one gets measured.
   */
  readonly dedupe: boolean;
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

  const mode = flags.get('around') === 'true' ? 'around' : 'top';

  return {
    dataset: flags.get('dataset') ?? 'Abt-Buy',
    top: Number(flags.get('top') ?? 400),
    model: flags.get('model'),
    out: flags.get('out'),
    maxNeutralRatio: Number(flags.get('max-neutral-ratio') ?? 0.1),
    maxTokens: Number(flags.get('max-tokens') ?? 200),
    mode,
    dryRun: flags.get('dry-run') === 'true',
    viaProduct: flags.get('via-product') === 'true',
    dedupe: flags.get('dedupe') === 'true',
  };
}

/** Score spread, so a band or a cut can be chosen from data next time. */
function quartiles(values: readonly number[]): {
  min: number;
  p50: number;
  p90: number;
  max: number;
} {
  if (values.length === 0) return { min: 0, p50: 0, p90: 0, max: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number): number =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  return { min: sorted[0]!, p50: at(0.5), p90: at(0.9), max: sorted.at(-1)! };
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

/**
 * The gate on the dedupe entry point.
 *
 * `runSqlPipeline` takes one pool, so the boundary is selected the same way but
 * over a single list; the ids are the records' own positions, and the ground
 * truth is the generator's `_er_id` pairing. Only the product path is measured
 * here: the script's same-size re-cut control needs the verdicts separately,
 * which `--via-product` deliberately does not expose, and the question this run
 * answers is whether dedupe ships the same arithmetic as linkage.
 */
async function runDedupeStudy(args: Args, apiKey: string | undefined): Promise<void> {
  const fb = FEBRL_CONFIGS.find((config) => config.name === args.dataset);
  if (fb === undefined) {
    throw new Error(
      `Unknown dedupe dataset "${args.dataset}". Available: ${FEBRL_CONFIGS.map((c) => c.name).join(', ')}`,
    );
  }

  const { records, groundTruth } = generateFebrlRecords(fb.scale, fb.seed);
  const ids = records.map((record) => String(record._er_id));
  const { config: autoCfg } = autoConfigure(records);
  const config = { ...autoCfg, matchThreshold: autoCfg.matchThreshold ?? 0.5 };

  // ── The shipped product's own scores, without a gate ──
  const baselineBackend = new NodeDuckDBBackend(':memory:');
  const baselineStarted = performance.now();
  const baselineResult = await runSqlPipeline(records, config, baselineBackend);
  const pipelineMs = Math.round(performance.now() - baselineStarted);
  await baselineBackend.close();

  const ranked: RankedPair[] = baselineResult.pairs.map((pair) => ({
    key: normalizePair(ids[pair.leftId]!, ids[pair.rightId]!),
    score: pair.probability ?? pair.score,
  }));
  const baseline = bestKeyedPoint(ranked, groundTruth, zeroMetrics(), 0.5);

  if (args.dryRun) {
    console.log(
      `dry run: ${fb.name}, ${String(ranked.length)} pairs, ` +
        `optimum at ${baseline.threshold.toFixed(4)}, configured ${config.matchThreshold.toFixed(2)}, ` +
        `scores ${JSON.stringify(quartiles(ranked.map((pair) => pair.score)))}`,
    );
    return;
  }

  if (apiKey === undefined) {
    throw new Error('DEEPSEEK_API_KEY is required: a gated run without a model measures nothing');
  }

  const backend = new NodeDuckDBBackend(':memory:');
  const started = performance.now();
  const result = await runSqlPipeline(
    records,
    {
      ...config,
      boundaryGate: {
        apiKey,
        pairsPerRun: args.top,
        maxTokensPerPair: args.maxTokens,
        maxRetries: 2,
        ...(args.model === undefined ? {} : { model: args.model }),
      },
    },
    backend,
  );
  const productMs = Math.round(performance.now() - started);
  await backend.close();

  const gatedPairs: RankedPair[] = result.pairs.map((pair) => ({
    key: normalizePair(ids[pair.leftId]!, ids[pair.rightId]!),
    score: pair.probability ?? pair.score,
  }));
  const gated = bestKeyedPoint(gatedPairs, groundTruth, zeroMetrics(), 0.5);
  const cut = config.matchThreshold;
  const baselineAtCut = keyedAtThreshold(ranked, groundTruth, cut);
  const gatedAtCut = keyedAtThreshold(gatedPairs, groundTruth, cut);

  const report = {
    dataset: fb.name,
    generatedAt: new Date().toISOString(),
    path: 'runSqlPipeline + boundaryGate',
    model: args.model ?? 'deepseek default',
    pairsPerRun: args.top,
    maxTokensPerPair: args.maxTokens,
    configuredThreshold: cut,
    pairsBeforeGate: ranked.length,
    pairsAfterGate: gatedPairs.length,
    baseline: baseline.metrics,
    baselineThreshold: baseline.threshold,
    gated: gated.metrics,
    gatedThreshold: gated.threshold,
    deltaGated: gated.metrics.f1 - baseline.metrics.f1,
    atConfiguredCut: {
      baseline: baselineAtCut,
      gated: gatedAtCut,
      deltaF1: gatedAtCut.f1 - baselineAtCut.f1,
    },
    gate: result.boundaryGate,
    productMs,
    pipelineMs,
  };

  console.log(JSON.stringify(report, null, 2));
  if (args.out !== undefined) {
    fs.writeFileSync(args.out, JSON.stringify(report, null, 2));
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = process.env['DEEPSEEK_API_KEY'];

  if (args.dedupe) {
    await runDedupeStudy(args, apiKey);
    return;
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

  // Pair-wise datasets publish a labelled universe rather than a perfect
  // mapping over the full tables: the test split of Walmart-Amazon, for
  // instance, names 2,049 pairs of which 193 match. Scoring against the full
  // tables would count every unlabelled true match as a false positive, so the
  // truth is the labelled positives and the ranking is restricted to the
  // labelled universe, exactly as the leaderboard scores it.
  const labeled = dataset.labeledPairsPath ? loadLabeledPairs(dataset.labeledPairsPath) : null;
  const truth = new Set<string>();
  if (labeled !== null) {
    for (const entry of labeled.positives) truth.add(entry);
  } else {
    for (const entry of loadGroundTruth(dataset.mappingPath)) {
      const [l, r] = entry.split('|');
      if (l !== undefined && r !== undefined) truth.add(normalizePair(l, r));
    }
  }
  const universe = labeled?.universe ?? null;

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

  const inUniverse = (pair: (typeof pairs)[number]): boolean =>
    universe === null ||
    universe.has(normalizePair(leftIds[pair.leftId]!, rightIds[pair.rightId]!));

  const scoredPairs = pairs.filter(inUniverse);
  const ranked: RankedPair[] = scoredPairs.map((pair) => ({
    key: normalizePair(leftIds[pair.leftId]!, rightIds[pair.rightId]!),
    score: pair.probability ?? pair.score,
  }));

  const baseline = bestKeyedPoint(ranked, truth, zeroMetrics(), 0.5);

  // ── The pairs worth asking about ──
  const rankedWithIndex = scoredPairs
    .map((pair) => ({
      pair,
      key: normalizePair(leftIds[pair.leftId]!, rightIds[pair.rightId]!),
      score: pair.probability ?? pair.score,
    }))
    .sort((a, b) => b.score - a.score);
  // The pairs worth asking about are the ones the ranking cannot separate, and
  // they are not the highest-scoring ones: the top of the curve is where the
  // pipeline is already right. The boundary is the F1-optimal cut — the place
  // where a pair's fate depends on a number nobody can defend. A fixed numeric
  // band cannot find it: EM posteriors saturate, so on Abt-Buy almost every
  // pair sits above 0.95 or below 0.05 and a "0.4-0.8" band is empty.
  const selected =
    args.mode === 'around'
      ? rankedWithIndex
          .slice()
          .sort(
            (a, b) =>
              Math.abs(a.score - baseline.threshold) - Math.abs(b.score - baseline.threshold),
          )
          .slice(0, args.top)
      : rankedWithIndex.slice(0, args.top);

  // One array for the prompt, both pools in it: the scorer indexes records by
  // the pair's own ids, so the right-hand side is offset rather than copied.
  const promptRecords: Record<string, unknown>[] = [
    ...leftRecords.map((record) => project(record, dataset.name)),
    ...rightRecords.map((record) => project(record, dataset.name)),
  ];

  if (args.dryRun) {
    console.log(
      `dry run: ${String(selected.length)} of ${String(pairs.length)} pairs selected, ` +
        `optimum at ${baseline.threshold.toFixed(4)}, ` +
        `scores ${JSON.stringify(quartiles(ranked.map((pair) => pair.score)))}`,
    );
    return;
  }

  if (apiKey === undefined) {
    throw new Error(
      'DEEPSEEK_API_KEY is required: a reranking run without a model measures nothing',
    );
  }

  if (args.viaProduct) {
    const product = await measureThroughProduct(args, apiKey, {
      leftRecords,
      rightRecords,
      leftIds,
      rightIds,
      truth,
      universe,
      baseline,
      pipelineMs,
      ranked,
    });
    console.log(JSON.stringify(product, null, 2));
    if (args.out !== undefined) {
      fs.writeFileSync(args.out, JSON.stringify(product, null, 2));
    }
    return;
  }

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

  // The control that decides whether the model contributed anything: drop the
  // same number of pairs, chosen by score instead of by verdict. If raising the
  // cut to the same size does as well, the gate was a threshold with extra
  // steps and the delta belongs to the threshold, not to the model.
  const dropped = verdicts.filter((verdict) => verdict.score < GATE_THRESHOLD).length;
  const controlKeys = new Set(
    selected
      .slice()
      .sort((a, b) => a.score - b.score)
      .slice(0, dropped)
      .map((entry) => entry.key),
  );
  const rethresholded = bestKeyedPoint(
    ranked.filter((pair) => !controlKeys.has(pair.key)),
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
    selection: { kind: args.mode, n: args.top },
    selected: selected.length,
    baselineThreshold: baseline.threshold,
    scoreQuartiles: quartiles(ranked.map((pair) => pair.score)),
    pairsAvailable: pairs.length,
    pairsSent: usage.pairs,
    pipelineMs,
    baseline: baseline.metrics,
    gated: gated.metrics,
    replaced: replaced.metrics,
    /** Same number of drops, chosen by score: the model's real contribution. */
    rethresholded: rethresholded.metrics,
    deltaRethresholded: rethresholded.metrics.f1 - baseline.metrics.f1,
    marginOverRethresholding: gated.metrics.f1 - rethresholded.metrics.f1,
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
    `${line('re-cut', rethresholded.metrics)}  Δ ${report.deltaRethresholded >= 0 ? '+' : ''}${report.deltaRethresholded.toFixed(4)}  ` +
      `(same number of drops, chosen by score)`,
  );
  console.log(
    `gate minus re-cut: ${report.marginOverRethresholding >= 0 ? '+' : ''}${report.marginOverRethresholding.toFixed(4)}`,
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
      : datasetName === 'DBLP-ACM'
        ? ['title', 'authors', 'venue', 'year']
        : datasetName === 'Walmart-Amazon'
          ? ['title', 'category', 'brand', 'modelno', 'price']
          : datasetName === 'iTunes-Amazon'
            ? ['Song_Name', 'Artist_Name', 'Album_Name', 'Genre', 'Price', 'Released']
            : datasetName.startsWith('FEBRL')
              ? ['first', 'last', 'city', 'email', 'dob']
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

/**
 * Measure the gate the way a user gets it: one `runSqlLinkage` call with a
 * `boundaryGate` on the config.
 *
 * The script's own path has to keep the verdicts separate to compute the
 * same-size re-cut control; the product path cannot, and does not need to. What
 * it can do is answer whether the shipped arithmetic reproduces the measured
 * one — if it does not, the number belongs to the script.
 */
async function measureThroughProduct(
  args: Args,
  apiKey: string,
  context: {
    readonly leftRecords: Record<string, string>[];
    readonly rightRecords: Record<string, string>[];
    readonly leftIds: readonly string[];
    readonly rightIds: readonly string[];
    readonly truth: Set<string>;
    /** Pair-wise labelled universe, or null when the mapping covers the tables. */
    readonly universe: Set<string> | null;
    readonly baseline: { readonly metrics: ClassificationMetrics; readonly threshold: number };
    readonly pipelineMs: number;
    readonly ranked: readonly RankedPair[];
  },
): Promise<Record<string, unknown>> {
  const config = getDatasetPipelineConfig(args.dataset);
  const backend = new NodeDuckDBBackend(':memory:');
  const started = performance.now();
  const result = await runSqlLinkage(
    context.leftRecords,
    context.rightRecords,
    {
      ...config,
      boundaryGate: {
        apiKey,
        pairsPerRun: args.top,
        maxTokensPerPair: args.maxTokens,
        maxRetries: 2,
        ...(args.model === undefined ? {} : { model: args.model }),
      },
    },
    backend,
  );
  const elapsed = Math.round(performance.now() - started);
  await backend.close();

  const gatedPairs: RankedPair[] = result.pairs
    .map((pair) => ({
      key: normalizePair(context.leftIds[pair.leftId]!, context.rightIds[pair.rightId]!),
      score: pair.probability ?? pair.score,
    }))
    .filter((pair) => context.universe === null || context.universe.has(pair.key));
  const gated = bestKeyedPoint(gatedPairs, context.truth, zeroMetrics(), 0.5);
  const cut = config.matchThreshold;
  // The operator's own cut, which is where the gate acted. A sweep hides it: a
  // pair removed at 0.5 does not exist at 0.95.
  const baselineAtCut = keyedAtThreshold(context.ranked, context.truth, cut);
  const gatedAtCut = keyedAtThreshold(gatedPairs, context.truth, cut);

  return {
    dataset: args.dataset,
    generatedAt: new Date().toISOString(),
    path: 'runSqlLinkage + boundaryGate',
    model: args.model ?? 'deepseek default',
    pairsPerRun: args.top,
    maxTokensPerPair: args.maxTokens,
    configuredThreshold: config.matchThreshold,
    pairsBeforeGate: context.ranked.length,
    pairsAfterGate: gatedPairs.length,
    baseline: context.baseline.metrics,
    baselineThreshold: context.baseline.threshold,
    gated: gated.metrics,
    gatedThreshold: gated.threshold,
    deltaGated: gated.metrics.f1 - context.baseline.metrics.f1,
    /** The same two rankings at the configured cut — the operating point. */
    atConfiguredCut: {
      baseline: baselineAtCut,
      gated: gatedAtCut,
      deltaF1: gatedAtCut.f1 - baselineAtCut.f1,
    },
    gate: result.boundaryGate,
    productMs: elapsed,
    pipelineMs: context.pipelineMs,
  };
}

await main();
