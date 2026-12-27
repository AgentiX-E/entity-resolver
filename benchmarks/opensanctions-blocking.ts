/**
 * CLI entry point for the OpenSanctions Pairs corpus-scale blocking board.
 *
 * Reads the prepared corpus directory written by
 * `benchmarks/datasets/opensanctions-blocking/prepare.py` and writes
 * `benchmarks/output/opensanctions-blocking-report.{json,md}`.
 *
 * Usage:
 *   node --import tsx benchmarks/opensanctions-blocking.ts --dir=/tmp/os-blocking \
 *     [--out=benchmarks/output/opensanctions-blocking-report]
 */
import { runAndWriteOsBlockingSuite } from './suites/opensanctions-blocking.js';

const dirArg = process.argv.find((arg) => arg.startsWith('--dir='));
const outArg = process.argv.find((arg) => arg.startsWith('--out='));
if (dirArg === undefined) {
  console.error('--dir=<prepared corpus directory> is required');
  process.exit(1);
}

try {
  const report = await runAndWriteOsBlockingSuite(
    dirArg.slice('--dir='.length),
    ...(outArg === undefined ? [] : [outArg.slice('--out='.length)]),
  );
  const { meta } = report;
  console.log(
    `OpenSanctions corpus blocking: entities ${meta.entities}, clusters ${meta.clusters}, ` +
      `labelled pairs ${meta.pairs} (${meta.positives} positive), sources ${meta.sources}`,
  );
  for (const strategy of report.strategies) {
    console.log(
      `  ${strategy.name}: positive recall ${strategy.positiveRecall.toFixed(4)} ` +
        `(n=${strategy.labelledPositives}), negative prune ${strategy.negativePruneRate.toFixed(4)}, ` +
        `cluster recall ${strategy.clusterRecall.toFixed(4)} (n=${strategy.clusterPairs}), ` +
        `keys ${strategy.keys}, max block ${strategy.maxBlock}, ` +
        `reduction ${strategy.reductionRatio.toFixed(6)}`,
    );
  }
} catch (error) {
  console.error(
    `OpenSanctions blocking board failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
