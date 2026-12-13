/**
 * Document extraction benchmark runner.
 *
 *   node --import tsx benchmarks/extract.ts                     # deterministic + both models
 *   node --import tsx benchmarks/extract.ts --modes=weak,strong # one or more modes
 *   node --import tsx benchmarks/extract.ts --limit=6           # smoke run
 *   node --import tsx benchmarks/extract.ts --require-strong-wins
 *
 * Exit codes are meaningful: a requested mode that could not run (missing key)
 * or a strong model that under-performs the weak one fails the process. The
 * benchmark's whole purpose is to be a gate, not a printed number.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  EXTRACTION_MODES,
  loadCorpus,
  pairedOutcome,
  renderExtractionDiagnosis,
  renderExtractionTable,
  runExtractionMode,
  writeExtractionReport,
  type ExtractionMode,
  type ExtractionModeResult,
} from './suites/extraction.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, 'output');

/** Parse `--name=value` flags without pulling in a dependency. */
function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

function has(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

/** Tolerance for the strong-vs-weak gate, in F1 points. */
const STRONG_TOLERANCE = 0.02;

async function main(): Promise<void> {
  const corpus = loadCorpus();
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
    '../packages/entity-resolver-extract/dist/document/extract-document.js',
    import.meta.url,
  );
  const { extractDocument } = (await import(extractModuleUrl.href)) as {
    extractDocument: (
      text: string,
      options: Record<string, unknown>,
    ) => Promise<{ fields: unknown }>;
  };

  console.log('═══════════════════════════════════════════════════');
  console.log('  Document extraction — non-templated corpus');
  console.log('═══════════════════════════════════════════════════');
  console.log(`  Documents: ${documents.length}  Modes: ${modes.map((m) => m.id).join(', ')}`);
  console.log('═══════════════════════════════════════════════════\n');

  const results: ExtractionModeResult[] = [];
  const missing: ExtractionMode[] = [];
  for (const mode of modes) {
    console.log(`▶ ${mode.id} — ${mode.label}`);
    const result = await runExtractionMode(mode, documents, extractDocument);
    if (result === null) {
      missing.push(mode);
      continue;
    }
    results.push(result);
    const path = writeExtractionReport(result);
    console.log(`  written ${path}`);
    for (const field of result.perField) {
      console.log(
        `  ${field.field.padEnd(13)} P=${field.precision.toFixed(3)} R=${field.recall.toFixed(3)} F1=${field.f1.toFixed(3)}`,
      );
    }
    console.log('');
  }

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    resolve(OUTPUT_DIR, 'extraction-summary.json'),
    JSON.stringify({ documents: documents.length, results }, null, 2),
    'utf-8',
  );

  console.log(renderExtractionTable(results));
  console.log('');

  // A mode that was asked for but could not run is a failure, not a footnote:
  // otherwise a missing secret turns the model comparison into a vacuous pass.
  if (missing.length > 0) {
    console.error(
      `✗ requested mode(s) not measured: ${missing.map((m) => m.id).join(', ')} — set the provider key`,
    );
    process.exitCode = 1;
  }

  const weak = results.find((r) => r.mode === 'weak');
  const strong = results.find((r) => r.mode === 'strong');
  if (weak && strong) {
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
    if (has('require-strong-wins') && delta < -STRONG_TOLERANCE && significant) {
      console.error(
        `✗ reasoning model under-performs the non-reasoning model by ${(-delta).toFixed(4)} ` +
          `(tolerance ${STRONG_TOLERANCE}, McNemar p=${paired.pValue.toFixed(4)})`,
      );
      process.exitCode = 1;
    } else if (delta < -STRONG_TOLERANCE) {
      console.warn(
        `! reasoning model trails by ${(-delta).toFixed(4)} but the gap is not significant ` +
          `(McNemar p=${paired.pValue.toFixed(4)}); the corpus cannot resolve it`,
      );
    }
  }
}

await main();
