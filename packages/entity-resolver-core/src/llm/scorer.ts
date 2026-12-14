// LLM-assisted boundary-pair scorer for entity-resolver.
// Supports DeepSeek, OpenAI, Anthropic, Ollama, and custom OpenAI-compatible providers.
// API key is injected via configuration — NEVER in code or environment variables.
//
import { LLMError } from '../errors/hierarchy.js';
// Production-hardened with:
// - Multi-provider: DeepSeek, OpenAI, Anthropic, Ollama, custom
// - Two-stage hybrid: cheap scorer → top-K LLM reranking
// - Circuit breaker: pauses on consecutive failures to prevent API abuse
// - Exponential backoff retry: transient failures (429/500/503) are retried
// - Batch processing: boundary pairs are scored in configurable parallel batches
// - Cost tracking: per-call token usage and estimated USD cost
// - Graceful degradation: circuit-open returns neutral scores, not errors

import type { ScoredPair } from '../types/core.js';
import { getFieldString } from '../types/core.js';
import type { ILogger } from '../interfaces/ILogger.js';

// ═══════════════════════════════════════════════════════════════
// Provider abstraction
// ═══════════════════════════════════════════════════════════════

/** Supported LLM providers. */
export type LLMProviderKind = 'deepseek' | 'openai' | 'anthropic' | 'ollama' | 'custom';

/** Provider-specific defaults. */
interface ProviderDefaults {
  readonly baseUrl: string;
  readonly model: string;
  readonly inputPricePer1M: number;
  readonly outputPricePer1M: number;
}

const PROVIDER_DEFAULTS: Readonly<Record<LLMProviderKind, ProviderDefaults>> = {
  deepseek: {
    baseUrl: 'https://api.deepseek.com/v1',
    // The documented chat model. `deepseek-v4-pro` was here and is not a model
    // the API accepts — every caller that relied on the default got a 400.
    model: 'deepseek-chat',
    inputPricePer1M: 0.14,
    outputPricePer1M: 0.28,
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-3-haiku-20240307',
    inputPricePer1M: 0.25,
    outputPricePer1M: 1.25,
  },
  ollama: {
    baseUrl: 'http://localhost:11434/v1',
    model: 'llama3.1:8b',
    inputPricePer1M: 0,
    outputPricePer1M: 0,
  },
  custom: {
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    inputPricePer1M: 0.14,
    outputPricePer1M: 0.28,
  },
};

/** LLM provider configuration. */
export interface LLMScorerProviderConfig {
  /** LLM provider. Default: deepseek. */
  readonly provider?: LLMProviderKind;
  /** API base URL. Auto-selected per provider if not set. */
  readonly apiBaseUrl?: string;
  /** Model name. Auto-selected per provider if not set. */
  readonly model?: string;
  /** API key for the provider. MUST be provided by the caller (never from env). */
  readonly apiKey: string;
  /** Max tokens for LLM response. */
  readonly maxTokens?: number;
  /**
   * Pairs read concurrently — one request each, issued together. Default: 5.
   *
   * Not a multi-pair prompt: requests carry one pair, so a failure costs one
   * verdict rather than a whole batch's answers.
   */
  readonly batchSize?: number;
  /** Maximum retry attempts on transient failures. Default: 3. */
  readonly maxRetries?: number;
  /** Base delay for exponential backoff (ms). Default: 1000. */
  readonly retryBaseMs?: number;
  /** Circuit breaker: max consecutive failures before pausing. Default: 5. */
  readonly circuitBreakerThreshold?: number;
  /** Circuit breaker cooldown (ms). Default: 60000. */
  readonly circuitBreakerCooldownMs?: number;
}

/** LLM scorer configuration. */
export interface LLMScorerConfig extends LLMScorerProviderConfig {
  /**
   * Lower bound of a score band to score. Omitted: no lower bound.
   *
   * A band is the caller's choice, not this function's: which scores are
   * "boundary" depends on the posterior, and on Abt-Buy a fixed `[0.3, 0.7]`
   * selects no pair at all. Callers that want a boundary should pick it from the
   * distribution — see `selectBoundaryPairs`.
   */
  readonly candidateLo?: number;
  /** Upper bound of the score band. Omitted: no upper bound. */
  readonly candidateHi?: number;
}

