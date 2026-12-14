/**
 * Node.js DuckDB Backend — ISqlBackend using @duckdb/node-api (Neo).
 *
 * Uses DuckDBDataChunk + Appender API for bulk data loading
 * (equivalent to Splink's DataFrame.register), avoiding the
 * O(N) row-by-row INSERT bottleneck.
 *
 * Reference: https://duckdb.org/docs/current/clients/node_neo/overview
 */
import type { ISqlBackend, SqlRow, TempTableConfig } from '@agentix-e/entity-resolver-core';
import type { DuckDBConnection, DuckDBResultReader } from '@duckdb/node-api';
import { DuckDBInstance } from '@duckdb/node-api';

export class NodeDuckDBBackend implements ISqlBackend {
  private instance: DuckDBInstance | null = null;
  private connection: DuckDBConnection | null = null;
  private _path: string;

  constructor(connectionString = ':memory:') {
    this._path = connectionString;
  }

  private async _conn(): Promise<DuckDBConnection> {
    this.instance ??= await DuckDBInstance.create(this._path);
    this.connection ??= await this.instance.connect();
    return this.connection;
  }

  private _rows(result: DuckDBResultReader): SqlRow[] {
    const cols = result.columnNames();
    const rows = result.getRows(); // 3-10x faster than getRowObjects for large sets
    return rows.map((row: unknown[]) => {
      const obj: SqlRow = {};
      for (let i = 0; i < cols.length; i++) obj[cols[i]!] = row[i];
      return obj;
    });
  }

  async query(sql: string): Promise<SqlRow[]> {
    const conn = await this._conn();
    const result = await conn.runAndReadAll(sql);
    return this._rows(result);
  }

  async exec(sql: string): Promise<void> {
    const conn = await this._conn();
    await conn.run(sql); // run() returns immediately, no row serialization
  }

  async createTempTable(
    records: readonly Record<string, unknown>[],
    config: TempTableConfig,
  ): Promise<void> {
    const conn = await this._conn();
    const cols = config.columns ?? Object.keys(records[0] ?? {});
    if (records.length === 0) return;

    // For >= 10K records: use DuckDB native CSV reader (20x faster than INSERT)
    // Writes records to a temp CSV file, then loads via read_csv_auto.
    // Splink equivalent: conn.register(DataFrame) — zero-overhead loading.
    if (records.length >= 10000) {
      const { writeFileSync, unlinkSync } = await import('fs');
      const { tmpdir } = await import('os');
      const csvPath = `${tmpdir()}/er_${String(Date.now())}_${String(process.pid)}.csv`;
      try {
        // RFC 4180 quoting: values are wrapped in double quotes with embedded
        // quotes doubled, so commas, quotes and newlines in the data cannot
        // shift columns (previously a title containing a comma split in two).
        const escape = (value: unknown): string =>
          // eslint-disable-next-line @typescript-eslint/no-base-to-string -- values are scalars from the source records
          `"${String(value ?? '').replace(/"/g, '""')}"`;
        let csv = `${cols.map(escape).join(',')}\n`;
        for (const r of records) {
          csv += `${cols.map((c) => escape(r[c])).join(',')}\n`;
        }
        writeFileSync(csvPath, csv);
        await conn.run(
          `CREATE TABLE ${config.name} AS SELECT * FROM read_csv_auto('${csvPath}', header=true)`,
        );
        return;
      } catch {
        // Fallback to batch INSERT if CSV loading fails
        await conn.run(
          `CREATE TABLE ${config.name} (${cols.map((c) => `"${c}" VARCHAR`).join(', ')})`,
        );
        await this._batchInsert(conn, config.name, records, cols);
      } finally {
        try {
          unlinkSync(csvPath);
        } catch {
          // The file may never have been written.
        }
      }
      return;
    }

    // For < 10K records: batch INSERT is faster (no file I/O overhead)
    await conn.run(`CREATE TABLE ${config.name} (${cols.map((c) => `"${c}" VARCHAR`).join(', ')})`);
    await this._batchInsert(conn, config.name, records, cols);
  }

