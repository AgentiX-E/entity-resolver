/**
 * LLM extraction (Layer 3 of the text cascade).
 *
 * Vendor-neutral by construction: the transport is an {@link LLMProvider}, so
 * DeepSeek, Zhipu/GLM, OpenAI, vLLM, SGLang, Ollama, or a user-defined
 * implementation all work without code changes. Endpoints, model ids, and keys
 * come from options or the environment, never from literals.
 *
 * Responsibilities kept here (and not pushed into providers):
 *   - prompt construction from field descriptors;
 *   - response parsing and type coercion;
 *   - one corrective retry when the model returns unusable JSON;
 *   - circuit breaking so a down endpoint stops costing latency.
 */

import type { FieldDescriptor } from '../extractor.js';
import { buildExtractionPrompt, parseLLMResponse } from './prompt-builder.js';
import type { PromptInput } from './prompt-builder.js';
import { coerce } from '../normalization/type-coercion.js';
import type { CoercionTarget } from '../normalization/type-coercion.js';
import {
  createLLMProvider,
  estimateCostUsd,
  type LLMProvider,
  type LLMUsage,
  type Pricing,
} from '../document/providers.js';

const MAX_RETRIES = 2;
const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_COOLDOWN_MS = 30_000;

interface CircuitState {
  failures: number;
  lastFailureTime: number;
  isOpen: boolean;
}

let circuitState: CircuitState = { failures: 0, lastFailureTime: 0, isOpen: false };

/** Reset circuit breaker state (useful for testing and for recovery hooks). */
export function resetLLMCircuitBreaker(): void {
  circuitState = { failures: 0, lastFailureTime: 0, isOpen: false };
}

/** Current circuit breaker state (diagnostics). */
export function getCircuitBreakerState(): CircuitState {
  return { ...circuitState };
}

function recordFailure(): void {
  circuitState.failures++;
  circuitState.lastFailureTime = Date.now();
  if (circuitState.failures >= CIRCUIT_BREAKER_THRESHOLD) circuitState.isOpen = true;
}

function circuitOpen(): boolean {
  if (!circuitState.isOpen) return false;
  if (Date.now() - circuitState.lastFailureTime >= CIRCUIT_BREAKER_COOLDOWN_MS) {
    resetLLMCircuitBreaker();
    return false;
  }
  return true;
}

export interface LLMExtractOptions {
  /** Preferred: an explicit provider instance. */
  readonly provider?: LLMProvider;
  /** Legacy: API key. Defaults to `DEEPSEEK_API_KEY` when no provider is given. */
  readonly apiKey?: string;
  /** Legacy: endpoint. Defaults to the DeepSeek preset. */
  readonly apiUrl?: string;
  /** Legacy: model id. Defaults to `deepseek-chat`. */
  readonly model?: string;
  readonly maxRetries?: number;
  readonly pricing?: Pricing;
}

export interface LLMExtractResult {
  readonly attempted: boolean;
  readonly values: Record<string, unknown> | null;
  readonly confidence: number;
  readonly error?: string;
  readonly usage?: LLMUsage;
  readonly costUsd?: number;
  readonly providerId?: string;
}

interface ResolvedProvider {
  readonly provider: LLMProvider;
  readonly pricing?: Pricing;
}

function resolveProvider(options: LLMExtractOptions): ResolvedProvider | null {
  if (options.provider) {
    return options.pricing
      ? { provider: options.provider, pricing: options.pricing }
      : { provider: options.provider };
  }
  const apiKey = options.apiKey ?? process.env.DEEPSEEK_API_KEY;
  if (!apiKey) return null;
  const provider = createLLMProvider({
    kind: 'deepseek',
    model: options.model ?? 'deepseek-chat',
    apiKey,
    ...(options.apiUrl !== undefined ? { baseUrl: options.apiUrl } : {}),
    maxRetries: 0,
  });
  return options.pricing ? { provider, pricing: options.pricing } : { provider };
}

