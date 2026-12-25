/**
 * Classic blocking board entry point (Abt-Buy, Amazon-Google).
 *
 * Writes `benchmarks/output/blocking-classic-report.{json,md}` and exits
 * non-zero on a failure so a workflow can gate on a board that completed.
 *
 * Usage:
 *   node --import tsx benchmarks/blocking-classic.ts
 */
import { runAndWriteClassicBlockingSuite } from './suites/blocking-classic.js';

try {
  const report = await runAndWriteClassicBlockingSuite();
  for (const ds of report.datasets) {
    const shipped = ds.rows[0]!;
    console.log(
      `Classic blocking board ${ds.name}: shipped ${shipped.candidates.toLocaleString('en-US')} candidates, ` +
        `recall ${shipped.recall.toFixed(4)} (${shipped.positiveHits}/${shipped.positivePairs})`,
    );
  }
} catch (error) {
  console.error(
    `\nClassic blocking board failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
