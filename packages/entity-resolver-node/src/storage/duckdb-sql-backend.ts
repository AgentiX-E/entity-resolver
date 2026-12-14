/**
 * DuckDB SQL backend for entity-resolver.
 *
 * Implements `ISqlBackend` on `@duckdb/node-api`, the Neo binding the rest of
 * the package already uses (see `../duckdb-backend.ts`). The legacy `duckdb`
 * package it replaced carried a `node-pre-gyp` install chain (`node-gyp` →
 * `tar` 6/7, `make-fetch-happen` → `socks` → `ip-address`) that no longer
 * receives security patches, and pinning `tar` forward broke `node-pre-gyp`
 * itself (`dest.on is not a function`), so the chain was removed rather than
 * audited forever. This class keeps the contract its callers depend on:
 * `__row_id__` injection, `$N` parameter interpolation, streaming loads.
 *
 * DuckDB is an embedded OLAP database — zero setup, zero external processes.
 * The browser runs the WASM build through the same interface.
 */

import type { ISqlBackend, SqlRow, TempTableConfig } from '@agentix-e/entity-resolver-core';
import { IOError } from '@agentix-e/entity-resolver-core';
import { DuckDBInstance } from '@duckdb/node-api';
import type { DuckDBConnection, DuckDBResultReader } from '@duckdb/node-api';

/** Default configuration for DuckDB backend. */
export interface DuckDbSqlBackendConfig {
  /** Database path. ':memory:' for in-memory (default). */
  readonly path?: string;
  /** Enable DuckDB extensions (e.g., 'fts', 'json'). */
  readonly extensions?: readonly string[];
}

/**
 * DuckDB SQL backend — embedded analytical database.
 *
 * Features:
 * - In-memory or file-backed storage
 * - Automatic `__row_id__` column injection on temp tables
 * - Columnar execution engine (fast for analytics workloads)
 * - Same binary as browser DuckDB WASM (cross-platform compatibility)
 */
export class DuckDbSqlBackend implements ISqlBackend {
  private instance: DuckDBInstance | null = null;
  private connection: DuckDBConnection | null = null;
  private readonly databasePath: string;
  private readonly extensions: readonly string[];
  private tempTables = new Set<string>();

  constructor(config: DuckDbSqlBackendConfig = {}) {
    this.databasePath = config.path ?? ':memory:';
    this.extensions = config.extensions ?? [];
  }

  /**
   * Open the connection on first use.
   *
   * The constructor stays synchronous so a backend can be built inside a config
   * object without awaiting; the native instance is created here instead.
   */
  private async conn(): Promise<DuckDBConnection> {
    if (this.connection !== null) return this.connection;
    try {
      this.instance ??= await DuckDBInstance.create(this.databasePath);
      this.connection = await this.instance.connect();
    } catch (error) {
      throw this.wrap(error, 'connect', '');
    }
    for (const ext of this.extensions) {
      await this.exec(`INSTALL ${ext}; LOAD ${ext};`);
    }
    return this.connection;
  }

  private wrap(error: unknown, operation: string, sql: string): IOError {
    const message = error instanceof Error ? error.message : String(error);
    // The label names the failing phase, not the nearest method: a connect
    // failure reported as "exec failed" sends the reader to the wrong layer.
    const label = operation === 'connect' ? 'connect' : operation === 'query' ? 'query' : 'exec';
    return new IOError(`DuckDB ${label} failed: ${message}`, {
      operation: `DuckDbSqlBackend.${operation}`,
      details: { sql: sql.slice(0, 200) },
    });
  }

  private toRows(result: DuckDBResultReader): SqlRow[] {
    const cols = result.columnNames();
    // `getRows` returns value arrays; building the objects once here is cheaper
    // than `getRowObjects`, which allocates a map per row inside the binding.
    const rows = result.getRows();
    return rows.map((row: unknown[]) => {
      const obj: SqlRow = {};
      for (let i = 0; i < cols.length; i++) obj[cols[i]!] = row[i];
      return obj;
    });
  }

  /**
   * Execute a query and return rows.
   * Supports $1, $2, ... positional parameters.
   */
  async query(sql: string, params?: unknown[]): Promise<SqlRow[]> {
    const conn = await this.conn();
    const finalSql = params ? this.interpolateParams(sql, params) : sql;
    try {
      return this.toRows(await conn.runAndReadAll(finalSql));
    } catch (error) {
      throw this.wrap(error, 'query', sql);
    }
  }

