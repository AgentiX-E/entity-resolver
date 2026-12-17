// Browser storage resolver — the browser counterpart of the Node resolver.
//
// The contract is identical (IStorageProvider / StorageRegistry /
// resolveEntityStore): DuckDB WASM is the environment default, memory is the
// fallback, and hosts can inject a durable implementation (IndexedDB, OPFS,
// remote sync) without the pipeline knowing which engine is underneath.

import type {
  IEntityStore,
  ILogger,
  IStorageProvider,
  StorageRegistry,
  StorageResolution,
} from '@agentix-e/entity-resolver-core';
import {
  MemoryEntityStore,
  NoopLogger,
  StorageRegistry as Registry,
  resolveEntityStore,
} from '@agentix-e/entity-resolver-core';
import { DuckDBWasmStore } from './storage/duckdb-wasm-store.js';
import type { DuckDBWasmOptions } from './storage/duckdb-wasm-store.js';

/** Built-in backends plus 'auto' for environment-based selection. */
export type BuiltinBrowserStorageBackend = 'auto' | 'duckdb-wasm' | 'memory';

/** Backend name: a built-in or any provider registered by the host. */
export type BrowserStorageBackend = BuiltinBrowserStorageBackend | (string & {});

/** Configuration understood by the built-in browser providers. */
export interface BrowserStorageConfig {
  readonly duckdbWasm?: DuckDBWasmOptions;
}

/** Resolver configuration for browser hosts. */
export interface BrowserStorageResolverOptions {
  /**
   * Backend name. Omitted or 'auto' selects the browser environment default
   * (`duckdb-wasm`); `'memory'` is an explicit zero-dependency choice.
   */
  readonly backend?: BrowserStorageBackend;
  /** Options forwarded to DuckDBWasmStore. */
  readonly duckdbWasm?: DuckDBWasmOptions;
  /** Provider-specific configuration; defaults to `{ duckdbWasm }`. */
  readonly config?: unknown;
  /** Inject a ready store directly; bypasses all engine initialization. */
  readonly store?: IEntityStore;
  /** Durability hint for an injected store. Defaults to false (unproven). */
  readonly persistent?: boolean;
  /** Inject a single provider; selected when no `backend` is named. */
  readonly provider?: IStorageProvider;
  /** Additional providers registered for this resolution only. */
  readonly providers?: readonly IStorageProvider[];
  /** Host-supplied registry replacing the built-in browser registry. */
  readonly registry?: StorageRegistry;
  /** Fall back to memory when engine initialization fails. Default: true. */
  readonly fallbackToMemory?: boolean;
}

const memoryProvider: IStorageProvider = {
  name: 'memory',
  persistent: false,
  create: () => Promise.resolve(new MemoryEntityStore()),
};

const duckdbWasmProvider: IStorageProvider<BrowserStorageConfig> = {
  name: 'duckdb-wasm',
  // The WASM database lives in the page's worker memory; it does not survive a
  // reload. Hosts that need durability inject a provider backed by durable
  // browser storage instead of assuming the WASM store persists.
  persistent: false,
  create: async (config) => {
    const store = new DuckDBWasmStore(config?.duckdbWasm);
    await store.init();
    return store;
  },
};

const DEFAULT_BROWSER_REGISTRY = new Registry([memoryProvider, duckdbWasmProvider]);

/** Create a fresh registry containing the built-in browser providers. */
export function createBrowserStorageRegistry(): StorageRegistry {
  return new Registry([memoryProvider, duckdbWasmProvider]);
}

function providerConfig(options: BrowserStorageResolverOptions): BrowserStorageConfig | undefined {
  if (options.config !== undefined) return options.config as BrowserStorageConfig;
  if (options.duckdbWasm === undefined) return undefined;
  return { duckdbWasm: options.duckdbWasm };
}

/**
 * Resolve and initialize an entity store for a browser host.
 *
 * Selection logic mirrors resolveStorage in the Node package: an injected
 * store wins, an injected provider is selected when no backend is named,
 * `'auto'` selects `duckdb-wasm`, and creation failures fall back to memory
 * with `degraded: true`.
 */
export async function resolveBrowserStorage(
  options: BrowserStorageResolverOptions = {},
  logger: ILogger = NoopLogger,
): Promise<StorageResolution> {
  const config = providerConfig(options);
  return resolveEntityStore(
    {
      ...(options.backend !== undefined ? { backend: options.backend } : {}),
      ...(options.store !== undefined ? { store: options.store } : {}),
      ...(options.persistent !== undefined ? { persistent: options.persistent } : {}),
      ...(options.provider !== undefined ? { provider: options.provider } : {}),
      ...(options.providers !== undefined ? { providers: options.providers } : {}),
      ...(options.registry !== undefined ? { registry: options.registry } : {}),
      ...(options.fallbackToMemory !== undefined
        ? { fallbackToMemory: options.fallbackToMemory }
        : {}),
      ...(config !== undefined ? { config } : {}),
    },
    {
      registry: DEFAULT_BROWSER_REGISTRY,
      defaultBackend: 'auto',
      autoBackend: 'duckdb-wasm',
      fallbackProvider: memoryProvider,
      logger,
    },
  );
}
