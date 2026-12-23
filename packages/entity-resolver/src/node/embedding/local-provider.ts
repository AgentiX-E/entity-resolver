/**
 * Offline-first local embedding provider.
 *
 * Downloads (or reuses) the released ONNX encoder and constructs a
 * Transformers provider pinned to the local cache with remote resolution
 * disabled. The benchmark harness and product callers therefore exercise the
 * same model, the same cache and the same offline path.
 */
import {
  downloadEmbeddingModel,
  EMBEDDING_MODEL_ID,
  type DownloadEmbeddingModelOptions,
  type DownloadEmbeddingModelResult,
} from './model-downloader.js';
import {
  TransformersEmbeddingProvider,
  type TransformersEmbeddingsConfig,
} from './transformers-provider.js';

/** Options for {@link createLocalEmbeddingProvider}. */
export interface LocalEmbeddingProviderOptions extends DownloadEmbeddingModelOptions {
  /** Texts per pipeline call forwarded to the provider. */
  readonly batchSize?: number;
  /** Pipeline loader for tests / custom runtimes. */
  readonly loadPipeline?: TransformersEmbeddingsConfig['loadPipeline'];
}

/** The created provider plus the verified asset it runs on. */
export interface LocalEmbeddingProviderHandle {
  readonly provider: TransformersEmbeddingProvider;
  readonly asset: DownloadEmbeddingModelResult;
}

/**
 * Ensure the released embedding model is cached and return an offline provider.
 *
 * The asset is verified before the provider is built, so the provider can
 * never point at a partial download.
 */
export async function createLocalEmbeddingProvider(
  options: LocalEmbeddingProviderOptions = {},
): Promise<LocalEmbeddingProviderHandle> {
  const { batchSize, loadPipeline, ...assetOptions } = options;
  const asset = await downloadEmbeddingModel(assetOptions);
  const config: TransformersEmbeddingsConfig = {
    modelId: EMBEDDING_MODEL_ID,
    localModelPath: asset.localModelPath,
    offline: true,
    ...(batchSize !== undefined ? { batchSize } : {}),
    ...(loadPipeline !== undefined ? { loadPipeline } : {}),
  };
  return { provider: new TransformersEmbeddingProvider(config), asset };
}
