#!/usr/bin/env node
// @agentix-e/entity-resolver/cli — CLI entry point.
// Command-line tool for entity resolver deduplication, matching, and diagnostics.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { BenchmarkResult } from '../index.js';
import type { BoundaryGateConfig, BoundaryGateReport } from '../pipeline/boundary-gate.js';

// TUI Diagnostics
export {
  renderWaterfallTUI,
  renderHistogramTUI,
  renderMuTableTUI,
  renderClusterTreeTUI,
  renderThresholdTUI,
  renderNavHint,
} from './tui/renderers.js';

/**
 * Render a thrown value as a single-line message for stderr.
 *
 * Shared by every command so failure output stays consistent and the
 * `instanceof` check lives in exactly one place.
 */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Parse a CSV file into records. Handles quoted fields. */
function readCsvFile(path: string): Record<string, unknown>[] {
  const text = readFileSync(path, 'utf-8');
  const lines = text.trim().split('\n');
  if (lines.length < 2) throw new Error(`Empty or invalid CSV: ${path}`);
  const headers = parseCsvLine(lines[0]!);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const rec: Record<string, unknown> = {};
    for (let j = 0; j < headers.length; j++) {
      rec[headers[j]!] = values[j] ?? '';
    }
    return rec;
  });
}

/** Parse a single CSV line handling quoted fields. */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += c;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Collaborators that embedding callers (and tests) may substitute.
 *
 * The benchmark runner is a seam because the real suite executes every
 * benchmark dataset — minutes of work that does not belong in a unit test.
 */
export interface CliDependencies {
  /** Runs the benchmark suite. Defaults to the core runner over all datasets. */
  readonly runAllBenchmarks?: () => Promise<{ readonly results: readonly BenchmarkResult[] }>;
}

/**
 * CLI entry point — called when the package is invoked as a command.
 */
export async function main(
  args: string[] = process.argv.slice(2),
  dependencies: CliDependencies = {},
): Promise<void> {
  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    printHelp();
    return;
  }

  const command = args[0]!;

  switch (command) {
    case 'health': {
      cmdHealth();
      return;
    }
    case 'help':
      printHelp();
      return;
    case 'dedupe':
      return cmdDedupe(args.slice(1));
    case 'match':
      return cmdMatch(args.slice(1));
    case 'link':
      return cmdMatch(args.slice(1)); // alias
    case 'gazetteer':
      return cmdGazetteer(args.slice(1));
    case 'benchmark':
      return cmdBenchmark(args.slice(1), dependencies);
    case 'autoconfigure':
      return cmdAutoconfigure(args.slice(1));
    case 'extract':
      return cmdExtract(args.slice(1));
    default:
      console.error(`Unknown command: ${command}`);
      console.error('Run `entity-resolver --help` for usage information.');
      process.exitCode = 1;
  }
}

function cmdHealth(): void {
  console.log('Entity Resolver CLI — operational');
  console.log(`Node.js ${process.version}`);
}

async function cmdDedupe(args: string[]): Promise<void> {
  const file = args[0];
  if (!file) {
    console.error('Usage: entity-resolver dedupe <file.csv> [--threshold N] [--use-llm]');
    process.exitCode = 1;
    return;
  }
  try {
    const records = readCsvFile(file);
    const threshold = parseFloatFlag(args, '--threshold') ?? 0.5;
    const boundaryGate = await gateConfigFromArgs(args);
    const { runPipeline, autoConfigure } = await import('../index.js');
    const auto = autoConfigure(records);
    const result = await runPipeline(records, {
      ...auto.config,
      matchThreshold: threshold,
      ...(boundaryGate === undefined ? {} : { boundaryGate }),
    });
    console.log(`Records: ${result.statistics.totalRecords}`);
    console.log(`Clusters: ${result.statistics.totalClusters}`);
    console.log(`Match rate: ${(result.statistics.matchRate * 100).toFixed(1)}%`);
    console.log(`Time: ${result.statistics.executionTimeMs}ms`);
    logGateSummary(result.boundaryGate);
  } catch (err) {
    console.error(errorMessage(err));
    process.exitCode = 1;
  }
}

