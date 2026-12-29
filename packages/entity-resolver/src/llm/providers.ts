/**
 * Model provider abstraction.
 *
 * The pipeline must not know which vendor produced a completion. Everything
 * vendor-specific lives in configuration: endpoint, model id, auth header,
 * JSON-mode support, and pricing. Users can supply their own {@link LLMProvider}
 * or {@link EmbeddingProvider} implementation without touching the pipeline.
 *
 * Both weak (non-reasoning) and strong (reasoning) models are first-class:
 * reasoning models are handled by leaving sampling decisions to the provider
 * and by never relying on temperature for determinism.
 *
 * Cost is measured, not assumed: usage is read from the response, falling back
 * to a character-based estimate when a provider omits it.
 */

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end--;
  return value.slice(0, end);
}

export type ProviderKind = 'openai-compatible' | 'deepseek' | 'zhipu' | 'openai' | 'custom';

export interface Pricing {
  readonly inputPerMillionUsd: number;
  readonly outputPerMillionUsd: number;
  /**
   * Rate for prompt tokens the provider served from its prefix cache.
   *
   * A cached prefix is the normal case here: the field contract is identical
   * for every document in a run, so the provider bills it once at the input
   * rate and afterwards at this one. Defaults to the input rate, which is the
   * conservative reading — a report that cannot see a discount must not
   * assume one.
   */
  readonly cacheInputPerMillionUsd?: number;
}

export interface LLMProviderConfig {
  readonly kind: ProviderKind;
  readonly model: string;
  /** Read from the environment by the caller; never hardcoded in libraries. */
  readonly apiKey?: string;
  readonly baseUrl?: string;
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  /** Base of the exponential backoff in ms (default: the provider policy). */
  readonly retryBaseMs?: number;
  /** Ceiling of a single backoff wait in ms, including a `Retry-After` hint. */
  readonly maxRetryDelayMs?: number;
  /** Minimum spacing between request starts in ms (0 disables pacing). */
  readonly minIntervalMs?: number;
  /**
   * Reasoning switch of providers with a thinking mode (Zhipu GLM-4.7+).
   *
   * The 4.7 family thinks by default and reasoning tokens count against
   * `maxTokens`: a structured JSON request with a small cap comes back with an
   * empty completion and `finish_reason: length`. Structured matching calls
   * default to `disabled` so the cap pays for the answer, not the monologue;
   * pass `enabled` to opt back in.
   */
  readonly thinking?: 'enabled' | 'disabled';
  /** Ask the provider for a JSON object response when supported. */
  readonly jsonMode?: boolean;
  readonly extraHeaders?: Readonly<Record<string, string>>;
  readonly pricing?: Pricing;
}

export interface LLMRequest {
  readonly system: string;
  readonly user: string;
  readonly jsonSchema?: Record<string, unknown>;
  readonly temperature?: number;
  readonly maxTokens?: number;
}

export interface LLMUsage {
  readonly promptTokens: number;
  readonly completionTokens: number;
  /**
   * Prompt tokens the provider served from its prefix cache, when it says so.
   *
   * Carried rather than inferred: the split is the provider's own bill, and a
   * pipeline that cannot see it reports a cost nobody pays — up to ten times
   * the real figure on a workload whose prompt is a repeated contract.
   */
  readonly cacheHitTokens?: number;
  /** Prompt tokens billed at the full input rate, when the provider says so. */
  readonly cacheMissTokens?: number;
}

export interface LLMResponse {
  readonly content: string;
  /**
   * Why the model stopped, as the provider reported it.
   *
   * `length` means the answer was cut at the token cap — the caller has to raise
   * the cap and ask again, because the answer it received is incomplete. An
   * empty `content` with `length` is a reasoning model that spent the whole
   * budget thinking, not a model that had nothing to say.
   */
  readonly finishReason?: string;
  readonly usage: LLMUsage;
  readonly model: string;
}

