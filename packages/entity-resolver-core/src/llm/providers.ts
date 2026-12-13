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

export type ProviderKind = 'openai-compatible' | 'deepseek' | 'zhipu' | 'openai' | 'custom';

export interface Pricing {
  readonly inputPerMillionUsd: number;
  readonly outputPerMillionUsd: number;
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

  constructor(message: string, status = 0, retryable = false) {
    super(message);
    this.name = 'LLMProviderError';
    this.status = status;
    this.retryable = retryable;
  }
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
    pricing: { inputPerMillionUsd: 0.28, outputPerMillionUsd: 0.42 },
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

/** USD estimate for one call. */
export function estimateCostUsd(usage: LLMUsage, pricing: Pricing): number {
  const cost =
    (usage.promptTokens / 1_000_000) * pricing.inputPerMillionUsd +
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
  readonly usage?: { readonly prompt_tokens?: unknown; readonly completion_tokens?: unknown };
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
  return { promptTokens, completionTokens };
}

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
  const baseUrl = preset.baseUrl.replace(/\/+$/, '');
  const url = `${baseUrl}/chat/completions`;
  const timeoutMs = config.timeoutMs ?? 30_000;
  const maxRetries = Math.max(0, config.maxRetries ?? 2);
  const temperature = config.temperature ?? 0;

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

      // Every iteration either returns a response or throws, so the loop needs
      // no trailing "unreachable" error path.
      for (let attempt = 0; ; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => {
          controller.abort();
        }, timeoutMs);
        try {
          const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            signal: controller.signal,
          });
          if (!response.ok) {
            const text = await response.text().catch(() => '');
            const retryable = response.status === 429 || response.status >= 500;
            throw new LLMProviderError(
              `HTTP ${response.status}: ${text.slice(0, 300)}`,
              response.status,
              retryable,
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
          await sleep(300 * 2 ** attempt);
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
  const baseUrl = (config.baseUrl ?? preset?.baseUrl ?? 'http://127.0.0.1:8080/v1').replace(
    /\/+$/,
    '',
  );
  const url = `${baseUrl}/embeddings`;
  const timeoutMs = config.timeoutMs ?? 20_000;

  return {
    id: `${config.kind}:${config.model}`,
    model: config.model,
    dimensions: config.dimensions ?? 0,
    async embed(texts: readonly string[]): Promise<number[][]> {
      if (texts.length === 0) return [];
      const controller = new AbortController();
      const timer = setTimeout(() => {
        controller.abort();
      }, timeoutMs);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ model: config.model, input: [...texts] }),
          signal: controller.signal,
        });
        if (!response.ok) {
          const text = await response.text().catch(() => '');
          throw new LLMProviderError(
            `HTTP ${response.status}: ${text.slice(0, 200)}`,
            response.status,
            response.status === 429 || response.status >= 500,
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
          throw new LLMProviderError(`expected ${texts.length} embeddings, received ${out.length}`);
        }
        return out;
      } finally {
        clearTimeout(timer);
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
