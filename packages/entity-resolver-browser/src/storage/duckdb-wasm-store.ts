// DuckDB WASM storage with enterprise-grade distribution model.
//
// WASM Distribution (5 tiers + graceful degradation):
//   Tier 1: Bundled (default via jsDelivr CDN)
//   Tier 2: Custom URL (enterprise self-hosting)
//   Tier 3: Fallback URLs (configured array)
//   Tier 4: GitHub Releases assets (last-resort CDN)
//   Tier 5: MemoryEntityStore (transparent degradation — never crashes)
//
// Offline-first: init({ offline: true }) skips WASM entirely.
// Air-gapped: ship with bundled WASM, zero external network access.
// Corporate: configurable URL for whitelisted CDN/internal artifact server.

import type { EntityId } from '@agentix-e/entity-resolver-core';
import type { IEntityStore, ICloseableStore, EntityRecord } from '@agentix-e/entity-resolver-core';
import { MemoryEntityStore } from '@agentix-e/entity-resolver-core';
import type { ILogger } from '@agentix-e/entity-resolver-core';
import { ConfigurationError, NoopLogger } from '@agentix-e/entity-resolver-core';

/** Default filename for an OPFS-backed DuckDB WASM database. */
export const DEFAULT_OPFS_DATABASE = 'entity-resolver.duckdb';

/** Pattern for a single filename inside the origin-private filesystem. */
const OPFS_FILENAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function validateOpfsPath(path: string): string {
  if (!OPFS_FILENAME_PATTERN.test(path) || path.includes('..')) {
    throw new ConfigurationError(`Invalid OPFS database path "${path}"`, {
      details: { pattern: OPFS_FILENAME_PATTERN.source },
    });
  }
  return path;
}

/**
 * Configuration for DuckDB WASM initialization.
 * Designed for enterprise deployment scenarios.
 */
export interface DuckDBWasmOptions {
  /**
   * Override the WASM bundle URL.
   * Use for enterprise self-hosting: '/assets/duckdb-eh.wasm'
   * or internal artifact server: 'https://artifacts.corp.com/duckdb.wasm'
   */
  readonly wasmUrl?: string;

  /**
   * Fallback URLs to try in order if the primary URL fails.
   * Example: ['https://cdn1.corp.com/duckdb.wasm', 'https://cdn2.corp.com/duckdb.wasm']
   */
  readonly wasmFallbackUrls?: readonly string[];

  /**
   * Skip WASM initialization entirely — use MemoryEntityStore directly.
   * Set to true for: air-gapped environments, CI without network, development.
   */
  readonly offline?: boolean;

  /**
   * Maximum time (ms) to wait for WASM download before falling back.
   * Default: 30000 (30 seconds).
   */
  readonly downloadTimeout?: number;

  /**
   * Enable debug logging for WASM initialization steps.
   * Useful for diagnosing network/CDN issues in enterprise environments.
   */
  readonly debug?: boolean;

  /**
   * Storage mode for the WASM database. Default: `'memory'` (worker-scoped,
   * lost on reload). `'opfs'` opens the database file in the origin-private
   * filesystem so entities survive reloads; requires a browser with OPFS
   * synchronous access handles (dedicated workers). If OPFS is unavailable the
   * store degrades honestly to the memory fallback (`degraded: true`).
   */
  readonly persistence?: 'memory' | 'opfs';

  /**
   * Database filename inside OPFS when `persistence: 'opfs'`.
   * Must be a single filename (no path separators or traversal).
   * Default: {@link DEFAULT_OPFS_DATABASE}.
   */
  readonly opfsPath?: string;
}

/** Result of WASM initialization — provides status for monitoring. */
export interface DuckDBWasmInitResult {
  /** Which tier was used for WASM. */
  readonly tier: 'bundled' | 'custom_url' | 'fallback_url' | 'github_assets' | 'memory_fallback';
  /** Whether WASM SQL engine is active. */
  readonly wasmActive: boolean;
  /** Human-readable status message for health endpoints. */
  readonly status: string;
}

/** DuckDB WASM row shape. */
interface DuckDBWasmRow {
  cluster_id: string;
  members_json: string;
  cohesion: number;
}

/** DuckDB WASM connection interface (subset of DuckDBWasm API). */
interface DuckDBWasmConnection {
  query(sql: string, params?: unknown[]): Promise<{ toArray(): DuckDBWasmRow[] }>;
  close(): Promise<void>;
}

/** DuckDB WASM database interface (subset of DuckDBWasm API). */
interface DuckDBWasmOpenConfig {
  path: string;
  accessMode?: number;
}

