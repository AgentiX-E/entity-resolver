/**
 * Blueprint-style two-round execution arm on WDC Block small.
 *
 * One DesignRules call yields the identity card, BM25 mutual-neighbour lists
 * drive a record round of anchored decisions, a DesignKeys call over the
 * record-round evidence yields blocking keys, and an entity round decides over
 * shared selective keys. The final partition is scored on the official 4,500
 * labelled pairs (precision, recall, F1) and reach, next to the zero-token
 * Fellegi-Sunter base on the same pairs.
 *
 * Usage:
 *   node --import tsx benchmarks/blueprint-rounds.ts --blueprint-rounds=1
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseBilligerBoardGzip } from './lib/billiger-board.js';
import { loadCsvViaPython } from './lib/csv.js';
import {
  renderBlueprintRoundsMarkdown,
  runBlueprintRoundsArm,
  type BlueprintRoundsArmOptions,
  type RoundsDatasetKind,
} from './lib/blueprint-rounds-arm.js';
import {
  PAIRWISE_PROMPT_STYLES,
  renderPairwiseDecisionMarkdown,
  runPairwiseDecisionArm,
  type PairwisePromptStyle,
} from './lib/pairwise-decision-arm.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, 'output');

export type { RoundsDatasetKind };

/** Execution protocols the arm runs on a board: candidate lists or one prompt per pair. */
export const ROUNDS_PROTOCOLS = ['two-round', 'pairwise'] as const;

export type RoundsProtocol = (typeof ROUNDS_PROTOCOLS)[number];

/** CLI options: the two-round options plus the protocol selector. */
export type BlueprintRoundsCliOptions = BlueprintRoundsArmOptions & {
  readonly protocol: RoundsProtocol;
  readonly pairwisePromptStyle: PairwisePromptStyle;
  /** Score both record orders and average (pairwise protocol only). */
  readonly pairwiseBidirectional: boolean;
  /** Chain-of-thought switch for the pairwise scorer (DeepSeek reasoning models). */
  readonly pairwiseThinking?: 'enabled' | 'disabled';
  /** Path to a frozen identity card file (pairwise anchored styles; skips the design call). */
  readonly pairwiseCardFile?: string;
  /** Append the cross-lingual note to every pairwise prompt. */
  readonly pairwiseCrossLingual: boolean;
  /** Second-opinion framing scored only on the primary-negative pairs. */
  readonly pairwiseEscalation?: PairwisePromptStyle;
  /** Which primary rows the second opinion reads (default negative). */
  readonly pairwiseEscalationOn?: 'negative' | 'disagreement';
};

/**
 * Read a frozen identity card file for the pairwise arm.
 *
 * The card is prompt configuration, so it is stored as a file and read back
 * verbatim; an empty or whitespace-only file is a configuration error rather
 * than a silent fallback to a fresh design call.
 */
export function readPairwiseCardFile(path: string): string {
  const text = readFileSync(path, 'utf8').trim();
  if (text.length === 0) {
    throw new Error(`--blueprint-rounds-pairwise-card-file is empty: ${path}`);
  }
  return text;
}

/** Every board the two-round arm reads, in dispatch order. */
export const ROUNDS_DATASET_KINDS: readonly RoundsDatasetKind[] = [
  'wdc-block-s',
  'wdc-block-m',
  'wdc-products',
  'wdc-products-50cc',
  'wdc-products-20cc',
  'wdc-products-multi',
  'wdc-products-80cc-unseen',
  'wdc-products-80cc-halfseen',
  'wdc-products-50cc-halfseen',
  'wdc-products-20cc-halfseen',
  'wdc-products-50cc-unseen',
  'wdc-products-20cc-unseen',
  'billiger-de',
  'billiger-de-20cc',
  'billiger-de-50cc',
  'billiger-de-unseen',
  'billiger-de-en-unseen',
  'billiger-de-valid',
  'billiger-de-cross-deen',
  'billiger-de-cross-ende',
  'billiger-de-cross-enen',
  'billiger-de-cross-random',
];

/**
 * Billiger.de splits the arm reads, keyed by board kind.
 *
 * The benchmark (v1.1) publishes nine splits of corner-case ratio x unseen
 * ratio plus the cross-language release of the 80cc/050un split in five
 * language combinations (DE-DE, DE-EN, EN-DE, EN-EN and Mixed); `split` is
 * the key the download script pins, `file` is the gzipped JSON-lines file it
 * writes under `benchmarks/datasets/billiger-de`. The DE-DE file of the
 * cross-language release is the existing `80cc050un` split, so only the four
 * other combinations get a board. Every
 * split shares that directory, so the board kind selects the file rather
 * than the directory.
 */