export interface LLMProvider {
  /** Stable identifier used in provenance and reports. */
  readonly id: string;
  readonly model: string;
  complete(request: LLMRequest): Promise<LLMResponse>;
}

export interface EmbeddingProviderConfig {
  readonly kind: 'openai-compatible' | 'zhipu' | 'openai' | 'custom';
  readonly model: string;
  readonly apiKey?: string;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  readonly retryBaseMs?: number;
  readonly maxRetryDelayMs?: number;
  readonly minIntervalMs?: number;
  readonly dimensions?: number;
}

export interface EmbeddingProvider {
  readonly id: string;
  readonly model: string;
  readonly dimensions: number;
  embed(texts: readonly string[]): Promise<number[][]>;
}

/** Thrown for transport and protocol failures. */
export class LLMProviderError extends Error {
  readonly status: number;
  readonly retryable: boolean;
  /** Server-requested wait before the next attempt, when the response named one. */
  readonly retryAfterMs?: number;

  constructor(message: string, status = 0, retryable = false, retryAfterMs?: number) {
    super(message);
    this.name = 'LLMProviderError';
    this.status = status;
    this.retryable = retryable;
    if (retryAfterMs !== undefined) this.retryAfterMs = retryAfterMs;
  }
}

/**
 * Retry and pacing policy of one provider.
 *
 * A 429 from a hosted chat API is a rate-limit signal, not a billing failure:
 * the account is fine and the request will succeed once the window clears.
 * The policy therefore retries 429 and 5xx responses, waits exponentially
 * between attempts, and paces request starts so concurrent workers do not
 * hammer the window again the moment it opens. Zhipu's GLM endpoints enforce
 * a per-minute window and answer 429 with error code 1305 under bursts, so
 * they get more attempts, a longer base wait and a paced start interval.
 */
export interface RetryPolicy {
  readonly maxRetries: number;
  readonly retryBaseMs: number;
  readonly maxRetryDelayMs: number;
  readonly minIntervalMs: number;
}

const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxRetries: 2,
  retryBaseMs: 300,
  maxRetryDelayMs: 60_000,
  minIntervalMs: 0,
};

const ZHIPU_RETRY_POLICY: RetryPolicy = {
  maxRetries: 10,
  retryBaseMs: 2_000,
  maxRetryDelayMs: 120_000,
  minIntervalMs: 400,
};

/**
 * Retry and pacing defaults of a provider kind.
 *
 * Accepts any provider id: the scorer's own provider list (anthropic, ollama)
 * shares the default policy, only Zhipu carries the tighter window preset.
 */
export function providerRetryPolicy(kind: string): RetryPolicy {
  return kind === 'zhipu' ? ZHIPU_RETRY_POLICY : DEFAULT_RETRY_POLICY;
}

/**
 * Milliseconds a `Retry-After` header asks the client to wait.
 *
 * The header is either a number of seconds or an HTTP date. Anything else is
 * ignored: a malformed hint must not turn into an infinite or negative wait.
 */
export function parseRetryAfterMs(value: string | null, now = Date.now()): number | undefined {
  if (value === null) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? Math.max(0, Math.round(seconds * 1000)) : undefined;
  }
  const at = Date.parse(trimmed);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, at - now);
}

interface Preset {
  readonly baseUrl: string;
  readonly jsonMode: boolean;
  readonly pricing: Pricing;
}

/**
 * Provider presets. Pricing is an estimate snapshot (`2026-12`) used only for
 * reporting; override it per deployment to match your contract.
 */