async function cmdMatch(args: string[]): Promise<void> {
  const [leftFile, rightFile] = args;
  if (!leftFile || !rightFile) {
    console.error(
      'Usage: entity-resolver match <left.csv> <right.csv> [--threshold N] [--use-llm]',
    );
    process.exitCode = 1;
    return;
  }
  try {
    const left = readCsvFile(leftFile);
    const right = readCsvFile(rightFile);
    const threshold = parseFloatFlag(args, '--threshold') ?? 0.5;
    const boundaryGate = await gateConfigFromArgs(args);
    const { linkRecords, autoConfigure } = await import('../index.js');
    const auto = autoConfigure([...left, ...right]);
    const result = await linkRecords(left, right, {
      ...auto.config,
      matchThreshold: threshold,
      ...(boundaryGate === undefined ? {} : { boundaryGate }),
    });
    console.log(`Cross pairs: ${result.crossPairs.length}`);
    console.log(`Match rate: ${result.statistics.matchRate}`);
    logGateSummary(result.boundaryGate);
  } catch (err) {
    console.error(errorMessage(err));
    process.exitCode = 1;
  }
}

async function cmdGazetteer(args: string[]): Promise<void> {
  const [queryFile, indexFile] = args;
  if (!queryFile || !indexFile) {
    console.error('Usage: entity-resolver gazetteer <query.csv> <index.csv> [--threshold N]');
    process.exitCode = 1;
    return;
  }
  try {
    const queries = readCsvFile(queryFile);
    const index = readCsvFile(indexFile);
    const threshold = parseFloatFlag(args, '--threshold') ?? 0.5;
    const { gazetteerMatch, autoConfigure } = await import('../index.js');
    const auto = autoConfigure([...queries, ...index]);
    const result = await gazetteerMatch(queries, index, {
      ...auto.config,
      matchThreshold: threshold,
    });
    console.log(`Matches: ${result.queryToIndexMatches.length}`);
  } catch (err) {
    console.error(errorMessage(err));
    process.exitCode = 1;
  }
}

async function cmdBenchmark(args: string[], dependencies: CliDependencies): Promise<void> {
  const datasetFilter = args[0];
  try {
    const { runAllBenchmarks, formatBenchmarkReport } = await import('../index.js');
    // Direct reference (no wrapper) so the default path adds no extra closure.
    const runSuite = dependencies.runAllBenchmarks ?? runAllBenchmarks;
    const { results } = await runSuite();
    const filtered = datasetFilter
      ? results.filter((r) => r.dataset.includes(datasetFilter))
      : results;
    console.log(formatBenchmarkReport([...filtered]));
  } catch (err) {
    console.error(errorMessage(err));
    process.exitCode = 1;
  }
}

async function cmdAutoconfigure(args: string[]): Promise<void> {
  const file = args[0];
  if (!file) {
    console.error('Usage: entity-resolver autoconfigure <file.csv>');
    process.exitCode = 1;
    return;
  }
  try {
    const records = readCsvFile(file);
    const { autoConfigure } = await import('../index.js');
    const result = autoConfigure(records);
    console.log('Detected fields:');
    for (const f of result.fields) {
      console.log(`  ${f.name} → ${f.semanticType} (cardinality: ${f.cardinality})`);
    }
    console.log(`\nComparisons: ${result.config.comparisons.length}`);
    console.log(`Threshold: ${result.config.matchThreshold}`);
  } catch (err) {
    console.error(errorMessage(err));
    process.exitCode = 1;
  }
}

