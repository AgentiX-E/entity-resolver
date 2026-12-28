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
import { ruleDistillOptionsFromFlags } from './lib/rule-distill-arm.js';
import { blueprintSemanticOptionsFromFlags } from './lib/blueprint-semantic-arm.js';
import { publishedRank, runAndWriteTgtmCompanySuite } from './suites/tgtm-company.js';

const dataArg = process.argv.find((arg) => arg.startsWith('--data='));
const dataRoot = dataArg === undefined ? undefined : dataArg.slice('--data='.length);

try {
  const gate = gateOptionsFromFlags();
  const ruleDistill = ruleDistillOptionsFromFlags();
  const blueprintSemantic = blueprintSemanticOptionsFromFlags();
  const report = await runAndWriteTgtmCompanySuite(dataRoot, {
    ...(gate === undefined ? {} : { gate }),
    ...(ruleDistill === undefined ? {} : { ruleDistill }),
    ...(blueprintSemantic === undefined ? {} : { blueprintSemantic }),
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
  if (report.ruleDistill !== undefined) {
    const rd = report.ruleDistill;
    console.log(
      `TGTM rule distillation: ${rd.rules} rule(s) over ${rd.designRecords} records + ${rd.designPairs} pairs, ` +
        `${rd.firedPairs} pairs decided by a rule (${rd.firedMatch} match / ${rd.firedNoMatch} no_match), ` +
        `${rd.promptTokens} + ${rd.completionTokens} tokens = $${rd.costUSD.toFixed(6)}; ` +
        `rule accuracy ${rd.bestAccuracy.toFixed(4)} (rank ${rd.rank}), 0.5 accuracy ${rd.atHalf.accuracy.toFixed(4)}`,
    );
  }
  if (report.blueprintSemantic !== undefined) {
    const b = report.blueprintSemantic;
    console.log(
      `TGTM blueprint semantic execution: ${b.evaluated} of ${b.candidates} boundary candidates ` +
        `evaluated by ${b.provider}/${b.model} (anchored prompt), ` +
        `${b.promptTokens} + ${b.completionTokens} tokens = $${b.costUSD.toFixed(6)}; ` +
        `accuracy ${b.bestAccuracy.toFixed(4)} (rank ${b.rank}), 0.5 accuracy ${b.atHalf.accuracy.toFixed(4)}`,
    );
  }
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
