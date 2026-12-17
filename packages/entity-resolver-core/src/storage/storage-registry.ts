// StorageRegistry — provider lookup plus the runtime-neutral resolution policy
// shared by every platform adapter.
//
// Pure computation: the registry holds no engine dependencies and performs no
// I/O beyond delegating store creation to the selected provider.

import { ConfigurationError } from '../errors/hierarchy.js';
import type { IEntityStore } from '../interfaces/IEntityStore.js';
import type { ILogger } from '../interfaces/ILogger.js';
import { NoopLogger } from '../interfaces/ILogger.js';
import type { IStorageProvider } from '../interfaces/IStorageProvider.js';

/**
 * Name → provider registry for storage engines.
 *
 * Registration is fail-closed: duplicate names throw instead of silently
 * shadowing a built-in engine. `extend` returns a detached registry so a host
 * can add providers for one resolution without mutating a shared default.
 */
export class StorageRegistry {
  private readonly providers = new Map<string, IStorageProvider>();

  constructor(providers: readonly IStorageProvider[] = []) {
    for (const provider of providers) this.register(provider);
  }

  /** Register a provider. Returns this registry for chaining. */
  register(provider: IStorageProvider): this {
    if (provider.name.trim().length === 0) {
      throw new ConfigurationError('Storage provider name must not be empty');
    }
    if (this.providers.has(provider.name)) {
      throw new ConfigurationError(`Storage provider "${provider.name}" is already registered`);
    }
    this.providers.set(provider.name, provider);
    return this;
  }

  has(name: string): boolean {
    return this.providers.has(name);
  }

  get(name: string): IStorageProvider | undefined {
    return this.providers.get(name);
  }

  /** Provider names in registration order. */
  list(): string[] {
    return [...this.providers.keys()];
  }

  /**
   * Return a new registry containing this registry's providers followed by
   * `providers`. The receiver is not mutated, and duplicate names still throw.
   */
  extend(providers: readonly IStorageProvider[]): StorageRegistry {
    return new StorageRegistry([...this.providers.values(), ...providers]);
  }
}

/** Outcome of resolving a persistence backend. */
export interface StorageResolution {
  /** Name of the provider that produced `store`. */
  readonly backend: string;
  /** The initialized store. */
  readonly store: IEntityStore;
  /** True only when the store is durable and not degraded. */
  readonly persistent: boolean;
  /**
   * True when the requested engine could not be used and the store is running
   * on a fallback (or self-reports degradation).
   */
  readonly degraded: boolean;
}

/** Host-facing options shared by the Node and browser resolvers. */
export interface ResolveStorageOptions {
  /** Backend name, `'auto'`, or omitted for the runtime default. */
  readonly backend?: string;
  /** Provider-specific configuration. */
  readonly config?: unknown;
  /** Inject a ready store directly; bypasses provider selection. */
  readonly store?: IEntityStore;
  /** Durability hint for an injected store. Defaults to false (unproven). */
  readonly persistent?: boolean;
  /** Inject a single provider; selected when no backend is named. */
  readonly provider?: IStorageProvider;
  /** Additional providers registered for this resolution only. */
  readonly providers?: readonly IStorageProvider[];
  /** Host-supplied registry replacing the runtime default. */
  readonly registry?: StorageRegistry;
  /** Fall back to the runtime memory provider when creation fails. Default true. */
  readonly fallbackToMemory?: boolean;
}

/** Runtime-specific defaults for {@link resolveEntityStore}. */
export interface StorageResolverDefaults {
  /** Built-in providers for the runtime (node, browser, ...). */
  readonly registry: StorageRegistry;
  /** Backend used when the caller does not name one. */
  readonly defaultBackend: string;
  /** Backend that `'auto'` resolves to in this runtime. */
  readonly autoBackend: string;
  /** Provider used for memory fallback (normally `'memory'`). */
  readonly fallbackProvider: IStorageProvider;
  /** Configuration passed to the fallback provider (unused by memory). */
  readonly fallbackConfig?: unknown;
  /** Logger for fallback notices. */
  readonly logger?: ILogger;
}

/**
 * Resolve an entity store according to host options and runtime defaults.
 *
 * Precedence:
 * 1. An injected `store` is returned as-is.
 * 2. An injected `provider` is selected when no backend is named.
 * 3. `'auto'` maps to the runtime's `autoBackend`.
 * 4. Named backends are looked up in the effective registry.
 *
 * Unknown names fail fast with a ConfigurationError (a typo must not silently
 * discard durability). Creation failures fall back to memory when
 * `fallbackToMemory` is not false, and the resolution always reports
 * `degraded: true` and `persistent: false` in that case.
 */
export async function resolveEntityStore(
  options: ResolveStorageOptions = {},
  defaults: StorageResolverDefaults,
): Promise<StorageResolution> {
  const logger = defaults.logger ?? NoopLogger;

  if (options.store) {
    const degraded = options.store.degraded === true;
    return {
      backend: options.backend ?? 'custom',
      store: options.store,
      persistent: (options.persistent ?? false) && !degraded,
      degraded,
    };
  }

  const extraProviders: IStorageProvider[] = [];
  if (options.provider) extraProviders.push(options.provider);
  if (options.providers) extraProviders.push(...options.providers);
  const registry = (options.registry ?? defaults.registry).extend(extraProviders);

  let backend = options.backend ?? defaults.defaultBackend;
  if (backend === 'auto') {
    backend = options.provider ? options.provider.name : defaults.autoBackend;
  }

  const provider = registry.get(backend);
  if (!provider) {
    throw new ConfigurationError(`Unknown storage backend "${backend}"`, {
      details: { registered: registry.list() },
    });
  }

  try {
    const store = await provider.create(options.config);
    const degraded = store.degraded === true;
    const durable = provider.isPersistent
      ? provider.isPersistent(options.config)
      : provider.persistent;
    return {
      backend: provider.name,
      store,
      persistent: durable && !degraded,
      degraded,
    };
  } catch (error) {
    if (options.fallbackToMemory === false) throw error;
    logger.warn(`Storage backend "${backend}" unavailable; falling back to memory`, {
      operation: 'resolveEntityStore',
      backend,
      cause: String(error),
    });
    const fallbackStore = await defaults.fallbackProvider.create(defaults.fallbackConfig);
    return {
      backend: defaults.fallbackProvider.name,
      store: fallbackStore,
      persistent: false,
      degraded: true,
    };
  }
}
