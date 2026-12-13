/**
 * PostgreSQL SQL backend for entity-resolver.
 *
 * Implements ISqlBackend using the `pg` driver for real PostgreSQL
 * wire-protocol connections with connection pooling.
 *
 * Supports:
 * - Parameterized queries ($1, $2, ...) via native pg placeholders
 * - Temp table creation with __row_id__ column
 * - Streaming INSERT (reuses createTempTable's batch logic)
 * - Identifier quoting so field names with spaces or dashes produce valid SQL
 *
 * ## Session affinity
 *
 * PostgreSQL temporary tables are visible only to the session that created them.
 * A round-robin pool would therefore hand a later `SELECT` a different
 * connection where the temp table does not exist. This backend acquires one
 * connection on first use and keeps every statement on it for its lifetime;
 * `close()` releases that connection and then shuts the pool down.
 */

import type { ISqlBackend, SqlRow, TempTableConfig } from '@agentix-e/entity-resolver-core';
import { IOError } from '@agentix-e/entity-resolver-core';
import { Pool } from 'pg';
import type { PoolClient, PoolConfig } from 'pg';

/** PostgreSQL connection configuration. */
export interface PgSqlBackendConfig {
  /** PostgreSQL connection pool config. */
  readonly pool: PoolConfig;
}

/**
 * Quote an SQL identifier so that arbitrary column and table names are safe.
 *
 * Embedded double quotes are doubled, which is the PostgreSQL escaping rule.
 */
function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/**
 * PostgreSQL SQL backend.
 *
 * All statements share a single pooled connection so that temp tables created by
 * {@link PgSqlBackend.createTempTable} remain reachable; the pool bounds resource
 * usage and provides connection reuse across backend instances.
 */
export class PgSqlBackend implements ISqlBackend {
  private readonly pool: Pool;
  private sessionPromise: Promise<PoolClient> | undefined;
  private sessionClient: PoolClient | undefined;
  private readonly tempTables = new Set<string>();

  constructor(config: PgSqlBackendConfig) {
    this.pool = new Pool({
      ...config.pool,
      max: config.pool.max ?? 10,
      idleTimeoutMillis: config.pool.idleTimeoutMillis ?? 30000,
    });
  }

  /**
   * Resolve the backend's dedicated session, connecting on first use.
   *
   * A rejected connection attempt clears the memoised promise so a later call can
   * retry instead of replaying the same failure forever.
   */
  private async client(): Promise<PoolClient> {
    this.sessionPromise ??= this.pool.connect().then(
      (client) => {
        this.sessionClient = client;
        return client;
      },
      (err: unknown) => {
        this.sessionPromise = undefined;
        throw err;
      },
    );
    return this.sessionPromise;
  }

  async query(sql: string, params?: unknown[]): Promise<SqlRow[]> {
    const client = await this.client();
    try {
      // Forward `undefined` rather than an empty array so the driver sees the
      // exact call shape the caller used (single-argument, unparameterised SQL).
      const result = await client.query(sql, params);
      return result.rows as SqlRow[];
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new IOError(`PostgreSQL query failed: ${msg}`, {
        operation: 'PgSqlBackend.query',
        details: { sql: sql.slice(0, 200) },
      });
    }
  }

  async createTempTable(
    records: readonly Record<string, unknown>[],
    config: TempTableConfig,
  ): Promise<void> {
    const name = quoteIdent(config.name);
    this.tempTables.add(config.name);

    try {
      await this.query(`DROP TABLE IF EXISTS ${name}`);
      const columns = config.columns ?? Object.keys(records[0] ?? {});
      const colDefs = ['__row_id__ INTEGER', ...columns.map((c) => `${quoteIdent(c)} TEXT`)].join(
        ', ',
      );

      // No ON COMMIT DROP: outside an explicit transaction every statement is its
      // own transaction, so the table would be dropped immediately after creation.
      await this.query(`CREATE TEMP TABLE ${name} (${colDefs})`);

      if (records.length === 0) return;

      const BATCH = 1000;
      for (let i = 0; i < records.length; i += BATCH) {
        const batch = records.slice(i, i + BATCH);
        await this.insertRows(name, batch, columns, i);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new IOError(`PostgreSQL createTempTable failed: ${msg}`, {
        operation: 'PgSqlBackend.createTempTable',
      });
    }
  }

  /**
   * Stream records into a temp table, flushing every `batchSize` records.
   *
   * `__row_id__` values are assigned from a running counter so that batches after
   * the first continue the sequence instead of restarting it (duplicate row ids
   * would silently misalign downstream join results).
   */
  async streamToTable(
    source: AsyncIterable<Record<string, unknown>>,
    config: TempTableConfig,
    batchSize: number = 1000,
  ): Promise<void> {
    const limit = Math.max(1, batchSize);
    let pending: Record<string, unknown>[] = [];
    let columns = config.columns ? [...config.columns] : [];
    let created = false;
    let nextRowId = 0;

    const flush = async (): Promise<void> => {
      if (pending.length === 0) return;
      const batch = pending;
      pending = [];
      if (!created) {
        if (columns.length === 0) columns = Object.keys(batch[0] ?? {});
        await this.createTempTable(
          batch,
          columns.length > 0 ? { name: config.name, columns } : { name: config.name },
        );
        created = true;
      } else {
        await this.insertRows(quoteIdent(config.name), batch, columns, nextRowId);
      }
      nextRowId += batch.length;
    };

    for await (const rec of source) {
      pending.push(rec);
      if (pending.length >= limit) await flush();
    }
    await flush();
  }

  /** Insert a batch of records with `__row_id__` values starting at `offset`. */
  private async insertRows(
    quotedTable: string,
    records: readonly Record<string, unknown>[],
    columns: readonly string[],
    offset: number,
  ): Promise<void> {
    const placeholders = records
      .map(
        (_, rowIdx) =>
          `($${rowIdx * (columns.length + 1) + 1}, ${columns.map((_, colIdx) => `$${rowIdx * (columns.length + 1) + colIdx + 2}`).join(', ')})`,
      )
      .join(', ');

    const flatParams: unknown[] = [];
    for (let r = 0; r < records.length; r++) {
      flatParams.push(offset + r);
      for (const col of columns) {
        flatParams.push(records[r]?.[col] ?? null);
      }
    }

    await this.query(
      `INSERT INTO ${quotedTable} (__row_id__, ${columns.map((c) => quoteIdent(c)).join(', ')}) VALUES ${placeholders}`,
      flatParams,
    );
  }

  async rowCount(tableName: string): Promise<number> {
    try {
      const rows = await this.query(`SELECT COUNT(*) as cnt FROM ${quoteIdent(tableName)}`);
      return Number(rows[0]?.cnt ?? 0);
    } catch {
      return 0;
    }
  }

  async dropTempTable(name: string): Promise<void> {
    this.tempTables.delete(name);
    try {
      await this.exec(`DROP TABLE IF EXISTS ${quoteIdent(name)}`);
    } catch {
      // Table may already be dropped
    }
  }

  async exec(sql: string): Promise<void> {
    await this.query(sql);
  }

  async close(): Promise<void> {
    const client = this.sessionClient;
    this.sessionClient = undefined;
    this.sessionPromise = undefined;
    this.tempTables.clear();
    try {
      client?.release();
    } finally {
      await this.pool.end();
    }
  }
}
