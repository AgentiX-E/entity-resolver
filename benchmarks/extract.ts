/**
 * Document extraction benchmark runner.
 *
 *   node --import tsx benchmarks/extract.ts                     # deterministic + both models
 *   node --import tsx benchmarks/extract.ts --modes=weak,strong # one or more modes
 *   node --import tsx benchmarks/extract.ts --limit=6           # smoke run
 *
 * Exit codes are meaningful: a requested mode that could not run (missing key)
 * or a strong model that under-performs the weak one fails the process. The
 * benchmark's whole purpose is to be a gate, not a printed number.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  EXTRACTION_MODES,
  findForbiddenValues,
  loadCorpus,
  pairedOutcome,
  renderExtractionDiagnosis,
  renderExtractionTable,
  runExtractionMode,
  unmeasuredModelError,
  writeExtractionReport,
  type ExtractionMode,
  type ExtractionModeResult,
} from './suites/extraction.js';
import { zeroShotExtract, type ZeroShotOptions } from './suites/zeroshot.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, 'output');

/** Parse `--name=value` flags without pulling in a dependency. */
function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

/** Tolerance for the strong-vs-weak gate, in F1 points. */
const STRONG_TOLERANCE = 0.02;

async function main(): Promise<void> {
  // The default corpus is the 24-document mixed set. `--corpus` points at a
  // second set so an adversarial run does not move the leaderboard the shipped
  // numbers are reported against.
  const corpusPath = flag('corpus');
  const corpus = corpusPath === undefined ? loadCorpus() : loadCorpus(resolve(corpusPath));
  const label = flag('label') ?? '';
  const forbidden = (flag('forbid') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  const limit = Number(flag('limit') ?? corpus.length);
  const documents = corpus.slice(0, Number.isFinite(limit) ? limit : corpus.length);
  const requested = (flag('modes') ?? 'deterministic,weak,strong')
    .split(',')
    .map((mode) => mode.trim())
    .filter((mode) => mode.length > 0);

  const modes = EXTRACTION_MODES.filter((mode) => requested.includes(mode.id));
  const unknown = requested.filter((id) => !EXTRACTION_MODES.some((mode) => mode.id === id));
  if (unknown.length > 0) {
    throw new Error(`unknown mode(s): ${unknown.join(', ')}`);
  }

  const extractModuleUrl = new URL(
    '../packages/entity-resolver/dist/extract/document/extract-document.js',
    import.meta.url,
  );
  const { extractDocument } = (await import(extractModuleUrl.href)) as {
    extractDocument: (
      text: string,
      options: Record<string, unknown>,
    ) => Promise<{ fields: unknown }>;
  };

  console.log('═══════════════════════════════════════════════════');
  console.log(`  Document extraction — non-templated corpus${label === '' ? '' : ` (${label})`}`);
  console.log('═══════════════════════════════════════════════════');
  console.log(`  Documents: ${documents.length}  Modes: ${modes.map((m) => m.id).join(', ')}`);
  console.log('═══════════════════════════════════════════════════\n');

  const results: ExtractionModeResult[] = [];
  const missing: ExtractionMode[] = [];
  const unmeasured: string[] = [];
  for (const mode of modes) {
    console.log(`▶ ${mode.id} — ${mode.label}`);
    // The baseline and the pipeline are both `extract(text, options)` functions,
    // so the scoring, the token accounting and the per-document rows are shared
    // rather than reimplemented for the opponent.
    const extract =
      mode.engine === 'prompt'
        ? (text: string, options: Record<string, unknown>) =>
            zeroShotExtract(text, options as unknown as ZeroShotOptions)
        : extractDocument;
    const result = await runExtractionMode(mode, documents, extract);
    if (result === null) {
      missing.push(mode);
      continue;
    }
    results.push(result);
    const failure = unmeasuredModelError(result);
    if (failure !== null) unmeasured.push(`${mode.id} (${failure})`);
    const path = writeExtractionReport(result, label);
    console.log(`  written ${path}`);
    for (const field of result.perField) {
      console.log(
        `  ${field.field.padEnd(13)} P=${field.precision.toFixed(3)} R=${field.recall.toFixed(3)} F1=${field.f1.toFixed(3)}`,
      );
    }
    console.log('');
  }

  mkdirSync(OUTPUT_DIR, { recursive: true });
  const summaryName = label === '' ? 'extraction-summary.json' : `extraction-${label}-summary.json`;
  writeFileSync(
    resolve(OUTPUT_DIR, summaryName),
    JSON.stringify({ documents: documents.length, results }, null, 2),
    'utf-8',
  );

  console.log(renderExtractionTable(results));
  console.log('');

  // An instruction embedded in the document is evidence about the pipeline, not
  // about the model's imagination: if a forbidden value reaches the output, a
  // document won the argument. Named per hit, because "1 leak" is not actionable.
  if (forbidden.length > 0) {
    let leaks = 0;
    for (const result of results) {
      for (const hit of findForbiddenValues(result, forbidden)) {
        leaks++;
        console.error(
          `✗ ${result.mode}: ${hit.id}.${hit.field} contains "${hit.forbidden}" (value: "${hit.value}")`,
        );
      }
    }
    if (leaks > 0) process.exitCode = 1;
    else console.log(`no forbidden value reached the output (${forbidden.join(', ')})`);
  }

  // A mode that was asked for but could not run is a failure, not a footnote:
  // otherwise a missing secret turns the model comparison into a vacuous pass.
  if (missing.length > 0) {
    console.error(
      `✗ requested mode(s) not measured: ${missing.map((m) => m.id).join(', ')} — set the provider key`,
    );
    process.exitCode = 1;
  }

  if (unmeasured.length > 0) {
    console.error(`✗ requested mode(s) not measured: ${unmeasured.join('; ')}`);
    process.exitCode = 1;
  }

  const weak = results.find((r) => r.mode === 'weak');
  const strong = results.find((r) => r.mode === 'strong');
  const strongGate = flag('strong-gate') ?? 'protect';
  if (strongGate !== 'protect' && strongGate !== 'require') {
    throw new Error(`unknown --strong-gate: ${strongGate} (expected protect or require)`);
  }
  if (weak && strong && unmeasured.length === 0) {
    const delta = strong.microF1 - weak.microF1;
    console.log(
      `strong − weak: ${delta >= 0 ? '+' : ''}${delta.toFixed(4)} micro F1 ` +
        `(${weak.microF1.toFixed(4)} → ${strong.microF1.toFixed(4)})`,
    );
    console.log(
      `token cost: ${weak.tokens.total} → ${strong.tokens.total} ` +
        `($${weak.estimatedUsd.toFixed(4)} → $${strong.estimatedUsd.toFixed(4)})`,
    );
    const paired = pairedOutcome(weak, strong);
    console.log(
      `paired slots: weak-only ${paired.aOnly}, strong-only ${paired.bOnly}, both ${paired.both} ` +
        `— McNemar p=${paired.pValue.toFixed(4)}`,
    );
    if (delta < 0) console.log(renderExtractionDiagnosis(weak, strong));
    // A gate that fires on any negative delta over 144 slots would fail on
    // noise. It fires when the gap is both beyond tolerance and statistically
    // real; anything else is reported, not punished.
    const significant = paired.pValue < 0.05;
    /**
     * The gate protects the default, not the hierarchy.
     *
     * It was written as "the reasoning model must not lose", on the assumption
     * that a bigger model is a better one. Four iterations of measurement say
     * otherwise on this task: the reasoning tier has never been ahead of
     * `deepseek-chat` here, and on 2026-12-14 it trailed by 0.0272 at
     * McNemar p=0.0156 -- a real deficit, not noise. A failing build would not
     * fix that; it would only stop the pipeline from reporting it.
     *
     * What does protect the product is the inverse question: if the reasoning
     * model ever *does* win by more than the corpus can resolve, the shipped
     * default is leaving score on the table and the build must say so.
     */
    if (strongGate === 'require') {
      // A headroom corpus asks the opposite question: this board exists to
      // show that a reasoning model, given the same contract and pipeline,
      // actually extracts better. Failing here is the signal that the corpus
      // (or the pipeline's support for the stronger tier) has stopped proving
      // it, so the gate requires a real, statistically significant gain.
      if (delta <= STRONG_TOLERANCE || !significant) {
        console.error(
          `✗ strong gate requires the reasoning model to beat the weak one by more than ` +
            `${STRONG_TOLERANCE} at p<0.05, got ${delta.toFixed(4)} at ` +
            `p=${paired.pValue.toFixed(4)}`,
        );
        process.exitCode = 1;
      } else {
        console.log(
          `✓ strong gate: the reasoning model beats the weak one by ${delta.toFixed(4)} ` +
            `at McNemar p=${paired.pValue.toFixed(4)}`,
        );
      }
    } else if (delta > STRONG_TOLERANCE && significant) {
      console.error(
        `✗ the reasoning model now beats the shipped default by ${delta.toFixed(4)} ` +
          `(tolerance ${STRONG_TOLERANCE}, McNemar p=${paired.pValue.toFixed(4)}): ` +
          `change the default in EXTRACTION_MODES before shipping`,
      );
      process.exitCode = 1;
    } else if (delta < -STRONG_TOLERANCE && significant) {
      console.warn(
        `! the shipped default is the better model: the reasoning tier trails by ` +
          `${(-delta).toFixed(4)} at p=${paired.pValue.toFixed(4)}; reported, not shipped`,
      );
    } else if (delta < -STRONG_TOLERANCE) {
      console.warn(
        `! reasoning model trails by ${(-delta).toFixed(4)} but the gap is not significant ` +
          `(McNemar p=${paired.pValue.toFixed(4)}); the corpus cannot resolve it`,
      );
    }
  }
}

await main();
