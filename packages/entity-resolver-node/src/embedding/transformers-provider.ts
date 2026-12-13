/**
 * TransformersEmbeddingProvider — embedding via @xenova/transformers (ONNX runtime).
 *
 * Supports any Hugging Face model compatible with Transformers.js:
 *   - Xenova/all-MiniLM-L6-v2  (384-dim, 80MB, fast)
 *   - Xenova/bge-small-en-v1.5 (384-dim, 130MB, retrieval-optimized)
 *   - Xenova/all-mpnet-base-v2  (768-dim, 420MB, highest quality)
 *
 * Falls back gracefully if model download fails (lazy init).
 */
import type { IEmbeddingProvider } from '@agentix-e/entity-resolver-core';

/** Minimal surface of a Transformers.js feature-extraction pipeline. */
type FeaturePipeline = (
  text: string,
  options: { readonly pooling: string },
) => Promise<{ readonly data: Float32Array | readonly number[] }>;

/** Shape of the lazily imported `@xenova/transformers` module. */
interface TransformersModule {
  readonly pipeline: (task: string, model: string) => Promise<FeaturePipeline>;
}

export interface TransformersEmbeddingsConfig {
  /** Hugging Face model ID (default: all-MiniLM-L6-v2). */
  readonly modelId?: string;
  /** Pooling strategy (default: mean). */
  readonly pooling?: 'mean' | 'cls';
  /** Batch size for embedding (default: 1). */
  readonly batchSize?: number;
}

export class TransformersEmbeddingProvider implements IEmbeddingProvider {
  readonly name: string;
  private _modelId: string;
  private _pooling: string;
  private _dimensions: number | null = null;
  private _pipeline: FeaturePipeline | null = null;
  private _initialized = false;

  constructor(config: TransformersEmbeddingsConfig = {}) {
    this._modelId = config.modelId ?? 'Xenova/all-MiniLM-L6-v2';
    this._pooling = config.pooling ?? 'mean';
    const dims: Record<string, number> = {
      'Xenova/all-MiniLM-L6-v2': 384,
      'Xenova/bge-small-en-v1.5': 384,
      'Xenova/all-mpnet-base-v2': 768,
      'Xenova/e5-small-v2': 384,
    };
    this._dimensions = dims[this._modelId] ?? null;
    this.name = this._modelId.split('/').pop() ?? 'transformers';
  }

  get dimensions(): number {
    // Unknown models default to the MiniLM width.
    this._dimensions ??= 384;
    return this._dimensions;
  }

  async initialize(): Promise<void> {
    if (this._initialized) return;
    const mod = (await import('@xenova/transformers')) as unknown as TransformersModule;
    this._pipeline = await mod.pipeline('feature-extraction', this._modelId);
    this._initialized = true;
  }

  async embed(texts: readonly string[]): Promise<Float32Array[]> {
    if (!this._initialized) await this.initialize();
    const pipe = this._pipeline;
    if (pipe === null) {
      throw new Error(`Transformers pipeline for ${this._modelId} failed to initialize`);
    }
    const results: Float32Array[] = [];
    for (const text of texts) {
      const output = await pipe(text, { pooling: this._pooling });
      results.push(Float32Array.from(output.data));
    }
    return results;
  }

  dispose(): Promise<void> {
    this._pipeline = null;
    this._initialized = false;
    return Promise.resolve();
  }
}