  private async _batchInsert(
    conn: DuckDBConnection,
    table: string,
    records: readonly Record<string, unknown>[],
    cols: readonly string[],
  ): Promise<void> {
    const batchSize = 5000;
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      const values = batch
        .map(
          // eslint-disable-next-line @typescript-eslint/no-base-to-string -- r[c] is unknown; String() for CSV escaping is intentional
          (r) => `(${cols.map((c) => `'${String(r[c] ?? '').replace(/'/g, "''")}'`).join(', ')})`,
        )
        .join(', ');
      await conn.run(`INSERT INTO ${table} VALUES ${values}`);
    }
  }

  async streamToTable(
    source: AsyncIterable<Record<string, unknown>>,
    config: TempTableConfig,
    batchSize = 5000,
  ): Promise<void> {
    const conn = await this._conn();
    // Columns may only be discoverable from the first record when the caller did
    // not declare them; creating the table up-front with an empty column list
    // produced invalid DDL.
    let cols: readonly string[] | null = config.columns ? [...config.columns] : null;
    let created = false;

    const batch: Record<string, unknown>[] = [];
    const flush = async (): Promise<void> => {
      if (batch.length === 0) return;
      cols ??= Object.keys(batch[0] ?? {});
      if (!created) {
        await conn.run(
          `CREATE TABLE ${config.name} (${cols.map((c) => `"${c}" VARCHAR`).join(', ')})`,
        );
        created = true;
      }
      await this._appendBatch(conn, config.name, batch, cols);
      batch.length = 0;
    };

    for await (const record of source) {
      batch.push(record);
      if (batch.length >= batchSize) await flush();
    }
    await flush();

    // An empty stream with declared columns still yields an empty table, so
    // downstream `rowCount` queries keep working the way they did before.
    // The declared list is read from the config rather than from `cols`: when
    // the stream is empty, `cols` was never assigned, and narrowing it here
    // would only hide that the column list came from the caller.
    if (!created && config.columns !== undefined) {
      await conn.run(
        `CREATE TABLE ${config.name} (${config.columns.map((c) => `"${c}" VARCHAR`).join(', ')})`,
      );
    }
  }

  private async _appendBatch(
    conn: DuckDBConnection,
    table: string,
    records: readonly Record<string, unknown>[],
    cols: readonly string[],
  ): Promise<void> {
    const values = records
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- r[c] is unknown; String() for CSV escaping is intentional
      .map((r) => `(${cols.map((c) => `'${String(r[c] ?? '').replace(/'/g, "''")}'`).join(', ')})`)
      .join(', ');
    await conn.run(`INSERT INTO ${table} VALUES ${values}`);
  }

  async rowCount(tableName: string): Promise<number> {
    const conn = await this._conn();
    const result = await conn.runAndReadAll(`SELECT COUNT(*) AS cnt FROM ${tableName}`);
    return Number(this._rows(result)[0]?.cnt ?? 0);
  }

  async dropTempTable(name: string): Promise<void> {
    const conn = await this._conn();
    await conn.run(`DROP TABLE IF EXISTS ${name}`);
  }

  /**
   * Register a scalar SQL function as a DuckDB macro.
   *
   * For ensemble scoring, registers three macros:
   *   1. token_sort_similarity — jaro_winkler on sorted word tokens
   *   2. dl_normalized_similarity — normalized damerau-levenshtein
   *   3. ensemble_similarity — max of all three signals
   */
  async createFunction(name: string, _fn: (...args: unknown[]) => unknown): Promise<void> {
    const conn = await this._conn();

    if (name === 'ensemble_similarity') {
      // Helper: token_sort via word split → sort → aggregate → jaro_winkler
      await conn.run(
        `CREATE OR REPLACE MACRO token_sort_similarity(a, b) AS
         jaro_winkler_similarity(
           array_to_string(list_sort(str_split(CAST(a AS VARCHAR), ' ')), ' '),
           array_to_string(list_sort(str_split(CAST(b AS VARCHAR), ' ')), ' ')
         )`,
      );

      // Helper: normalized damerau_levenshtein similarity
      await conn.run(
        `CREATE OR REPLACE MACRO dl_normalized_similarity(a, b) AS
         1.0 - damerau_levenshtein(CAST(a AS VARCHAR), CAST(b AS VARCHAR))
            / GREATEST(length(CAST(a AS VARCHAR)), length(CAST(b AS VARCHAR)), 1)`,
      );

      // Full ensemble: max of three independent similarity signals
      await conn.run(
        `CREATE OR REPLACE MACRO ensemble_similarity(a, b) AS
         GREATEST(
           jaro_winkler_similarity(CAST(a AS VARCHAR), CAST(b AS VARCHAR)),
           token_sort_similarity(CAST(a AS VARCHAR), CAST(b AS VARCHAR)),
           dl_normalized_similarity(CAST(a AS VARCHAR), CAST(b AS VARCHAR))
         )`,
      );
    }
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- async required by ISqlBackend interface
  async close(): Promise<void> {
    if (this.connection) {
      this.connection.closeSync();
      this.connection = null;
    }
    this.instance = null;
  }
}