  /**
   * Create a temporary table from an array of records.
   * Automatically adds a `__row_id__` column for blocking queries.
   */
  async createTempTable(
    records: readonly Record<string, unknown>[],
    config: TempTableConfig,
  ): Promise<void> {
    if (records.length === 0) return;

    const name = config.name;
    this.tempTables.add(name);

    await this.exec(`DROP TABLE IF EXISTS ${name}`);

    const columns = config.columns ?? Object.keys(records[0]!);
    const colDefs = ['__row_id__ INTEGER', ...columns.map((c) => `${c} VARCHAR`)].join(', ');

    await this.exec(`CREATE TEMP TABLE ${name} (${colDefs})`);

    // One statement per thousand rows keeps the SQL string small enough for the
    // parser while paying a single round trip per batch.
    const BATCH_SIZE = 1000;
    for (let i = 0; i < records.length; i += BATCH_SIZE) {
      const batch = records.slice(i, i + BATCH_SIZE);
      const values = batch
        .map((rec, batchIdx) => {
          const rowId = i + batchIdx;
          const vals = columns.map((col) => {
            const val = rec[col];
            if (val === null || val === undefined) return 'NULL';
            // eslint-disable-next-line @typescript-eslint/no-base-to-string -- intentional stringification of unknown values for SQL escaping
            const str = String(val).replace(/'/g, "''");
            return `'${str}'`;
          });
          return `(${rowId}, ${vals.join(', ')})`;
        })
        .join(', ');

      await this.exec(`INSERT INTO ${name} VALUES ${values}`);
    }
  }

  /**
   * Drop a temporary table.
   */
  async dropTempTable(name: string): Promise<void> {
    this.tempTables.delete(name);
    await this.exec(`DROP TABLE IF EXISTS ${name}`);
  }

  /**
   * Stream records from an AsyncIterable into a temp table.
   * Batches INSERT statements to control memory — O(batch) not O(N).
   */
  async streamToTable(
    source: AsyncIterable<Record<string, unknown>>,
    config: TempTableConfig,
    batchSize: number = 1000,
  ): Promise<void> {
    const name = config.name;
    this.tempTables.add(name);

    // Peek first record to infer columns
    let columns: string[] | null = null;
    let firstRecord: Record<string, unknown> | null = null;

    const batch: Record<string, unknown>[] = [];
    let globalRowId = 0;

    for await (const rec of source) {
      if (!firstRecord) {
        firstRecord = rec;
        columns = (config.columns ?? Object.keys(rec)) as string[];
        const resolvedColumns = columns;
        const colDefs = [
          '__row_id__ INTEGER',
          ...resolvedColumns.map((c: string) => `${c} VARCHAR`),
        ].join(', ');
        await this.exec(`DROP TABLE IF EXISTS ${name}`);
        await this.exec(`CREATE TEMP TABLE ${name} (${colDefs})`);
      }
      batch.push(rec);

      if (batch.length >= batchSize) {
        await this.insertBatch(name, batch, columns!, globalRowId);
        globalRowId += batch.length;
        batch.length = 0;
      }
    }

    // Flush remaining batch
    if (batch.length > 0 && columns) {
      await this.insertBatch(name, batch, columns, globalRowId);
    } else if (!firstRecord) {
      await this.exec(`DROP TABLE IF EXISTS ${name}`);
      await this.exec(`CREATE TEMP TABLE ${name} (__row_id__ INTEGER)`);
    }
  }

  /**
   * Return the number of rows in a table.
   */
  async rowCount(tableName: string): Promise<number> {
    try {
      const rows = await this.query(`SELECT COUNT(*) as cnt FROM ${tableName}`);
      return Number(rows[0]?.cnt ?? 0);
    } catch {
      return 0; // Table doesn't exist — count is 0
    }
  }

  /**
   * Insert a batch of records into a temp table.
   * @param table — table name
   * @param records — batch of records
   * @param columns — column names
   * @param startRowId — starting `__row_id__` for this batch
   */
  private async insertBatch(
    table: string,
    records: Record<string, unknown>[],
    columns: string[],
    startRowId: number,
  ): Promise<void> {
    const values = records
      .map((rec, batchIdx) => {
        const rowId = startRowId + batchIdx;
        const vals = columns.map((col) => {
          const val = rec[col];
          if (val === null || val === undefined) return 'NULL';
          // eslint-disable-next-line @typescript-eslint/no-base-to-string -- intentional; stringifies unknown values for SQL
          const str = String(val).replace(/'/g, "''").replace(/\\/g, '\\\\');
          return `'${str}'`;
        });
        return `(${rowId}, ${vals.join(', ')})`;
      })
      .join(', ');

    await this.exec(`INSERT INTO ${table} VALUES ${values}`);
  }

  /**
   * Execute a raw SQL statement.
   */
  async exec(sql: string): Promise<void> {
    const conn = await this.conn();
    try {
      await conn.run(sql);
    } catch (error) {
      throw this.wrap(error, 'exec', sql);
    }
  }

  /**
   * Close the backend and release all DuckDB resources.
   * All temporary tables are dropped automatically.
   */
  close(): Promise<void> {
    this.tempTables.clear();
    if (this.connection !== null) {
      this.connection.closeSync();
      this.connection = null;
    }
    this.instance = null;
    return Promise.resolve();
  }

  /**
   * Simple parameter interpolation for DuckDB API.
   * DuckDB's Node.js API doesn't natively support parameterized queries,
   * so we inline values with proper escaping.
   */
  private interpolateParams(sql: string, params: unknown[]): string {
    // Single pass over `$N` tokens, resolved through a replacer function:
    //  - `$10` is not mistaken for `$1` followed by "0",
    //  - `$&`, `$'` or `` $` `` inside a value are inserted literally instead of
    //    being interpreted as replacement patterns,
    //  - out-of-range placeholders are left untouched so the engine reports them.
    return sql.replace(/\$(\d+)/g, (match, digits: string) => {
      const index = Number(digits) - 1;
      if (index < 0 || index >= params.length) return match;
      return this.escapeValue(params[index]);
    });
  }

  private escapeValue(value: unknown): string {
    if (value === null || value === undefined) return 'NULL';
    if (typeof value === 'number') return String(value);
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- intentional; stringifies unknown values for SQL
    return `'${String(value).replace(/'/g, "''")}'`;
  }
}
