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
import { gateOptionsFromFlags } from './suites/pairwise-board.js';
import { publishedRank, runAndWriteTgtmCompanySuite } from './suites/tgtm-company.js';

const dataArg = process.argv.find((arg) => arg.startsWith('--data='));
const dataRoot = dataArg === undefined ? undefined : dataArg.slice('--data='.length);

try {
  const gate = gateOptionsFromFlags();
  const report = await runAndWriteTgtmCompanySuite(dataRoot, {
    ...(gate === undefined ? {} : { gate }),
  });
  const s = report.summary;
  const rankedMethods = report.methods.filter((method) => method.ranked).length;
  console.log(
    `TGTM company matching: best accuracy ${s.bestAccuracy.toFixed(4)} ` +
      `(rank ${publishedRank(s.bestAccuracy)} of ${rankedMethods + 1}), ` +
      `F1 ${s.bestF1.toFixed(4)}, fixed-0.5 accuracy ${s.atHalf.accuracy.toFixed(4)}, ` +
      `recent-rename recall ${s.recentRenameRecall.toFixed(2)}; ` +
      `comparisons ${report.comparisons.join(', ')}`,
  );
  if (report.gate !== undefined) {
    const g = report.gate;
    console.log(
      `TGTM bounded gate: ${g.evaluated} of ${g.pairsPerRun} boundary pairs evaluated ` +
        `(${g.accepted} accepted, ${g.rejected} rejected, ${g.neutral} neutral), ` +
        `${g.promptTokens} + ${g.completionTokens} tokens = $${g.costUSD.toFixed(6)}; ` +
        `gated accuracy ${g.gatedBestAccuracy.toFixed(4)} (rank ${g.gatedRank}), ` +
        `gated 0.5 accuracy ${g.gatedAtHalf.accuracy.toFixed(4)}`,
    );
  }
} catch (error) {
  console.error(
    `\nTGTM company-matching board failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