export const PROVIDER_PRESETS: Readonly<Record<Exclude<ProviderKind, 'custom'>, Preset>> = {
  deepseek: {
    baseUrl: 'https://api.deepseek.com/v1',
    jsonMode: true,
    // Cache reads are a tenth of the input rate on this provider, which is why
    // the contract is put in a prefix rather than in every user turn.
    // DeepSeek's 2026-12 rate card, off-peak: deepseek-flash (and the legacy
    // chat/reasoner aliases it serves) is $0.15 input / $0.60 output per 1M
    // tokens and $0.003 for a cache hit. Peak hours (01:00-04:00 and
    // 06:00-10:00 UTC, Mon-Fri) double every rate.
    pricing: {
      inputPerMillionUsd: 0.15,
      outputPerMillionUsd: 0.6,
      cacheInputPerMillionUsd: 0.003,
    },
  },
  zhipu: {
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    jsonMode: true,
    pricing: { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.1 },
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    jsonMode: true,
    pricing: { inputPerMillionUsd: 0.15, outputPerMillionUsd: 0.6 },
  },
  'openai-compatible': {
    baseUrl: 'http://127.0.0.1:8080/v1',
    jsonMode: false,
    pricing: { inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
  },
};

/** Rough token estimate used only when a provider omits usage data. */
export function estimateTokens(text: string): number {
  let cjk = 0;
  for (const ch of text) {
    if (/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(ch)) cjk++;
  }
  const latin = text.length - cjk;
  return Math.ceil(latin / 4 + cjk / 1.5);
}

/**
 * USD estimate for one call.
 *
 * The prompt is split the way the provider reported it. When it reported only
 * one half, the other is the remainder; when it reported neither, the whole
 * prompt is billed at the input rate. A provider that reports both is believed
 * even if the two do not add up to `promptTokens`, because the split is what it
 * invoices.
 */
export function estimateCostUsd(usage: LLMUsage, pricing: Pricing): number {
  const prompt = Math.max(0, usage.promptTokens);
  const hit = usage.cacheHitTokens;
  const miss = usage.cacheMissTokens;
  let cachedTokens: number;
  let fullRateTokens: number;
  if (hit !== undefined && miss !== undefined) {
    cachedTokens = Math.max(0, hit);
    fullRateTokens = Math.max(0, miss);
  } else if (hit !== undefined) {
    cachedTokens = Math.min(Math.max(0, hit), prompt);
    fullRateTokens = prompt - cachedTokens;
  } else if (miss !== undefined) {
    fullRateTokens = Math.min(Math.max(0, miss), prompt);
    cachedTokens = prompt - fullRateTokens;
  } else {
    cachedTokens = 0;
    fullRateTokens = prompt;
  }
  const cacheRate = pricing.cacheInputPerMillionUsd ?? pricing.inputPerMillionUsd;
  const cost =
    (fullRateTokens / 1_000_000) * pricing.inputPerMillionUsd +
    (cachedTokens / 1_000_000) * cacheRate +
    (usage.completionTokens / 1_000_000) * pricing.outputPerMillionUsd;
  return Number(cost.toFixed(8));
}

function resolvePreset(config: LLMProviderConfig): Preset {
  if (config.kind === 'custom') {
    return {
      baseUrl: config.baseUrl ?? 'http://127.0.0.1:8080/v1',
      jsonMode: config.jsonMode ?? false,
      pricing: config.pricing ?? { inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
    };
  }
  const preset = PROVIDER_PRESETS[config.kind];
  return {
    baseUrl: config.baseUrl ?? preset.baseUrl,
    jsonMode: config.jsonMode ?? preset.jsonMode,
    pricing: config.pricing ?? preset.pricing,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

interface OpenAIChatResponse {
  readonly choices?: readonly {
    readonly message?: { readonly content?: unknown };
    readonly finish_reason?: unknown;
  }[];
  readonly usage?: {
    readonly prompt_tokens?: unknown;
    readonly completion_tokens?: unknown;
    /** DeepSeek: prompt tokens served from the prefix cache. */
    readonly prompt_cache_hit_tokens?: unknown;
    /** DeepSeek: prompt tokens billed at the input rate. */
    readonly prompt_cache_miss_tokens?: unknown;
  };
  readonly model?: unknown;
}

interface ReadReply {
  readonly content: string;
  readonly finishReason?: string;
}

function readReply(payload: unknown): ReadReply {
  if (typeof payload !== 'object' || payload === null) {
    throw new LLMProviderError('response payload is not an object', 0, false);
  }
  const response = payload as OpenAIChatResponse;
  const choice = response.choices?.[0];
  const content = choice?.message?.content;
  const finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : undefined;
  if (typeof content === 'string' && content.length > 0) {
    return finishReason === undefined ? { content } : { content, finishReason };
  }
  // An answer cut at the cap returns nothing but the reason it was cut. That is
  // recoverable — the caller raises the cap — so it is reported, not thrown.
  if (finishReason === 'length') return { content: '', finishReason };
  throw new LLMProviderError('response contains no content', 0, false);
}

function readUsage(payload: unknown, prompt: string, content: string): LLMUsage {
  const usage = (payload as OpenAIChatResponse).usage;
  const promptTokens =
    typeof usage?.prompt_tokens === 'number' ? usage.prompt_tokens : estimateTokens(prompt);
  const completionTokens =
    typeof usage?.completion_tokens === 'number'
      ? usage.completion_tokens
      : estimateTokens(content);
  const hit =
    typeof usage?.prompt_cache_hit_tokens === 'number' ? usage.prompt_cache_hit_tokens : undefined;
  const miss =
    typeof usage?.prompt_cache_miss_tokens === 'number'
      ? usage.prompt_cache_miss_tokens
      : undefined;
  // A provider that reports one half has reported the split: the remainder is
  // the other half. Filling it here keeps every consumer from deriving it and
  // disagreeing about rounding.
  const cacheHitTokens = hit ?? (miss === undefined ? undefined : Math.max(0, promptTokens - miss));
  const cacheMissTokens = miss ?? (hit === undefined ? undefined : Math.max(0, promptTokens - hit));
  return {
    promptTokens,
    completionTokens,
    ...(cacheHitTokens === undefined ? {} : { cacheHitTokens }),
    ...(cacheMissTokens === undefined ? {} : { cacheMissTokens }),
  };
}

/** DeepSeek model ids that think unless told otherwise (2026-12 V4 family). */
const DEEPSEEK_THINKING_MODELS: ReadonlySet<string> = new Set([
  'deepseek-flash',
  'deepseek-v4-pro',
]);

/**
 * Create an OpenAI-chat-compatible provider.
 *
 * DeepSeek, Zhipu (GLM), OpenAI, vLLM, SGLang, Ollama, and LM Studio all expose
 * this protocol, so one implementation covers hosted and self-hosted models.
 */
export function createLLMProvider(config: LLMProviderConfig): LLMProvider {
  if (config.model.trim().length === 0) {
    throw new LLMProviderError('model id must not be empty', 0, false);
  }
  const preset = resolvePreset(config);
  const baseUrl = stripTrailingSlashes(preset.baseUrl);
  const url = `${baseUrl}/chat/completions`;
  const timeoutMs = config.timeoutMs ?? 30_000;
  const policy = providerRetryPolicy(config.kind);
  const maxRetries = Math.max(0, config.maxRetries ?? policy.maxRetries);
  const retryBaseMs = Math.max(0, config.retryBaseMs ?? policy.retryBaseMs);
  const maxRetryDelayMs = Math.max(0, config.maxRetryDelayMs ?? policy.maxRetryDelayMs);
  const minIntervalMs = Math.max(0, config.minIntervalMs ?? policy.minIntervalMs);
  const temperature = config.temperature ?? 0;
  // Request starts are spaced across every worker sharing this provider, so
  // concurrent callers drain the provider's rate window instead of bursting
  // through it and collecting 429s.
  let nextStartAt = 0;
  const pace = async (): Promise<void> => {
    if (minIntervalMs <= 0) return;
    const now = Date.now();
    const wait = nextStartAt - now;
    nextStartAt = Math.max(now, nextStartAt) + minIntervalMs;
    if (wait > 0) await sleep(wait);
  };

  return {
    id: `${config.kind}:${config.model}`,
    model: config.model,
    async complete(request: LLMRequest): Promise<LLMResponse> {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...config.extraHeaders,
      };
      if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

      const body: Record<string, unknown> = {
        model: config.model,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        temperature: request.temperature ?? temperature,
        max_tokens: request.maxTokens ?? config.maxTokens ?? 800,
        stream: false,
      };
      const useJsonMode = config.jsonMode ?? preset.jsonMode;
      if (useJsonMode) body.response_format = { type: 'json_object' };
      if (request.jsonSchema) body.json_schema = request.jsonSchema;
      if (config.kind === 'zhipu') body.thinking = { type: config.thinking ?? 'disabled' };
      else if (
        config.kind === 'deepseek' &&
        (config.thinking !== undefined || DEEPSEEK_THINKING_MODELS.has(config.model))
      ) {
        body.thinking = { type: config.thinking ?? 'disabled' };
      }

      // Every iteration either returns a response or throws, so the loop needs
      // no trailing "unreachable" error path.
      for (let attempt = 0; ; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => {
          controller.abort();
        }, timeoutMs);
        try {
          await pace();
          const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            signal: controller.signal,
          });
          if (!response.ok) {
            const text = await response.text().catch(() => '');
            const retryable = response.status === 429 || response.status >= 500;
            const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
            throw new LLMProviderError(
              `HTTP ${response.status}: ${text.slice(0, 300)}`,
              response.status,
              retryable,
              retryAfterMs,
            );
          }
          const payload: unknown = await response.json();
          const reply = readReply(payload);
          const usage = readUsage(payload, `${request.system}\n${request.user}`, reply.content);
          return {
            content: reply.content,
            usage,
            model: config.model,
            ...(reply.finishReason === undefined ? {} : { finishReason: reply.finishReason }),
          };
        } catch (error) {
          const wrapped =
            error instanceof LLMProviderError
              ? error
              : new LLMProviderError(
                  error instanceof Error ? error.message : String(error),
                  0,
                  true,
                );
          const isLast = attempt >= maxRetries;
          if (!wrapped.retryable || isLast) throw wrapped;
          // A server hint wins over the local schedule; both are capped so a
          // hostile or buggy header cannot stall a run for hours.
          const delay = Math.min(
            maxRetryDelayMs,
            wrapped.retryAfterMs ?? retryBaseMs * 2 ** attempt,
          );
          await sleep(delay);
        } finally {
          clearTimeout(timer);
        }
      }
    },
  };
}

