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
 * sample's weights and the score at a fixed 0.5 probability cut. An optional
 * bounded LLM gate (`--gate=1`, `DEEPSEEK_API_KEY` in the environment) reads
 * the weakest pairs at or above the fixed cut and reports the gated ranking
 * with its measured token cost; the default reading stays token-free.
 *
 * Entities are projected onto the comparison schema by
 * {@link projectOpenSanctionsEntity}: every property array is joined into one
 * value, `name` plus `alias` becomes a bracket-list (the multi-valued shape
 * the detector types `token_sort`), and `caption` backfills a missing name.
 *
 * A named-entity subset reading re-scores the pairs whose two endpoints both
 * carry a name caption: the release also contains relationship entities
 * (Occupancy, Succession, ...) whose caption is their schema label, and two of
 * them agree on every name comparison by construction. The subset reading is
 * token-free and reports how much of the sample's quality is such pairs.
 */
import * as fs from 'node:fs';
import {
  cliFlag as flag,
  renderPairwiseMarkdown,
  scorePairwisePairs,
  type PairwiseBoardReading,
  type PairwiseGateOptions,
  type PairwiseInput,
} from './pairwise-board.js';

/** Hugging Face dataset the board's preparation downloads from. */
export const OPEN_SANCTIONS_DATASET = 'sanctions-er-anon/opensanctions_pairs';
export const OPEN_SANCTIONS_REVISION = 'v1';

/** One OpenSanctions entity as it appears inside a pair row. */
export interface OsEntity {
  readonly id?: string;
  readonly schema?: string;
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

/**
 * True when an entity is a relationship node whose caption is its schema label.
 *
 * The release contains relationship entities (Occupancy, Succession, Ownership,
 * Family, ...) whose `caption` equals their `schema` name rather than a name.
 * Two such entities agree on every name comparison by construction, so a pair
 * touching one is not evidence about name matching quality. The predicate reads
 * only the entity's own caption and schema and never inspects a judgement.
 */
export function isPlaceholderEntity(entity: OsEntity): boolean {
  const caption = asStrings(entity.caption)[0]?.trim().toLowerCase() ?? '';
  const schema = String(entity.schema ?? '')
    .trim()
    .toLowerCase();
  return caption !== '' && schema !== '' && caption === schema;
}

/**
 * Split a sample into pairs whose two endpoints both carry a name caption and
 * the pairs that touch at least one schema-label placeholder entity.
 */
export function partitionNamedPairs(pairs: readonly OsPair[]): {
  named: OsPair[];
  excluded: number;
} {
  const named: OsPair[] = [];
  let excluded = 0;
  for (const pair of pairs) {
    if (isPlaceholderEntity(pair.left) || isPlaceholderEntity(pair.right)) excluded++;
    else named.push(pair);
  }
  return { named, excluded };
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

export type OsPairInput = PairwiseInput;
export type OsBoardReading = PairwiseBoardReading;

/** Token-free reading over the named-entity subset of the same sample. */
export interface OsNamedSubsetReading extends PairwiseBoardReading {
  /** Pairs in the full sample that touch a placeholder-caption entity. */
  readonly excludedPairs: number;
  /** Positives among those excluded pairs. */
  readonly excludedPositives: number;
}

/**
 * Score a prepared pair sample with the shipped zero-config FS pipeline.
 */
export async function scoreOpenSanctionsPairs(
  pairs: readonly OsPairInput[],
  options: {
    readonly randomPairs?: number;
    readonly seed?: number;
    readonly gate?: PairwiseGateOptions;
  } = {},
): Promise<OsBoardReading> {
  return scorePairwisePairs(pairs, options);
}

/**
 * Build the optional gate configuration from CLI flags and the environment.
 *
 * `--gate` is a real switch: `--gate=0`, `--gate=false` and `--gate=no` disable
 * the gate instead of silently spending tokens because the flag was present.
 * Numeric limits are validated before a single request is made, so a typo
 * stops the run rather than turning into `NaN` inside the budget arithmetic.
 */
export function gateOptionsFromFlags(
  readFlag: (name: string) => string | undefined = flag,
  env: Readonly<Record<string, string | undefined>> = process.env,
): PairwiseGateOptions | undefined {
  const rawGate = readFlag('gate');
  if (rawGate === undefined) return undefined;
  const normalizedGate = rawGate.trim().toLowerCase();
  if (normalizedGate === '0' || normalizedGate === 'false' || normalizedGate === 'no') {
    return undefined;
  }
  if (normalizedGate !== '1' && normalizedGate !== 'true' && normalizedGate !== 'yes') {
    throw new Error(`--gate must be true/false, got "${rawGate}"`);
  }
  const apiKey = env['DEEPSEEK_API_KEY'];
  if (apiKey === undefined || apiKey.length === 0) {
    throw new Error(
      'DEEPSEEK_API_KEY is required with --gate=1: a gated run without a model measures nothing',
    );
  }
  const positiveIntegerFlag = (name: string): number | undefined => {
    const raw = readFlag(name);
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error(`--${name} must be a positive integer, got "${raw}"`);
    }
    return value;
  };
  const threshold = (() => {
    const raw = readFlag('gate-threshold');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`--gate-threshold must be a number between 0 and 1, got "${raw}"`);
    }
    return value;
  })();
  const textFlag = (name: string): string | undefined => {
    const raw = readFlag(name);
    if (raw === undefined) return undefined;
    const value = raw.trim();
    if (value.length === 0) throw new Error(`--${name} must not be empty`);
    return value;
  };
  const pairsPerRun = positiveIntegerFlag('gate-pairs');
  const tokenBudget = positiveIntegerFlag('gate-budget');
  const maxTokensPerPair = positiveIntegerFlag('gate-max-tokens');
  const provider = textFlag('gate-provider');
  const model = textFlag('gate-model');
  const apiBaseUrl = textFlag('gate-base-url');
  return {
    apiKey,
    ...(provider === undefined ? {} : { provider }),
    ...(model === undefined ? {} : { model }),
    ...(apiBaseUrl === undefined ? {} : { apiBaseUrl }),
    ...(pairsPerRun === undefined ? {} : { pairsPerRun }),
    ...(tokenBudget === undefined ? {} : { tokenBudget }),
    ...(maxTokensPerPair === undefined ? {} : { maxTokensPerPair }),
    ...(threshold === undefined ? {} : { threshold }),
  };
}

