/**
 * Parameter interpolation for the DuckDB SQL backend.
 *
 * The backend has no server-side prepared statements, so `$N` placeholders are
 * rewritten into literals. These tests pin the escaping rules that keep values
 * from leaking into the surrounding SQL text.
 */
import { describe, it, expect } from 'vitest';
import { DuckDbSqlBackend } from '../../storage/duckdb-sql-backend.js';

describe('DuckDbSqlBackend parameter interpolation', () => {
  it('substitutes a numeric parameter unquoted', async () => {
    const db = new DuckDbSqlBackend();
    const rows = await db.query('SELECT $1 AS v', [42]);
    expect(rows[0]?.v).toBe(42);
    await db.close();
  });

  it('null and undefined become SQL NULL', async () => {
    const db = new DuckDbSqlBackend();
    const rows = await db.query('SELECT $1 AS a, $2 AS b', [null, undefined]);
    expect(rows[0]?.a).toBeNull();
    expect(rows[0]?.b).toBeNull();
    await db.close();
  });

  it('escapes quotes so the value cannot break out of the literal', async () => {
    const db = new DuckDbSqlBackend();
    const rows = await db.query('SELECT $1 AS v', ["O'Brien"]);
    expect(rows[0]?.v).toBe("O'Brien");
    await db.close();
  });

  it('inserts replacement patterns such as $& literally', async () => {
    const db = new DuckDbSqlBackend();
    // A naive `String.replace(placeholder, value)` would expand `$&` here.
    const rows = await db.query('SELECT $1 AS v', ['$&-$1']);
    expect(rows[0]?.v).toBe('$&-$1');
    await db.close();
  });

  it('does not confuse $10 with $1', async () => {
    const db = new DuckDbSqlBackend();
    const params = Array.from({ length: 10 }, (_, i) => `v${String(i + 1)}`);
    const rows = await db.query('SELECT $1 AS first, $10 AS tenth', params);
    expect(rows[0]?.first).toBe('v1');
    expect(rows[0]?.tenth).toBe('v10');
    await db.close();
  });

  it('leaves out-of-range placeholders for the engine to reject', async () => {
    const db = new DuckDbSqlBackend();
    await expect(db.query('SELECT $2 AS v', [1])).rejects.toThrow(/DuckDB query failed/);
    await db.close();
  });

  it('accepts an empty parameter list without touching the SQL', async () => {
    const db = new DuckDbSqlBackend();
    const rows = await db.query('SELECT 7 AS v', []);
    expect(rows[0]?.v).toBe(7);
    await db.close();
  });

  it('streams with caller-declared columns', async () => {
    const db = new DuckDbSqlBackend();
    async function* rows(): AsyncGenerator<Record<string, unknown>> {
      yield { a: 'x', b: 'ignored' };
      yield { a: 'y', b: 'ignored' };
    }
    await db.streamToTable(rows(), { name: 'declared', columns: ['a'] }, 1);
    const result = await db.query('SELECT a FROM declared ORDER BY __row_id__');
    expect(result.map((r) => r.a)).toStrictEqual(['x', 'y']);
    await db.close();
  });

  it('streams an empty source into a table with only the row id', async () => {
    const db = new DuckDbSqlBackend();
    async function* none(): AsyncGenerator<Record<string, unknown>> {
      /* no records */
    }
    await db.streamToTable(none(), { name: 'empty_stream' });
    expect(await db.rowCount('empty_stream')).toBe(0);
    await db.close();
  });

  it('tolerates an empty extensions list', async () => {
    const db = new DuckDbSqlBackend({ extensions: [] });
    const rows = await db.query('SELECT 1 AS v');
    expect(rows[0]?.v).toBe(1);
    await db.close();
  });
});
