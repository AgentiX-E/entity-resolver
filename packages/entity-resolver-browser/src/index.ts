// @agentix-e/entity-resolver-browser
// Browser runtime adapter — DuckDB WASM storage + Web Worker pool.

export { DuckDBWasmStore } from './storage/duckdb-wasm-store.js';
export type { DuckDBWasmOptions, DuckDBWasmInitResult } from './storage/duckdb-wasm-store.js';

// Storage resolution
export type {
  BrowserStorageBackend,
  BrowserStorageConfig,
  BrowserStorageResolverOptions,
  BuiltinBrowserStorageBackend,
} from './storage-resolver.js';
export { createBrowserStorageRegistry, resolveBrowserStorage } from './storage-resolver.js';

export { BrowserWorkerPool } from './worker-pool.js';

// Embedding providers
export { BrowserApiEmbeddingProvider } from './embedding/api-provider.js';
export type { ApiEmbeddingConfig } from './embedding/api-provider.js';
