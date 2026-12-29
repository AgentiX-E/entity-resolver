// CLI: choose a per-pair threshold on a validation report and apply it to test reports.
//
// Usage:
//   node --import tsx benchmarks/calibrate-pairwise.ts \
//     --validation=benchmarks/output/billiger-de-valid-pairwise-decision-report.json \
//     --tests=benchmarks/output/billiger-de-unseen-pairwise-decision-report.json,... \
//     [--out=benchmarks/output/pairwise-calibration-report]
//
// The validation report and every test report must carry the stored per-pair
// scores (`scores`), i.e. come from the current per-pair arm. The chosen cut
// is read from the validation labels only; test labels are used solely to
// report the resulting confusion and the board-level oracle upper bound.
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import {
  calibratePairwiseThresholds,
  calibrationOptionsFromArgs,
  loadNamedReport,
  renderPairwiseCalibrationMarkdown,
} from './lib/pairwise-calibration.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, 'output');

function main(): void {
  const options = calibrationOptionsFromArgs(process.argv.slice(2), OUTPUT_DIR);
  const validation = loadNamedReport(basename(options.validation), options.validation);
  const tests = options.tests.map((path) =>
    loadNamedReport(basename(path).replace(/\.json$/i, ''), path),
  );
  const report = calibratePairwiseThresholds(validation, tests);
  mkdirSync(resolve(options.out, '..'), { recursive: true });
  writeFileSync(`${options.out}.json`, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  const markdown = renderPairwiseCalibrationMarkdown(report);
  writeFileSync(`${options.out}.md`, markdown, 'utf8');
  console.log(markdown);
}

if (process.argv[1]?.endsWith('calibrate-pairwise.ts')) {
  main();
}
