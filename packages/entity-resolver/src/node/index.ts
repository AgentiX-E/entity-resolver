// @agentix-e/entity-resolver/node
// Node.js runtime adapter — storage backends with mTLS and DuckDB.

// PostgreSQL storage with mTLS
export type { PgTlsConfig, PgStoreConfig } from './storage/pg-store.js';
export {
  PgEntityStore,
  ER_SCHEMA_SQL,
  buildPoolConfig,
  DEFAULT_CONNECT_TIMEOUT_MS,
} from './storage/pg-store.js';

// DuckDB embedded storage
export type { DuckDBStoreConfig } from './storage/duckdb-store.js';
export { DuckDBStore } from './storage/duckdb-store.js';

// Storage resolution
export type {
  BuiltinStorageBackend,
  DuckDBOptions,
  NodeStorageConfig,
  PgOptions,
  ResolvedStorage,
  StorageBackend,
  StorageResolverOptions,
} from './storage-resolver.js';
export { createNodeStorageRegistry, resolveStorage } from './storage-resolver.js';

// SQL Backend
export type { DuckDbSqlBackendConfig } from './storage/duckdb-sql-backend.js';
export { DuckDbSqlBackend } from './storage/duckdb-sql-backend.js';
export { NodeDuckDBBackend } from './duckdb-backend.js';
export type { PgSqlBackendConfig } from './storage/pg-sql-backend.js';
export { PgSqlBackend } from './storage/pg-sql-backend.js';
// Embedding providers

export { TransformersEmbeddingProvider } from './embedding/transformers-provider.js';
export type { TransformersEmbeddingsConfig } from './embedding/transformers-provider.js';

export { createLocalEmbeddingProvider } from './embedding/local-provider.js';
export type {
  LocalEmbeddingProviderHandle,
  LocalEmbeddingProviderOptions,
} from './embedding/local-provider.js';
export {
  EMBEDDING_DESCRIPTOR_FILE,
  EMBEDDING_INTEGRITY_FILE,
  EMBEDDING_MODEL_DIMENSIONS,
  EMBEDDING_MODEL_ID,
  EMBEDDING_RELEASE_ASSET,
  EMBEDDING_RELEASE_REPO,
  EMBEDDING_RELEASE_TAG,
  defaultEmbeddingCacheDir,
  downloadEmbeddingModel,
  embeddingReleaseUrl,
  inspectEmbeddingModel,
  parseEmbeddingModelDescriptor,
  resolveEmbeddingDownloadUrl,
  verifyEmbeddingModelDirectory,
} from './embedding/model-downloader.js';
export type {
  DownloadEmbeddingModelOptions,
  DownloadEmbeddingModelResult,
  EmbeddingDownloadSource,
  EmbeddingModelDescriptor,
  EmbeddingModelFile,
} from './embedding/model-downloader.js';
export { ModelAssetError } from './embedding/model-asset-transfer.js';
export type { ModelAssetErrorCode, ModelProxyConfig } from './embedding/model-asset-transfer.js';

export { ApiEmbeddingProvider } from './embedding/api-provider.js';

// LLM Adapter
export { LLMAdapter } from './pipeline/llm-adapter.js';
export type { ILLMAdapter, LLMModelConfig, LMPair, LMPairVerdict } from '../index.js';
export {
  simpleMatchPrompt,
  fewShotMatchPrompt,
  standardMatchParser,
  deepSeekV4FlashConfig,
  glm4Config,
  glm4FlashConfig,
} from '../index.js';
