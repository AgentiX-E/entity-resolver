/**
 * OpenSanctions Pairs — zero-config pairwise entity-matching board.
 *
 * OpenSanctions Pairs (Smith, Sesodia, Lindenberg and Schroeder de Witt,
 * arXiv:2603.11051, Hugging Face `sanctions-er-anon/opensanctions_pairs`,
 * revision `v1`) is a 755,540-pair expert-labelled benchmark over 293
 * heterogeneous sanctions and PEP sources. Published reference baselines (v3
 * of the paper): production rule matcher nomenklatura RegressionV1 85.80 F1,
 * GPT-4o 97.51, GPT-5.2 Pro 98.05, Llama-3.1-8B 76.53, evaluated on the
 * frozen 3,000-pair analyst-judged split.
 *
 * This board measures the shipped zero-config Fellegi-Sunter stage on a
 * labelled pair sample: no labels drive parameter estimation (EM sees the
 * pairs as an unlabelled candidate set), no tokens, no blocking — the pair is
 * the unit. Two readings are reported: the best operating point on the
 * sample's weights and the score at a fixed 0.5 probability cut.
 *
 * Entities are projected onto the comparison schema by
 * {@link projectOpenSanctionsEntity}: every property array is joined into one
 * value, `name` plus `alias` becomes a bracket-list (the multi-valued shape
 * the detector types `token_sort`), and `caption` backfills a missing name.
 */
import * as fs from 'node:fs';
import { bestOperatingPoint, computeMetrics, pairKey } from '../lib/metrics.js';

/** Hugging Face dataset the board's preparation downloads from. */
export const OPEN_SANCTIONS_DATASET = 'sanctions-er-anon/opensanctions_pairs';
export const OPEN_SANCTIONS_REVISION = 'v1';

/** One OpenSanctions entity as it appears inside a pair row. */
export interface OsEntity {
  readonly id?: string;
  readonly caption?: string;
  readonly properties?: Readonly<Record<string, unknown>>;
}

/** One labelled pair of the benchmark. */
export interface OsPair {
  readonly left: OsEntity;
  readonly right: OsEntity;
  readonly judgement: string;
}

/** Published reference baselines from the paper (v3, 3,000-pair split). */
export const OS_PUBLISHED_BASELINES: readonly {
  readonly name: string;
  readonly f1: number;
  readonly usesLLM: boolean;
  readonly stack: string;
  readonly source: string;
}[] = [
  { name: 'gpt-5.2-pro', f1: 0.9805, usesLLM: true, stack: 'API', source: 'paper v3 Table 1' },
  {
    name: 'claude-sonnet-4.5',
    f1: 0.9783,
    usesLLM: true,
    stack: 'API',
    source: 'paper v3 Table 1',
  },
  { name: 'claude-opus-4.5', f1: 0.9775, usesLLM: true, stack: 'API', source: 'paper v3 Table 1' },
  { name: 'gpt-4o', f1: 0.9751, usesLLM: true, stack: 'API', source: 'paper v3 Table 1' },
  {
    name: 'deepseek-r1-qwen-14b',
    f1: 0.9427,
    usesLLM: true,
    stack: 'Python (open weights)',
    source: 'paper v3 Table 1',
  },
  { name: 'gpt-5-nano', f1: 0.8957, usesLLM: true, stack: 'API', source: 'paper v3 Table 1' },
  {
    name: 'nomenklatura RegressionV1',
    f1: 0.858,
    usesLLM: false,
    stack: 'Python',
    source: 'paper v3 Table 1',
  },
  {
    name: 'llama-3.1-8b',
    f1: 0.7653,
    usesLLM: true,
    stack: 'Python (open weights)',
    source: 'paper v3 Table 1',
  },
];

function asStrings(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    return value
      .filter((entry) => entry !== null && entry !== undefined)
      .map((entry) => String(entry))
      .filter((entry) => entry.length > 0);
  }
  const text = String(value);
  return text.length > 0 ? [text] : [];
}

/**
 * Project an OpenSanctions entity onto the flat comparison schema.
 *
 * Every property is kept under its own name (array values joined by ` | `);
 * `name` and `alias` merge into one bracket-list `name` so an alias on one
 * side can match the primary name on the other through the multi-valued
 * `token_sort` comparator. `caption` backfills a missing name.
 */