async function cmdExtract(args: string[]): Promise<void> {
  const textIdx = args.indexOf('--text');
  const text = textIdx >= 0 && textIdx + 1 < args.length ? args[textIdx + 1] : null;

  if (!text) {
    console.error(
      'Usage: entity-resolver extract --text "<text>" [--intent <intent>] [--fields field:type,...]',
    );
    console.error(
      'Example: entity-resolver extract --text "明天下午3点开会" --fields time:time,date:date,title:string',
    );
    process.exitCode = 1;
    return;
  }

  try {
    const { extract } = await import('../extract/index.js');
    const intent = parseStringFlag(args, '--intent');

    // Parse --fields flag: "time:time,date:date,title:string"
    const fieldsRaw = parseStringFlag(args, '--fields');
    let fields: { name: string; type: string }[];
    if (fieldsRaw) {
      fields = fieldsRaw
        .split(',')
        .map((entry) => {
          // `name` or `name:type`; a missing type defaults to string.
          const separator = entry.indexOf(':');
          const name = (separator === -1 ? entry : entry.slice(0, separator)).trim();
          const declared = separator === -1 ? '' : entry.slice(separator + 1).trim();
          return { name, type: declared === '' ? 'string' : declared };
        })
        .filter((field) => field.name.length > 0);
      if (fields.length === 0) {
        throw new Error('No usable fields in --fields; expected "name:type,name:type"');
      }
    } else {
      // Default fields for general extraction
      fields = [{ name: 'text', type: 'string' }];
    }

    const result = extract(text, fields, intent ? { intent } : {});

    console.log(
      JSON.stringify(
        {
          values: result.values,
          provenance: result.provenance,
          confidence: result.confidence,
        },
        null,
        2,
      ),
    );
  } catch (err) {
    console.error(errorMessage(err));
    process.exitCode = 1;
  }
}

/** Report what the boundary gate read and spent, when one ran. */
function logGateSummary(gate: BoundaryGateReport | undefined): void {
  if (gate === undefined) return;
  // A neutral re-ask abstains; saying so next to `recovered` keeps a provider
  // failure from reading like a model that looked and declined.
  const neutral = (counts: readonly [string, number][]): string => {
    const parts = counts
      .filter(([, count]) => count > 0)
      .map(([label, count]) => `${count} ${label}`);
    return parts.length === 0 ? '' : ` (${parts.join(', ')} neutral)`;
  };
  const second =
    gate.secondOpinionEvaluated > 0
      ? `, ${gate.secondOpinionEvaluated} re-asked, ${gate.secondOpinionRecovered} recovered` +
        neutral([
          ['unparseable', gate.secondOpinionUnparseable],
          ['circuit-open', gate.secondOpinionCircuitOpen],
          ['failed', gate.secondOpinionRequestFailed],
          ['declined', gate.secondOpinionDeclined],
        ])
      : '';
  const review =
    gate.reviewerEvaluated > 0
      ? `, ${gate.reviewerEvaluated} reviewed, ${gate.reviewerRecovered} recovered` +
        neutral([
          ['unparseable', gate.reviewerUnparseable],
          ['circuit-open', gate.reviewerCircuitOpen],
          ['failed', gate.reviewerRequestFailed],
          ['declined', gate.reviewerDeclined],
        ])
      : '';
  console.log(
    `Boundary gate: ${gate.evaluated} pairs read, ${gate.rejected} rejected, ${gate.promoted} promoted${second}${review}, $${gate.costUSD.toFixed(6)}`,
  );
}

/** Read a boolean switch: a bare `--flag` enables it, `--flag=false` disables it. */
function parseSwitchFlag(args: string[], flag: string): boolean {
  let enabled = false;
  for (const arg of args) {
    if (arg === flag) {
      enabled = true;
      continue;
    }
    if (!arg.startsWith(`${flag}=`)) continue;
    const value = arg
      .slice(flag.length + 1)
      .trim()
      .toLowerCase();
    if (value === '1' || value === 'true' || value === 'yes') enabled = true;
    else if (value === '0' || value === 'false' || value === 'no') enabled = false;
    else throw new Error(`${flag} must be true/false, got "${value}"`);
  }
  return enabled;
}

/** Read a positive integer flag, failing loudly on anything else. */
function parsePositiveIntFlag(args: string[], flag: string): number | undefined {
  const raw = parseStringFlag(args, flag);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${flag} must be a positive integer, got "${raw}"`);
  }
  return value;
}

/** Read a non-negative integer flag, failing loudly on anything else. */
function parseNonNegativeIntFlag(args: string[], flag: string): number | undefined {
  const raw = parseStringFlag(args, flag);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${flag} must be a non-negative integer, got "${raw}"`);
  }
  return value;
}

/**
 * Build the boundary gate from CLI flags.
 *
 * Off unless `--use-llm` is passed. The key is injected from
 * `DEEPSEEK_API_KEY` — never from a flag, so it stays out of shell history and
 * process listings — and every limit defaults to the shipped, measured values
 * so the CLI and the library cannot drift apart.
 */