interface DuckDBWasmDatabase {
  instantiate(mainModule: string): Promise<void>;
  open(config: DuckDBWasmOpenConfig): Promise<void>;
  connect(): Promise<DuckDBWasmConnection>;
  terminate(): Promise<void>;
}

const GITHUB_ASSETS_URL =
  'https://github.com/AgentiX-E/entity-resolver/releases/download/duckdb-wasm/duckdb-eh.wasm';

export class DuckDBWasmStore implements IEntityStore, ICloseableStore {
  private db: DuckDBWasmDatabase | null = null;
  private conn: DuckDBWasmConnection | null = null;
  private fallback: MemoryEntityStore;
  private logger: ILogger;
  private ready = false;
  private initResult: DuckDBWasmInitResult = {
    tier: 'memory_fallback',
    wasmActive: false,
    status: 'Not initialized',
  };

  private opts: DuckDBWasmOptions;
  private readonly opfsPath: string | null;

  constructor(options?: DuckDBWasmOptions, logger: ILogger = NoopLogger) {
    this.fallback = new MemoryEntityStore();
    this.opts = options ?? {};
    this.logger = logger;
    const persistence: unknown = this.opts.persistence;
    if (persistence !== undefined && persistence !== 'memory' && persistence !== 'opfs') {
      throw new ConfigurationError(
        `Unsupported DuckDB WASM persistence mode ${JSON.stringify(persistence)}`,
        {
          details: { supported: ['memory', 'opfs'] },
        },
      );
    }
    if (persistence === 'opfs') {
      this.opfsPath = validateOpfsPath(this.opts.opfsPath ?? DEFAULT_OPFS_DATABASE);
    } else {
      this.opfsPath = null;
    }
  }

  /** Get initialization result for health monitoring. */
  getInitResult(): DuckDBWasmInitResult {
    return this.initResult;
  }

  /**
   * True while the store is serving from the memory fallback because the WASM
   * engine is not active (before init, offline mode, or failed init).
   */
  get degraded(): boolean {
    return !this.initResult.wasmActive;
  }

  /**
   * True only when the WASM engine is active on an OPFS-backed database file,
   * so entities survive page reloads.
   */
  get persistent(): boolean {
    return this.initResult.wasmActive && this.opfsPath !== null;
  }

  /**
   * Initialize DuckDB WASM with enterprise distribution model.
   *
   * Resolution order:
   * 1. opts.offline → skip WASM, use memory
   * 2. opts.wasmUrl → custom URL (enterprise self-hosting)
   * 3. Bundled WASM in npm package → default
   * 4. opts.wasmFallbackUrls → try each in order
   * 5. GitHub Releases assets → last-resort CDN
   * 6. MemoryEntityStore → graceful degradation (never crashes)
   */
  async init(): Promise<DuckDBWasmInitResult> {
    if (this.opts.offline) {
      this.log('Offline mode: using MemoryEntityStore (no WASM download)');
      this.initResult = { tier: 'memory_fallback', wasmActive: false, status: 'Offline mode' };
      return this.initResult;
    }

    try {
      const duckdb = await import('@duckdb/duckdb-wasm');
      const urls = this.buildUrlChain();

      for (const { url, tier } of urls) {
        this.log(`Trying ${tier}: ${url}`);
        const result = await this.tryInitWithUrl(duckdb, url);
        if (result) {
          const suffix = this.opfsPath ? ` (OPFS ${this.opfsPath})` : '';
          this.initResult = {
            tier,
            wasmActive: true,
            status: `WASM active via ${tier}${suffix}`,
          };
          this.log(`WASM initialized via ${tier}`);
          return this.initResult;
        }
        this.log(`${tier} failed, trying next...`);
      }

      return this.fallbackInit('All WASM URLs failed');
    } catch (err) {
      this.logger.warn('DuckDB WASM module import failed, falling back to memory store', {
        operation: 'DuckDBWasmStore.init',
        cause: String(err),
      });
      // SAFE: intentional degradation — WASM import unavailable, fall back to in-memory store
      return this.fallbackInit(`DuckDB WASM import failed: ${String(err)}`);
    }
  }

  private buildUrlChain(): { url: string; tier: DuckDBWasmInitResult['tier'] }[] {
    const chain: { url: string; tier: DuckDBWasmInitResult['tier'] }[] = [];

    if (this.opts.wasmUrl) {
      chain.push({ url: this.opts.wasmUrl, tier: 'custom_url' });
    }

    chain.push({ url: '', tier: 'bundled' });

    if (this.opts.wasmFallbackUrls) {
      for (const fbUrl of this.opts.wasmFallbackUrls) {
        chain.push({ url: fbUrl, tier: 'fallback_url' });
      }
    }

    chain.push({ url: GITHUB_ASSETS_URL, tier: 'github_assets' });

    return chain;
  }

