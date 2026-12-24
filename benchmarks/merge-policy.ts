/**
 * Merge-policy study entry point.
 *
 * Runs connected components against greedy one-to-one matching on the nine
 * WDC Products multi-class cells through the shipped SQL pipeline and writes
 * `benchmarks/output/merge-policy-report.{json,md}`. Zero provider calls.
 *
 * Usage:
 *   node --import tsx benchmarks/merge-policy.ts
 */
import { runMergePolicyStudy, writeMergePolicyReport } from './suites/merge-policy.js';

function argValue(prefix: string): string | undefined {
  const hit = process.argv.find((value) => value.startsWith(prefix));
  return hit === undefined ? undefined : hit.slice(prefix.length);
}

const datasetArg = argValue('--datasets=');
const datasets = datasetArg === undefined ? undefined : datasetArg.split(',').filter(Boolean);

try {
  const { rows } = await runMergePolicyStudy(datasets === undefined ? {} : { datasets });
  writeMergePolicyReport(rows);
  console.log('wrote benchmarks/output/merge-policy-report.{json,md}');
} catch (error) {
  console.error(
    `Merge-policy study failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