/** Cost estimation for an LLM scoring run. */
export interface LLMCostEstimate {
  readonly estimatedPromptTokens: number;
  readonly estimatedCompletionTokens: number;
  readonly estimatedCostUSD: number;
}

/** Per-pair cost tracking in results. */
export interface LLMCostBreakdown {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
}

/**
 * Why a verdict is neutral (0.5).
 *
 * The scorer returns 0.5 for four different situations, and they mean different
 * things: a truncated reply, an open circuit, a failed request, or a model that
 * genuinely declined. Callers that gate on verdicts must not fold a broken run
 * into a rejection, so the cause travels as a field rather than as prose the
 * caller has to pattern-match.
 */
export type NeutralCause = 'unparseable' | 'circuitOpen' | 'requestFailed' | 'declined';

/** Result from LLM scoring a record pair. */
export interface LLMScorerResult {
  readonly leftId: number;
  readonly rightId: number;
  readonly originalScore: number;
  readonly llmScore: number;
  readonly reasoning: string;
  /** Present only when `llmScore` is the neutral 0.5. */
  readonly neutralCause?: NeutralCause;
  /** Cost breakdown for this specific pair (if token usage was reported). */
  readonly cost?: LLMCostBreakdown;
}

/** Internal LLM response with optional token usage. */
interface LLMResponse {
  score: number;
  reasoning: string;
  neutralCause?: NeutralCause;
  usage?: { promptTokens: number; completionTokens: number };
}

// ═══════════════════════════════════════════════════════════════
// Provider resolution
// ═══════════════════════════════════════════════════════════════

function resolveProvider(config: LLMScorerProviderConfig): {
  apiBase: string;
  model: string;
  provider: LLMProviderKind;
} {
  const provider = config.provider ?? 'deepseek';
  const defaults = PROVIDER_DEFAULTS[provider];
  return {
    apiBase: config.apiBaseUrl ?? defaults.baseUrl,
    model: config.model ?? defaults.model,
    provider,
  };
}

// ═══════════════════════════════════════════════════════════════
// Cost estimation
// ═══════════════════════════════════════════════════════════════

/** Average tokens per field (empirical: ~4 tokens per field name + value). */
const TOKENS_PER_FIELD = 8;

/**
 * Estimate LLM cost before making API calls.
 * Useful for budgeting and cost-aware decision making.
 *
 * @param pairCount — Number of record pairs to score
 * @param averageFieldsPerRecord — Average number of fields per record
 * @param provider — LLM provider for pricing
 */
export function estimateLLMCost(
  pairCount: number,
  averageFieldsPerRecord: number,
  provider: LLMProviderKind = 'deepseek',
): LLMCostEstimate {
  const defaults = PROVIDER_DEFAULTS[provider];
  // Prompt: system + instructions + 2 records × fields
  const promptTokens = pairCount * (50 + 2 * averageFieldsPerRecord * TOKENS_PER_FIELD);
  // Completion: ~20 tokens per pair for JSON response
  const completionTokens = pairCount * 20;

  const inputCost = (promptTokens / 1_000_000) * defaults.inputPricePer1M;
  const outputCost = (completionTokens / 1_000_000) * defaults.outputPricePer1M;

  return {
    estimatedPromptTokens: promptTokens,
    estimatedCompletionTokens: completionTokens,
    estimatedCostUSD: Math.round((inputCost + outputCost) * 1e6) / 1e6,
  };
}

function computeCost(
  promptTokens: number,
  completionTokens: number,
  provider: LLMProviderKind,
): number {
  const defaults = PROVIDER_DEFAULTS[provider];
  const inputCost = (promptTokens / 1_000_000) * defaults.inputPricePer1M;
  const outputCost = (completionTokens / 1_000_000) * defaults.outputPricePer1M;
  return Math.round((inputCost + outputCost) * 1e6) / 1e6;
}

// ═══════════════════════════════════════════════════════════════
// Circuit breaker state (module-level — shared across calls)
// ═══════════════════════════════════════════════════════════════

interface CircuitState {
  consecutiveFailures: number;
  openSince: number | null;
}

const _circuit = new Map<string, CircuitState>();

function getCircuitState(key: string): CircuitState {
  const existing = _circuit.get(key);
  if (existing) return existing;
  const fresh: CircuitState = { consecutiveFailures: 0, openSince: null };
  _circuit.set(key, fresh);
  return fresh;
}

