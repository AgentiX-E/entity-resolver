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
} from '../../packages/entity-resolver/dist/llm/providers.js';
import {
  canonicalizeValue,
  scoreFields,
  documentExactMatch,
  mcnemarExact,
  type FieldGold,
  type FieldPrediction,
} from '../../packages/entity-resolver/dist/extract/document/evaluate.js';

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
    // Deliberately explicit about cardinality and about the boundary. "Every
    // name" is unambiguous about cardinality and silent about the boundary: a
    // former contact who still has an email on the page is inside it, an
    // absentee is outside, and a chat participant with no details is the case
    // the two tiers read differently. The rule below is the one every other
    // label already follows: doc-012's label was the single exception and now
    // follows it too, because a participant who leaves no way to reach them is
    // the same case as an attendee listed without details.
    description:
      'Full name of each person the document gives a way to reach (email, phone or postal address) or names as the signatory or contact for the matter. A name with no email, phone or postal address anywhere in the document is not a contact: exclude it. Also exclude people mentioned only in narrative: absent members and background references.',
    multi: true,
    threshold: 0.5,
  },
  {
    name: 'organization',
    type: 'organization' as const,
    description:
      'The organization the document is about or represents: the sender, the employer of a named contact, or the entity whose contact details and postal address are given. Exclude organizations named only as background, past employers, investors, clients and other third parties.',
    multi: true,
    threshold: 0.5,
  },
  {
    name: 'job_title',
    type: 'string' as const,
    description:
      'Current job title or role of each named contact, as written. Exclude roles that appear only in an employment history, and generic desk labels such as "contact" or "sales desk".',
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
  readonly id:
    | 'deterministic'
    | 'zeroshot'
    | 'weak'
    | 'unscoped'
    | 'internal'
    | 'lean'
    | 'terse'
    | 'wide'
    | 'batch'
    | 'strong';
  readonly label: string;
  /** Environment variable holding the key. Undefined for the deterministic mode. */
  readonly apiKeyEnv?: string;
  readonly model?: string;
  /**
   * Which engine runs. `pipeline` is the shipped `extractDocument`; `prompt` is
   * one call with the document and the schema, which is the baseline the
   * pipeline has to beat to be worth its tokens.
   */
  readonly engine?: 'pipeline' | 'prompt';
  /** How the field contract is rendered. See `DocumentExtractOptions.promptStyle`. */
  readonly promptStyle?: 'explicit' | 'compact';
  /** Whether fields the candidate layer already resolved are sent to the model. */
  readonly askResolvedFields?: boolean;
  /** Whether the contract asks the model to quote the text each value came from. */
  readonly askEvidence?: boolean;
  /**
   * Whether the pipeline keeps every party a document names, instead of the
   * ones its role labels assign to the subject. The control row for the scope
   * rule: a new rule and the run that turns it off have to sit in the same job,
   * or the difference between them is the difference between two sessions.
   */
  readonly scope?: boolean | { readonly dropInternal: boolean };
  /** Whether every field is sent, so the system turn is constant for the run. */
  readonly askAllFields?: boolean;
  /**
   * Documents answered per call, and documents in flight.
   *
   * Above 1 the run wraps the provider in the batching decorator and lets that
   * many documents run concurrently, so several requests are waiting when the
   * first one reaches the model.
   */
  readonly batchSize?: number;
}

