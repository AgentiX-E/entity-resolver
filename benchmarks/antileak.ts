/**
 * Anti-leakage synthetic board entry point.
 *
 * Writes `benchmarks/output/antileak-report.{json,md}` and exits non-zero on a
 * failed generation, audit or run, so the workflow can gate on a board that
 * actually completed.
 *
 * Usage:
 *   node --import tsx benchmarks/antileak.ts
 */
import { runAndWriteAntiLeakSuite } from './suites/antileak.js';

try {
  await runAndWriteAntiLeakSuite();
} catch (error) {
  console.error(
    `\nAnti-leakage board failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