export function projectOpenSanctionsEntity(entity: OsEntity): Record<string, string> {
  const properties = entity.properties ?? {};
  const record: Record<string, string> = {};
  const names = [...asStrings(properties.name), ...asStrings(properties.alias)];
  if (names.length === 0) {
    const caption = asStrings(entity.caption);
    if (caption.length > 0) names.push(caption[0]!);
  }
  if (names.length > 0) {
    const escaped = names.map((name) => name.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
    record.name = `['${escaped.join("', '")}']`;
  }
  for (const [key, value] of Object.entries(properties)) {
    if (key === 'name' || key === 'alias') continue;
    const values = asStrings(value);
    if (values.length === 0) continue;
    record[key] = values.join(' | ');
  }
  return record;
}

/** Parse the prepared JSONL file written by `prepare.py`. */
export function parseOpenSanctionsPairs(text: string): OsPair[] {
  const pairs: OsPair[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const row = JSON.parse(trimmed) as OsPair;
    if (row.judgement !== 'positive' && row.judgement !== 'negative') continue;
    if (row.left === undefined || row.right === undefined) continue;
    pairs.push(row);
  }
  return pairs;
}

/** Deterministic 32-bit PRNG for the chance-pair sample. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface OsPairInput {
  readonly left: Record<string, unknown>;
  readonly right: Record<string, unknown>;
  readonly positive: boolean;
}

export interface OsBoardReading {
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

/**
 * Score a prepared pair sample with the shipped zero-config FS pipeline.
 *
 * The engine's own building blocks are used, in the same order `linkRecords`
 * uses them: auto-config on the projected records, comparison vectors against
 * the corpus scorer, an unlabelled `trainFromLevels` fit with a deterministic
 * uniform chance sample for `u`, then the aggregate match weight per pair.
 */
export async function scoreOpenSanctionsPairs(
  pairs: readonly OsPairInput[],
  options: { readonly randomPairs?: number; readonly seed?: number } = {},
): Promise<OsBoardReading> {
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

/** Render the board report as Markdown. */
export function renderOpenSanctionsMarkdown(
  reading: OsBoardReading & { readonly sample: string },
): string {
  const lines = [
    '# OpenSanctions Pairs — zero-config pairwise board',
    '',
    `Sample: ${reading.sample}. Pairs: ${reading.pairs} (${reading.positives} positive).`,
    '',
    '| Reading | F1 | Precision | Recall |',
    '| --- | ---: | ---: | ---: |',
    `| Best operating point (weight bits) | ${reading.bestF1.toFixed(4)} | ${reading.bestPrecision.toFixed(4)} | ${reading.bestRecall.toFixed(4)} |`,
    `| Fixed 0.5 probability cut | ${reading.f1AtHalf.toFixed(4)} | ${reading.precisionAtHalf.toFixed(4)} | ${reading.recallAtHalf.toFixed(4)} |`,
    '',
    `EM prior lambda ${reading.lambda.toFixed(4)}; comparisons: ${reading.comparisons.join(', ')}.`,
    '',
    '| Published baseline (paper v3, 3,000-pair split) | F1 | LLM | Stack |',
    '| --- | ---: | --- | --- |',
    ...OS_PUBLISHED_BASELINES.map(
      (row) =>
        `| ${row.name} | ${row.f1.toFixed(4)} | ${row.usesLLM ? 'yes' : 'no'} | ${row.stack} |`,
    ),
    '',
  ];
  return lines.join('\n');
}

function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

async function main(): Promise<void> {
  const dataPath = flag('data');
  if (dataPath === undefined) throw new Error('--data=<pairs.jsonl> is required');
  const pairs = parseOpenSanctionsPairs(fs.readFileSync(dataPath, 'utf8'));
  if (pairs.length === 0) throw new Error(`no labelled pairs in ${dataPath}`);
  const inputs: OsPairInput[] = pairs.map((pair) => ({
    left: projectOpenSanctionsEntity(pair.left),
    right: projectOpenSanctionsEntity(pair.right),
    positive: pair.judgement === 'positive',
  }));
  const reading = await scoreOpenSanctionsPairs(inputs, {
    randomPairs: flag('random-pairs') === undefined ? undefined : Number(flag('random-pairs')),
  });
  const sample = flag('sample') ?? `${pairs.length} pairs`;
  const report = { ...reading, sample };
  const out = flag('out');
  const markdown = renderOpenSanctionsMarkdown(report);
  if (out !== undefined) {
    fs.writeFileSync(`${out}.json`, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    fs.writeFileSync(`${out}.md`, markdown, 'utf8');
  }
  console.log(markdown);
}

if (process.argv[1]?.endsWith('opensanctions.ts')) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