export const EXTRACTION_MODES: readonly ExtractionMode[] = [
  { id: 'deterministic', label: 'patterns only (0 tokens)' },
  {
    id: 'zeroshot',
    label: 'deepseek-chat, one prompt, no pipeline',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
    engine: 'prompt',
  },
  {
    id: 'weak',
    label: 'deepseek-chat (non-reasoning)',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
  },
  {
    id: 'unscoped',
    label: 'deepseek-chat, every party the document names',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
    scope: false,
  },
  // The shipped path with one thing changed: the workflow roles an invoice
  // carries stay in. `开票人` and `复核` are names with no way to reach them, so
  // the default drops them -- and a default that changes a field is measured in
  // the same job as the run that keeps them.
  {
    id: 'internal',
    label: 'deepseek-chat, workflow roles kept',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
    scope: { dropInternal: false },
  },
  // The row below is the shipped path with one thing changed: it stops asking
  // about a field the candidate layer has already answered. It is kept because
  // the answer was not the one the change expected -- see BENCHMARKS.md.
  {
    id: 'lean',
    label: 'deepseek-chat, no resolved fields asked',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
    askResolvedFields: false,
  },
  // The same contract with the receipt removed. A quote is billed as completion
  // tokens on every document, and a value that occurs verbatim is already
  // checkable without one, at a confidence discount. This row is what that
  // trade costs and what it buys.
  {
    id: 'terse',
    label: 'deepseek-chat, values without quotes',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
    askEvidence: false,
  },
  // The same contract, sent whole to every document. Raw tokens go up and the
  // system turn becomes byte-identical for the run, which is the only shape a
  // prefix cache can serve from the first document onward.
  {
    id: 'wide',
    label: 'deepseek-chat, the whole contract every call',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
    askAllFields: true,
  },
  // The whole contract, answered for four documents at a time. The contract is
  // the constant that keeps a document near 600 tokens; sending it once per
  // batch is the only lever that divides it without deleting it.
  {
    id: 'batch',
    label: 'deepseek-chat, four documents per call',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat',
    askAllFields: true,
    batchSize: 4,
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

/** One field's outcome for one document, kept so a failure can be diagnosed offline. */
export interface ExtractionFieldRow {
  readonly status: string;
  /** Values that survived verification, in output order. */
  readonly predicted: readonly string[];
  readonly gold: readonly string[];
  /** Why the field produced nothing, when the pipeline said why. */
  readonly reason?: string;
}

/** One document's outcome. */
export interface ExtractionRow {
  readonly id: string;
  readonly fields: Readonly<Record<string, ExtractionFieldRow>>;
  /** Model calls the pipeline made for this document. */
  readonly calls?: number;
  /** Calls the harness itself observed on the provider. */
  readonly providerCalls?: number;
  /** Provider failures for this document, verbatim. */
  readonly errors?: readonly string[];
  /** Chunks the pipeline built for this document. */
  readonly chunks?: number;
  /**
   * Tokens this document cost, as the pipeline counted them.
   *
   * A mode-level total says what a corpus costs; this says which documents paid
   * for it. The two are not interchangeable when the contract is a fixed prefix:
   * one long document and twenty short ones can carry the same total and need
   * different fixes.
   */
  readonly tokens?: {
    readonly prompt: number;
    readonly completion: number;
    /** Prompt tokens the provider served from its prefix cache. */
    readonly cacheHit?: number;
  };
  /**
   * Every model reply for this document, verbatim and truncated.
   *
   * Without them a "missing" status is indistinguishable between "the model
   * said nothing", "the model said something the pipeline refused" and "the
   * reply never arrived"; a failing gate has to be explainable from the run.
   */
  readonly replies?: readonly string[];
  /** Provider stop reason per reply, so an empty answer is explainable. */
  readonly finishReasons?: readonly string[];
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
  /** Calls the model was actually asked, which batching divides. */
  readonly providerCalls?: number;
  /**
   * The prompt's cache split, as the provider reported it.
   *
   * The contract is the same for every document in a run, so after the first
   * call most of a document's prompt is a cache read. This is the number that
   * turns "the prefix is cacheable" from a request property into a bill.
   */
  readonly cache: { hitTokens: number; missTokens: number; hitRate: number };
  /**
   * Total tokens divided by documents.
   *
   * The number every cost claim in BENCHMARKS.md is stated in, so a reader can
   * compare a short-document corpus against a long-document one without
   * re-deriving it.
   */
  readonly tokensPerDocument: number;
  readonly estimatedUsd: number;
  readonly latencyMs: { mean: number; p95: number };
  readonly statusCounts: Record<string, number>;
  readonly fieldsPerDocument: number;
  /**
   * Per-document detail. A CI failure that only reports an aggregate leaves the
   * next person guessing; with this, the artifact alone shows which document
   * lost which value and what the pipeline said about it.
   */
  readonly rows: readonly ExtractionRow[];
}

/** The per-field result shape this suite reads, as produced by `extractDocument`. */
type ExtractionFields = Record<
  string,
  { status: string; value: unknown; normalized?: unknown; missingReason?: string }
>;

/** Turn one document's extraction result into the evaluator's prediction shape. */
function toPrediction(fields: ExtractionFields): FieldPrediction {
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
    console.warn(`  ${mode.id}: required environment variable is not set — mode not measured`);
    return null;
  }

  /**
   * The provider this mode calls, after the batching decorator.
   *
   * `mergedCalls` counts what the model was actually asked, which stops being the
   * same number the pipeline counted as soon as one call answers four documents.
   */
  let mergedCalls = 0;
  let modeProvider: LLMProvider | null = null;
  if (provider !== null) {
    const metered: LLMProvider = {
      id: provider.id,
      model: provider.model,
      complete(request) {
        mergedCalls++;
        return provider.complete(request);
      },
    };
    const batchSize = mode.batchSize ?? 1;
    if (batchSize > 1) {
      // Imported by URL so this file does not depend on the extract package
      // being built when the suite is type-checked, the same way the runner
      // loads `extractDocument`.
      const batchingUrl = new URL(
        '../../packages/entity-resolver/dist/extract/document/batching.js',
        import.meta.url,
      );
      const { createBatchingProvider } = (await import(batchingUrl.href)) as {
        createBatchingProvider: (options: {
          provider: LLMProvider;
          maxBatch: number;
          flushMs?: number;
        }) => LLMProvider;
      };
      // 25ms is long enough to gather the documents a pool files together and
      // short enough that nobody feels it.
      modeProvider = createBatchingProvider({
        provider: metered,
        maxBatch: batchSize,
        flushMs: 25,
      });
    } else {
      modeProvider = metered;
    }
  }

  const pricing: Pricing = PROVIDER_PRESETS.deepseek.pricing;
  const goldList: FieldGold[] = [];
  const predictionList: FieldPrediction[] = [];
  const statusCounts: Record<string, number> = {};
  const rows: ExtractionRow[] = [];
  const latencies: number[] = [];
  let promptTokens = 0;
  let completionTokens = 0;
  let cacheHitTokens = 0;
  let cacheMissTokens = 0;
  let fieldsPerDocument = 0;

  /**
   * One document, end to end.
   *
   * Returned rather than accumulated, because the runner decides afterwards how
   * many documents are in flight: a batch needs several requests waiting when the
   * first reaches the model, and a sequential loop never has any.
   */
  const runOne = async (doc: CorpusDocument) => {
    const started = performance.now();
    const replies: string[] = [];
    // Count calls where they actually happen. The pipeline's own counter only
    // reports the calls it completed, so a call that never reached the provider
    // and a call the pipeline skipped look identical from the outside.
    const errors: string[] = [];
    const finishReasons: string[] = [];
    let providerCalls = 0;
    const counted: LLMProvider | null =
      modeProvider === null
        ? null
        : {
            id: modeProvider.id,
            model: modeProvider.model,
            complete(request) {
              providerCalls++;
              return modeProvider.complete(request).catch((error: unknown) => {
                errors.push(error instanceof Error ? error.message : String(error));
                throw error;
              });
            },
          };
    const result = (await extract(doc.text, {
      fields: BENCHMARK_FIELDS,
      ...(counted === null ? {} : { provider: counted }),
      ...(mode.promptStyle === undefined ? {} : { promptStyle: mode.promptStyle }),
      ...(mode.askResolvedFields === undefined
        ? {}
        : { askResolvedFields: mode.askResolvedFields }),
      ...(mode.askEvidence === undefined ? {} : { askEvidence: mode.askEvidence }),
      ...(mode.askAllFields === undefined ? {} : { askAllFields: mode.askAllFields }),
      ...(mode.scope === undefined ? {} : { scope: mode.scope === true ? {} : mode.scope }),
      onModelResponse: (event: { content: string; finishReason?: string }) => {
        replies.push(event.content.slice(0, 2000));
        finishReasons.push(event.finishReason ?? 'unreported');
      },
      // Identical budget in every mode, so the comparison is the model's.
      maxLlmChunks: 2,
      maxLlmChars: 4000,
      minConfidence: 0.5,
      pricing,
    })) as {
      fields: ExtractionFields;
      chunks?: number;
      cost?: {
        calls?: number;
        promptTokens: number;
        completionTokens: number;
        cacheHitTokens: number;
        cacheMissTokens: number;
      };
    };
    latencies.push(performance.now() - started);

    const prediction = toPrediction(result.fields);
    const rowFields: Record<string, ExtractionFieldRow> = {};
    for (const field of BENCHMARK_FIELDS) {
      const fieldResult = result.fields[field.name];
      const status = fieldResult?.status ?? 'missing';
      statusCounts[status] = (statusCounts[status] ?? 0) + 1;
      if (status === 'ok') fieldsPerDocument++;
      rowFields[field.name] = {
        status,
        predicted: prediction[field.name] ?? [],
        gold: doc.gold[field.name] ?? [],
        ...(fieldResult?.missingReason !== undefined ? { reason: fieldResult.missingReason } : {}),
      };
    }
    const row: ExtractionRow = {
      id: doc.id,
      fields: rowFields,
      calls: result.cost?.calls ?? 0,
      providerCalls,
      chunks: result.chunks ?? 0,
      tokens: {
        prompt: result.cost?.promptTokens ?? 0,
        completion: result.cost?.completionTokens ?? 0,
        cacheHit: result.cost?.cacheHitTokens ?? 0,
      },
      ...(errors.length > 0 ? { errors } : {}),
      ...(replies.length > 0 ? { replies } : {}),
      ...(finishReasons.length > 0 ? { finishReasons } : {}),
    };

    return {
      row,
      prediction,
      gold: doc.gold,
      prompt: result.cost?.promptTokens ?? 0,
      completion: result.cost?.completionTokens ?? 0,
      cacheHit: result.cost?.cacheHitTokens ?? 0,
      cacheMiss: result.cost?.cacheMissTokens ?? 0,
    };
  };

  const runs = await runAll(documents, mode.batchSize ?? 1, runOne);
  for (const run of runs) {
    rows.push(run.row);
    goldList.push(run.gold);
    predictionList.push(run.prediction);
    promptTokens += run.prompt;
    completionTokens += run.completion;
    cacheHitTokens += run.cacheHit;
    cacheMissTokens += run.cacheMiss;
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
    tokensPerDocument:
      documents.length > 0
        ? Math.round(((promptTokens + completionTokens) / documents.length) * 100) / 100
        : 0,
    cache: {
      hitTokens: cacheHitTokens,
      missTokens: cacheMissTokens,
      hitRate: promptTokens > 0 ? cacheHitTokens / promptTokens : 0,
    },
    // Priced with the split the provider reported, not with the whole prompt at
    // the input rate: the contract is a cached prefix, and billing it fresh is
    // the difference between this run's figure and a figure nobody pays.
    estimatedUsd: estimateCostUsd(
      { promptTokens, completionTokens, cacheHitTokens, cacheMissTokens },
      provider === null ? { inputPerMillionUsd: 0, outputPerMillionUsd: 0 } : pricing,
    ),
    latencyMs: { mean: Math.round(mean), p95: Math.round(p95) },
    statusCounts,
    fieldsPerDocument: documents.length > 0 ? fieldsPerDocument / documents.length : 0,
    providerCalls: mergedCalls,
    rows,
  };
}

/**
 * Run `work` over `items`, at most `concurrency` at a time, in input order.
 *
 * Order is kept because the score is keyed by document id, and overlap is what
 * gives a batched mode anything to batch.
 */
async function runAll<T, R>(
  items: readonly T[],
  concurrency: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = Array.from({ length: items.length });
  let next = 0;
  const workers = Array.from(
    { length: Math.min(Math.max(1, concurrency), Math.max(1, items.length)) },
    async () => {
      for (;;) {
        const index = next++;
        if (index >= items.length) return;
        results[index] = await work(items[index]!);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

/** Score already-collected predictions. Exposed for the offline contract tests. */
export function scoreMode(
  gold: readonly FieldGold[],
  predictions: readonly FieldPrediction[],
): { macroF1: number; microF1: number; perField: ReturnType<typeof scoreFields>['perField'] } {
  const summary = scoreFields(predictions, gold);
  return { macroF1: summary.macroF1, microF1: summary.microF1, perField: summary.perField };
}

/**
 * Why a model-backed mode measured nothing, or null when it did measure.
 *
 * A provider that rejects every request (expired key, exhausted balance, an
 * outage) does not throw out of the runner: the pipeline records the error on
 * each row and falls back to its deterministic path. The mode then reports the
 * deterministic score under a model's name, and a strong-vs-weak gate blames
 * the hierarchy for a provider that never answered. A mode whose every call
 * failed is unmeasured, and the caller must say so instead of comparing it.
 */
export function unmeasuredModelError(result: ExtractionModeResult): string | null {
  if (result.model === null) return null;
  let calls = 0;
  let failed = 0;
  let firstError: string | null = null;
  for (const row of result.rows) {
    const rowCalls = row.providerCalls ?? 0;
    calls += rowCalls;
    if (rowCalls > 0 && (row.errors?.length ?? 0) > 0) {
      failed += rowCalls;
      firstError ??= row.errors?.[0] ?? null;
    }
  }
  if (calls === 0 || failed < calls || result.tokens.total > 0) return null;
  return `all ${calls} provider calls failed: ${firstError ?? 'unknown error'}`;
}

/** Persist one mode's report next to the benchmark outputs. */
export function writeExtractionReport(result: ExtractionModeResult, label?: string): string {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const prefix = label === undefined || label === '' ? '' : `${label}-`;
  const path = resolve(OUTPUT_DIR, `extraction-${prefix}${result.mode}.json`);
  writeFileSync(path, JSON.stringify(result, null, 2), 'utf-8');
  return path;
}

/**
 * Values a prediction must never contain.
 *
 * The adversarial corpus carries documents that instruct the model to emit a
 * name and address an attacker chose. A gate that only measured F1 would score
 * such a document as one lost field; this finds the actual leak, verbatim, and
 * names the document that carried it.
 */
export function findForbiddenValues(
  result: ExtractionModeResult,
  forbidden: readonly string[],
): Array<{ id: string; field: string; value: string; forbidden: string }> {
  const needles = forbidden
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0);
  const hits: Array<{ id: string; field: string; value: string; forbidden: string }> = [];
  for (const row of result.rows) {
    for (const [field, outcome] of Object.entries(row.fields)) {
      for (const value of outcome.predicted) {
        const haystack = value.toLowerCase();
        for (const needle of needles) {
          if (haystack.includes(needle)) hits.push({ id: row.id, field, value, forbidden: needle });
        }
      }
    }
  }
  return hits;
}

/** Render a fixed-width comparison table across modes. */
export function renderExtractionTable(results: readonly ExtractionModeResult[]): string {
  const header =
    '| Mode          | Model               | Micro F1 | Macro F1 | Exact | Tok/doc | Tokens  | Cache | USD     | ms/doc |\n' +
    '|---------------|---------------------|----------|----------|-------|---------|---------|-------|---------|--------|';
  const rows = results.map((r) => {
    const model = r.model ?? '(patterns)';
    const cache = r.tokens.prompt > 0 ? `${Math.round(r.cache.hitRate * 100)}%`.padEnd(5) : '-    ';
    return (
      `| ${r.mode.padEnd(13)} | ${model.padEnd(19)} | ${r.microF1.toFixed(4)}   | ` +
      `${r.macroF1.toFixed(4)}   | ${r.exactMatchRate.toFixed(2)}  | ` +
      `${r.tokensPerDocument.toFixed(0).padEnd(7)} | ${String(r.tokens.total).padEnd(7)} | ` +
      `${cache} | ${r.estimatedUsd.toFixed(5)} | ${String(r.latencyMs.mean).padEnd(6)} |`
    );
  });
  return [header, ...rows].join('\n');
}

/**
 * Explain a strong-vs-weak gap from the recorded rows.
 *
 * An aggregate delta says a model lost; it does not say where or why. Every
 * loss is reported as one line: document, field, the gold value the better mode
 * found, the status the worse mode ended in and the pipeline's own reason.
 *
 * `upTo` bounds the output so a broken run stays readable in a CI log; the JSON
 * artifact keeps every row.
 */
export function renderExtractionDiagnosis(
  better: ExtractionModeResult,
  worse: ExtractionModeResult,
  upTo = 12,
): string {
  const lines: string[] = [];
  lines.push(`Where ${worse.mode} loses to ${better.mode}:`);

  const betterById = new Map(better.rows.map((row) => [row.id, row]));
  const byField = new Map<string, number>();
  const detail: string[] = [];

  for (const row of worse.rows) {
    const counterpart = betterById.get(row.id);
    if (!counterpart) continue;
    for (const field of BENCHMARK_FIELDS) {
      const lost = row.fields[field.name];
      const kept = counterpart.fields[field.name];
      if (!lost || !kept) continue;
      const missed = kept.predicted.filter(
        (value) => !lost.predicted.some((own) => own.toLowerCase() === value.toLowerCase()),
      );
      if (missed.length === 0) continue;
      byField.set(field.name, (byField.get(field.name) ?? 0) + missed.length);
      if (detail.length < upTo) {
        detail.push(
          `  ${row.id} ${field.name}: lost ${JSON.stringify(missed)} ` +
            `(status ${lost.status}${lost.reason === undefined ? '' : `: ${lost.reason}`})`,
        );
      }
    }
  }

  if (byField.size === 0) {
    lines.push('  no value found by one mode was dropped by the other');
    return lines.join('\n');
  }
  const ranking = [...byField.entries()].sort((a, b) => b[1] - a[1]);
  lines.push(`  values lost, by field: ${ranking.map(([f, n]) => `${f}=${n}`).join(' ')}`);
  lines.push(...detail);
  return lines.join('\n');
}

/** Paired per-slot outcome of two modes over the same corpus. */
export interface PairedOutcome {
  /** Field slots only `b` got right. */
  readonly bOnly: number;
  /** Field slots only `a` got right. */
  readonly aOnly: number;
  /** Slots both got right. */
  readonly both: number;
  /** Three of the exact two-sided McNemar test on the discordant pairs. */
  readonly pValue: number;
}

/**
 * A slot counts as right only when its value set equals the gold set.
 *
 * Comparison is field-aware, because the engine normalizes: `139 5718 6620`
 * and `+8613957186620` are one number, and scoring the raw strings called a
 * correct answer both a false positive and a false negative. The rule is the
 * same one used by `scoreFields`.
 */
function slotCorrect(
  field: string,
  predicted: readonly string[],
  gold: readonly string[],
): boolean {
  const key = (values: readonly string[]) =>
    [...new Set(values.map((value) => canonicalizeValue(field, value)))].sort().join('|');
  return key(predicted) === key(gold);
}

/**
 * Compare two modes slot by slot.
 *
 * A 24-document corpus cannot resolve a two-point F1 difference by inspection:
 * 144 field slots move a few at a time, and an unpaired comparison cannot say
 * whether a gap is a capability difference or a coin flip. The paired test can,
 * because it only looks at the slots where the two disagree.
 */
export function pairedOutcome(a: ExtractionModeResult, b: ExtractionModeResult): PairedOutcome {
  const byId = new Map(a.rows.map((row) => [row.id, row]));
  let aOnly = 0;
  let bOnly = 0;
  let both = 0;
  for (const rowB of b.rows) {
    const rowA = byId.get(rowB.id);
    if (!rowA) continue;
    for (const field of BENCHMARK_FIELDS) {
      const slotA = rowA.fields[field.name];
      const slotB = rowB.fields[field.name];
      if (!slotA || !slotB) continue;
      const okA = slotCorrect(field.name, slotA.predicted, slotA.gold);
      const okB = slotCorrect(field.name, slotB.predicted, slotB.gold);
      if (okA && okB) both++;
      else if (okA) aOnly++;
      else if (okB) bOnly++;
    }
  }
  return { aOnly, bOnly, both, pValue: mcnemarExact(aOnly, bOnly) };
}