export const BILLIGER_BOARDS: Readonly<
  Record<
    | 'billiger-de'
    | 'billiger-de-20cc'
    | 'billiger-de-50cc'
    | 'billiger-de-unseen'
    | 'billiger-de-en-unseen'
    | 'billiger-de-valid'
    | 'billiger-de-cross-deen'
    | 'billiger-de-cross-ende'
    | 'billiger-de-cross-enen'
    | 'billiger-de-cross-random',
    { split: string; file: string }
  >
> = {
  'billiger-de': { split: '80cc050un', file: 'products80cc20rnd050un_gs.json.gz' },
  'billiger-de-20cc': { split: '20cc050un', file: 'products20cc80rnd050un_gs.json.gz' },
  'billiger-de-50cc': { split: '50cc050un', file: 'products50cc50rnd050un_gs.json.gz' },
  'billiger-de-unseen': { split: '80cc100un', file: 'products80cc20rnd100un_gs.json.gz' },
  'billiger-de-en-unseen': {
    split: 'en-80cc100un',
    file: 'products_en_80cc20rnd100un_gs.json.gz',
  },
  'billiger-de-valid': {
    split: 'valid-80cc000un',
    file: 'products80cc20rnd000un_valid_small.json.gz',
  },
  'billiger-de-cross-deen': {
    split: 'cross-de-en',
    file: 'products80cc20rnd050un_gs_de_en.json.gz',
  },
  'billiger-de-cross-ende': {
    split: 'cross-en-de',
    file: 'products80cc20rnd050un_gs_en_de.json.gz',
  },
  'billiger-de-cross-enen': {
    split: 'cross-en-en',
    file: 'products80cc20rnd050un_gs_en_en.json.gz',
  },
  'billiger-de-cross-random': {
    split: 'cross-random',
    file: 'products80cc20rnd050un_gs_random.json.gz',
  },
};

/** Gzipped JSON-lines split of the Billiger.de Products benchmark (de, 80cc/050un). */
export const BILLIGER_TEST_FILE = BILLIGER_BOARDS['billiger-de'].file;

/** Directory of a board's data files; the Billiger splits share one directory. */
export function roundsDatasetDir(kind: RoundsDatasetKind): string {
  return kind in BILLIGER_BOARDS ? 'billiger-de' : kind;
}

/** Files of the multi-class (dedupe) formulation of WDC Products. */
export const MULTI_CLASS_BOARD_FILES = {
  offers: 'offers.csv',
  positives: 'positive_mapping.csv',
} as const;

/** Negative pairs drawn per multi-class board to mirror the 1:8 pair-wise ratio. */
export const MULTI_CLASS_NEGATIVES = 4_000;

/** Seed of the deterministic multi-class negative draw. */
export const MULTI_CLASS_SEED = 20261228;

