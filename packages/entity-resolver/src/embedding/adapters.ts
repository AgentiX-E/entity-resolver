/**
 * Shared embedding adapter types and helpers (platform-agnostic).
 * Used by both node and browser embedding providers.
 */
export type EmbedRequestBuilder = (texts: readonly string[]) => Record<string, unknown>;
export type EmbedResponseParser = (json: Record<string, unknown>) => Float32Array[];

/** Token usage an embedding provider reports for one request, when present. */
export interface EmbeddingUsage {
  readonly promptTokens: number;
}

export interface ApiEmbeddingConfig {
  readonly name: string;
  readonly endpoint: string;
  readonly dimensions: number;
  readonly headers: Record<string, string>;
  readonly buildRequest: EmbedRequestBuilder;
  readonly parseResponse: EmbedResponseParser;
  readonly maxBatchSize?: number;
  readonly timeoutMs?: number;
  /**
   * Maximum characters per input text when the endpoint enforces an input
   * ceiling. Over-long texts are truncated to this many characters before the
   * request: the local ONNX encoder truncates at its own 512-token context,
   * while an API rejects the whole batch when one text exceeds its limit.
   * Default: no truncation.
   */
  readonly maxInputChars?: number;
  /**
   * Called with the provider-reported token usage after each successful
   * embedding request. A response without a valid usage block reports nothing
   * rather than an invented zero.
   */
  readonly onUsage?: (usage: EmbeddingUsage) => void;
}

/** Validate an optional per-text character ceiling; `undefined` means none. */
export function normalizeMaxInputChars(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`maxInputChars must be a positive integer, got ${String(value)}`);
  }
  return value;
}

/**
 * Truncate one input text to `maxChars` characters without splitting a UTF-16
 * surrogate pair, which the JSON encoder would emit as a lone surrogate.
 */
export function truncateEmbeddingInput(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

/**
 * Extract token usage from an embedding response body.
 *
 * OpenAI-compatible gateways report `prompt_tokens` (and `total_tokens`); a
 * gateway that reports only the total still bills input tokens for an embedding
 * request, so the total is the fallback. Missing, non-numeric or negative
 * values return `undefined` — the caller keeps an honest "unreported" reading.
 */
export function readEmbeddingUsage(json: Record<string, unknown>): EmbeddingUsage | undefined {
  const usage = json.usage;
  if (usage === null || typeof usage !== 'object') return undefined;
  const record = usage as Record<string, unknown>;
  const prompt = record.prompt_tokens;
  const total = record.total_tokens;
  const tokens =
    typeof prompt === 'number' ? prompt : typeof total === 'number' ? total : undefined;
  if (tokens === undefined || !Number.isFinite(tokens) || tokens < 0) return undefined;
  return { promptTokens: tokens };
}

/**
 * Summarise a provider error payload carried inside a 2xx JSON body so the
 * parser reports the gateway's own message instead of only the missing field.
 */
function providerErrorDetail(json: Record<string, unknown>): string {
  const error = json.error;
  if (error === null || typeof error !== 'object') return '';
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message.length > 0 ? ` (provider error: ${message})` : '';
}

/** OpenAI-compatible adapter (works with Zhipu GLM, DeepSeek, OpenAI). */
export function openAICompatibleAdapter(model: string): {
  buildRequest: EmbedRequestBuilder;
  parseResponse: EmbedResponseParser;
} {
  return {
    buildRequest: (texts) => ({ model, input: texts }),
    parseResponse: (json) => {
      const data = (json as { data?: unknown }).data;
      if (!Array.isArray(data)) {
        throw new Error(`Missing data[].embedding${providerErrorDetail(json)}`);
      }
      return data.map((entry: unknown) => {
        const embedding = (entry as { embedding?: unknown }).embedding;
        if (!Array.isArray(embedding)) throw new Error('Missing data[].embedding');
        return new Float32Array(embedding.map((value) => Number(value)));
      });
    },
  };
}

/** Vertex AI adapter. */
export function vertexAIAdapter(): {
  buildRequest: EmbedRequestBuilder;
  parseResponse: EmbedResponseParser;
} {
  return {
    buildRequest: (texts) => ({ instances: texts.map((t) => ({ content: t })) }),
    parseResponse: (json) => {
      const predictions = (json as { predictions?: unknown }).predictions;
      if (!Array.isArray(predictions)) throw new Error('Missing predictions');
      return predictions.map((entry: unknown) => {
        const values = (entry as { embeddings?: { values?: unknown } }).embeddings?.values;
        if (!Array.isArray(values)) throw new Error('Missing predictions[].embeddings.values');
        return new Float32Array(values.map((value) => Number(value)));
      });
    },
  };
}