/** Render the board report as Markdown. */
export function renderOpenSanctionsMarkdown(
  reading: OsBoardReading & {
    readonly sample: string;
    readonly namedSubset?: OsNamedSubsetReading;
  },
): string {
  const base = renderPairwiseMarkdown(
    'OpenSanctions Pairs',
    reading,
    OS_PUBLISHED_BASELINES,
    'Published baseline (paper v3, 3,000-pair split)',
  );
  const named = reading.namedSubset;
  if (named === undefined) return base;
  const share = reading.pairs === 0 ? 0 : named.pairs / reading.pairs;
  return [
    base.trimEnd(),
    '',
    '### Named-entity subset (both endpoints have a name caption, not a schema label)',
    '',
    `Pairs: ${named.pairs} of ${reading.pairs} (${(share * 100).toFixed(1)}%); ` +
      `${named.excludedPairs} pairs touch a placeholder-caption entity ` +
      `(${named.excludedPositives} of the ${reading.positives} positives).`,
    '',
    '| Reading | F1 | Precision | Recall |',
    '| --- | ---: | ---: | ---: |',
    `| Best operating point (weight bits) | ${named.bestF1.toFixed(4)} | ${named.bestPrecision.toFixed(4)} | ${named.bestRecall.toFixed(4)} |`,
    `| Fixed 0.5 probability cut | ${named.f1AtHalf.toFixed(4)} | ${named.precisionAtHalf.toFixed(4)} | ${named.recallAtHalf.toFixed(4)} |`,
    '',
    `EM prior lambda ${named.lambda.toFixed(4)}; comparisons: ${named.comparisons.join(', ')}.`,
    '',
  ].join('\n');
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
  const gate = gateOptionsFromFlags();
  const randomPairs = flag('random-pairs') === undefined ? undefined : Number(flag('random-pairs'));
  const reading = await scoreOpenSanctionsPairs(inputs, {
    ...(randomPairs === undefined ? {} : { randomPairs }),
    ...(gate === undefined ? {} : { gate }),
  });
  // Named-entity subset: the release contains relationship entities whose
  // caption is their schema label, and two of them agree on every name
  // comparison by construction. Re-score the pairs that touch none so the
  // board reports name-matching quality separately from that composition. The
  // subset reading is token-free even when the gate runs on the full sample:
  // the gate spends tokens around the full sample's boundary, and re-running
  // it here would pay twice for a diagnostic.
  let namedSubset: OsNamedSubsetReading | undefined;
  if (flag('named-subset') !== '0') {
    const { named, excluded } = partitionNamedPairs(pairs);
    if (named.length > 0 && excluded > 0) {
      const namedInputs: OsPairInput[] = named.map((pair) => ({
        left: projectOpenSanctionsEntity(pair.left),
        right: projectOpenSanctionsEntity(pair.right),
        positive: pair.judgement === 'positive',
      }));
      const namedReading = await scoreOpenSanctionsPairs(namedInputs, {
        ...(randomPairs === undefined ? {} : { randomPairs }),
      });
      namedSubset = {
        ...namedReading,
        excludedPairs: excluded,
        excludedPositives: reading.positives - namedReading.positives,
      };
    }
  }
  const sample = flag('sample') ?? `${pairs.length} pairs`;
  const report = { ...reading, sample, ...(namedSubset === undefined ? {} : { namedSubset }) };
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
