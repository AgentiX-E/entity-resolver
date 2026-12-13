/**
 * Document extraction benchmark — non-templated documents.
 *
 * The product claim is that arbitrary documents (letters, chat logs, invoices,
 * OCR debris, bilingual notices) yield people and contact details without a
 * template. That claim is only measurable against gold labels, so this suite
 * runs the real extraction pipeline over a fixed corpus and reports:
 *
 *   - micro/macro precision, recall and F1 per field;
 *   - document-level exact match;
 *   - abstention and misalignment counts (a wrong answer is worse than none);
 *   - tokens consumed, estimated USD and wall-clock per document.
 *
 * Three modes isolate the model's contribution:
 *   - `deterministic` — patterns and normalization only, zero tokens. This is
 *     the floor and the cost baseline every model must beat.
 *   - `weak` — a non-reasoning model (default deepseek-chat).
 *   - `strong` — a reasoning model (default deepseek-reasoner).
 *
 * The modes share the corpus, the field specs and the chunk budget, so the
 * difference between them is the model and nothing else. That is the ablation
 * the roadmap asks for: what does spending tokens buy?
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  createLLMProvider,
  estimateCostUsd,
  PROVIDER_PRESETS,
  type LLMProvider,
  type Pricing,
} from '../../packages/entity-resolver-core/dist/llm/providers.js';
import {
  scoreFields,
  documentExactMatch,
  type FieldGold,
  type FieldPrediction,
} from '../../packages/entity-resolver-extract/dist/document/evaluate.js';

/** One labelled document in the corpus. */
export interface CorpusDocument {
  readonly id: string;
  readonly language: string;
  readonly style: string;
  readonly text: string;
  readonly gold: FieldGold;
}

/** Per-field specification shared by every mode. */
export const BENCHMARK_FIELDS = [
  {
    name: 'full_name',
    type: 'person_name' as const,
    // Deliberately explicit about cardinality: "a person" is ambiguous in a
    // letter that names four, and the two model tiers resolved the ambiguity
    // differently (the reasoning model returned one name, the chat model all of
    // them). The field means every contact, so it says so.
    description:
      'Full name of every person named as a contact or signatory, as written. Exclude passing mentions.',
    multi: true,
    threshold: 0.5,
  },
  {
    name: 'organization',
    type: 'organization' as const,
    description: 'Every organization named in the document, legal or trading name as written.',
    multi: true,
    threshold: 0.5,
  },
  {
    name: 'job_title',
    type: 'string' as const,
    description: 'Job title or role of each named contact, as written.',
    multi: true,
    threshold: 0.5,
  },
  {
    name: 'email',
    type: 'email' as const,
    description: 'Every email address that appears in the document.',
    multi: true,
    threshold: 0.5,
  },
  {
    name: 'phone',
    type: 'phone' as const,
    description: 'Every telephone or mobile number that appears in the document.',
    multi: true,
    threshold: 0.5,
  },
  {
    name: 'address',
    type: 'string' as const,
    description: 'Every postal address, with street, city and postal code when present.',
    multi: true,
    threshold: 0.5,
  },
] as const;

/** A mode's model configuration. */
export interface ExtractionMode {
  readonly id: 'deterministic' | 'weak' | 'strong';
  readonly label: string;
  /** Environment variable holding the key. Undefined for the deterministic mode. */
  readonly apiKeyEnv?: string;
  readonly model?: string;
}

export const EXTRACTION_MODES: readonly ExtractionMode[] = [
  { id: 'deterministic', label: 'patterns only (0 tokens)' },
  {
    id: 'weak',
    label: 'deepseek-chat (non-reasoning)',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
  },
  {
    id: 'strong',
    label: 'deepseek-reasoner (reasoning)',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-reasoner',
  },
];

/** Where the corpus lives, relative to this file. */
const CORPUS_PATH = resolve(
  new URL('.', import.meta.url).pathname,
  '..',
  'datasets',
  'doc-extract',
  'corpus.jsonl',
);

/** Output directory for the JSON reports. */
const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, '..', 'output');

/** Load and validate the corpus. Throws on a malformed row rather than skipping. */
export function loadCorpus(path = CORPUS_PATH): CorpusDocument[] {
  const lines = readFileSync(path, 'utf-8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return lines.map((line, index) => {
    const parsed = JSON.parse(line) as CorpusDocument;
    if (!parsed.id || !parsed.text || !parsed.gold) {
      throw new Error(`corpus line ${index + 1} is missing id, text or gold`);
    }
    for (const field of BENCHMARK_FIELDS) {
      if (!Array.isArray(parsed.gold[field.name])) {
        throw new Error(`corpus line ${index + 1} (${parsed.id}) has no gold for ${field.name}`);
      }
    }
    return parsed;
  });
}

/** Result of one mode over the whole corpus. */
export interface ExtractionModeResult {
  readonly mode: string;
  readonly label: string;
  readonly model: string | null;
  readonly documents: number;
  readonly macroF1: number;
  readonly microF1: number;
  readonly microPrecision: number;
  readonly microRecall: number;
  readonly exactMatchRate: number;
  readonly perField: Array<{ field: string; precision: number; recall: number; f1: number }>;
  readonly tokens: { prompt: number; completion: number; total: number };
  readonly estimatedUsd: number;
  readonly latencyMs: { mean: number; p95: number };
  readonly statusCounts: Record<string, number>;
  readonly fieldsPerDocument: number;
}