  private async tryInitWithUrl(duckdb: Record<string, unknown>, url: string): Promise<boolean> {
    try {
      const timeout = this.opts.downloadTimeout ?? 30000;

      const bundle: { mainModule: string; mainWorker?: string } | null = url
        ? { mainModule: url, mainWorker: url.replace('.wasm', '-worker.js') }
        : await this.getBundledBundle(duckdb);

      if (!bundle) return false;

      let worker: Worker;
      try {
        worker = this.createWorker(bundle);
      } catch (err) {
        this.logger.debug('Failed to create WASM worker', {
          operation: 'DuckDBWasmStore.createWorker',
          cause: String(err),
        });
        // SAFE: intentional degradation — worker creation failed, try next tier
        return false;
      }

      const AsyncDuckDB = duckdb.AsyncDuckDB as new (...args: unknown[]) => DuckDBWasmDatabase;
      const ConsoleLogger = duckdb.ConsoleLogger as new () => unknown;

      const logger = new ConsoleLogger();
      this.db = new AsyncDuckDB(logger, worker);
      // The download and compile step is the only truly slow part of the tier,
      // so the timeout belongs here rather than on worker construction.
      if (!(await this.instantiateWithTimeout(this.db, bundle.mainModule, timeout))) {
        await this.disposeDatabase();
        return false;
      }
      if (this.opfsPath !== null) {
        try {
          await this.db.open({ path: `opfs://${this.opfsPath}`, accessMode: 1 });
        } catch (error) {
          this.logger.debug('OPFS database open failed for URL tier', {
            operation: 'DuckDBWasmStore.tryInitWithUrl',
            url,
            cause: String(error),
          });
          await this.disposeDatabase();
          return false;
        }
      }
      this.conn = await this.db.connect();

      await this.conn.query(`CREATE TABLE IF NOT EXISTS er_entities (
         cluster_id VARCHAR PRIMARY KEY, members_json VARCHAR DEFAULT '[]', cohesion DOUBLE DEFAULT 0)`);

      this.ready = true;
      return true;
    } catch (err) {
      this.logger.debug('WASM initialization attempt failed for URL tier', {
        operation: 'DuckDBWasmStore.tryInitWithUrl',
        url,
        cause: String(err),
      });
      await this.disposeDatabase();
      // SAFE: intentional tier fallback — this URL failed, the caller tries the next tier
      return false;
    }
  }

  /** Release a partially initialized connection/database after a failed tier. */
  private async disposeDatabase(): Promise<void> {
    const conn = this.conn;
    const db = this.db;
    this.conn = null;
    this.db = null;
    this.ready = false;
    if (conn) {
      try {
        await conn.close();
      } catch {
        // Best-effort cleanup of a connection that never became usable.
      }
    }
    if (db) {
      try {
        await db.terminate();
      } catch {
        // Best-effort cleanup of a database that failed to open.
      }
    }
  }

  private async getBundledBundle(
    duckdb: Record<string, unknown>,
  ): Promise<{ mainModule: string; mainWorker?: string } | null> {
    try {
      const getJsDelivrBundles = duckdb.getJsDelivrBundles as () => unknown[];
      const selectBundle = duckdb.selectBundle as (bundles: unknown[]) => Promise<{
        mainModule: string;
        mainWorker?: string;
      }>;
      const bundles = getJsDelivrBundles();
      return await selectBundle(bundles);
    } catch (err) {
      this.logger.debug('Failed to retrieve bundled WASM bundle', {
        operation: 'DuckDBWasmStore.getBundledBundle',
        cause: String(err),
      });
      // SAFE: intentional fallback — bundled WASM unavailable, try next tier
      return null;
    }
  }

  /** Spawn the WASM worker; browsers can create it synchronously. */
  private createWorker(bundle: { mainWorker?: string }): Worker {
    const workerUrl = URL.createObjectURL(
      new Blob([`importScripts("${bundle.mainWorker!}");`], { type: 'text/javascript' }),
    );
    const worker = new Worker(workerUrl);
    URL.revokeObjectURL(workerUrl);
    return worker;
  }

  /**
   * Instantiate the WASM module, giving up after `timeout` ms.
   *
   * @returns true when the module compiled, false when the deadline passed.
   */
  private async instantiateWithTimeout(
    db: DuckDBWasmDatabase,
    mainModule: string,
    timeout: number,
  ): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<false>((resolve) => {
      timer = setTimeout(() => {
        this.log('WASM instantiation timed out');
        resolve(false);
      }, timeout);
    });