interface EmbeddingResponse {
  readonly data?: readonly { readonly embedding?: unknown }[];
}

/**
 * Create an OpenAI-embeddings-compatible provider.
 */
export function createEmbeddingProvider(config: EmbeddingProviderConfig): EmbeddingProvider {
  const preset = config.kind === 'custom' ? undefined : PROVIDER_PRESETS[config.kind];
  const baseUrl = stripTrailingSlashes(
    config.baseUrl ?? preset?.baseUrl ?? 'http://127.0.0.1:8080/v1',
  );
  const url = `${baseUrl}/embeddings`;
  const timeoutMs = config.timeoutMs ?? 20_000;
  const policy = providerRetryPolicy(config.kind);
  const maxRetries = Math.max(0, config.maxRetries ?? policy.maxRetries);
  const retryBaseMs = Math.max(0, config.retryBaseMs ?? policy.retryBaseMs);
  const maxRetryDelayMs = Math.max(0, config.maxRetryDelayMs ?? policy.maxRetryDelayMs);
  const minIntervalMs = Math.max(0, config.minIntervalMs ?? policy.minIntervalMs);
  let nextStartAt = 0;
  const pace = async (): Promise<void> => {
    if (minIntervalMs <= 0) return;
    const now = Date.now();
    const wait = nextStartAt - now;
    nextStartAt = Math.max(now, nextStartAt) + minIntervalMs;
    if (wait > 0) await sleep(wait);
  };

  return {
    id: `${config.kind}:${config.model}`,
    model: config.model,
    dimensions: config.dimensions ?? 0,
    async embed(texts: readonly string[]): Promise<number[][]> {
      if (texts.length === 0) return [];
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
      for (let attempt = 0; ; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => {
          controller.abort();
        }, timeoutMs);
        try {
          await pace();
          const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({ model: config.model, input: [...texts] }),
            signal: controller.signal,
          });
          if (!response.ok) {
            const text = await response.text().catch(() => '');
            const retryable = response.status === 429 || response.status >= 500;
            const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
            throw new LLMProviderError(
              `HTTP ${response.status}: ${text.slice(0, 200)}`,
              response.status,
              retryable,
              retryAfterMs,
            );
          }
          const payload = (await response.json()) as EmbeddingResponse;
          const out: number[][] = [];
          for (const entry of payload.data ?? []) {
            const embedding = entry.embedding;
            if (!Array.isArray(embedding)) {
              throw new LLMProviderError('embedding entry is not an array');
            }
            out.push(embedding.map((value: unknown) => Number(value)));
          }
          if (out.length !== texts.length) {
            throw new LLMProviderError(
              `expected ${texts.length} embeddings, received ${out.length}`,
            );
          }
          return out;
        } catch (error) {
          const wrapped =
            error instanceof LLMProviderError
              ? error
              : new LLMProviderError(
                  error instanceof Error ? error.message : String(error),
                  0,
                  true,
                );
          const isLast = attempt >= maxRetries;
          if (!wrapped.retryable || isLast) throw wrapped;
          const delay = Math.min(
            maxRetryDelayMs,
            wrapped.retryAfterMs ?? retryBaseMs * 2 ** attempt,
          );
          await sleep(delay);
        } finally {
          clearTimeout(timer);
        }
      }
    },
  };
}

