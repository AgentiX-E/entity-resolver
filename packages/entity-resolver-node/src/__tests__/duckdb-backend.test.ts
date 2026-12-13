/**
 * Integration tests for `NodeDuckDBBackend` against a real in-memory DuckDB.
 *
 * No mocks: the backend talks to `@duckdb/node-api` exactly as it does in
 * production, so the appender/CSV load paths and SQL semantics are covered for
 * real.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

async function* iterate(
  records: readonly Record<string, unknown>[],
): AsyncGenerator<Record<string, unknown>> {
  for (const record of records) yield record;
}

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

describe('NodeDuckDBBackend', () => {
  it('creates the instance lazily on the first statement', async () => {
    const backend = create();
    // Constructor must not open a connection; the first query does.
    await expect(backend.query('SELECT 1 AS one')).resolves.toStrictEqual([{ one: 1 }]);
  });

  it('reuses one connection across statements', async () => {
    const backend = create();
    await backend.exec('CREATE TABLE reused (v INTEGER)');
    await backend.exec('INSERT INTO reused VALUES (1), (2)');
    const rows = await backend.query('SELECT COUNT(*) AS cnt FROM reused');
    expect(Number(rows[0]?.cnt)).toBe(2);
  });

  it('executes DDL through exec without returning rows', async () => {
    const backend = create();
    await expect(backend.exec('CREATE TABLE t (a INTEGER)')).resolves.toBeUndefined();
  });

  it('creates and fills a small table with a single INSERT batch', async () => {
    const backend = create();
    await backend.createTempTable(
      [
        { name: 'Alice', city: 'NYC' },
        { name: 'Bob', city: 'LA' },
      ],
      { name: 'people' },
    );
    expect(await backend.rowCount('people')).toBe(2);
    const rows = await backend.query('SELECT name FROM people ORDER BY name');
    expect(rows.map((r) => r.name)).toStrictEqual(['Alice', 'Bob']);
  });

  it('does nothing when asked to create a table with no records', async () => {
    const backend = create();
    await backend.createTempTable([], { name: 'empty_tbl' });
    // The table was never created, so counting it fails rather than returning 0.
    await expect(backend.rowCount('empty_tbl')).rejects.toThrow();
  });

  it('honours explicit columns and ignores extra fields', async () => {
    const backend = create();
    await backend.createTempTable([{ a: 1, b: 2 }], { name: 'cols', columns: ['a'] });
    const rows = await backend.query('SELECT * FROM cols');
    expect(rows).toStrictEqual([{ a: '1' }]);
  });

  it('writes missing and null values as empty strings in both load paths', async () => {
    const backend = create();
    await backend.createTempTable(
      [{ name: 'kept', city: null, extra: undefined }, { name: 'other' }],
      { name: 'sparse' },
    );
    const rows = await backend.query('SELECT name FROM sparse ORDER BY name');
    expect(rows.map((r) => r.name)).toStrictEqual(['kept', 'other']);

    const bulk = Array.from({ length: 10000 }, (_, i) => ({
      id: String(i),
      note: i === 0 ? undefined : i === 1 ? null : 'x',
    }));
    await backend.createTempTable(bulk, { name: 'sparse_bulk' });
    expect(await backend.rowCount('sparse_bulk')).toBe(10000);
  });

  it('escapes single quotes in inserted values', async () => {
    const backend = create();
    await backend.createTempTable([{ name: "O'Brien" }], { name: 'quoted' });
    const rows = await backend.query('SELECT name FROM quoted');
    expect(rows[0]?.name).toBe("O'Brien");
  });

  it('keeps commas, quotes and newlines intact on the bulk CSV path', async () => {
    const backend = create();
    const records = Array.from({ length: 10000 }, (_, i) => ({
      id: String(i),
      title: i === 0 ? 'Smith, Jones and "Co"\nsecond line' : `title ${String(i)}`,
    }));
    await backend.createTempTable(records, { name: 'bulk' });

    expect(await backend.rowCount('bulk')).toBe(10000);
    const rows = await backend.query("SELECT title FROM bulk WHERE id = '0'");
    expect(rows[0]?.title).toBe('Smith, Jones and "Co"\nsecond line');
    const distinct = await backend.query('SELECT COUNT(DISTINCT id) AS cnt FROM bulk');
    expect(Number(distinct[0]?.cnt)).toBe(10000);
  });

  it('streams records into a table using the first record for the schema', async () => {
    const backend = create();
    await backend.streamToTable(iterate([{ name: 'Alice' }, { name: 'Bob' }]), {
      name: 'streamed',
    });
    expect(await backend.rowCount('streamed')).toBe(2);
  });

  it('streams records that omit declared values', async () => {
    const backend = create();
    await backend.streamToTable(iterate([{ a: 1 }, { b: 2 }]), { name: 'ragged' }, 1);
    expect(await backend.rowCount('ragged')).toBe(2);
  });

  it('flushes every batch while streaming', async () => {
    const backend = create();
    const records = Array.from({ length: 5 }, (_, i) => ({ v: String(i) }));
    await backend.streamToTable(iterate(records), { name: 'batched' }, 2);
    expect(await backend.rowCount('batched')).toBe(5);
  });

  it('creates an empty table for an empty stream when columns are declared', async () => {
    const backend = create();
    await backend.streamToTable(iterate([]), { name: 'declared', columns: ['name'] });
    expect(await backend.rowCount('declared')).toBe(0);
  });

  it('leaves no table behind for an empty stream without columns', async () => {
    const backend = create();
    await backend.streamToTable(iterate([]), { name: 'nothing' });
    await expect(backend.rowCount('nothing')).rejects.toThrow();
  });

  it('drops a table and tolerates dropping it twice', async () => {
    const backend = create();
    await backend.createTempTable([{ a: 1 }], { name: 'droppable' });
    await backend.dropTempTable('droppable');
    await expect(backend.dropTempTable('droppable')).resolves.toBeUndefined();
    await expect(backend.rowCount('droppable')).rejects.toThrow();
  });

  it('registers the ensemble macros as SQL functions', async () => {
    const backend = create();
    await backend.createFunction('ensemble_similarity', () => 0);
    const rows = await backend.query("SELECT ensemble_similarity('ann lee', 'lee ann') AS score");
    expect(Number(rows[0]?.score)).toBeGreaterThan(0.9);
  });

  it('computes token-sort similarity independently of word order', async () => {
    const backend = create();
    await backend.createFunction('ensemble_similarity', () => 0);
    const rows = await backend.query(
      "SELECT token_sort_similarity('bob smith', 'smith bob') AS score",
    );
    expect(Number(rows[0]?.score)).toBeCloseTo(1, 5);
  });

  it('computes a normalised Damerau-Levenshtein similarity in [0, 1]', async () => {
    const backend = create();
    await backend.createFunction('ensemble_similarity', () => 0);
    const rows = await backend.query("SELECT dl_normalized_similarity('abcd', 'abce') AS score");
    expect(Number(rows[0]?.score)).toBeCloseTo(0.75, 5);
  });

  it('ignores unknown function names', async () => {
    const backend = create();
    await expect(backend.createFunction('some_other_fn', () => 0)).resolves.toBeUndefined();
    await expect(backend.query('SELECT some_other_fn(1) AS v')).rejects.toThrow();
  });

  it('closes the connection and reopens on the next statement', async () => {
    const backend = create();
    await backend.exec('CREATE TABLE reopen (v INTEGER)');
    await backend.close();
    // A fresh connection has no tables; the backend still works.
    await expect(backend.query('SELECT 1 AS one')).resolves.toStrictEqual([{ one: 1 }]);
    await expect(backend.query('SELECT * FROM reopen')).rejects.toThrow();
  });

  it('supports a second close without throwing', async () => {
    const backend = create();
    await backend.query('SELECT 1 AS one');
    await backend.close();
    await expect(backend.close()).resolves.toBeUndefined();
  });
});
