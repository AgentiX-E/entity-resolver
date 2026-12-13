/**
 * Ablation entry point.
 *
 * Writes `benchmarks/output/ablation-report.{json,md}` and exits non-zero when
 * a variant is not reproducible, so the workflow can gate on it.
 *
 * Usage:
 *   node --import tsx benchmarks/ablation.ts
 */
import { runAndWriteAblation } from './suites/ablation.js';

try {
  await runAndWriteAblation();
} catch (error) {
  console.error(`\nAblation failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