export interface MultiClassBoard {
  readonly left: Record<string, string>[];
  readonly right: Record<string, string>[];
  readonly pairs: { leftId: string; rightId: string; positive: boolean }[];
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let x = state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Turn one multi-class split into the two-table pair-wise form the arm reads.
 *
 * WDC Products publishes the multi-class board over the same 1,000 offers as
 * the matching pair-wise split, grouped into 500 two-offer clusters. The
 * positive mapping names one left and one right offer per cluster, so the two
 * tables are the cluster halves and the positives are the within-cluster
 * pairs. Negatives are drawn at the pair-wise split's own 1:8 ratio from the
 * remaining left x right grid with a fixed seed, which makes the run directly
 * comparable to the pair-wise reading of the same offers.
 */
export function buildMultiClassBoard(
  offers: readonly Record<string, string>[],
  positives: readonly { id_left: string; id_right: string }[],
  options: { negatives?: number; seed?: number } = {},
): MultiClassBoard {
  const byId = new Map<string, Record<string, string>>();
  for (const offer of offers) byId.set(String(offer.id), offer);
  const leftIds: string[] = [];
  const rightIds: string[] = [];
  const seenLeft = new Set<string>();
  const seenRight = new Set<string>();
  const positivePairs: { leftId: string; rightId: string; positive: boolean }[] = [];
  const positiveKeys = new Set<string>();
  for (const pair of positives) {
    const leftId = String(pair.id_left);
    const rightId = String(pair.id_right);
    if (!byId.has(leftId) || !byId.has(rightId)) {
      throw new Error(
        `positive mapping names an offer missing from offers.csv: ${leftId}/${rightId}`,
      );
    }
    if (!seenLeft.has(leftId)) {
      seenLeft.add(leftId);
      leftIds.push(leftId);
    }
    if (!seenRight.has(rightId)) {
      seenRight.add(rightId);
      rightIds.push(rightId);
    }
    positivePairs.push({ leftId, rightId, positive: true });
    positiveKeys.add(`${leftId}:${rightId}`);
  }
  const left = leftIds.map((id) => byId.get(id)!);
  const right = rightIds.map((id) => byId.get(id)!);
  const target = Math.min(
    options.negatives ?? MULTI_CLASS_NEGATIVES,
    left.length * right.length - positivePairs.length,
  );
  const rand = mulberry32(options.seed ?? MULTI_CLASS_SEED);
  const negatives: { leftId: string; rightId: string; positive: boolean }[] = [];
  const drawn = new Set<string>();
  while (negatives.length < target) {
    const i = Math.floor(rand() * left.length);
    const j = Math.floor(rand() * right.length);
    const key = `${leftIds[i]}:${rightIds[j]}`;
    if (positiveKeys.has(key) || drawn.has(key)) continue;
    drawn.add(key);
    negatives.push({ leftId: leftIds[i]!, rightId: rightIds[j]!, positive: false });
  }
  return { left, right, pairs: [...positivePairs, ...negatives] };
}

export interface RoundsDatasetLayout {
  readonly leftFile: string;
  readonly rightFile: string;
  readonly pairsFile: string;
  readonly leftIdField: string;
  readonly rightIdField: string;
}

/**
 * File names and pair columns of each board the two-round arm reads.
 *
 * WDC Block publishes two whole tables (`tableA.csv` / `tableB.csv`) and a
 * pair split (`test.csv`) keyed `ltable_id` / `rtable_id`; WDC Products
 * publishes `left.csv` / `right.csv` and `labeled_pairs.csv` keyed `id_left` /
 * `id_right`. Both carry `brand`, `title` and `description`, so the arm runs
 * on either without a field mapping.
 */
export function roundsDatasetLayout(kind: RoundsDatasetKind): RoundsDatasetLayout {
  if (kind !== 'wdc-block-s' && kind !== 'wdc-block-m') {
    return {
      leftFile: 'left.csv',
      rightFile: 'right.csv',
      pairsFile: 'labeled_pairs.csv',
      leftIdField: 'id_left',
      rightIdField: 'id_right',
    };
  }
  return {
    leftFile: 'tableA.csv',
    rightFile: 'tableB.csv',
    pairsFile: 'test.csv',
    leftIdField: 'ltable_id',
    rightIdField: 'rtable_id',
  };
}

/** Labelled pairs of a board, dropping unlabelled rows. */
export function parseRoundsLabelledPairs(
  kind: RoundsDatasetKind,
  rows: readonly Record<string, string>[],
): { leftId: string; rightId: string; positive: boolean }[] {
  const layout = roundsDatasetLayout(kind);
  return rows
    .filter((row) => row.label === '0' || row.label === '1')
    .map((row) => ({
      leftId: String(row[layout.leftIdField]),
      rightId: String(row[layout.rightIdField]),
      positive: row.label === '1',
    }));
}

function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

function positiveInt(
  readFlag: (name: string) => string | undefined,
  name: string,
  fallback: number | undefined,
): number | undefined {
  const raw = readFlag(name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`--${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

function positiveNumber(
  readFlag: (name: string) => string | undefined,
  name: string,
): number | undefined {
  const raw = readFlag(name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`--${name} must be a positive number, got "${raw}"`);
  }
  return value;
}

function toggle(
  readFlag: (name: string) => string | undefined,
  name: string,
  fallback: boolean,
): boolean {
  const raw = readFlag(name);
  if (raw === undefined) return fallback;
  if (raw === '1' || raw === 'true' || raw === 'yes') return true;
  if (raw === '0' || raw === 'false' || raw === 'no') return false;
  throw new Error(`--${name} must be 0 or 1, got "${raw}"`);
}

/** Parse the `--blueprint-rounds*` flags; the provider key comes from the env. */
export function blueprintRoundsOptionsFromFlags(
  readFlag: (name: string) => string | undefined = flag,
  env: Readonly<Record<string, string | undefined>> = process.env,
): BlueprintRoundsCliOptions | undefined {
  const enabled = readFlag('blueprint-rounds');
  if (enabled === undefined) return undefined;
  if (!['1', 'true', 'yes'].includes(enabled.trim().toLowerCase())) {
    throw new Error('--blueprint-rounds=1 is required');
  }
  const provider = readFlag('blueprint-rounds-provider') ?? 'deepseek';
  if (provider !== 'deepseek' && provider !== 'zhipu') {
    throw new Error(`--blueprint-rounds-provider must be deepseek or zhipu, got "${provider}"`);
  }
  const keyEnv = provider === 'deepseek' ? 'DEEPSEEK_API_KEY' : 'ZHIPU_API_KEY';
  const apiKey = env[keyEnv];
  if (apiKey === undefined || apiKey.length === 0) {
    throw new Error(`${keyEnv} is required with --blueprint-rounds=1 (provider ${provider})`);
  }
  const baseUrl = readFlag('blueprint-rounds-base-url');
  const recordsPerSide = positiveInt(readFlag, 'blueprint-rounds-records-per-side', undefined);
  const neighbourK = positiveInt(readFlag, 'blueprint-rounds-k', undefined);
  const candidateCap = positiveInt(readFlag, 'blueprint-rounds-cap', undefined);
  const selectivity = positiveInt(readFlag, 'blueprint-rounds-selectivity', undefined);
  const tokenBudget = positiveInt(readFlag, 'blueprint-rounds-token-budget', undefined);
  const maxCostUSD = positiveNumber(readFlag, 'blueprint-rounds-max-cost-usd');
  const concurrency = positiveInt(readFlag, 'blueprint-rounds-concurrency', undefined);
  const decisionMaxTokens = positiveInt(
    readFlag,
    'blueprint-rounds-decision-max-tokens',
    undefined,
  );
  const decisionMaxValueChars = positiveInt(
    readFlag,
    'blueprint-rounds-decision-max-value-chars',
    undefined,
  );
  const promptStyleRaw = readFlag('blueprint-rounds-prompt-style');
  if (
    promptStyleRaw !== undefined &&
    promptStyleRaw !== 'plain' &&
    promptStyleRaw !== 'codes' &&
    promptStyleRaw !== 'full'
  ) {
    throw new Error(
      `--blueprint-rounds-prompt-style must be plain, codes or full, got "${promptStyleRaw}"`,
    );
  }
  const datasetRaw = readFlag('blueprint-rounds-dataset') ?? 'wdc-block-s';
  if (!ROUNDS_DATASET_KINDS.includes(datasetRaw as RoundsDatasetKind)) {
    throw new Error(
      `--blueprint-rounds-dataset must be one of ${ROUNDS_DATASET_KINDS.join(', ')}, got "${datasetRaw}"`,
    );
  }
  const dataset = datasetRaw as RoundsDatasetKind;
  const protocolRaw = readFlag('blueprint-rounds-protocol') ?? 'two-round';
  if (!(ROUNDS_PROTOCOLS as readonly string[]).includes(protocolRaw)) {
    throw new Error(
      `--blueprint-rounds-protocol must be one of ${ROUNDS_PROTOCOLS.join(', ')}, got "${protocolRaw}"`,
    );
  }
  const protocol = protocolRaw as RoundsProtocol;
  const pairwiseStyleRaw = readFlag('blueprint-rounds-pairwise-prompt-style') ?? 'similarity';
  if (!(PAIRWISE_PROMPT_STYLES as readonly string[]).includes(pairwiseStyleRaw)) {
    throw new Error(
      `--blueprint-rounds-pairwise-prompt-style must be one of ${PAIRWISE_PROMPT_STYLES.join(', ')}, got "${pairwiseStyleRaw}"`,
    );
  }
  const pairwisePromptStyle = pairwiseStyleRaw as PairwisePromptStyle;
  const pairwiseBidirectional = toggle(readFlag, 'blueprint-rounds-pairwise-bidirectional', false);
  const pairwiseCardFile = readFlag('blueprint-rounds-pairwise-card-file');
  const pairwiseCrossLingual = toggle(readFlag, 'blueprint-rounds-pairwise-cross-lingual', false);
  const pairwiseEscalationRaw = readFlag('blueprint-rounds-pairwise-escalation');
  if (
    pairwiseEscalationRaw !== undefined &&
    !(PAIRWISE_PROMPT_STYLES as readonly string[]).includes(pairwiseEscalationRaw)
  ) {
    throw new Error(
      `--blueprint-rounds-pairwise-escalation must be one of ${PAIRWISE_PROMPT_STYLES.join(', ')}, got "${pairwiseEscalationRaw}"`,
    );
  }
  const pairwiseEscalationOnRaw = readFlag('blueprint-rounds-pairwise-escalation-on') ?? 'negative';
  if (pairwiseEscalationOnRaw !== 'negative' && pairwiseEscalationOnRaw !== 'disagreement') {
    throw new Error(
      `--blueprint-rounds-pairwise-escalation-on must be negative or disagreement, got "${pairwiseEscalationOnRaw}"`,
    );
  }
  const pairwiseThinkingRaw = readFlag('blueprint-rounds-pairwise-thinking');
  if (
    pairwiseThinkingRaw !== undefined &&
    pairwiseThinkingRaw !== 'enabled' &&
    pairwiseThinkingRaw !== 'disabled'
  ) {
    throw new Error(
      `--blueprint-rounds-pairwise-thinking must be enabled or disabled, got "${pairwiseThinkingRaw}"`,
    );
  }
  const gateRaw = readFlag('blueprint-rounds-entity-round-gate') ?? 'always';
  if (gateRaw !== 'always' && gateRaw !== 'auto') {
    throw new Error(
      `--blueprint-rounds-entity-round-gate must be always or auto, got "${gateRaw}"`,
    );
  }
  const designRecords = positiveInt(readFlag, 'blueprint-rounds-design-records', undefined);
  const designMaxTokens = positiveInt(readFlag, 'blueprint-rounds-design-max-tokens', undefined);
  const seed = positiveInt(readFlag, 'blueprint-rounds-seed', undefined);
  const model =
    readFlag('blueprint-rounds-model') ??
    (provider === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  return {
    apiKey,
    provider,
    model,
    ...(baseUrl === undefined ? {} : { baseUrl }),
    dataset,
    ...(recordsPerSide === undefined ? {} : { recordsPerSide }),
    ...(neighbourK === undefined ? {} : { neighbourK }),
    ...(candidateCap === undefined ? {} : { candidateCap }),
    ...(selectivity === undefined ? {} : { selectivity }),
    ...(tokenBudget === undefined ? {} : { tokenBudget }),
    ...(maxCostUSD === undefined ? {} : { maxCostUSD }),
    ...(concurrency === undefined ? {} : { concurrency }),
    ...(decisionMaxTokens === undefined ? {} : { decisionMaxTokens }),
    ...(decisionMaxValueChars === undefined ? {} : { decisionMaxValueChars }),
    ...(promptStyleRaw === undefined ? {} : { promptStyle: promptStyleRaw }),
    codeHints: toggle(readFlag, 'blueprint-rounds-code-hints', true),
    structuredCard: toggle(readFlag, 'blueprint-rounds-structured-card', false),
    writeRepresentative: toggle(readFlag, 'blueprint-rounds-write-representative', false),
    pairDedupe: toggle(readFlag, 'blueprint-rounds-pair-dedupe', false),
    ...(designRecords === undefined ? {} : { designRecords }),
    ...(designMaxTokens === undefined ? {} : { designMaxTokens }),
    ...(seed === undefined ? {} : { seed }),
    includeLabelledRecords: toggle(readFlag, 'blueprint-rounds-include-labelled-records', false),
    recordRound: toggle(readFlag, 'blueprint-rounds-record-round', true),
    entityRound: toggle(readFlag, 'blueprint-rounds-entity-round', true),
    entityRoundGate: gateRaw,
    protocol,
    pairwisePromptStyle,
    pairwiseBidirectional,
    ...(pairwiseThinkingRaw === undefined ? {} : { pairwiseThinking: pairwiseThinkingRaw }),
    ...(pairwiseCardFile === undefined ? {} : { pairwiseCardFile }),
    pairwiseCrossLingual,
    ...(pairwiseEscalationRaw === undefined
      ? {}
      : {
          pairwiseEscalation: pairwiseEscalationRaw as PairwisePromptStyle,
          pairwiseEscalationOn: pairwiseEscalationOnRaw,
        }),
  };
}

async function main(): Promise<void> {
  const options = blueprintRoundsOptionsFromFlags();
  if (options === undefined) throw new Error('--blueprint-rounds=1 is required');
  const dataset = options.dataset ?? 'wdc-block-s';
  const datasetDir =
    flag('data-dir') === undefined
      ? resolve(HERE, 'datasets', roundsDatasetDir(dataset))
      : resolve(flag('data-dir')!);
  let left: Record<string, string>[];
  let right: Record<string, string>[];
  let labelledPairs: { leftId: string; rightId: string; positive: boolean }[];
  let pairsFile: string;
  if (dataset === 'wdc-products-multi') {
    const offers = loadCsvViaPython(
      resolve(datasetDir, MULTI_CLASS_BOARD_FILES.offers),
      'utf-8',
    ) as Record<string, string>[];
    const positives = loadCsvViaPython(
      resolve(datasetDir, MULTI_CLASS_BOARD_FILES.positives),
      'utf-8',
    ) as { id_left: string; id_right: string }[];
    const board = buildMultiClassBoard(offers, positives);
    left = board.left;
    right = board.right;
    labelledPairs = board.pairs;
    pairsFile = MULTI_CLASS_BOARD_FILES.positives;
  } else if (dataset in BILLIGER_BOARDS) {
    const file = BILLIGER_BOARDS[dataset as keyof typeof BILLIGER_BOARDS].file;
    const board = parseBilligerBoardGzip(readFileSync(resolve(datasetDir, file)));
    left = board.left;
    right = board.right;
    labelledPairs = board.pairs;
    pairsFile = file;
  } else {
    const layout = roundsDatasetLayout(dataset);
    left = loadCsvViaPython(resolve(datasetDir, layout.leftFile), 'utf-8');
    right = loadCsvViaPython(resolve(datasetDir, layout.rightFile), 'utf-8');
    const rows = loadCsvViaPython(resolve(datasetDir, layout.pairsFile), 'utf-8') as Array<
      Record<string, string>
    >;
    labelledPairs = parseRoundsLabelledPairs(dataset, rows);
    pairsFile = layout.pairsFile;
  }
  if (!labelledPairs.some((pair) => pair.positive)) {
    throw new Error(`no labelled positives in ${datasetDir}/${pairsFile}`);
  }
  const stem = dataset === 'wdc-block-s' ? 'wdc-block' : dataset;
  if (options.protocol === 'pairwise') {
    const outcome = await runPairwiseDecisionArm(left, right, labelledPairs, {
      apiKey: options.apiKey,
      ...(options.provider === undefined ? {} : { provider: options.provider }),
      ...(options.model === undefined ? {} : { model: options.model }),
      ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      dataset,
      promptStyle: options.pairwisePromptStyle,
      ...(options.recordsPerSide === undefined ? {} : { recordsPerSide: options.recordsPerSide }),
      includeLabelledRecords: options.includeLabelledRecords === true,
      ...(options.decisionMaxTokens === undefined ? {} : { maxTokens: options.decisionMaxTokens }),
      ...(options.maxCostUSD === undefined ? {} : { maxCostUSD: options.maxCostUSD }),
      ...(options.concurrency === undefined ? {} : { concurrency: options.concurrency }),
      ...(options.seed === undefined ? {} : { seed: options.seed }),
      bidirectional: options.pairwiseBidirectional,
      ...(options.pairwiseThinking === undefined ? {} : { thinking: options.pairwiseThinking }),
      ...(options.pairwiseCardFile === undefined
        ? {}
        : { identityCard: readPairwiseCardFile(options.pairwiseCardFile) }),
      ...(options.pairwiseCrossLingual ? { crossLingual: true } : {}),
      ...(options.pairwiseEscalation === undefined
        ? {}
        : {
            escalation: options.pairwiseEscalation,
            ...(options.pairwiseEscalationOn === undefined
              ? {}
              : { escalationOn: options.pairwiseEscalationOn }),
          }),
    });
    const out = flag('out') ?? resolve(OUTPUT_DIR, `${stem}-pairwise-decision-report`);
    mkdirSync(resolve(out, '..'), { recursive: true });
    writeFileSync(`${out}.json`, `${JSON.stringify(outcome.reading, null, 2)}\n`, 'utf8');
    const markdown = renderPairwiseDecisionMarkdown(outcome.reading);
    writeFileSync(`${out}.md`, markdown, 'utf8');
    console.log(markdown);
    return;
  }
  const outcome = await runBlueprintRoundsArm(left, right, labelledPairs, options);
  const out = flag('out') ?? resolve(OUTPUT_DIR, `${stem}-blueprint-rounds-report`);
  mkdirSync(resolve(out, '..'), { recursive: true });
  writeFileSync(`${out}.json`, `${JSON.stringify(outcome.reading, null, 2)}\n`, 'utf8');
  const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
  writeFileSync(`${out}.md`, markdown, 'utf8');
  console.log(markdown);
}

if (process.argv[1]?.endsWith('blueprint-rounds.ts')) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
