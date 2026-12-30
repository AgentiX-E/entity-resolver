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
import { parseRetryAfterMs, providerRetryPolicy, type RetryPolicy } from './providers.js';

// ═══════════════════════════════════════════════════════════════
// Provider abstraction
// ═══════════════════════════════════════════════════════════════

/** Supported LLM providers. */
export type LLMProviderKind = 'deepseek' | 'openai' | 'anthropic' | 'ollama' | 'zhipu' | 'custom';

/** How the pair prompt frames the matching question. */
export type PromptStyle =
  'similarity' | 'conflict' | 'anchored' | 'rule-guided' | 'rule-guided-card';

/** Chain-of-thought switch for providers that expose one. */
export type ThinkingMode = 'enabled' | 'disabled';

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
    // The legacy chat alias; DeepSeek routes it to deepseek-flash (non-thinking)
    // and bills it at the Flash price. `deepseek-v4-pro` is a different, more
    // expensive model and is priced per model id below.
    model: 'deepseek-chat',
    // DeepSeek's 2026-12 rate card, off-peak: $0.15 input / $0.60 output per
    // 1M tokens, cache hits at $0.003. Peak hours (01:00-04:00 and 06:00-10:00
    // UTC, Mon-Fri) double every rate, so a peak-hour run costs twice this.
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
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
  // GLM-4.7-Flash is the free 30B-class chat model on the BigModel API; the
  // paid GLM-4.7 variants are selected by passing their model id. A second
  // vendor is an independent reviewer, not a different prompt on the same one.
  zhipu: {
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.7-flash',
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

/**
 * Per-model prices (USD per 1M tokens) for providers whose price depends on
 * the model id rather than the vendor.
 *
 * Zhipu prices the GLM family per model: `glm-4.7-flash` is free while the
 * paid variants run from $0.07/$0.40 (flashx) to $0.60/$2.24 (glm-4.7). A
 * provider-level table would report a paid reviewer as $0 — a cost claim that
 * is wrong is worse than no claim, so the model id decides the price when it
 * is known and the provider default applies otherwise. DeepSeek publishes one
 * off-peak rate for the Flash family — `deepseek-flash` and the legacy
 * `deepseek-chat` / `deepseek-reasoner` aliases DeepSeek routes to it — and a
 * separate, 4.4x input / 3.3x output rate for `deepseek-v4-pro`; peak hours
 * double each row.
 */
const MODEL_PRICES: Readonly<
  Record<string, { readonly inputPricePer1M: number; readonly outputPricePer1M: number }>
> = {
  'deepseek-chat': { inputPricePer1M: 0.15, outputPricePer1M: 0.6 },
  'deepseek-flash': { inputPricePer1M: 0.15, outputPricePer1M: 0.6 },
  'deepseek-reasoner': { inputPricePer1M: 0.15, outputPricePer1M: 0.6 },
  'deepseek-v4-flash': { inputPricePer1M: 0.15, outputPricePer1M: 0.6 },
  'deepseek-v4-pro': { inputPricePer1M: 0.66, outputPricePer1M: 1.98 },
  'glm-4.7-flash': { inputPricePer1M: 0, outputPricePer1M: 0 },
  'glm-4.7-flashx': { inputPricePer1M: 0.07, outputPricePer1M: 0.4 },
  'glm-4.7': { inputPricePer1M: 0.6, outputPricePer1M: 2.2 },
  'glm-5.3-flash': { inputPricePer1M: 0.15, outputPricePer1M: 0.5 },
};

/** DeepSeek model ids that think unless told otherwise (2026-12 V4 family). */
const DEEPSEEK_THINKING_MODELS: ReadonlySet<string> = new Set([
  'deepseek-flash',
  'deepseek-v4-pro',
]);

/** The price actually charged for one provider/model pair. */
function priceFor(
  provider: LLMProviderKind,
  model: string,
): { readonly inputPricePer1M: number; readonly outputPricePer1M: number } {
  return MODEL_PRICES[model] ?? PROVIDER_DEFAULTS[provider];
}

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
   * Not a multi-pair prompt by itself: with the default `pairsPerPrompt` of 1
   * a request carries one pair and a failure costs one verdict.
   */
  readonly batchSize?: number;
  /**
   * Record pairs per request (default: 1).
   *
   * One pair per request pays the instruction and the JSON envelope again for
   * every pair. A batched prompt pays it once per group: BATCHER (Tiptree
   * Systems) reported 4x-7x fee reductions on entity resolution by asking
   * several pairs in one prompt, and "Judged in Company" (arXiv 2610.40241)
   * shows the price — placing items together moves 6-22 % of the decisions of
   * 4-32 B models even though the AUROC barely changes. So batching is a
   * measured option, not a default: the single-pair prompt stays the shipped
   * reading until a batched cell is measured against it.
   */
  readonly pairsPerPrompt?: number;
  /**
   * Framing of the pair prompt (default: `'similarity'`, or `'anchored'` when a
   * non-empty `identityCard` is supplied and no style is named).
   *
   * `'similarity'` asks whether two records are the same entity — the shipped
   * question. `'conflict'` frames the same task as contradiction detection:
   * name variations and missing fields are normal, and the default is the same
   * entity unless an explicit conflict is found. That is the framing the
   * OpenSanctions Pairs paper fixes for every model in its default prompt
   * (Appendix C.1: "The DEFAULT is POSITIVE unless you find proof of
   * difference"), and it is what a second-opinion reviewer asks of pairs a
   * first pass already rejected, because the two framings fail on different
   * pairs. The output contract (`{"score": 0-1}`) is unchanged, so the scores
   * stay comparable with the first pass. `'rule-guided'` is the Rule-Guided
   * zero-shot framing of the Billiger.de Products benchmark
   * (arXiv:2609.37713, Figure 3): product variants are not matches, a conflict
   * in an identifying attribute is not a match, missing attributes alone are
   * not a conflict, and a match requires positive evidence of equivalence.
   * `'rule-guided-card'` applies the same rules together with a distilled
   * identity card (required then): the card carries the board's domain
   * definition of a match, the rules carry the variant/conflict discipline.
   */
  readonly promptStyle?: PromptStyle;
  /**
   * Identity card that anchors the `'anchored'` prompt style (required then).
   *
   * The card is the one-sentence definition of a match produced by the
   * rule-distillation design call (`distillRulePolicy`). The anchored prompt
   * asks the model to apply that definition to the two records instead of
   * asking whether they are the same entity in the abstract, so the design
   * call and the per-pair execution stay consistent. It is ignored by the
   * other styles.
   */
  readonly identityCard?: string;
  /**
   * Chain-of-thought switch (default: off on Zhipu, unset elsewhere).
   *
   * The GLM-4.7 family enables thinking by default and a JSON score answer is
   * not a reasoning task: a thinking turn spends the completion cap before it
   * writes the verdict. The scorer therefore sends
   * `thinking: { type: 'disabled' }` to Zhipu unless the caller asks for
   * reasoning explicitly. DeepSeek's V4 Flash / reasoner models also think by
   * default, so a caller that selects them passes `'enabled'` or `'disabled'`
   * here; the field travels only when it is set or when Zhipu defaults it.
   */
  readonly thinking?: ThinkingMode;
  /**
   * Score every pair in both record orders and average the two verdicts.
   *
   * A sequential pair prompt is order-sensitive: the left record is read as
   * the query and the right as the candidate, and both the language direction
   * of a cross-lingual pair (measured on en→de) and the position bias of pairwise
   * judging (WSDM winner solutions swap the two orders as test-time
   * augmentation) move the answer without the underlying evidence changing.
   * With `bidirectional` on, the pair is scored once as (A, B) and once as
   * (B, A); the reported `llmScore` is the mean, the two components travel as
   * `forwardScore`/`swappedScore`, and a neutral verdict on one side is
   * ignored when the other side answered (the same rule as the offline style
   * fusion). Costs are the sum of both calls. Only the single-pair protocol
   * (`pairsPerPrompt: 1`) is supported: a batched prompt carries several
   * pairs in one request, where a per-pair swap is not defined.
   */
  readonly bidirectional?: boolean;
  /**
   * Tell the model that the two records may be written in different languages
   * and that a language difference is neither a conflict nor evidence of a
   * match (default: off).
   *
   * Cross-lingual pairs lose F1 on this benchmark when the pair is scored in
   * one direction (measured: en→de -3.96 single-pass, -2.88 with a frozen card), and the
   * multilingual-matching literature (arXiv:2510.10280, SUBSUB/SUBINJ) closes
   * part of that gap by putting a language bridge in the prompt. The switch
   * appends one framing-neutral sentence to whichever style is active, so the
   * effect is measurable as one flag and composes with `bidirectional`.
   */
  readonly crossLingual?: boolean;
  /** Maximum retry attempts on transient failures. Default: 3. */
  readonly maxRetries?: number;
  /** Base delay for exponential backoff (ms). Default: 1000. */
  readonly retryBaseMs?: number;
  /**
   * Cap on one retry delay (ms). A `Retry-After` header longer than this is
   * clamped, so a mislabelled header cannot park a worker indefinitely.
   * Default: the provider policy's cap.
   */
  readonly maxRetryDelayMs?: number;
  /**
   * Minimum milliseconds between request starts for the same endpoint.
   *
   * Shared across the concurrent workers of one run: the slot is claimed
   * synchronously before the wait, so N workers still start one request per
   * interval. Default: the provider policy's interval (Zhipu 400 ms).
   */
  readonly minIntervalMs?: number;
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
  /** Verdict of the original record order, present only when `bidirectional` is on. */
  readonly forwardScore?: number;
  /** Verdict of the swapped record order, present only when `bidirectional` is on. */
  readonly swappedScore?: number;
}

