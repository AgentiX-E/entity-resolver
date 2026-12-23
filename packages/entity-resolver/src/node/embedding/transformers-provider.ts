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
import type { IEmbeddingProvider } from '../../index.js';

/** Minimal surface of a Transformers.js feature-extraction pipeline. */
type FeaturePipeline = (
  text: string,
  options: { readonly pooling: string },
) => Promise<{ readonly data: Float32Array | readonly number[] }>;

/**
 * The same pipeline called with a batch.
 *
 * Transformers.js accepts an array of strings and returns a [batch, width]
 * tensor in row-major order. It is kept out of the public loader type so an
 * injected single-text pipeline does not have to widen its parameter.
 */
type BatchFeaturePipeline = (
  texts: readonly string[],
  options: { readonly pooling: string },
) => Promise<{ readonly data: Float32Array | readonly number[] }>;

/** Shape of the lazily imported `@xenova/transformers` module. */
interface TransformersModule {
  readonly pipeline: (task: string, model: string) => Promise<FeaturePipeline>;
  readonly env: { localModelPath: string; allowRemoteModels: boolean };
}

/** Settings handed to the pipeline loader. */
export interface TransformersLoadOptions {
  /** Directory containing `<org>/<model>` folders; enables offline loading. */
  readonly localModelPath?: string;
  /** Refuse remote model resolution (fail instead of downloading). */
  readonly offline?: boolean;
}

/**
 * Default pipeline loader: import Transformers.js on demand.
 *
 * The dependency stays optional — projects that never touch this provider do not
 * pay the install or download cost.
 */
async function defaultLoadPipeline(
  modelId: string,
  options: TransformersLoadOptions = {},
): Promise<FeaturePipeline> {
  const mod = (await import('@xenova/transformers')) as unknown as TransformersModule;
  if (options.localModelPath !== undefined && options.localModelPath !== '') {
    mod.env.localModelPath = options.localModelPath;
  }
  if (options.offline === true) {
    mod.env.allowRemoteModels = false;
  }
  return mod.pipeline('feature-extraction', modelId);
}

export interface TransformersEmbeddingsConfig {
  /** Hugging Face model ID (default: all-MiniLM-L6-v2). */
  readonly modelId?: string;
  /** Pooling strategy (default: mean). */
  readonly pooling?: 'mean' | 'cls';
  /**
   * Texts per pipeline call (default: 32).
   *
   * Transformers.js amortises tokenisation and ONNX session overhead across a
   * batch, which is the difference between a benchmark run taking seconds and
   * minutes. A batch of one is still passed as a single string so injected
   * single-text pipelines keep working.
   */
  readonly batchSize?: number;
  /**
   * Loader for the Transformers.js feature-extraction pipeline.
   *
   * Defaults to importing `@xenova/transformers` lazily. Injecting the loader
   * keeps the provider testable without downloading model weights.
   */
  readonly loadPipeline?: (
    modelId: string,
    options: TransformersLoadOptions,
  ) => Promise<FeaturePipeline>;
  /** Directory holding `<org>/<model>` folders for offline loading. */
  readonly localModelPath?: string;
  /** Never fall back to remote downloads; requires `localModelPath`. */
  readonly offline?: boolean;
}

export class TransformersEmbeddingProvider implements IEmbeddingProvider {
  readonly name: string;
  private _modelId: string;
  private _pooling: string;
  private _dimensions: number | null = null;
  private _pipeline: FeaturePipeline | null = null;
  private _initialized = false;
  private readonly _batchSize: number;
  private readonly _loadPipeline: (
    modelId: string,
    options: TransformersLoadOptions,
  ) => Promise<FeaturePipeline>;
  private readonly _localModelPath: string | undefined;
  private readonly _offline: boolean;

  constructor(config: TransformersEmbeddingsConfig = {}) {
    this._modelId = config.modelId ?? 'Xenova/all-MiniLM-L6-v2';
    this._pooling = config.pooling ?? 'mean';
    this._loadPipeline = config.loadPipeline ?? defaultLoadPipeline;
    this._localModelPath = config.localModelPath;
    this._offline = config.offline ?? false;
    // Clamped: a zero batch would make the embedding loop spin forever.
    this._batchSize = Math.max(1, Math.floor(config.batchSize ?? 32));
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
    const options: TransformersLoadOptions = {
      ...(this._localModelPath !== undefined ? { localModelPath: this._localModelPath } : {}),
      ...(this._offline ? { offline: true } : {}),
    };
    this._pipeline = await this._loadPipeline(this._modelId, options);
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
    for (let start = 0; start < texts.length; start += this._batchSize) {
      const batch = texts.slice(start, start + this._batchSize);
      if (batch.length === 1) {
        const output = await pipe(batch[0]!, { pooling: this._pooling });
        results.push(Float32Array.from(output.data));
        continue;
      }
      const output = await (pipe as unknown as BatchFeaturePipeline)(batch, {
        pooling: this._pooling,
      });
      // A batch's tensor is [batch, width] laid out row-major in `data`; a
      // length that does not divide evenly means the model's width is not the
      // one this provider declares, and slicing it would silently mix rows.
      const width = this.dimensions;
      if (output.data.length !== batch.length * width) {
        throw new Error(
          `Transformers pipeline for ${this._modelId} returned ${String(output.data.length)} ` +
            `values for ${String(batch.length)} texts; expected ${String(batch.length * width)}`,
        );
      }
      for (let i = 0; i < batch.length; i++) {
        results.push(Float32Array.from(output.data.slice(i * width, (i + 1) * width)));
      }
    }
    return results;
  }

  dispose(): Promise<void> {
    this._pipeline = null;
    this._initialized = false;
    return Promise.resolve();
  }
}