/**
 * Offline lexical embedding provider.
 *
 * Hashed character n-grams with signed accumulation. This is not a semantic
 * model and must not be compared to one; it exists so chunk ranking has a
 * zero-cost, zero-network, fully deterministic option, which matters for
 * privacy-sensitive deployments and for keeping benchmarks reproducible.
 */
export function createHashingEmbeddingProvider(dimensions = 128): EmbeddingProvider {
  const dim = Math.max(16, Math.floor(dimensions));

  const hash = (token: string): number => {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  const tokensOf = (text: string): string[] => {
    const normalized = text.normalize('NFKC').toLowerCase();
    const out: string[] = [];
    for (const word of normalized.split(/[^\p{L}\p{N}]+/u)) {
      if (word.length >= 2) out.push(word);
    }
    const cjk = Array.from(normalized).filter((ch) => /[\u3400-\u9fff]/.test(ch));
    for (let i = 0; i + 1 < cjk.length; i++) out.push(`${cjk[i]}${cjk[i + 1]}`);
    return out;
  };

  return {
    id: 'hashing:lexical',
    model: 'hashing-ngram',
    dimensions: dim,
    embed(texts: readonly string[]): Promise<number[][]> {
      return Promise.resolve(
        texts.map((text) => {
          const vector = new Array<number>(dim).fill(0);
          for (const token of tokensOf(text)) {
            const h = hash(token);
            const index = h % dim;
            const sign = h >>> 31 === 1 ? -1 : 1;
            vector[index] = vector[index]! + sign;
          }
          let norm = 0;
          for (const value of vector) norm += value * value;
          norm = Math.sqrt(norm);
          if (norm > 0) {
            for (let i = 0; i < vector.length; i++) vector[i] = vector[i]! / norm;
          }
          return vector;
        }),
      );
    },
  };
}

/** Cosine similarity for chunk ranking. */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < length; i++) {
    const av = a[i]!;
    const bv = b[i]!;
    dot += av * bv;
    normA += av * av;
    normB += bv * bv;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