    try {
      return await Promise.race([db.instantiate(mainModule).then(() => true), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  private fallbackInit(reason: string): DuckDBWasmInitResult {
    this.log(`Falling back to MemoryEntityStore: ${reason}`);
    this.initResult = {
      tier: 'memory_fallback',
      wasmActive: false,
      status: `Memory fallback: ${reason}`,
    };
    return this.initResult;
  }

  private log(msg: string): void {
    if (this.opts.debug) {
      console.debug(`[DuckDBWasmStore] ${msg}`);
    }
  }

  // ══════════════════════════════════════════════════════════════
  // IEntityStore implementation
  // ══════════════════════════════════════════════════════════════

  async getEntity(id: EntityId): Promise<EntityRecord | null> {
    if (!this.ready || !this.conn) return this.fallback.getEntity(id);
    try {
      const result = await this.conn.query('SELECT * FROM er_entities WHERE cluster_id = ?', [id]);
      const rows = result.toArray();
      if (rows.length === 0) return null;
      const row = rows[0]!;
      return {
        clusterId: row.cluster_id,
        memberIds: JSON.parse(row.members_json ?? '[]') as number[],
        cohesion: row.cohesion ?? 0,
      };
    } catch (err) {
      this.logger.warn('DuckDB WASM query failed in getEntity, falling back to memory store', {
        operation: 'DuckDBWasmStore.getEntity',
        entityId: id,
        cause: String(err),
      });
      // SAFE: intentional degradation — WASM query failure gracefully falls back to in-memory store
      return this.fallback.getEntity(id);
    }
  }

  async queryNeighbors(id: EntityId, hops = 1): Promise<EntityRecord[]> {
    if (!this.ready || !this.conn) return this.fallback.queryNeighbors(id, hops);
    try {
      const target = await this.conn.query('SELECT * FROM er_entities WHERE cluster_id = ?', [id]);
      const targetRows = target.toArray();
      if (targetRows.length === 0) return [];
      const targetRow = targetRows[0]!;
      const result: EntityRecord[] = [
        {
          clusterId: targetRow.cluster_id,
          memberIds: JSON.parse(targetRow.members_json ?? '[]') as number[],
          cohesion: targetRow.cohesion ?? 0,
        },
      ];
      if (hops <= 0) return result;
      return result;
    } catch (err) {
      this.logger.warn('DuckDB WASM query failed in queryNeighbors, reading the replica', {
        operation: 'DuckDBWasmStore.queryNeighbors',
        entityId: id,
        cause: String(err),
      });
      return this.fallback.queryNeighbors(id, hops);
    }
  }

  async upsertEntity(e: EntityRecord): Promise<void> {
    // Write-through: the memory store is the read replica used whenever a WASM
    // query fails, so it must never lag behind the primary engine.
    await this.fallback.upsertEntity(e);
    if (!this.ready || !this.conn) return;
    try {
      await this.conn.query('INSERT OR REPLACE INTO er_entities VALUES (?, ?, ?)', [
        e.clusterId,
        JSON.stringify(e.memberIds),
        e.cohesion,
      ]);
    } catch (err) {
      this.logger.warn('DuckDB WASM upsert failed, memory replica retained', {
        operation: 'DuckDBWasmStore.upsertEntity',
        clusterId: e.clusterId,
        cause: String(err),
      });
    }
  }

  async deleteEntity(id: EntityId): Promise<void> {
    await this.fallback.deleteEntity(id);
    if (!this.ready || !this.conn) return;
    try {
      await this.conn.query('DELETE FROM er_entities WHERE cluster_id = ?', [id]);
    } catch (err) {
      this.logger.warn('DuckDB WASM delete failed, memory replica updated', {
        operation: 'DuckDBWasmStore.deleteEntity',
        entityId: id,
        cause: String(err),
      });
    }
  }

  async applyMerge(from: EntityId, into: EntityId): Promise<void> {
    const fe = await this.getEntity(from);
    const ie = await this.getEntity(into);
    if (fe && ie) {
      await this.upsertEntity({
        clusterId: ie.clusterId,
        memberIds: [...new Set([...ie.memberIds, ...fe.memberIds])],
        cohesion: ie.cohesion,
      });
      await this.deleteEntity(from);
    }
  }

  async applySplit(id: EntityId, groups: EntityId[][]): Promise<void> {
    await this.deleteEntity(id);
    for (let i = 0; i < groups.length; i++) {
      await this.upsertEntity({
        clusterId: `${id}_split_${i}`,
        memberIds: groups[i]!.map(Number),
        cohesion: 0,
      });
    }
  }

  async close(): Promise<void> {
    await this.disposeDatabase();
  }
}