async function gateConfigFromArgs(args: string[]): Promise<BoundaryGateConfig | undefined> {
  if (!parseSwitchFlag(args, '--use-llm')) return undefined;
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (apiKey === undefined || apiKey.trim().length === 0) {
    throw new Error('--use-llm requires DEEPSEEK_API_KEY in the environment');
  }
  const { DEFAULT_GATE_TOKEN_BUDGET, DEFAULT_MAX_TOKENS_PER_PAIR, DEFAULT_PAIRS_PER_RUN } =
    await import('../pipeline/boundary-gate.js');
  const model = parseStringFlag(args, '--llm-model');
  const pairsPerRun = parsePositiveIntFlag(args, '--gate-pairs');
  const belowPairs = parseNonNegativeIntFlag(args, '--gate-below');
  const tokenBudget = parsePositiveIntFlag(args, '--gate-budget');
  const maxTokensPerPair = parsePositiveIntFlag(args, '--gate-max-tokens');
  const pairsPerPrompt = parsePositiveIntFlag(args, '--gate-batch');
  const promotionThreshold = parseFractionFlag(args, '--gate-promotion-threshold');
  const secondOpinion = parseSwitchFlag(args, '--gate-second-opinion');
  const secondOpinionThreshold = parseFractionFlag(args, '--gate-second-opinion-threshold');
  const secondOpinionBaseFloor = parseFractionFlag(args, '--gate-second-opinion-floor');
  const reviewer = parseSwitchFlag(args, '--gate-reviewer');
  const reviewerThreshold = parseFractionFlag(args, '--gate-reviewer-threshold');
  const reviewerBaseFloor = parseFractionFlag(args, '--gate-reviewer-floor');
  const reviewerModel = parseStringFlag(args, '--gate-reviewer-model');
  // An independent reviewer is another vendor's model and authenticates with
  // its own key; the first pass's DeepSeek key is never reused for it.
  const reviewerKey = process.env.ZHIPU_API_KEY;
  if (reviewer && (reviewerKey === undefined || reviewerKey.trim().length === 0)) {
    throw new Error('--gate-reviewer requires ZHIPU_API_KEY in the environment');
  }
  return {
    apiKey,
    provider: 'deepseek',
    pairsPerRun: pairsPerRun ?? DEFAULT_PAIRS_PER_RUN,
    maxTokensPerPair: maxTokensPerPair ?? DEFAULT_MAX_TOKENS_PER_PAIR,
    tokenBudget: tokenBudget ?? DEFAULT_GATE_TOKEN_BUDGET,
    ...(model === undefined ? {} : { model }),
    ...(belowPairs === undefined ? {} : { belowPairs }),
    ...(promotionThreshold === undefined ? {} : { promotionThreshold }),
    ...(pairsPerPrompt === undefined ? {} : { pairsPerPrompt }),
    ...(secondOpinion ? { secondOpinion: true } : {}),
    ...(secondOpinionThreshold === undefined ? {} : { secondOpinionThreshold }),
    ...(secondOpinionBaseFloor === undefined ? {} : { secondOpinionBaseFloor }),
    ...(reviewer && reviewerKey !== undefined
      ? { reviewer: true, reviewerProvider: 'zhipu' as const, reviewerApiKey: reviewerKey }
      : {}),
    ...(reviewerThreshold === undefined ? {} : { reviewerThreshold }),
    ...(reviewerBaseFloor === undefined ? {} : { reviewerBaseFloor }),
    ...(reviewerModel === undefined ? {} : { reviewerModel }),
  };
}

function parseStringFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