/**
 * Extract entities with an LLM.
 *
 * Returns `attempted: false` when no provider is configured: absence of
 * credentials is a configuration state, not an error.
 */
export async function llmExtract(
  text: string,
  fields: FieldDescriptor[],
  options: LLMExtractOptions = {},
): Promise<LLMExtractResult> {
  const resolved = resolveProvider(options);
  if (!resolved) return { attempted: false, values: null, confidence: 0 };

  if (circuitOpen()) {
    return {
      attempted: true,
      values: null,
      confidence: 0,
      error: 'Circuit breaker open — too many consecutive failures',
      providerId: resolved.provider.id,
    };
  }

  const promptInput: PromptInput = { text, fields };
  const prompt = buildExtractionPrompt(promptInput);
  const maxRetries = Math.max(1, options.maxRetries ?? MAX_RETRIES);

  let promptTokens = 0;
  let completionTokens = 0;
  let cacheHitTokens = 0;
  let cacheMissTokens = 0;
  let lastError = 'All extraction attempts failed';

  // Accumulate the split the provider invoices. Collapsing a cached prefix
  // into the full-rate prompt total would bill it at the wrong rate; keeping
  // the split lets estimateCostUsd apply the cache price per provider.
  const accumulatedUsage = (): LLMUsage => ({
    promptTokens,
    completionTokens,
    ...(cacheHitTokens > 0 ? { cacheHitTokens } : {}),
    ...(cacheMissTokens > 0 ? { cacheMissTokens } : {}),
  });

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const repair =
      attempt === 0
        ? ''
        : `\n\nYour previous answer was not usable JSON. Return ONLY a JSON object with the fields: ${fields
            .map((field) => field.name)
            .join(', ')}.`;
    try {
      const response = await resolved.provider.complete({
        system: prompt.systemMessage,
        user: `${prompt.userMessage}${repair}`,
        temperature: 0,
        maxTokens: 500,
      });
      promptTokens += response.usage.promptTokens;
      completionTokens += response.usage.completionTokens;
      cacheHitTokens += response.usage.cacheHitTokens ?? 0;
      cacheMissTokens += response.usage.cacheMissTokens ?? 0;

      const parsed = parseLLMResponse(response.content);
      if (!parsed) {
        lastError = 'LLM response was not valid JSON';
        continue;
      }

      const values = coerceFields(parsed, fields);
      const requiredFields = fields.filter((field) => field.required);
      const requiredFilled = requiredFields.every((field) => values[field.name] !== undefined);
      if (!requiredFilled) {
        lastError = 'Required fields were not extracted';
        continue;
      }

      resetLLMCircuitBreaker();
      const filled = fields.filter((field) => values[field.name] !== undefined).length;
      const ratio = fields.length === 0 ? 0 : filled / fields.length;
      const usage = accumulatedUsage();
      const result: LLMExtractResult = {
        attempted: true,
        values,
        confidence: Math.min(0.9, 0.55 + 0.35 * ratio),
        usage,
        providerId: resolved.provider.id,
        ...(resolved.pricing ? { costUsd: estimateCostUsd(usage, resolved.pricing) } : {}),
      };
      return result;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      recordFailure();
      if (circuitOpen()) break;
    }
  }

  const usage = accumulatedUsage();
  const failure: LLMExtractResult = {
    attempted: true,
    values: null,
    confidence: 0,
    error: lastError,
    usage,
    providerId: resolved.provider.id,
    ...(resolved.pricing ? { costUsd: estimateCostUsd(usage, resolved.pricing) } : {}),
  };
  return failure;
}

function coerceFields(
  parsed: Record<string, unknown>,
  fields: readonly FieldDescriptor[],
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const rawValue = parsed[field.name];
    if (rawValue === null || rawValue === undefined) {
      values[field.name] = undefined;
      continue;
    }
    const coerced = coerce(rawValue, field.type as CoercionTarget);
    values[field.name] = coerced.success ? coerced.value : undefined;
  }
  return values;
}