/** Raw completion: the text plus the usage the provider billed. */
interface LLMCompletion {
  readonly content: string;
  readonly usage?: { promptTokens: number; completionTokens: number };
}

/** One parsed verdict — a score in [0, 1] or a neutral 0.5 with its cause. */
interface ParsedVerdict {
  readonly score: number;
  readonly reasoning: string;
  readonly neutralCause?: NeutralCause;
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
 * @param model — Model id whose price overrides the provider default, when known
 */
export function estimateLLMCost(
  pairCount: number,
  averageFieldsPerRecord: number,
  provider: LLMProviderKind = 'deepseek',
  model?: string,
): LLMCostEstimate {
  const prices = model === undefined ? PROVIDER_DEFAULTS[provider] : priceFor(provider, model);
  // Prompt: system + instructions + 2 records × fields
  const promptTokens = pairCount * (50 + 2 * averageFieldsPerRecord * TOKENS_PER_FIELD);
  // Completion: ~20 tokens per pair for JSON response
  const completionTokens = pairCount * 20;

  const inputCost = (promptTokens / 1_000_000) * prices.inputPricePer1M;
  const outputCost = (completionTokens / 1_000_000) * prices.outputPricePer1M;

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
  model: string,
): number {
  const prices = priceFor(provider, model);
  const inputCost = (promptTokens / 1_000_000) * prices.inputPricePer1M;
  const outputCost = (completionTokens / 1_000_000) * prices.outputPricePer1M;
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

/**
 * One failed HTTP response of the per-pair path, with the two facts the retry
 * loop needs: whether the status is transient, and how long the server asked
 * the client to wait.
 */
class LLMHttpError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;

  constructor(message: string, status: number, retryAfterMs?: number) {
    super(message);
    this.name = 'LLMHttpError';
    this.status = status;
    // 429 is a rate-limit window, not a billing failure; 5xx is a transient
    // server fault. Every other 4xx (bad request, auth, not found) is the
    // caller's bug and retrying it only spends tokens on the same rejection.
    this.retryable = status === 429 || status >= 500;
    if (retryAfterMs !== undefined) this.retryAfterMs = retryAfterMs;
  }
}

/**
 * Next allowed request start per endpoint, shared across concurrent workers.
 *
 * A slot is claimed synchronously (`nextStartAt` is advanced before any await)
 * so N workers still start one request per interval instead of all waking up
 * together when the window opens — the burst that keeps a 429 window closed.
 */
const _paceNextStartAt = new Map<string, number>();

async function paceRequest(key: string, minIntervalMs: number): Promise<void> {
  if (minIntervalMs <= 0) return;
  const now = Date.now();
  const slot = Math.max(now, _paceNextStartAt.get(key) ?? 0);
  _paceNextStartAt.set(key, slot + minIntervalMs);
  const wait = slot - now;
  if (wait > 0) await sleep(wait);
}

/** Retry and pacing defaults of the provider: Zhipu's window is the tight one. */
function retryPolicyOf(provider: LLMProviderKind): RetryPolicy {
  return providerRetryPolicy(provider);
}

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
    _paceNextStartAt.delete(key);
  } else {
    _circuit.clear();
    _paceNextStartAt.clear();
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
  const pairsPerPrompt = config.pairsPerPrompt ?? 1;
  if (!Number.isInteger(pairsPerPrompt) || pairsPerPrompt < 1) {
    throw new LLMError('LLMScorerConfig.pairsPerPrompt must be a positive integer');
  }

  const identityCard = config.identityCard?.trim();
  // A card is only ever produced by the rule-distillation design call, so its
  // presence is the signal that the caller wants the anchored question: on
  // WDC Products the anchored prompt read 0.8419 against similarity 0.7761 at
  // the same 0.5 cut and its score was calibrated over 0.1-0.5 while the
  // similarity score was not (0.6182 -> 0.8423 over 0.1 -> 0.9). An explicit
  // style still wins; a blank card is treated as no card.
  const promptStyle = config.promptStyle ?? (identityCard ? 'anchored' : 'similarity');

  const cardStyle = promptStyle === 'anchored' || promptStyle === 'rule-guided-card';
  if (cardStyle && !identityCard) {
    throw new LLMError(
      `LLMScorerConfig.identityCard is required for the '${promptStyle}' prompt style`,
    );
  }

  const { apiBase, model, provider } = resolveProvider(config);
  const policy = retryPolicyOf(provider);
  const maxRetries = config.maxRetries ?? policy.maxRetries;
  const retryBaseMs = config.retryBaseMs ?? policy.retryBaseMs;
  const maxRetryDelayMs = config.maxRetryDelayMs ?? policy.maxRetryDelayMs;
  const minIntervalMs = config.minIntervalMs ?? policy.minIntervalMs;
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

  // Thinking defaults on for GLM-4.7 and for DeepSeek's V4 Flash/Pro models; a
  // JSON verdict is not a reasoning task, so the scorer pins them off unless
  // the caller asks for reasoning explicitly (measured: thinking loses 9.1
  // F1 and 2.0x cost on the per-pair protocol).
  const thinking =
    config.thinking ??
    (provider === 'zhipu' || (provider === 'deepseek' && DEEPSEEK_THINKING_MODELS.has(model))
      ? 'disabled'
      : undefined);
  const sharedState: SharedState = {
    apiBase,
    apiKey: config.apiKey,
    model,
    provider,
    maxTokens: config.maxTokens ?? 200,
    batchSize: config.batchSize ?? 5,
    pairsPerPrompt,
    promptStyle,
    ...(cardStyle && identityCard !== undefined ? { identityCard } : {}),
    crossLingual: config.crossLingual === true,
    // Thinking is off by default on Zhipu and unset everywhere else: the
    // field is described only for providers that define it.
    ...(thinking === undefined ? {} : { thinking }),
    maxRetries,
    retryBaseMs,
    maxRetryDelayMs,
    minIntervalMs,
    paceKey: circuitKey,
    circuit,
    cbThreshold,
    cbCooldownMs,
    ...(logger !== undefined ? { logger } : {}),
  };

  if (config.bidirectional === true) {
    if (pairsPerPrompt !== 1) {
      throw new LLMError('LLMScorerConfig.bidirectional requires pairsPerPrompt 1');
    }
    const forward = await processBatches(boundaryPairs, records, sharedState);
    const swapped = await processBatches(
      boundaryPairs.map((pair) => ({ ...pair, leftId: pair.rightId, rightId: pair.leftId })),
      records,
      sharedState,
    );
    return forward.map((result, index) => mergeBidirectional(result, swapped[index]!));
  }
  return processBatches(boundaryPairs, records, sharedState);
}

