// CLI: choose a second-opinion cut on a validation report and apply it to test reports.
//
// Usage:
//   node --import tsx benchmarks/escalate-pairwise.ts \
//     --validation=benchmarks/output/billiger-de-valid-...-report.json \
//     --tests=benchmarks/output/billiger-de-...-report.json,... \
//     [--out=benchmarks/output/pairwise-escalation-report]
//
// The validation report and every test report must carry the stored per-pair
// scores and the second-opinion scores (`secondOpinionScore`), i.e. come from
// a pairwise arm run with `--blueprint-rounds-pairwise-escalation`. The cut is
// read from the validation labels only; test labels are used solely to report
// the resulting confusion and the board-level oracle upper bound.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { calibrationOptionsFromArgs } from './lib/pairwise-calibration.js';
import {
  escalateFromValidation,
  parseEscalationReport,
  renderPairwiseEscalationMarkdown,
  type NamedEscalationReading,
} from './lib/pairwise-escalation.js';

const HERE = new URL('.', import.meta.url).pathname;
const OUTPUT_DIR = resolve(HERE, 'output');

function loadNamed(name: string, path: string): NamedEscalationReading {
  const absolute = resolve(path);
  return { name, reading: parseEscalationReport(readFileSync(absolute, 'utf8'), absolute) };
}

function main(): void {
  const options = calibrationOptionsFromArgs(process.argv.slice(2), OUTPUT_DIR);
  const validation = loadNamed(basename(options.validation), options.validation);
  const tests = options.tests.map((path) =>
    loadNamed(basename(path).replace(/\.json$/i, ''), path),
  );
  const report = escalateFromValidation(validation, tests);
  mkdirSync(resolve(options.out, '..'), { recursive: true });
  writeFileSync(`${options.out}.json`, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  const markdown = renderPairwiseEscalationMarkdown(report);
  writeFileSync(`${options.out}.md`, markdown, 'utf8');
  console.log(markdown);
}

if (process.argv[1]?.endsWith('escalate-pairwise.ts')) {
  main();
}
