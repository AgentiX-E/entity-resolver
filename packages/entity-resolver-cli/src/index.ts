// @agentix-e/entity-resolver-cli — CLI entry point.
// Command-line tool for entity resolver deduplication, matching, and diagnostics.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { BenchmarkResult } from '@agentix-e/entity-resolver-core';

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
    console.error('Usage: entity-resolver dedupe <file.csv> [--threshold N]');
    process.exitCode = 1;
    return;
  }
  try {
    const records = readCsvFile(file);
    const threshold = parseFloatFlag(args, '--threshold') ?? 0.5;
    const { runPipeline, autoConfigure } = await import('@agentix-e/entity-resolver-core');
    const auto = autoConfigure(records);
    const result = await runPipeline(records, { ...auto.config, matchThreshold: threshold });
    console.log(`Records: ${result.statistics.totalRecords}`);
    console.log(`Clusters: ${result.statistics.totalClusters}`);
    console.log(`Match rate: ${(result.statistics.matchRate * 100).toFixed(1)}%`);
    console.log(`Time: ${result.statistics.executionTimeMs}ms`);
  } catch (err) {
    console.error(errorMessage(err));
    process.exitCode = 1;
  }
}

async function cmdMatch(args: string[]): Promise<void> {
  const [leftFile, rightFile] = args;
  if (!leftFile || !rightFile) {
    console.error('Usage: entity-resolver match <left.csv> <right.csv> [--threshold N]');
    process.exitCode = 1;
    return;
  }
  try {
    const left = readCsvFile(leftFile);
    const right = readCsvFile(rightFile);
    const threshold = parseFloatFlag(args, '--threshold') ?? 0.5;
    const { linkRecords, autoConfigure } = await import('@agentix-e/entity-resolver-core');
    const auto = autoConfigure([...left, ...right]);
    const result = await linkRecords(left, right, { ...auto.config, matchThreshold: threshold });
    console.log(`Cross pairs: ${result.crossPairs.length}`);
    console.log(`Match rate: ${result.statistics.matchRate}`);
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
    const { gazetteerMatch, autoConfigure } = await import('@agentix-e/entity-resolver-core');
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
    const { runAllBenchmarks, formatBenchmarkReport } =
      await import('@agentix-e/entity-resolver-core');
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
    const { autoConfigure } = await import('@agentix-e/entity-resolver-core');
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
    const { extract } = await import('@agentix-e/entity-resolver-extract');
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

function parseStringFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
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

  dedupe <file> [--threshold N]     Deduplicate records in a CSV/JSON file
  match <left> <right> [--threshold N]  Cross-dataset record linkage
  link <left> <right> [--threshold N]   Alias for match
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
  _scriptPath.includes('/entity-resolver-cli/') ||
  _scriptPath.includes('\\entity-resolver-cli\\') ||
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
