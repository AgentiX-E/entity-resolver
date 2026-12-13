/**
 * Shared embedding adapter types and helpers (platform-agnostic).
 * Used by both node and browser embedding providers.
 */
export type EmbedRequestBuilder = (texts: readonly string[]) => Record<string, unknown>;
export type EmbedResponseParser = (json: Record<string, unknown>) => Float32Array[];

export interface ApiEmbeddingConfig {
  readonly name: string;
  readonly endpoint: string;
  readonly dimensions: number;
  readonly headers: Record<string, string>;
  readonly buildRequest: EmbedRequestBuilder;
  readonly parseResponse: EmbedResponseParser;
  readonly maxBatchSize?: number;
  readonly timeoutMs?: number;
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
      if (!Array.isArray(data)) throw new Error('Missing data[].embedding');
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
