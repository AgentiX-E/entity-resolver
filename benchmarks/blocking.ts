/**
 * Blocking board entry point (WDC Block small).
 *
 * Writes `benchmarks/output/blocking-report.{json,md}` and exits non-zero on a
 * failure so a workflow can gate on a board that actually completed.
 *
 * Usage:
 *   node --import tsx benchmarks/blocking.ts
 */
import { runAndWriteBlockingSuite } from './suites/blocking.js';

try {
  const report = await runAndWriteBlockingSuite();
  console.log(
    `Blocking board: ${report.variants[0]!.candidates.toLocaleString('en-US')} candidates, ` +
      `recall ${report.variants[0]!.recall.toFixed(4)}, end-to-end F1 ${report.shippedEndToEnd.f1.toFixed(4)}`,
  );
} catch (error) {
  console.error(
    `\nBlocking board failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
