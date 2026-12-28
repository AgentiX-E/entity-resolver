/**
 * Blueprint blocking design on WDC Block small.
 *
 * One hosted design call over form-preserving pseudonymized records returns
 * the policy tuple (identity card, rules, blocking keys, entity types); the
 * blocking keys are then executed deterministically on the table pair with
 * zero further tokens and scored on pair completeness and reduction ratio.
 *
 * Usage:
 *   node --import tsx benchmarks/blueprint-blocking.ts --blueprint-blocking=1
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadCsvViaPython } from './lib/csv.js';
import { ruleDistillOptionsFromFlags } from './lib/rule-distill-arm.js';
import {
  renderBlueprintBlockingMarkdown,
  runBlueprintBlockingArm,
} from './lib/blueprint-blocking-arm.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, 'output');
const DEFAULT_DATASET_DIR = resolve(HERE, 'datasets', 'wdc-block-s');

function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

function positiveInt(name: string, fallback: number | undefined): number | undefined {
  const raw = flag(name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`--${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

async function main(): Promise<void> {
  const enabled = flag('blueprint-blocking');
  if (enabled !== '1' && enabled !== 'true' && enabled !== 'yes') {
    throw new Error('--blueprint-blocking=1 is required');
  }
  const datasetDir =
    flag('data-dir') === undefined ? DEFAULT_DATASET_DIR : resolve(flag('data-dir')!);
  const options = ruleDistillOptionsFromFlags((name) =>
    name === 'rule-distill' ? '1' : flag(name),
  );
  if (options === undefined) throw new Error('rule-distillation options are required');
  const left = loadCsvViaPython(resolve(datasetDir, 'tableA.csv'), 'utf-8');
  const right = loadCsvViaPython(resolve(datasetDir, 'tableB.csv'), 'utf-8');
  const test = loadCsvViaPython(resolve(datasetDir, 'test.csv'), 'utf-8') as Array<
    Record<string, string>
  >;
  const positives = test
    .filter((row) => Number(row.label) === 1)
    .map((row) => ({ leftId: String(row.ltable_id), rightId: String(row.rtable_id) }));
  if (positives.length === 0) throw new Error(`no labelled positives in ${datasetDir}/test.csv`);
  const recordsPerSide = positiveInt('blueprint-blocking-records-per-side', 200);
  const outcome = await runBlueprintBlockingArm(left, right, positives, {
    ...options,
    ...(recordsPerSide === undefined ? {} : { designRecordsPerSide: recordsPerSide }),
  });
  const reading = outcome.reading;
  const out = flag('out') ?? resolve(OUTPUT_DIR, 'wdc-block-blueprint-blocking-report');
  mkdirSync(resolve(out, '..'), { recursive: true });
  writeFileSync(`${out}.json`, `${JSON.stringify(reading, null, 2)}\n`, 'utf8');
  const markdown = renderBlueprintBlockingMarkdown(reading);
  writeFileSync(`${out}.md`, markdown, 'utf8');
  console.log(markdown);
}

if (process.argv[1]?.endsWith('blueprint-blocking.ts')) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
