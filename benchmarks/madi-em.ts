/**
 * MaDI-Bench entity-matching stage board entry point.
 *
 * Writes `benchmarks/output/madi-em-report.{json,md}` and exits non-zero on a
 * failure so a workflow can gate on a board that completed.
 *
 * Usage:
 *   python3 benchmarks/datasets/madi-em/prepare.py   # once, downloads inputs
 *   node --import tsx benchmarks/madi-em.ts
 */
import { runAndWriteMadiEmSuite } from './suites/madi-em.js';

const dataArg = process.argv.find((arg) => arg.startsWith('--data='));
const dataRoot = dataArg === undefined ? undefined : dataArg.slice('--data='.length);

try {
  const report = await runAndWriteMadiEmSuite(dataRoot);
  for (const domain of report.domains) {
    console.log(
      `MaDI ${domain.name}: macro best F1 ${domain.macroBestF1.toFixed(4)}` +
        (domain.macroTestAtValF1 === null
          ? ''
          : `, val-calibrated ${domain.macroTestAtValF1.toFixed(4)}`) +
        (domain.normalized === undefined
          ? ''
          : `, normalised arm ${domain.normalized.macroBestF1.toFixed(4)}`) +
        ` (paper P2 ${domain.publishedP2.toFixed(4)}, P3 ${domain.publishedP3.toFixed(4)})`,
    );
  }
} catch (error) {
  console.error(
    `\nMaDI entity-matching board failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