/**
 * Check if the circuit is open (requests should be blocked).
 * Returns true if the circuit breaker has tripped and the cooldown hasn't elapsed.
 */
function isCircuitOpen(state: CircuitState, cooldownMs: number): boolean {
  if (state.openSince === null) return false;
  if (Date.now() - state.openSince >= cooldownMs) {
    // Cooldown elapsed — reset to half-open
    state.openSince = null;
    return false;
  }
  return true;
}

/**
 * Reset the circuit breaker state for testing.
 * @internal Not part of the public API.
 */
export function resetCircuitBreaker(key?: string): void {
  if (key) {
    _circuit.delete(key);
  } else {
    _circuit.clear();
  }
}

// ═══════════════════════════════════════════════════════════════
// Public API
// ═══════════════════════════════════════════════════════════════

/**
 * Score ambiguous boundary pairs using an LLM.
 *
 * Pairs with scores in [candidateLo, candidateHi] are sent to the LLM
 * for semantic judgment. Pairs outside this range are returned as-is.
 *
 * Features:
 * - Circuit breaker: pauses after N consecutive failures
 * - Exponential backoff retry on transient errors (429, 500, 503)
 * - Configurable batch parallelism
 * - Graceful degradation: returns neutral scores when circuit is open
 *
 * The API key MUST be provided via config.apiKey — never read from
 * environment variables or hardcoded.
 */
export async function scoreWithLLM(
  pairs: readonly ScoredPair[],
  records: readonly Record<string, unknown>[],
  config: LLMScorerConfig,
  logger?: ILogger,
): Promise<LLMScorerResult[]> {
  if (!config.apiKey) {
    throw new LLMError('LLMScorerConfig.apiKey is required for LLM scoring');
  }

  const { apiBase, model, provider } = resolveProvider(config);
  const maxRetries = config.maxRetries ?? 3;
  const retryBaseMs = config.retryBaseMs ?? 1000;
  const cbThreshold = config.circuitBreakerThreshold ?? 5;
  const cbCooldownMs = config.circuitBreakerCooldownMs ?? 60000;

  // Score the pairs the caller selected. A band, when given, is applied here
  // and nowhere else, so "no band" means "score exactly what I passed".
  const lo = config.candidateLo ?? -Infinity;
  const hi = config.candidateHi ?? Infinity;
  const boundaryPairs = pairs.filter((p) => {
    const score = p.probability ?? p.score;
    return score >= lo && score <= hi;
  });

  if (boundaryPairs.length === 0) return [];

  // Circuit breaker check
  const circuitKey = `${apiBase}:${model}`;
  const circuit = getCircuitState(circuitKey);

  if (isCircuitOpen(circuit, cbCooldownMs)) {
    logger?.warn('LLM scorer circuit breaker is open — returning neutral scores', {
      operation: 'scoreWithLLM',
      circuitKey,
      consecutiveFailures: circuit.consecutiveFailures,
    });
    return boundaryPairs.map((pair) => ({
      leftId: pair.leftId,
      rightId: pair.rightId,
      originalScore: pair.probability ?? pair.score,
      llmScore: 0.5,
      reasoning: 'circuit breaker open — LLM unavailable',
      neutralCause: 'circuitOpen' as const,
    }));
  }

  const sharedState: SharedState = {
    apiBase,
    apiKey: config.apiKey,
    model,
    provider,
    maxTokens: config.maxTokens ?? 200,
    batchSize: config.batchSize ?? 5,
    maxRetries,
    retryBaseMs,
    circuit,
    cbThreshold,
    cbCooldownMs,
    ...(logger !== undefined ? { logger } : {}),
  };

  return processBatches(boundaryPairs, records, sharedState);
}

// ═══════════════════════════════════════════════════════════════
// Batch processing
// ═══════════════════════════════════════════════════════════════