/** Turn one document's extraction result into the evaluator's prediction shape. */
function toPrediction(
  fields: Record<string, { status: string; value: unknown; normalized?: unknown }>,
): FieldPrediction {
  const prediction: Record<string, string[]> = {};
  for (const field of BENCHMARK_FIELDS) {
    const result = fields[field.name];
    const values: string[] = [];
    if (result && result.status === 'ok') {
      for (const candidate of [result.value, result.normalized]) {
        if (typeof candidate === 'string' && candidate.length > 0) values.push(candidate);
        else if (Array.isArray(candidate)) {
          for (const item of candidate) if (typeof item === 'string') values.push(item);
        }
      }
    }
    prediction[field.name] = values;
  }
  return prediction;
}

/** Resolve a mode into a provider, or null when its key is absent. */
function providerFor(mode: ExtractionMode): LLMProvider | null {
  if (mode.apiKeyEnv === undefined) return null;
  const apiKey = process.env[mode.apiKeyEnv];
  if (!apiKey) return null;
  return createLLMProvider({ kind: 'deepseek', model: mode.model!, apiKey });
}

/**
 * Run one mode across the corpus.
 *
 * `extract` is injected so the suite does not depend on the extract package's
 * build layout beyond one entry point, and so tests can drive it without a
 * network.
 */
export async function runExtractionMode(
  mode: ExtractionMode,
  documents: readonly CorpusDocument[],
  extract: (text: string, options: Record<string, unknown>) => Promise<{ fields: unknown }>,
): Promise<ExtractionModeResult | null> {
  const provider = providerFor(mode);
  if (mode.apiKeyEnv !== undefined && provider === null) {
    console.warn(`  ${mode.id}: ${mode.apiKeyEnv} is not set — mode not measured`);
    return null;
  }

  const pricing: Pricing = PROVIDER_PRESETS.deepseek.pricing;
  const goldList: FieldGold[] = [];
  const predictionList: FieldPrediction[] = [];
  const statusCounts: Record<string, number> = {};
  const latencies: number[] = [];
  let promptTokens = 0;
  let completionTokens = 0;
  let fieldsPerDocument = 0;

  for (const doc of documents) {
    const started = performance.now();
    const result = (await extract(doc.text, {
      fields: BENCHMARK_FIELDS,
      ...(provider === null ? {} : { provider }),
      // Identical budget in every mode, so the comparison is the model's.
      maxLlmChunks: 2,
      maxLlmChars: 4000,
      minConfidence: 0.5,
      pricing,
    })) as {
      fields: Record<string, { status: string; value: unknown; normalized?: unknown }>;
      cost?: { promptTokens: number; completionTokens: number };
    };
    latencies.push(performance.now() - started);

    for (const field of BENCHMARK_FIELDS) {
      const status = result.fields[field.name]?.status ?? 'missing';
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
      if (status === 'ok') fieldsPerDocument++;
    }

    goldList.push(doc.gold);
    predictionList.push(toPrediction(result.fields));
    promptTokens += result.cost?.promptTokens ?? 0;
    completionTokens += result.cost?.completionTokens ?? 0;
  }

  const summary = scoreFields(predictionList, goldList);
  const exactMatchRate = documentExactMatch(predictionList, goldList);
  latencies.sort((a, b) => a - b);
  const mean = latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length);
  const p95 = latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] ?? 0;

  return {
    mode: mode.id,
    label: mode.label,
    model: mode.model ?? null,
    documents: documents.length,
    macroF1: summary.macroF1,
    microF1: summary.microF1,
    microPrecision: summary.microPrecision,
    microRecall: summary.microRecall,
    exactMatchRate,
    perField: summary.perField.map((f) => ({
      field: f.field,
      precision: f.precision,
      recall: f.recall,
      f1: f.f1,
    })),
    tokens: {
      prompt: promptTokens,
      completion: completionTokens,
      total: promptTokens + completionTokens,
    },
    estimatedUsd: estimateCostUsd(
      { promptTokens, completionTokens },
      provider === null ? { inputPerMillionUsd: 0, outputPerMillionUsd: 0 } : pricing,
    ),
    latencyMs: { mean: Math.round(mean), p95: Math.round(p95) },
    statusCounts,
    fieldsPerDocument: documents.length > 0 ? fieldsPerDocument / documents.length : 0,
  };
}

/** Score already-collected predictions. Exposed for the offline contract tests. */
export function scoreMode(
  gold: readonly FieldGold[],
  predictions: readonly FieldPrediction[],
): { macroF1: number; microF1: number; perField: ReturnType<typeof scoreFields>['perField'] } {
  const summary = scoreFields(predictions, gold);
  return { macroF1: summary.macroF1, microF1: summary.microF1, perField: summary.perField };
}

/** Persist one mode's report next to the benchmark outputs. */
export function writeExtractionReport(result: ExtractionModeResult): string {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const path = resolve(OUTPUT_DIR, `extraction-${result.mode}.json`);
  writeFileSync(path, JSON.stringify(result, null, 2), 'utf-8');
  return path;
}

/** Render a fixed-width comparison table across modes. */
export function renderExtractionTable(results: readonly ExtractionModeResult[]): string {
  const header =
    '| Mode          | Model               | Micro F1 | Macro F1 | Exact | Tokens  | USD     | ms/doc |\n' +
    '|---------------|---------------------|----------|----------|-------|---------|---------|--------|';
  const rows = results.map((r) => {
    const model = r.model ?? '(patterns)';
    return (
      `| ${r.mode.padEnd(13)} | ${model.padEnd(19)} | ${r.microF1.toFixed(4)}   | ` +
      `${r.macroF1.toFixed(4)}   | ${r.exactMatchRate.toFixed(2)}  | ` +
      `${String(r.tokens.total).padEnd(7)} | ${r.estimatedUsd.toFixed(4)}  | ${String(r.latencyMs.mean).padEnd(6)} |`
    );
  });
  return [header, ...rows].join('\n');
}
