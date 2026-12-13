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

/**
 * Default pipeline loader: import Transformers.js on demand.
 *
 * The dependency stays optional — projects that never touch this provider do not
 * pay the install or download cost.
 */
async function defaultLoadPipeline(modelId: string): Promise<FeaturePipeline> {
  const mod = (await import('@xenova/transformers')) as unknown as TransformersModule;
  return mod.pipeline('feature-extraction', modelId);
}

export interface TransformersEmbeddingsConfig {
  /** Hugging Face model ID (default: all-MiniLM-L6-v2). */
  readonly modelId?: string;
  /** Pooling strategy (default: mean). */
  readonly pooling?: 'mean' | 'cls';
  /**
   * Loader for the Transformers.js feature-extraction pipeline.
   *
   * Defaults to importing `@xenova/transformers` lazily. Injecting the loader
   * keeps the provider testable without downloading model weights.
   */
  readonly loadPipeline?: (modelId: string) => Promise<FeaturePipeline>;
}

export class TransformersEmbeddingProvider implements IEmbeddingProvider {
  readonly name: string;
  private _modelId: string;
  private _pooling: string;
  private _dimensions: number | null = null;
  private _pipeline: FeaturePipeline | null = null;
  private _initialized = false;
  private readonly _loadPipeline: (modelId: string) => Promise<FeaturePipeline>;

  constructor(config: TransformersEmbeddingsConfig = {}) {
    this._modelId = config.modelId ?? 'Xenova/all-MiniLM-L6-v2';
    this._pooling = config.pooling ?? 'mean';
    this._loadPipeline = config.loadPipeline ?? defaultLoadPipeline;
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
    this._pipeline = await this._loadPipeline(this._modelId);
    this._initialized = true;
  }

  async embed(texts: readonly string[]): Promise<Float32Array[]> {
    if (!this._initialized) await this.initialize();
    const pipe = this._pipeline;
    // A loader that resolves to nothing leaves `_pipeline` non-callable; fail with
    // a diagnosable message instead of "pipe is not a function" on the first use.
    if (typeof pipe !== 'function') {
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
