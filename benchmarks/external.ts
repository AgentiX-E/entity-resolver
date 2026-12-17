/**
 * Score predictions from an external extractor with the same ruler.
 *
 * The extraction leaderboard had no opponent, which makes every number on it a
 * statement about continuity rather than about quality. The fix is not to give
 * the competitors our code — it is to let them produce a file and score that
 * file with `scoreFields`, so both engines are measured by one implementation
 * and neither is flattered by its own normaliser.
 *
 *   node --import tsx benchmarks/external.ts \
 *     --predictions=benchmarks/output/presidio-predictions.json
 *
 * The input shape is deliberately minimal:
 *
 *   { label, tool, supportedFields, latencyMs, tokens,
 *     predictions: { [documentId]: { [field]: string[] } } }
 *
 * `supportedFields` matters. A tool with no job-title recogniser has not
 * answered the job-title question, and scoring it as zero would be as wrong as
 * scoring a timeout as wrong. Fields it does not offer are dropped from the
 * gold side too, so they cannot enter the micro total from either direction —
 * and the table says which ones were dropped.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  documentExactMatch,
  scoreFields,
  type FieldGold,
  type FieldPrediction,
} from '../packages/entity-resolver/dist/extract/document/evaluate.js';
import { loadCorpus } from './suites/extraction.js';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, 'output');

interface ExternalPredictions {
  readonly label: string;
  readonly tool: string;
  readonly supportedFields?: readonly string[];
  readonly latencyMs?: { readonly mean: number; readonly p95: number };
  readonly tokens?: { readonly total: number };
  readonly predictions: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
}

function flag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

export interface ExternalScore {
  readonly offered: readonly string[];
  readonly notOffered: readonly string[];
  readonly summary: ReturnType<typeof scoreFields>;
  readonly exactMatchRate: number;
}

/**
 * Score an external tool's predictions against the corpus.
 *
 * The comparison's fairness is here, not in the printing: only fields the tool
 * claims are compared, and a field it does not offer is dropped from the gold
 * side too. A tool with four recognisers is not punished for the two it never
 * claimed to have, and it cannot earn credit for a field it left empty.
 */
export function scoreExternal(
  external: ExternalPredictions,
  corpus: readonly { readonly id: string; readonly gold: FieldGold }[],
): ExternalScore {
  const offered = new Set(
    external.supportedFields ?? [
      ...new Set(Object.values(external.predictions).flatMap(Object.keys)),
    ],
  );
  const gold: FieldGold[] = corpus.map((doc) => {
    const filtered: Record<string, readonly string[]> = {};
    for (const [field, values] of Object.entries(doc.gold)) {
      if (offered.has(field)) filtered[field] = values;
    }
    return filtered;
  });
  const predictions: FieldPrediction[] = corpus.map((doc) => {
    const predicted = external.predictions[doc.id] ?? {};
    return Object.fromEntries([...offered].map((field) => [field, predicted[field] ?? []]));
  });

  const summary = scoreFields(predictions, gold);
  const notOffered = [...new Set(corpus.flatMap((doc) => Object.keys(doc.gold)))].filter(
    (field) => !offered.has(field),
  );
  return {
    offered: [...offered].sort(),
    notOffered,
    summary,
    exactMatchRate: documentExactMatch(predictions, gold),
  };
}

function main(): void {
  const path = flag('predictions');
  if (path === undefined) {
    throw new Error('--predictions=<file.json> is required');
  }
  const absolute = resolve(path);
  if (!existsSync(absolute)) {
    throw new Error(`no predictions at ${absolute}`);
  }
  const external = JSON.parse(readFileSync(absolute, 'utf8')) as ExternalPredictions;
  const corpusPath = flag('corpus');
  const corpus = corpusPath === undefined ? loadCorpus() : loadCorpus(resolve(corpusPath));
  const corpusSuffix =
    corpusPath === undefined ? '' : `-${basename(resolve(corpusPath)).replace(/\.[^.]+$/, '')}`;
  const { offered, notOffered, summary, exactMatchRate: exact } = scoreExternal(external, corpus);

  const lines: string[] = [
    `${external.tool} — ${corpus.length} documents`,
    '',
    '| Field | P | R | F1 | TP | FP | FN |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];
  for (const field of summary.perField) {
    lines.push(
      `| ${field.field} | ${field.precision.toFixed(3)} | ${field.recall.toFixed(3)} | ` +
        `${field.f1.toFixed(3)} | ${String(field.tp)} | ${String(field.fp)} | ${String(field.fn)} |`,
    );
  }
  lines.push(
    `| **micro** | ${summary.microPrecision.toFixed(4)} | ${summary.microRecall.toFixed(4)} | ` +
      `**${summary.microF1.toFixed(4)}** | ${String(summary.perField.reduce((s, f) => s + f.tp, 0))} | ` +
      `${String(summary.perField.reduce((s, f) => s + f.fp, 0))} | ` +
      `${String(summary.perField.reduce((s, f) => s + f.fn, 0))} |`,
  );
  lines.push(
    '',
    `macro F1 ${summary.macroF1.toFixed(4)} · document exact match ${exact.toFixed(4)}`,
  );
  if (notOffered.length > 0) {
    lines.push(`not offered by this tool, excluded from both sides: ${notOffered.join(', ')}`);
  }
  if (external.latencyMs !== undefined) {
    lines.push(
      `latency ${external.latencyMs.mean.toFixed(1)} ms/document (p95 ${external.latencyMs.p95.toFixed(1)})` +
        `, ${String(external.tokens?.total ?? 0)} tokens`,
    );
  }
  console.log(lines.join('\n'));

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(
    resolve(OUTPUT_DIR, `external-${external.label}${corpusSuffix}.json`),
    `${JSON.stringify(
      {
        label: external.label,
        tool: external.tool,
        documents: corpus.length,
        offered: [...offered].sort(),
        notOffered,
        macroF1: summary.macroF1,
        microF1: summary.microF1,
        microPrecision: summary.microPrecision,
        microRecall: summary.microRecall,
        exactMatchRate: exact,
        perField: summary.perField,
        latencyMs: external.latencyMs ?? null,
        tokens: external.tokens ?? null,
      },
      null,
      2,
    )}\n`,
  );
}

// Guarded so the scoring logic above can be imported by a test. A benchmark
// script that runs at import time can only be tested through the process, so the
// entry point compares the module's own URL against the file node was given —
// which holds whether this is run as TypeScript through tsx or as built
// JavaScript, and does not depend on a file extension.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
