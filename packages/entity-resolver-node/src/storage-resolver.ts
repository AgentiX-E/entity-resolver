// Storage resolver — selects and initializes an IEntityStore backend from
// configuration, a host-injected provider/store, or the runtime default.
//
// The built-in engines are ordinary IStorageProvider entries in a
// StorageRegistry, so a host can register its own engine with the exact same
// contract and no coupling to DuckDB or PostgreSQL. Engine modules are still
// imported lazily so selecting memory (or injecting a store) never loads a
// native database driver.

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
import type { PgTlsConfig } from './storage/pg-store.js';

/** Built-in backends plus 'auto' for environment-based selection. */
export type BuiltinStorageBackend = 'auto' | 'duckdb' | 'postgres' | 'memory';

/** Backend name: a built-in or any provider registered by the host. */
export type StorageBackend = BuiltinStorageBackend | (string & {});

/** Options for the DuckDB backend. */
export interface DuckDBOptions {
  readonly path?: string;
}

/** Options for the PostgreSQL backend. */
export interface PgOptions {
  readonly host?: string;
  readonly port?: number;
  readonly database: string;
  readonly user?: string;
  readonly password?: string;
  readonly tls?: PgTlsConfig;
  readonly poolSize?: number;
  /** TCP connect budget in milliseconds before falling back to memory. */
  readonly connectTimeoutMs?: number;
}

/** Configuration understood by the built-in Node providers. */
export interface NodeStorageConfig {
  readonly duckdbPath?: string;
  readonly pgConfig?: PgOptions;
}

/** Resolver configuration. */
export interface StorageResolverOptions {
  /**
   * Backend name. Omitted or 'auto' selects the Node environment default
   * (`duckdb`); `'memory'` is an explicit zero-dependency choice.
   */
  readonly backend?: StorageBackend;
  readonly duckdbPath?: string;
  readonly pgConfig?: PgOptions;
  /** Provider-specific configuration; defaults to `{ duckdbPath, pgConfig }`. */
  readonly config?: unknown;
  /** Inject a ready store directly; bypasses all engine initialization. */
  readonly store?: IEntityStore;
  /** Durability hint for an injected store. Defaults to false (unproven). */
  readonly persistent?: boolean;
  /** Inject a single provider; selected when no `backend` is named. */
  readonly provider?: IStorageProvider;
  /** Additional providers registered for this resolution only. */
  readonly providers?: readonly IStorageProvider[];
  /** Host-supplied registry replacing the built-in Node registry. */
  readonly registry?: StorageRegistry;
  /** Fall back to memory when engine initialization fails. Default: true. */
  readonly fallbackToMemory?: boolean;
}

/** Resolved storage with metadata about the active backend. */
export type ResolvedStorage = StorageResolution;

const memoryProvider: IStorageProvider = {
  name: 'memory',
  persistent: false,
  create: () => Promise.resolve(new MemoryEntityStore()),
};

const duckdbProvider: IStorageProvider<NodeStorageConfig> = {
  name: 'duckdb',
  persistent: true,
  isPersistent: (config) => {
    const path = config?.duckdbPath;
    return typeof path === 'string' && path.length > 0 && path !== ':memory:';
  },
  create: async (config) => {
    const { DuckDBStore } = await import('./storage/duckdb-store.js');
    const path = config?.duckdbPath;
    return DuckDBStore.create(path ? { path } : {});
  },
};

const postgresProvider: IStorageProvider<NodeStorageConfig> = {
  name: 'postgres',
  persistent: true,
  create: async (config) => {
    const { PgEntityStore } = await import('./storage/pg-store.js');
    const pgConfig = config?.pgConfig;
    return PgEntityStore.create({
      database: pgConfig?.database ?? 'postgres',
      ...(pgConfig?.host ? { host: pgConfig.host } : {}),
      ...(pgConfig?.port ? { port: pgConfig.port } : {}),
      ...(pgConfig?.user ? { user: pgConfig.user } : {}),
      ...(pgConfig?.password ? { password: pgConfig.password } : {}),
      ...(pgConfig?.connectTimeoutMs ? { connectTimeoutMs: pgConfig.connectTimeoutMs } : {}),
      ...(pgConfig?.tls ? { tls: pgConfig.tls } : {}),
      ...(pgConfig?.poolSize ? { poolSize: pgConfig.poolSize } : {}),
    });
  },
};

const DEFAULT_NODE_REGISTRY = new Registry([memoryProvider, duckdbProvider, postgresProvider]);

/** Create a fresh registry containing the built-in Node providers. */
export function createNodeStorageRegistry(): StorageRegistry {
  return new Registry([memoryProvider, duckdbProvider, postgresProvider]);
}

function providerConfig(options: StorageResolverOptions): NodeStorageConfig | undefined {
  if (options.config !== undefined) return options.config as NodeStorageConfig;
  if (options.duckdbPath === undefined && options.pgConfig === undefined) return undefined;
  return {
    ...(options.duckdbPath !== undefined ? { duckdbPath: options.duckdbPath } : {}),
    ...(options.pgConfig !== undefined ? { pgConfig: options.pgConfig } : {}),
  };
}

/**
 * Resolve and initialize the appropriate storage backend.
 *
 * Selection logic:
 * - injected `store` → returned as-is
 * - injected `provider` → selected when no backend is named
 * - `'auto'` (default) → `duckdb` (embedded engine); memory fallback on failure
 * - `'memory'` → MemoryEntityStore (pure JS Map)
 * - `'duckdb'` → DuckDBStore (embedded database)
 * - `'postgres'` → PgEntityStore (PostgreSQL with mTLS)
 * - any other name → a provider registered via `providers`/`registry`
 *
 * The returned `degraded` and `persistent` flags always describe the store
 * that is actually serving, never just the requested engine.
 */
export async function resolveStorage(
  options: StorageResolverOptions = {},
  logger: ILogger = NoopLogger,
): Promise<ResolvedStorage> {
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
      registry: DEFAULT_NODE_REGISTRY,
      defaultBackend: 'auto',
      autoBackend: 'duckdb',
      fallbackProvider: memoryProvider,
      logger,
    },
  );
}
