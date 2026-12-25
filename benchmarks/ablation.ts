/**
 * Ablation entry point.
 *
 * Writes `benchmarks/output/ablation-report.{json,md}` and exits non-zero when
 * a variant is not reproducible, so the workflow can gate on it.
 *
 * Usage:
 *   node --import tsx benchmarks/ablation.ts
 *   node --import tsx benchmarks/ablation.ts --only=DBLP-ACM,WDC-Products --suffix=-a
 */
import { runAndWriteAblation } from './suites/ablation.js';

const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const suffixArg = process.argv.find((a) => a.startsWith('--suffix='));

try {
  await runAndWriteAblation({
    only: onlyArg === undefined ? undefined : onlyArg.slice('--only='.length).split(','),
    suffix: suffixArg === undefined ? '' : suffixArg.slice('--suffix='.length),
  });
} catch (error) {
  console.error(`\nAblation failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
