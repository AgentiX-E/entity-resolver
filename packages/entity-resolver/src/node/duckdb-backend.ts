/**
 * Node.js DuckDB Backend — ISqlBackend using @duckdb/node-api (Neo).
 *
 * Loads records through the Appender API (equivalent to Splink's
 * DataFrame.register), which writes into table storage directly instead of
 * building SQL text for the parser to re-read.
 *
 * Reference: https://duckdb.org/docs/current/clients/node_neo/overview
 */
import type { ISqlBackend, SqlRow, TempTableConfig } from '../index.js';
import type { DuckDBConnection, DuckDBResultReader } from '@duckdb/node-api';
import { DOUBLE, DuckDBInstance, DuckDBScalarFunction, VARCHAR } from '@duckdb/node-api';

/**
 * The text a record's value contributes to its column.
 *
 * The contract of `createTempTable` is flat text: missing and null both read as
 * empty, and the SQL layer casts on use. A nested value has no place in that
 * model — `String({a: 1})` writes `[object Object]`, which would make every such
 * cell identical and silently indistinguishable from the next one — so objects
 * are serialised instead. Scalars go through their own text form; a symbol,
 * which has none, is refused.
 */
function columnText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value === 'object') return JSON.stringify(value);
  // A symbol has no text form, and nothing else is a record value. Failing here
  // is louder than writing a placeholder that would later compare equal to
  // every other placeholder.
  throw new TypeError(`cannot store a ${typeof value} in a text column`);
}

export class NodeDuckDBBackend implements ISqlBackend {
  private instance: DuckDBInstance | null = null;
  private connection: DuckDBConnection | null = null;
  private scalarFunctions: DuckDBScalarFunction[] = [];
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

    // Every column is VARCHAR, whatever the record count. The previous
    // implementation chose between three loaders by size — a CSV round trip at
    // 10K records and above, string-literal INSERTs below — and `read_csv_auto`
    // inferred types from the data, so the same records produced a BIGINT
    // `__row_id` on one side of the threshold and a VARCHAR one on the other.
    // A column type that depends on how many rows you have is not a contract.
    await conn.run(`CREATE TABLE ${config.name} (${cols.map((c) => `"${c}" VARCHAR`).join(', ')})`);
    await this._appendRecords(conn, config.name, records, cols);
  }

  /**
   * Append records through DuckDB's Appender.
   *
   * The Appender writes into the table's storage directly; building
   * `INSERT ... VALUES (...)` text and letting the parser re-read it costs an
   * order of magnitude more (measured on 4,910 x 10 columns: 301 ms against
   * 12 ms) and needs escaping rules of its own for every quote in the data.
   */
  private async _appendRecords(
    conn: DuckDBConnection,
    table: string,
    records: readonly Record<string, unknown>[],
    cols: readonly string[],
  ): Promise<void> {
    const appender = await conn.createAppender(table);
    try {
      for (const record of records) {
        for (const col of cols) appender.appendVarchar(columnText(record[col]));
        appender.endRow();
      }
    } finally {
      // Closing flushes; leaving it open would strand the pending rows and keep
      // the connection's single appender slot occupied for later statements.
      appender.closeSync();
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
      await this._appendRecords(conn, config.name, batch, cols);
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
  async createFunction(name: string, fn: (...args: unknown[]) => unknown): Promise<void> {
    const conn = await this._conn();

    if (
      name === 'cjk_pinyin' ||
      name === 'cjk_org' ||
      name === 'cjk_stroke' ||
      name === 'org_ensemble' ||
      name === 'alias_set'
    ) {
      const scalar = DuckDBScalarFunction.create({
        name,
        returnType: DOUBLE,
        parameterTypes: [VARCHAR, VARCHAR],
        mainFunction: (_info, input, output) => {
          const left = input.getColumnVector(0);
          const right = input.getColumnVector(1);
          const rows = input.rowCount;
          for (let i = 0; i < rows; i++) {
            output.setItem(i, Number(fn(left.getItem(i), right.getItem(i))));
          }
          output.flush();
        },
      });
      conn.registerScalarFunction(scalar);
      this.scalarFunctions.push(scalar);
      return;
    }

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
    for (const scalar of this.scalarFunctions.splice(0)) scalar.destroySync();
    if (this.connection) {
      this.connection.closeSync();
      this.connection = null;
    }
    this.instance = null;
  }
}