async function processBatches(
  boundaryPairs: ScoredPair[],
  records: readonly Record<string, unknown>[],
  state: SharedState,
): Promise<LLMScorerResult[]> {
  const results: LLMScorerResult[] = [];
  const batches = chunkArray(boundaryPairs, Math.max(1, state.batchSize));

  for (const batch of batches) {
    if (isCircuitOpen(state.circuit, state.cbCooldownMs)) {
      for (const pair of batch) {
        results.push({
          leftId: pair.leftId,
          rightId: pair.rightId,
          originalScore: pair.probability ?? pair.score,
          llmScore: 0.5,
          reasoning: 'circuit breaker opened during processing',
          neutralCause: 'circuitOpen',
        });
      }
      continue;
    }

    const batchResults = await Promise.allSettled(
      batch.map((pair) => {
        const recordA = records[pair.leftId] ?? {};
        const recordB = records[pair.rightId] ?? {};
        const prompt = buildComparisonPrompt(recordA, recordB);
        return callLLMWithRetry(prompt, state);
      }),
    );

    for (let i = 0; i < batch.length; i++) {
      const pair = batch[i]!;
      const settled = batchResults[i]!;

      if (settled.status === 'fulfilled') {
        const llmResult = settled.value;
        results.push({
          leftId: pair.leftId,
          rightId: pair.rightId,
          originalScore: pair.probability ?? pair.score,
          llmScore: llmResult.score,
          reasoning: llmResult.reasoning,
          ...(llmResult.neutralCause === undefined ? {} : { neutralCause: llmResult.neutralCause }),
          ...(llmResult.usage && {
            cost: {
              promptTokens: llmResult.usage.promptTokens,
              completionTokens: llmResult.usage.completionTokens,
              costUSD: computeCost(
                llmResult.usage.promptTokens,
                llmResult.usage.completionTokens,
                state.provider,
              ),
            },
          }),
        });
        state.circuit.consecutiveFailures = 0;
        state.circuit.openSince = null;
      } else {
        state.circuit.consecutiveFailures++;
        if (state.circuit.consecutiveFailures >= state.cbThreshold) {
          state.circuit.openSince = Date.now();
          state.logger?.warn('LLM scorer circuit breaker tripped', {
            operation: 'scoreWithLLM',
            circuitKey: `${state.apiBase}:${state.model}`,
            consecutiveFailures: state.circuit.consecutiveFailures,
          });
        }
        results.push({
          leftId: pair.leftId,
          rightId: pair.rightId,
          originalScore: pair.probability ?? pair.score,
          llmScore: 0.5,
          // `callLLMWithRetry` always rejects with an Error.
          reasoning: `LLM error: ${(settled.reason as Error).message}`,
          neutralCause: 'requestFailed',
        });
      }
    }
  }

  return results;
}

// ═══════════════════════════════════════════════════════════════
// Internal helpers
// ═══════════════════════════════════════════════════════════════

interface SharedState {
  apiBase: string;
  apiKey: string;
  model: string;
  provider: LLMProviderKind;
  maxTokens: number;
  batchSize: number;
  maxRetries: number;
  retryBaseMs: number;
  circuit: CircuitState;
  cbThreshold: number;
  cbCooldownMs: number;
  logger?: ILogger;
}

/**
 * Call the LLM API with exponential backoff retry.
 * Retries on transient errors: 429 (rate limit), 500, 502, 503.
 */
async function callLLMWithRetry(prompt: string, state: SharedState): Promise<LLMResponse> {
  // Every path either returns a response or throws, so the loop needs no
  // trailing "unreachable" error.
  for (let attempt = 0; ; attempt++) {
    try {
      return await callLLM(
        state.apiBase,
        state.apiKey,
        state.model,
        prompt,
        state.maxTokens,
        state.logger,
      );
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));

      // Don't retry on auth errors (401, 403), nor once attempts are exhausted.
      if (isAuthError(err) || attempt >= state.maxRetries) throw error;

      // Exponential backoff
      const delay = state.retryBaseMs * Math.pow(2, attempt);
      state.logger?.warn(
        `LLM API call failed (attempt ${attempt + 1}/${state.maxRetries + 1}), retrying in ${delay}ms`,
        { operation: 'callLLMWithRetry', cause: error.message },
      );
      await sleep(delay);
    }
  }
}

/** Check if an error is an authentication error (not retryable). */
function isAuthError(err: unknown): boolean {
  if (err instanceof Error) {
    const msg = err.message;
    return msg.includes(' 401') || msg.includes(' 403');
  }
  return false;
}

/** Sleep for the given number of milliseconds. */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Split an array into chunks of the given size. */
function chunkArray<T>(arr: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
}