/** Sum the usage of two answered directions; absent on both stays absent. */
function mergeCost(
  forward: LLMCostBreakdown | undefined,
  swapped: LLMCostBreakdown | undefined,
): LLMCostBreakdown | undefined {
  if (forward === undefined && swapped === undefined) return undefined;
  return {
    promptTokens: (forward?.promptTokens ?? 0) + (swapped?.promptTokens ?? 0),
    completionTokens: (forward?.completionTokens ?? 0) + (swapped?.completionTokens ?? 0),
    costUSD: Math.round(((forward?.costUSD ?? 0) + (swapped?.costUSD ?? 0)) * 1e6) / 1e6,
  };
}

/**
 * Merge the two record orders of one pair into a single verdict.
 *
 * Both answered: the mean, with the two components kept for analysis. One
 * answered: that verdict wins, because a neutral reply is a missing
 * measurement rather than evidence of a non-match. Neither answered: neutral
 * with the forward cause, so a caller gating on `neutralCause` still sees one.
 */
function mergeBidirectional(forward: LLMScorerResult, swapped: LLMScorerResult): LLMScorerResult {
  const forwardNeutral = forward.neutralCause !== undefined;
  const swappedNeutral = swapped.neutralCause !== undefined;
  const bothAnswered = !forwardNeutral && !swappedNeutral;
  const onlySwappedAnswered = forwardNeutral && !swappedNeutral;
  const onlyForwardAnswered = !forwardNeutral && swappedNeutral;
  const neitherAnswered = forwardNeutral && swappedNeutral;
  const survivor = onlySwappedAnswered ? swapped : onlyForwardAnswered ? forward : undefined;
  const llmScore = bothAnswered
    ? (forward.llmScore + swapped.llmScore) / 2
    : survivor === undefined
      ? 0.5
      : survivor.llmScore;
  const reasoning = bothAnswered
    ? `${forward.reasoning} | swapped: ${swapped.reasoning}`
    : survivor === undefined
      ? forward.reasoning
      : survivor.reasoning;
  const neutralCause = neitherAnswered ? forward.neutralCause : undefined;
  const cost = mergeCost(forward.cost, swapped.cost);
  return {
    leftId: forward.leftId,
    rightId: forward.rightId,
    originalScore: forward.originalScore,
    llmScore,
    reasoning,
    ...(neutralCause === undefined ? {} : { neutralCause }),
    ...(cost === undefined ? {} : { cost }),
    forwardScore: forward.llmScore,
    swappedScore: swapped.llmScore,
  };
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

    // A prompt carries `pairsPerPrompt` pairs (1 by default): the grouping is
    // the only difference between the single-pair and the batched paths. The
    // prompt style is orthogonal: the conflict framing asks the same JSON
    // contract with a different decision rule.
    const prompts = chunkArray(batch, state.pairsPerPrompt).map((group) => ({
      group,
      prompt:
        state.pairsPerPrompt === 1
          ? buildPairPrompt(
              records[group[0]!.leftId] ?? {},
              records[group[0]!.rightId] ?? {},
              state.promptStyle,
              state.identityCard,
              state.crossLingual,
            )
          : buildBatchedPairPrompt(
              group.map(
                (pair) => [records[pair.leftId] ?? {}, records[pair.rightId] ?? {}] as const,
              ),
              state.promptStyle,
              state.identityCard,
              state.crossLingual,
            ),
    }));

    const answers = await Promise.allSettled(
      prompts.map(({ prompt }) => callLLMWithRetry(prompt, state)),
    );

    for (let index = 0; index < prompts.length; index++) {
      const { group } = prompts[index]!;
      const settled = answers[index]!;

      if (settled.status === 'fulfilled') {
        const verdicts =
          state.pairsPerPrompt === 1
            ? [parseSingleVerdict(settled.value.content, state.logger)]
            : parseBatchedVerdicts(settled.value.content, group.length, state.logger);
        // One prompt bills one usage record; split it across the pairs it
        // answered, remainder on the first, so the report's totals still add up.
        const shares = splitUsage(settled.value.usage, group.length);
        for (let slot = 0; slot < group.length; slot++) {
          const pair = group[slot]!;
          const verdict = verdicts[slot]!;
          const share = shares?.[slot];
          results.push({
            leftId: pair.leftId,
            rightId: pair.rightId,
            originalScore: pair.probability ?? pair.score,
            llmScore: verdict.score,
            reasoning: verdict.reasoning,
            ...(verdict.neutralCause === undefined ? {} : { neutralCause: verdict.neutralCause }),
            ...(share && {
              cost: {
                promptTokens: share.promptTokens,
                completionTokens: share.completionTokens,
                costUSD: computeCost(
                  share.promptTokens,
                  share.completionTokens,
                  state.provider,
                  state.model,
                ),
              },
            }),
          });
        }
        state.circuit.consecutiveFailures = 0;
        state.circuit.openSince = null;
      } else {
        // One failed request is one provider failure, however many pairs it
        // carried; every pair in it is answered neutrally and kept.
        state.circuit.consecutiveFailures++;
        if (state.circuit.consecutiveFailures >= state.cbThreshold) {
          state.circuit.openSince = Date.now();
          state.logger?.warn('LLM scorer circuit breaker tripped', {
            operation: 'scoreWithLLM',
            circuitKey: `${state.apiBase}:${state.model}`,
            consecutiveFailures: state.circuit.consecutiveFailures,
          });
        }
        for (const pair of group) {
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
  }

  return results;
}

/**
 * Split one prompt's usage across the pairs it answered.
 *
 * Integer tokens: the remainder goes to the first pair, so the shares sum to
 * the billed usage exactly and a report summed over pairs equals the bill.
 */
function splitUsage(
  usage: LLMCompletion['usage'],
  count: number,
): { promptTokens: number; completionTokens: number }[] | undefined {
  if (usage === undefined) return undefined;
  return Array.from({ length: count }, (_, index) => ({
    promptTokens:
      Math.floor(usage.promptTokens / count) + (index === 0 ? usage.promptTokens % count : 0),
    completionTokens:
      Math.floor(usage.completionTokens / count) +
      (index === 0 ? usage.completionTokens % count : 0),
  }));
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
  pairsPerPrompt: number;
  promptStyle: PromptStyle;
  identityCard?: string;
  crossLingual: boolean;
  thinking?: ThinkingMode;
  maxRetries: number;
  retryBaseMs: number;
  maxRetryDelayMs: number;
  minIntervalMs: number;
  paceKey: string;
  circuit: CircuitState;
  cbThreshold: number;
  cbCooldownMs: number;
  logger?: ILogger;
}

/**
 * Call the LLM API with the provider retry policy.
 *
 * A 429 or 5xx is retried with exponential backoff, honouring a `Retry-After`
 * hint (seconds or HTTP date) and clamping the wait to `maxRetryDelayMs`;
 * every other 4xx is thrown on the first answer because the same request will
 * be rejected again. Request starts are paced per endpoint so the concurrent
 * workers of one batch do not reopen the rate-limit window they are waiting on.
 */
async function callLLMWithRetry(prompt: string, state: SharedState): Promise<LLMCompletion> {
  // Every path either returns a response or throws, so the loop needs no
  // trailing "unreachable" error.
  for (let attempt = 0; ; attempt++) {
    try {
      await paceRequest(state.paceKey, state.minIntervalMs);
      return await callLLM(
        state.apiBase,
        state.apiKey,
        state.model,
        prompt,
        state.maxTokens,
        state.thinking,
      );
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      const http = err instanceof LLMHttpError ? err : undefined;

      // A non-retryable status is final; so is an exhausted attempt budget.
      if (http?.retryable === false || attempt >= state.maxRetries) throw error;

      // Exponential backoff, or the server's own hint when it sent one.
      const delay = Math.min(
        state.maxRetryDelayMs,
        http?.retryAfterMs ?? state.retryBaseMs * Math.pow(2, attempt),
      );
      state.logger?.warn(
        `LLM API call failed (attempt ${attempt + 1}/${state.maxRetries + 1}), retrying in ${delay}ms`,
        { operation: 'callLLMWithRetry', cause: error.message },
      );
      await sleep(delay);
    }
  }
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

/** Render one record as indented `field: value` lines. */
function renderFields(record: Record<string, unknown>): string {
  return Object.entries(record)
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([k, v]) => `  ${k}: ${String(v)}`)
    .join('\n');
}

/**
 * The decision rule of the conflict framing, shared by the single-pair and
 * batched prompts.
 *
 * The wording follows the OpenSanctions Pairs paper's default prompt
 * (Appendix C.1), which fixes one prompt for every model in its Table 3:
 * contradiction detection, name variation and missing fields treated as
 * normal, and the default the same entity unless explicit conflicts exist.
 * The output contract stays the numeric score so a conflict verdict is on the
 * same axis as the first pass.
 */
const CONFLICT_RULES = `- Name variations (transliterations, nicknames, titles) are common, and the same entity often appears across sources with variations.
- Missing fields are normal: absence of data is NOT evidence of difference.
- Decision process: look for CONTRADICTORY evidence (different dates, conflicting ids, incompatible attributes).
- If NO contradictions are found the score is near 1 (same entity); only a low score when explicit conflicts exist.
The DEFAULT is the same entity unless you find proof of difference.`;

/**
 * The decision rule of the rule-guided framing, shared by the single-pair and
 * batched prompts.
 *
 * The wording follows the Rule-Guided zero-shot prompt of the Billiger.de
 * Products benchmark (arXiv:2609.37713, Figure 3): variants of a product line
 * are not matches, a conflict in an identifying attribute is not a match,
 * missing attributes alone are not a conflict, and a match requires positive
 * evidence of equivalence. The output contract stays the numeric score so the
 * verdict is on the same axis as the other framings.
 */
const RULE_GUIDED_RULES = `- Product variants are NOT matches: different sizes, colors, configurations, or package quantities are DIFFERENT products with different GTINs.
- Score 1 ONLY if both records refer to the exact same product (same GTIN or barcode).
- Score 0 if they are variants of the same product line, such as a different size, color, capacity, or configuration.
- Score 0 if core identifying attributes conflict, including model numbers, dimensions, capacity, color, or configuration.
- Missing attributes alone are NOT a conflict.
- A match requires positive evidence of equivalence.`;

/**
 * The cross-lingual note appended when `LLMScorerConfig.crossLingual` is on.
 *
 * Framing-neutral and one sentence: it states what the rule-guided discipline
 * already says about missing attributes, applied to the language attribute, so
 * it adds no task-specific vocabulary to the prompt.
 */
const CROSS_LINGUAL_NOTE =
  '\nThe two records may be written in different languages. Compare what they mean, not the language or script they are written in; a difference in language is neither a conflict nor evidence of a match.\n';

/** Build the single-pair prompt in the requested framing. */
function buildPairPrompt(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  style: PromptStyle,
  identityCard = '',
  crossLingual = false,
): string {
  const fieldsA = renderFields(a);
  const fieldsB = renderFields(b);
  const languageNote = crossLingual ? CROSS_LINGUAL_NOTE : '';
  if (style === 'anchored') {
    return `Determine whether these two records refer to the same real-world entity by applying the identity card below as the definition of a match.
Respond with a JSON object: {"score": <0-1>, "reasoning": "<brief>"}

Identity card:
${identityCard}
${languageNote}
Record A:
${fieldsA}

Record B:
${fieldsB}

Apply the identity card: Score: 1 = same entity under the identity card, 0 = different entities under it.`;
  }
  if (style === 'conflict') {
    return `Determine whether these two records refer to the same real-world entity by looking for CONFLICTS, not similarities.
Respond with a JSON object: {"score": <0-1>, "reasoning": "<brief>"}

${CONFLICT_RULES}
${languageNote}
Record A:
${fieldsA}

Record B:
${fieldsB}

Is there an explicit conflict between these records? Score: 1 = no conflict (same entity), 0 = explicit conflict (different entities).`;
  }
  if (style === 'rule-guided') {
    return `Determine whether these two records refer to the same real-world product by applying the identity rules below.
Respond with a JSON object: {"score": <0-1>, "reasoning": "<brief>"}

Identity rules:
${RULE_GUIDED_RULES}
${languageNote}
Record A:
${fieldsA}

Record B:
${fieldsB}

Apply the identity rules: Score: 1 = the same product under the rules, 0 = different products under them.`;
  }
  if (style === 'rule-guided-card') {
    return `Determine whether these two records refer to the same real-world product by applying the identity card and the identity rules below.
Respond with a JSON object: {"score": <0-1>, "reasoning": "<brief>"}

Identity card:
${identityCard}

Identity rules:
${RULE_GUIDED_RULES}
${languageNote}
Record A:
${fieldsA}

Record B:
${fieldsB}

Apply the identity card and the rules: Score: 1 = the same product under both, 0 = different products under them.`;
  }
  return `Determine if these two records refer to the same real-world entity.
Respond with a JSON object: {"score": <0-1>, "reasoning": "<brief>"}
${languageNote}
Record A:
${fieldsA}

Record B:
${fieldsB}

Are these the same entity? Score: 1 = definitely same, 0 = definitely different.`;
}

/**
 * Build one prompt for several pairs.
 *
 * Each pair keeps the single-pair layout (`Record A` / `Record B`) and is
 * numbered; the reply is a JSON array with the pair number echoed back, so a
 * missing or reordered answer can be matched to the right pair instead of by
 * position alone. The instruction is paid once per group rather than once per
 * pair.
 */
function buildBatchedPairPrompt(
  pairs: readonly (readonly [Record<string, unknown>, Record<string, unknown>])[],
  style: PromptStyle,
  identityCard = '',
  crossLingual = false,
): string {
  const languageNote = crossLingual ? CROSS_LINGUAL_NOTE : '';
  const blocks = pairs.map(
    ([a, b], index) =>
      `Pair ${index + 1}:\nRecord A:\n${renderFields(a)}\n\nRecord B:\n${renderFields(b)}`,
  );
  const rule =
    style === 'anchored'
      ? `Apply this identity card as the definition of a match:\n${identityCard}\nFor each pair score: 1 = same entity under the identity card, 0 = different entities under it.`
      : style === 'conflict'
        ? `For each pair look for CONFLICTS, not similarities.\n${CONFLICT_RULES}\nScore: 1 = no conflict (same entity), 0 = explicit conflict (different entities).`
        : style === 'rule-guided'
          ? `Apply these identity rules as the definition of a match:\n${RULE_GUIDED_RULES}\nFor each pair score: 1 = the same product under the rules, 0 = different products under them.`
          : style === 'rule-guided-card'
            ? `Apply this identity card and these identity rules as the definition of a match:\n${identityCard}\n${RULE_GUIDED_RULES}\nFor each pair score: 1 = the same product under both, 0 = different products under them.`
            : 'Score: 1 = definitely same, 0 = definitely different.';

  return `You are given ${pairs.length} record pairs. For each pair decide whether the two records refer to the same real-world entity.
Respond with a JSON array only, one object per pair, with the pair number:
[{"pair": 1, "score": <0-1>, "reasoning": "<brief>"}, ...]
${rule}
${languageNote}
${blocks.join('\n\n')}`;
}

/** Drop markdown code fences around a JSON reply. */
function stripFences(content: string): string {
  return content
    .replace(/```json\n?/g, '')
    .replace(/```\n?/g, '')
    .trim();
}

/** Parse the single-pair reply. */
function parseSingleVerdict(content: string, logger?: ILogger): ParsedVerdict {
  try {
    const parsed = JSON.parse(stripFences(content)) as { score?: unknown; reasoning?: unknown };
    // A reply that parses but carries no usable score is not a verdict. Coercing
    // it would put NaN on the score axis, where every comparison is false — the
    // pair would be silently rejected by a model that never answered.
    if (typeof parsed.score !== 'number' || !Number.isFinite(parsed.score)) {
      return {
        score: 0.5,
        reasoning: 'failed to parse LLM response: no numeric score',
        neutralCause: 'unparseable',
      };
    }
    return {
      score: Math.max(0, Math.min(1, parsed.score)),
      reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : 'no reasoning provided',
    };
  } catch {
    logger?.warn(
      'LLM JSON response parse failed — returning neutral score as graceful degradation',
    );
    return {
      score: 0.5,
      reasoning: 'failed to parse LLM response',
      neutralCause: 'unparseable',
    };
  }
}

/**
 * Parse a batched reply into one verdict per pair, in pair order.
 *
 * A pair the reply skipped, or answered with a non-numeric score, is neutral
 * with `unparseable` — never a rejection: in a batched prompt one malformed
 * element must not drop a pair the model may have confirmed.
 */
function parseBatchedVerdicts(content: string, count: number, logger?: ILogger): ParsedVerdict[] {
  const unread: ParsedVerdict = {
    score: 0.5,
    reasoning: 'failed to parse batched LLM response',
    neutralCause: 'unparseable',
  };
  const nothing = (): ParsedVerdict[] => Array.from({ length: count }, () => unread);

  let items: unknown;
  try {
    items = JSON.parse(stripFences(content));
  } catch {
    logger?.warn(
      'Batched LLM JSON response parse failed — returning neutral scores as graceful degradation',
    );
    return nothing();
  }
  if (!Array.isArray(items)) return nothing();

  const out = nothing();
  items.forEach((item, position) => {
    if (item === null || typeof item !== 'object') return;
    const entry = item as { pair?: unknown; score?: unknown; reasoning?: unknown };
    // The pair number is the contract; position is the fallback for a model
    // that echoed the answers in order without numbering them.
    const slot = typeof entry.pair === 'number' ? entry.pair - 1 : position;
    if (slot < 0 || slot >= count || out[slot] !== unread) return;
    if (typeof entry.score !== 'number' || !Number.isFinite(entry.score)) return;
    out[slot] = {
      score: Math.max(0, Math.min(1, entry.score)),
      reasoning: typeof entry.reasoning === 'string' ? entry.reasoning : 'no reasoning provided',
    };
  });
  return out;
}

/**
 * `Retry-After` hint of a failed response, in milliseconds.
 *
 * The header bag is optional on purpose: a stubbed or proxied response object
 * may carry no headers at all, and a missing hint must not mask the status.
 */
function retryAfterOf(response: Response): number | undefined {
  const headers = response.headers as Headers | undefined;
  const value =
    headers !== undefined && typeof headers.get === 'function' ? headers.get('retry-after') : null;
  return parseRetryAfterMs(value);
}

/** Call the LLM API and return the raw completion. */
async function callLLM(
  baseUrl: string,
  apiKey: string,
  model: string,
  prompt: string,
  maxTokens: number,
  thinking?: ThinkingMode,
): Promise<LLMCompletion> {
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
      ...(thinking === undefined ? {} : { thinking: { type: thinking } }),
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new LLMHttpError(
      `LLM API error ${response.status}: ${errText}`,
      response.status,
      retryAfterOf(response),
    );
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

  return usage === undefined ? { content } : { content, usage };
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