/** Read a flag in [0, 1], failing loudly on anything else. */
function parseFractionFlag(args: string[], flag: string): number | undefined {
  const raw = parseStringFlag(args, flag);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${flag} must be a number between 0 and 1, got "${raw}"`);
  }
  return value;
}

function parseFloatFlag(args: string[], flag: string): number | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    const val = parseFloat(args[idx + 1]!);
    return Number.isNaN(val) ? undefined : val;
  }
  return undefined;
}

function printHelp(): void {
  console.log(`Entity Resolver CLI

Usage: entity-resolver <command> [options]

Commands:
  health                    Check CLI health and Node.js version
  help                      Show this help message

  dedupe <file> [--threshold N] [--use-llm]     Deduplicate records in a CSV/JSON file
  match <left> <right> [--threshold N] [--use-llm]  Cross-dataset record linkage
  link <left> <right> [--threshold N] [--use-llm]   Alias for match
  gazetteer <query> <index> [--threshold N]  Gazetteer matching
  benchmark [dataset]               Run benchmarks (all or specific)
  autoconfigure <file>             Auto-detect field semantics
  extract --text "<text>" [options]  Extract entities from unstructured text

Extract options:
  --text "<text>"       Input text to extract entities from
  --fields field:type   Comma-separated field descriptors (e.g. time:time,date:date)
  --intent <intent>     Intent name for enhanced extraction (e.g. alarm, reminder)

Options:
  --threshold N    Match threshold (0-1, default 0.5)

LLM options (dedupe, match):
  --use-llm             Enable the bounded LLM boundary gate; reads DEEPSEEK_API_KEY
                        from the environment and spends zero tokens when absent
  --llm-model <id>      Model id for the gate (default: the provider's chat model)
  --gate-pairs N        Boundary pairs read per run (default: 800)
  --gate-below N        Strongest pairs below the cut to read as well (default: 0)
  --gate-promotion-threshold N
                        Verdict needed to promote a below-cut pair (0.5-1, default: 0.9)
  --gate-budget N       Total token ceiling for the run (default: 800000)
  --gate-max-tokens N   Completion token cap per pair (default: 900)
  --gate-batch N        Pairs per prompt (default: 1)
  --gate-second-opinion Re-ask above-cut rejections with the conflict prompt (default: off)
  --gate-second-opinion-threshold N
                        Verdict a second opinion needs to keep a rejected pair (default: 0.5)
  --gate-second-opinion-floor N
                        Only re-ask rejections whose base probability is >= N (default: 0.999;
                        0 re-asks every rejection)
  --gate-reviewer       Re-ask above-cut rejections with an independent Zhipu GLM reviewer
                        (default: off; reads ZHIPU_API_KEY from the environment)
  --gate-reviewer-model <id>
                        Model id for the reviewer (default: glm-4.7-flash, free)
  --gate-reviewer-threshold N
                        Verdict the reviewer needs to keep a rejected pair (default: 0.5)
  --gate-reviewer-floor N
                        Only review rejections whose base probability is >= N (default: 0.9)

TUI Renderers (imported programmatically):
  renderWaterfallTUI    Render match weight waterfall chart
  renderHistogramTUI    Render match weight distribution histogram
  renderMuTableTUI      Render m/u parameter table
  renderClusterTreeTUI  Render cluster tree explorer
  renderThresholdTUI    Render threshold selection UI
  renderNavHint         Render navigation hint line
`);
}

// Wire up as CLI when executed directly.
// Uses process.argv[1] to detect CLI invocation. This works because:
// - npm bin symlinks or npx both invoke the resolved dist/index.js path
// - When imported as a library (e.g., `import { main } from '...'`), argv[1] won't match
// The binary name is "entity-resolver" per package.json bin field.
const _scriptPath = process.argv[1] ?? '';
const _modulePath = fileURLToPath(import.meta.url);
const _isCliInvocation =
  _scriptPath.includes('/dist/cli/') ||
  _scriptPath.includes('\\dist\\cli\\') ||
  _scriptPath === _modulePath ||
  _scriptPath.endsWith('/entity-resolver') ||
  _scriptPath.endsWith('\\entity-resolver');

/**
 * Report a fatal error on stderr and terminate with exit code 1.
 *
 * Exported so the bootstrap can be exercised without ending the test process.
 */
export function reportFatal(reason: unknown, prefix?: string): void {
  const message = reason instanceof Error ? reason.message : String(reason);
  console.error(prefix === undefined ? message : `${prefix} ${message}`);
  process.exit(1);
}

/** Process-level handler for rejections nobody awaited. */
export function handleUnhandledRejection(reason: unknown): void {
  reportFatal(reason, 'Unhandled rejection:');
}

if (_isCliInvocation) {
  // Shebang-compatible failure path: catches errors raised before main()
  // finishes (including rejections that escape it).
  process.on('unhandledRejection', handleUnhandledRejection);
  main().catch(reportFatal);
}