/** Build a comparison prompt for the LLM. */
function buildComparisonPrompt(a: Record<string, unknown>, b: Record<string, unknown>): string {
  const fieldsA = Object.entries(a)
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([k, v]) => `  ${k}: ${String(v)}`)
    .join('\n');

  const fieldsB = Object.entries(b)
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([k, v]) => `  ${k}: ${String(v)}`)
    .join('\n');

  return `Determine if these two records refer to the same real-world entity.
Respond with a JSON object: {"score": <0-1>, "reasoning": "<brief>"}

Record A:
${fieldsA}

Record B:
${fieldsB}

Are these the same entity? Score: 1 = definitely same, 0 = definitely different.`;
}

/** Call the LLM API and parse the response. */
async function callLLM(
  baseUrl: string,
  apiKey: string,
  model: string,
  prompt: string,
  maxTokens: number,
  logger?: ILogger,
): Promise<LLMResponse> {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: 'You are an entity resolver assistant. Respond only with valid JSON.',
        },
        { role: 'user', content: prompt },
      ],
      max_tokens: maxTokens,
      temperature: 0,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new LLMError(`LLM API error ${response.status}: ${errText}`);
  }

  const data = (await response.json()) as {
    // Providers may answer 200 with an error envelope, so every level is
    // optional — crashing here would fail the whole batch instead of
    // degrading a single pair.
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };

  const content = data.choices?.[0]?.message?.content ?? '{"score":0.5,"reasoning":"no response"}';

  const usage = data.usage
    ? { promptTokens: data.usage.prompt_tokens, completionTokens: data.usage.completion_tokens }
    : undefined;

  try {
    const jsonStr = content
      .replace(/```json\n?/g, '')
      .replace(/```\n?/g, '')
      .trim();
    const parsed = JSON.parse(jsonStr) as { score?: unknown; reasoning?: unknown };
    // A reply that parses but carries no usable score is not a verdict. Coercing
    // it would put NaN on the score axis, where every comparison is false — the
    // pair would be silently rejected by a model that never answered.
    if (typeof parsed.score !== 'number' || !Number.isFinite(parsed.score)) {
      return {
        score: 0.5,
        reasoning: 'failed to parse LLM response: no numeric score',
        neutralCause: 'unparseable',
        ...(usage && { usage }),
      };
    }
    return {
      score: Math.max(0, Math.min(1, parsed.score)),
      reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : 'no reasoning provided',
      ...(usage && { usage }),
    };
  } catch {
    logger?.warn(
      'LLM JSON response parse failed — returning neutral score as graceful degradation',
    );
    return {
      score: 0.5,
      reasoning: 'failed to parse LLM response',
      neutralCause: 'unparseable',
      ...(usage && { usage }),
    };
  }
}

// ═══════════════════════════════════════════════════════════════
// Schema-informed chain-of-thought prompting (I34)
// ═══════════════════════════════════════════════════════════════

/** Field-level hint for schema-informed LLM prompts. */
export interface FieldHint {
  readonly name: string;
  readonly semanticType: string;
  readonly hint: string;
}

/** Schema-informed prompt template with chain-of-thought reasoning. */
export interface SchemaPromptConfig {
  readonly fieldHints: readonly FieldHint[];
  readonly chainOfThought?: boolean;
  readonly domainContext?: string;
}

/**
 * Build a schema-informed comparison prompt for the LLM with optional
 * chain-of-thought reasoning. Field hints derived from auto-config
 * detection provide domain-aware entity resolution context.
 */
export function buildSchemaPrompt(
  recordA: Record<string, unknown>,
  recordB: Record<string, unknown>,
  config: SchemaPromptConfig,
): string {
  const { fieldHints, chainOfThought = true, domainContext } = config;

  const fieldComparisons = fieldHints
    .map((hint) => {
      const valA = getFieldString(recordA, hint.name);
      const valB = getFieldString(recordB, hint.name);
      return `  ${hint.name} (${hint.semanticType}):
    A: ${valA}
    B: ${valB}
    Hint: ${hint.hint}`;
    })
    .join('\n\n');

  const domainLine = domainContext ? `Domain context: ${domainContext}\n` : '';

  if (chainOfThought) {
    return `Determine if these two records refer to the same real-world entity.
${domainLine}
Analyze each field step by step, then give a final score.

Fields:
${fieldComparisons}

Respond with JSON:
{
  "fieldAnalysis": {
    "<fieldName>": {"match": <true|false>, "confidence": <0-1>, "reasoning": "<why>"}
  },
  "finalScore": <0-1>,
  "overallReasoning": "<summary>"
}

Score: 1 = definitely same entity, 0 = definitely different.`;
  }

  const simpleFieldsA = fieldHints
    .map((h) => `  ${h.name}: ${getFieldString(recordA, h.name)}`)
    .join('\n');
  const simpleFieldsB = fieldHints
    .map((h) => `  ${h.name}: ${getFieldString(recordB, h.name)}`)
    .join('\n');

  return `Determine if these two records refer to the same real-world entity.
${domainLine}
Record A:
${simpleFieldsA}

Record B:
${simpleFieldsB}

Respond with JSON: {"score": <0-1>, "reasoning": "<brief>"}
Score: 1 = definitely same entity, 0 = definitely different.`;
}

