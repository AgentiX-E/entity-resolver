/**
 * TGTM Directory company-matching board entry point.
 *
 * Writes `benchmarks/output/tgtm-company-report.{json,md}` and exits non-zero
 * on a failure so a workflow can gate on a board that completed.
 *
 * Usage:
 *   python3 benchmarks/datasets/tgtm-company/prepare.py   # once, downloads pairs
 *   node --import tsx benchmarks/tgtm-company.ts
 */
import { publishedRank, runAndWriteTgtmCompanySuite } from './suites/tgtm-company.js';

const dataArg = process.argv.find((arg) => arg.startsWith('--data='));
const dataRoot = dataArg === undefined ? undefined : dataArg.slice('--data='.length);

try {
  const report = await runAndWriteTgtmCompanySuite(dataRoot);
  const s = report.summary;
  const rankedMethods = report.methods.filter((method) => method.ranked).length;
  console.log(
    `TGTM company matching: best accuracy ${s.bestAccuracy.toFixed(4)} ` +
      `(rank ${publishedRank(s.bestAccuracy)} of ${rankedMethods + 1}), ` +
      `F1 ${s.bestF1.toFixed(4)}, fixed-0.5 accuracy ${s.atHalf.accuracy.toFixed(4)}, ` +
      `recent-rename recall ${s.recentRenameRecall.toFixed(2)}; ` +
      `comparisons ${report.comparisons.join(', ')}`,
  );
} catch (error) {
  console.error(
    `\nTGTM company-matching board failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
