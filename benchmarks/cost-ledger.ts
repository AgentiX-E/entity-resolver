/**
 * Cost ledger over the benchmark reports in `benchmarks/output`.
 *
 * Every arm writes a JSON report with `costUSD` and, since i151, a UTC
 * `generatedAt`. A per-round number that is never summed is how a day of
 * experiments reached $50 unseen, so this tool answers the two questions a
 * report cannot answer alone: what did today cost, and what did each day cost.
 *
 * Usage:
 *   node --import tsx benchmarks/cost-ledger.ts [--since=2026-12-29] [--dir=path]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, 'output');

export interface LedgerEntry {
  readonly file: string;
  /** UTC timestamp of the run; falls back to the file's mtime when absent. */
  readonly at: string;
  readonly costUSD: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
}

export interface LedgerDay {
  /** UTC day, `YYYY-MM-DD`. */
  readonly day: string;
  readonly runs: number;
  readonly costUSD: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
}

export interface Ledger {
  readonly days: readonly LedgerDay[];
  readonly runs: number;
  readonly costUSD: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
}

/** Group entries into UTC days, sorted ascending, with a grand total. */
export function summariseLedger(entries: readonly LedgerEntry[]): Ledger {
  const byDay = new Map<
    string,
    { runs: number; costUSD: number; prompt: number; completion: number }
  >();
  let runs = 0;
  let costUSD = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  for (const entry of entries) {
    const day = entry.at.slice(0, 10);
    const bucket = byDay.get(day) ?? { runs: 0, costUSD: 0, prompt: 0, completion: 0 };
    bucket.runs += 1;
    bucket.costUSD += entry.costUSD;
    bucket.prompt += entry.promptTokens;
    bucket.completion += entry.completionTokens;
    byDay.set(day, bucket);
    runs += 1;
    costUSD += entry.costUSD;
    promptTokens += entry.promptTokens;
    completionTokens += entry.completionTokens;
  }
  const days = [...byDay.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([day, bucket]) => ({
      day,
      runs: bucket.runs,
      costUSD: Number(bucket.costUSD.toFixed(6)),
      promptTokens: bucket.prompt,
      completionTokens: bucket.completion,
    }));
  return {
    days,
    runs,
    costUSD: Number(costUSD.toFixed(6)),
    promptTokens,
    completionTokens,
  };
}

/** Read every report-shaped JSON file in a directory into ledger entries. */
export function readLedgerEntries(directory: string): LedgerEntry[] {
  const entries: LedgerEntry[] = [];
  for (const name of readdirSync(directory).sort()) {
    if (!name.endsWith('.json')) continue;
    const path = resolve(directory, name);
    let report: Record<string, unknown>;
    try {
      report = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (typeof report.costUSD !== 'number') continue;
    const generatedAt = report.generatedAt;
    const at =
      typeof generatedAt === 'string' && !Number.isNaN(Date.parse(generatedAt))
        ? generatedAt
        : statSync(path).mtime.toISOString();
    entries.push({
      file: name,
      at,
      costUSD: report.costUSD,
      promptTokens: typeof report.promptTokens === 'number' ? report.promptTokens : 0,
      completionTokens: typeof report.completionTokens === 'number' ? report.completionTokens : 0,
    });
  }
  return entries;
}

/** Render a ledger as a plain-text table with an optional day filter. */
export function renderLedger(ledger: Ledger, since?: string): string {
  const days = since === undefined ? ledger.days : ledger.days.filter((day) => day.day >= since);
  const lines = ['day        runs      costUSD    promptTok  completionTok'];
  for (const day of days) {
    lines.push(
      `${day.day}  ${String(day.runs).padStart(4)}  ${day.costUSD.toFixed(6).padStart(10)}  ${String(day.promptTokens).padStart(10)}  ${String(day.completionTokens).padStart(13)}`,
    );
  }
  const totalCost = days.reduce((sum, day) => sum + day.costUSD, 0);
  const totalRuns = days.reduce((sum, day) => sum + day.runs, 0);
  lines.push(`total      ${String(totalRuns).padStart(4)}  ${totalCost.toFixed(6).padStart(10)}`);
  return lines.join('\n');
}

function flag(argv: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

/** Read a directory (default `benchmarks/output`) and render its ledger. */
export function runLedgerCli(argv: readonly string[] = []): string {
  const dirFlag = flag(argv, 'dir');
  const directory = dirFlag === undefined ? OUTPUT_DIR : resolve(dirFlag);
  return renderLedger(summariseLedger(readLedgerEntries(directory)), flag(argv, 'since'));
}

if (process.argv[1]?.endsWith('cost-ledger.ts')) {
  console.log(runLedgerCli(process.argv.slice(2)));
}
