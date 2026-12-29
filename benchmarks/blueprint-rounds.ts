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
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadCsvViaPython } from './lib/csv.js';
import {
  renderBlueprintRoundsMarkdown,
  runBlueprintRoundsArm,
  type BlueprintRoundsArmOptions,
  type RoundsDatasetKind,
} from './lib/blueprint-rounds-arm.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, 'output');

export type { RoundsDatasetKind };

/** Every board the two-round arm reads, in dispatch order. */
export const ROUNDS_DATASET_KINDS: readonly RoundsDatasetKind[] = [
  'wdc-block-s',
  'wdc-products',
  'wdc-products-50cc',
  'wdc-products-20cc',
];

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
  if (kind !== 'wdc-block-s') {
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
): BlueprintRoundsArmOptions | undefined {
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
    recordRound: toggle(readFlag, 'blueprint-rounds-record-round', true),
    entityRound: toggle(readFlag, 'blueprint-rounds-entity-round', true),
    entityRoundGate: gateRaw,
  };
}

async function main(): Promise<void> {
  const options = blueprintRoundsOptionsFromFlags();
  if (options === undefined) throw new Error('--blueprint-rounds=1 is required');
  const dataset = options.dataset ?? 'wdc-block-s';
  const layout = roundsDatasetLayout(dataset);
  const datasetDir =
    flag('data-dir') === undefined
      ? resolve(HERE, 'datasets', dataset)
      : resolve(flag('data-dir')!);
  const left = loadCsvViaPython(resolve(datasetDir, layout.leftFile), 'utf-8');
  const right = loadCsvViaPython(resolve(datasetDir, layout.rightFile), 'utf-8');
  const rows = loadCsvViaPython(resolve(datasetDir, layout.pairsFile), 'utf-8') as Array<
    Record<string, string>
  >;
  const labelledPairs = parseRoundsLabelledPairs(dataset, rows);
  if (!labelledPairs.some((pair) => pair.positive)) {
    throw new Error(`no labelled positives in ${datasetDir}/${layout.pairsFile}`);
  }
  const outcome = await runBlueprintRoundsArm(left, right, labelledPairs, options);
  const out =
    flag('out') ??
    resolve(
      OUTPUT_DIR,
      dataset === 'wdc-block-s'
        ? 'wdc-block-blueprint-rounds-report'
        : `${dataset}-blueprint-rounds-report`,
    );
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
