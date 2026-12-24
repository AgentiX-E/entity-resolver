/**
 * Bounded LLM escalation entry point.
 *
 * Runs the shipped boundary gate on the multi-class WDC Products ambiguous
 * band under an explicit pair count and token budget, and writes
 * `benchmarks/output/escalation-report.{json,md}`. A run without an API key
 * refuses unless `--dry-run` is given, so a budget is never guessed.
 *
 * Usage:
 *   node --import tsx benchmarks/escalation.ts --dry-run
 *   DEEPSEEK_API_KEY=... node --import tsx benchmarks/escalation.ts \
 *     --datasets=WDC-Products-Multi-20cc-Unseen --pairs=200 --budget=150000
 */
import {
  ESCALATION_DATASETS,
  runEscalationStudy,
  writeEscalationReport,
} from './suites/escalation.js';
import type { EscalationProvider } from './suites/escalation.js';

function argValue(prefix: string): string | undefined {
  const hit = process.argv.find((value) => value.startsWith(prefix));
  return hit === undefined ? undefined : hit.slice(prefix.length);
}

const datasetArg = argValue('--datasets=');
const datasets =
  datasetArg === undefined ? ESCALATION_DATASETS : datasetArg.split(',').filter(Boolean);
const dryRun = process.argv.includes('--dry-run');
const pairs = argValue('--pairs=');
const budget = argValue('--budget=');
const maxTokens = argValue('--max-tokens=');
const model = argValue('--model=');
const provider = argValue('--provider=');
const mergePolicy = argValue('--merge-policy=');

function parsePairs(value: string): number | number[] {
  const parts = value.split(',').filter(Boolean).map(Number);
  return parts.length === 1 ? parts[0]! : parts;
}

try {
  const { rows } = await runEscalationStudy({
    datasets,
    dryRun,
    ...(pairs === undefined ? {} : { pairsPerRun: parsePairs(pairs) }),
    ...(budget === undefined ? {} : { tokenBudget: Number(budget) }),
    ...(maxTokens === undefined ? {} : { maxTokensPerPair: Number(maxTokens) }),
    ...(model === undefined ? {} : { model }),
    ...(provider === undefined ? {} : { provider: provider as EscalationProvider }),
    ...(mergePolicy === undefined ? {} : { mergePolicy: mergePolicy as 'connected' | 'unique' }),
    ...(process.env['DEEPSEEK_API_KEY'] === undefined
      ? {}
      : { apiKey: process.env['DEEPSEEK_API_KEY'] }),
  });
  if (!dryRun) {
    writeEscalationReport(rows);
    console.log('wrote benchmarks/output/escalation-report.{json,md}');
  }
} catch (error) {
  console.error(
    `\nEscalation study failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