/** Builder for schema hints from auto-config detected fields. */
export function fieldHintsFromDetectedFields(
  fields: readonly { readonly name: string; readonly semanticType: string }[],
): FieldHint[] {
  return fields.map((f) => ({
    name: f.name,
    semanticType: f.semanticType,
    hint: getHintForType(f.semanticType),
  }));
}

const SEMANTIC_HINTS: Readonly<Record<string, string>> = {
  email: 'Exact match required — emails are unique identifiers',
  phone: 'Digits-only comparison; accept format variations (+1, dashes)',
  name: 'Fuzzy match: typos, nicknames, and transpositions are common',
  surname: 'Fuzzy match: accept spelling variants and suffixes (Jr, Sr)',
  address: 'Token-order independent; accept abbreviations (St=Street)',
  city: 'Accept common abbreviations and alternate names',
  postcode: 'Exact or near-exact match; accept ZIP+4 variations',
  date: 'Accept small differences (1-2 days) and format variations',
  company: 'Accept abbreviations (Inc, Ltd, Corp) and word-order changes',
  product: 'Accept word-order changes, abbreviations, and model variants',
  numeric: 'Exact numeric match required; accept rounding variations',
  identifier: 'Exact match required — identifiers are unique',
  text: 'General string similarity; accept minor variations',
};

function getHintForType(semanticType: string): string {
  return SEMANTIC_HINTS[semanticType] ?? 'General string similarity comparison';
}

// ═══════════════════════════════════════════════════════════════
// Score calibration (I34)
// ═══════════════════════════════════════════════════════════════

/** Calibration point mapping a threshold to F1 metrics. */
export interface CalibrationPoint {
  readonly threshold: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly truePositives: number;
  readonly falsePositives: number;
  readonly falseNegatives: number;
}

/**
 * Calibrate LLM scores against ground truth to find the optimal
 * classification threshold. Sweeps thresholds 0.1–0.95 in 0.05 steps.
 */
export function calibrateThreshold(
  scores: readonly LLMScorerResult[],
  groundTruth: Set<string>,
  leftIds: readonly string[],
  rightIds: readonly string[],
): { optimalThreshold: number; optimalF1: number; curve: readonly CalibrationPoint[] } {
  const curve: CalibrationPoint[] = [];

  for (let t = 0.1; t <= 0.95; t += 0.05) {
    const threshold = Math.round(t * 100) / 100;
    let tp = 0;
    const predicted = new Set<string>();

    for (const s of scores) {
      if (s.llmScore >= threshold) {
        const lId = leftIds[s.leftId] ?? String(s.leftId);
        const rId = rightIds[s.rightId] ?? String(s.rightId);
        const key = `${lId}|${rId}`;
        predicted.add(key);
        if (groundTruth.has(key)) tp++;
      }
    }

    const fp = predicted.size - tp;
    const fn = groundTruth.size - tp;
    const precision = predicted.size > 0 ? tp / predicted.size : 0;
    const recall = groundTruth.size > 0 ? tp / groundTruth.size : 0;
    const f1 = tp > 0 ? (2 * tp) / (2 * tp + fp + fn) : 0;

    curve.push({
      threshold,
      precision,
      recall,
      f1,
      truePositives: tp,
      falsePositives: fp,
      falseNegatives: fn,
    });
  }

  let optimal = curve[0]!;
  for (const point of curve) {
    if (point.f1 > optimal.f1) optimal = point;
  }

  return { optimalThreshold: optimal.threshold, optimalF1: optimal.f1, curve };
}
