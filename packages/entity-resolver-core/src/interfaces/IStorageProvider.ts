// IStorageProvider — pluggable persistence-engine contract for entity-resolver.
// Core defines the contract; platform packages and hosts provide engines.
//
// Keeping the contract here means a host can inject any database engine (or a
// custom in-memory store for tests) without the core or the runtime adapters
// depending on a concrete driver.

import type { IEntityStore } from './IEntityStore.js';

/**
 * A persistence engine capable of creating an entity store.
 *
 * Providers are descriptors, not connections: `create` owns initialization and
 * must reject when the engine is unavailable. The resolver uses that rejection
 * to decide between a logged fallback and a fail-closed error.
 */
export interface IStorageProvider<TConfig = unknown> {
  /** Stable identifier used in configuration, logs, and resolution metadata. */
  readonly name: string;

  /**
   * Whether stores produced by this provider can outlive the current
   * process/page under their default configuration. Providers whose durability
   * depends on configuration refine this with {@link isPersistent}.
   */
  readonly persistent: boolean;

  /**
   * Config-aware durability check. When present, it overrides `persistent` for
   * resolution metadata (for example, an embedded database configured with an
   * in-memory path is not durable).
   */
  isPersistent?(config?: TConfig): boolean;

  /**
   * Create and initialize a store for this engine.
   *
   * @param config — engine-specific configuration supplied by the host.
   */
  create(config?: TConfig): Promise<IEntityStore>;
}
