/**
 * Shared zero-config pairwise board scoring used by the external pair boards.
 *
 * Every external board hands in labelled entity pairs projected onto the flat
 * comparison schema; the scoring chain is the shipped one: auto-configure on
 * the projected records, comparison vectors against the corpus scorer, an
 * unlabelled `trainFromLevels` fit with a deterministic uniform chance sample
 * for `u`, then the aggregate match weight per pair. Two readings are reported:
 * the best operating point on the weights and the probability at a fixed 0.5
 * cut.
 */
import { bestOperatingPoint, computeMetrics, pairKey } from '../lib/metrics.js';

/** One projected labelled pair. */
export interface PairwiseInput {
  readonly left: Record<string, unknown>;
  readonly right: Record<string, unknown>;
  readonly positive: boolean;
}

export interface PairwiseBoardReading {
  readonly pairs: number;
  readonly positives: number;
  readonly bestF1: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly bestThresholdBits: number;
  readonly f1AtHalf: number;
  readonly precisionAtHalf: number;
  readonly recallAtHalf: number;
  readonly lambda: number;
  readonly comparisons: readonly string[];
  readonly wallMs: number;
}

/** Deterministic 32-bit PRNG for the chance-pair sample. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Score labelled pairs with the shipped zero-config Fellegi-Sunter pipeline.
 */
export async function scorePairwisePairs(
  pairs: readonly PairwiseInput[],
  options: { readonly randomPairs?: number; readonly seed?: number } = {},
): Promise<PairwiseBoardReading> {
  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as any;
  const started = performance.now();
  const left = pairs.map((pair) => structuredClone(pair.left));
  const right = pairs.map((pair) => structuredClone(pair.right));
  core.preprocessRecords(left);
  core.preprocessRecords(right);
  const all = [...left, ...right];
  const { config } = core.autoConfigure(all);
  const corpus = core.buildCorpusScorer(all, config.comparisons);
  const vectors = pairs.map((_, i) =>
    core.generateComparisonVectors(left[i]!, right[i]!, config.comparisons, new Map(), corpus),
  );

  // Uniform random pairs for the chance-agreement distribution u: the pairs
  // arrive already paired, so a chance pair draws two independent records
  // from the two sides rather than reusing a labelled row.
  const rand = mulberry32(options.seed ?? 20261226);
  const chanceTarget = Math.min(options.randomPairs ?? 20_000, left.length * right.length);
  const chanceVectors: unknown[][] = [];
  for (let i = 0; i < chanceTarget; i++) {
    const li = Math.floor(rand() * left.length);
    const ri = Math.floor(rand() * right.length);
    chanceVectors.push(
      core.generateComparisonVectors(left[li]!, right[ri]!, config.comparisons, new Map(), corpus),
    );
  }

  const rows = core.levelRowsFromVectors(vectors, config.comparisons);
  const chanceRows =
    chanceTarget >= 2 ? core.levelRowsFromVectors(chanceVectors, config.comparisons) : [];
  const trained = core.trainFromLevels(rows, config.comparisons, {
    ...(chanceRows.length >= 2 ? { randomRows: chanceRows } : {}),
  });
  const comparisonKeys = config.comparisons.flatMap(
    (spec: { field: string; levels: readonly { label: string }[] }) => [
      ...spec.levels.map((level) => `${spec.field}:${level.label}`),
      `${spec.field}:*`,
    ],
  );
  const params = trained?.parameters ?? core.createDefaultParameters(comparisonKeys);

  const scored = pairs.map((pair, i) => {
    const mw = core.computeAggregateMatchWeight(vectors[i]!, params);
    return {
      leftId: i,
      rightId: i,
      score: mw.probability,
      probability: mw.probability,
      weight: mw.totalWeight,
      positive: pair.positive,
    };
  });
  const ids = pairs.map((_, i) => String(i));
  const positives = new Set(
    scored.filter((p) => p.positive).map((p) => pairKey(ids[p.leftId]!, ids[p.rightId]!)),
  );
  const best = bestOperatingPoint(scored, positives, ids, ids, 0.5);
  const atHalf = computeMetrics(scored, positives, ids, ids, 0.5);
  return {
    pairs: pairs.length,
    positives: positives.size,
    bestF1: best.metrics.f1,
    bestPrecision: best.metrics.precision,
    bestRecall: best.metrics.recall,
    bestThresholdBits: best.threshold,
    f1AtHalf: atHalf.f1,
    precisionAtHalf: atHalf.precision,
    recallAtHalf: atHalf.recall,
    lambda: params.lambda,
    comparisons: config.comparisons.map(
      (c: { field: string; scorerName: string }) => `${c.field}:${c.scorerName}`,
    ),
    wallMs: Math.round(performance.now() - started),
  };
}

/** One published reference row rendered under a board's table. */
export interface BoardBaseline {
  readonly name: string;
  readonly f1: number;
  readonly usesLLM: boolean;
  readonly stack: string;
}

/** Render a pairwise board report as Markdown. */
export function renderPairwiseMarkdown(
  title: string,
  reading: PairwiseBoardReading & { readonly sample: string },
  baselines: readonly BoardBaseline[],
  baselineHeading = 'Published baseline',
): string {
  const lines = [
    `# ${title} — zero-config pairwise board`,
    '',
    `Sample: ${reading.sample}. Pairs: ${reading.pairs} (${reading.positives} positive).`,
    '',
    '| Reading | F1 | Precision | Recall |',
    '| --- | ---: | ---: | ---: |',
    `| Best operating point (weight bits) | ${reading.bestF1.toFixed(4)} | ${reading.bestPrecision.toFixed(4)} | ${reading.bestRecall.toFixed(4)} |`,
    `| Fixed 0.5 probability cut | ${reading.f1AtHalf.toFixed(4)} | ${reading.precisionAtHalf.toFixed(4)} | ${reading.recallAtHalf.toFixed(4)} |`,
    '',
    `EM prior lambda ${reading.lambda.toFixed(4)}; comparisons: ${reading.comparisons.join(', ')}.`,
  ];
  if (baselines.length > 0) {
    lines.push(
      '',
      `| ${baselineHeading} | F1 | LLM | Stack |`,
      '| --- | ---: | --- | --- |',
      ...baselines.map(
        (row) =>
          `| ${row.name} | ${row.f1.toFixed(4)} | ${row.usesLLM ? 'yes' : 'no'} | ${row.stack} |`,
      ),
    );
  }
  lines.push('');
  return lines.join('\n');
}

/** Read a `--name=value` CLI flag. */
export function cliFlag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}
