/**
 * Tests for PgSqlBackend using a manual pool mock.
 *
 * Covers session affinity, CRUD operations, batching, identifier quoting,
 * streaming row-id continuity, error handling, and lifecycle.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockQuery, mockRelease, mockConnect, MockPool, mockPoolEnd } = vi.hoisted(() => {
  const mockQuery = vi.fn();
  const mockRelease = vi.fn();
  const mockPoolEnd = vi.fn();
  const mockConnect = vi.fn(() => Promise.resolve({ query: mockQuery, release: mockRelease }));
  // `new Pool(...)` is a constructor call: an arrow implementation has no
  // [[Construct]], and vitest 5 rejects the mock instead of coercing it.
  const MockPool = vi.fn(function MockPool() {
    return { connect: mockConnect, end: mockPoolEnd };
  });
  return { mockQuery, mockRelease, mockConnect, MockPool, mockPoolEnd };
});

vi.mock('pg', () => ({ Pool: MockPool }));

import { PgSqlBackend } from '../pg-sql-backend.js';

/** Collect every SQL string the backend issued, in order. */
function issuedSql(): string[] {
  return mockQuery.mock.calls.map((c) => String(c[0]));
}

describe('PgSqlBackend', () => {
  let backend: PgSqlBackend;

  beforeEach(() => {
    vi.clearAllMocks();
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    backend = new PgSqlBackend({ pool: { host: 'localhost', database: 'testdb' } });
  });

  afterEach(async () => {
    try {
      await backend.close();
    } catch {
      /* already closed */
    }
  });

  // ─── Construction ────────────────────────────────────────────

  it('should construct with pool config', () => {
    expect(backend).toBeDefined();
    expect(MockPool).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'localhost', database: 'testdb' }),
    );
  });

  it('should apply default pool max and idleTimeout', () => {
    expect(MockPool).toHaveBeenCalledWith(
      expect.objectContaining({ max: 10, idleTimeoutMillis: 30000 }),
    );
  });

  // ─── Session affinity ────────────────────────────────────────

  it('should keep every statement on one connection so temp tables stay visible', async () => {
    await backend.createTempTable([{ name: 'Alice' }], { name: 'people' });
    await backend.query('SELECT * FROM "people"');
    await backend.rowCount('people');
    expect(mockConnect).toHaveBeenCalledTimes(1);
  });

  it('should connect lazily — no connection until the first statement', () => {
    expect(mockConnect).not.toHaveBeenCalled();
  });

  it('should acquire the session once under concurrent first use', async () => {
    await Promise.all([
      backend.query('SELECT 1'),
      backend.query('SELECT 2'),
      backend.query('SELECT 3'),
    ]);
    expect(mockConnect).toHaveBeenCalledTimes(1);
  });

  it('should retry the connection after a failed attempt', async () => {
    mockConnect.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    await expect(backend.query('SELECT 1')).rejects.toThrow('connect ECONNREFUSED');
    await expect(backend.query('SELECT 1')).resolves.toEqual([]);
    expect(mockConnect).toHaveBeenCalledTimes(2);
  });

  it('should release the session only on close', async () => {
    await backend.query('SELECT 1');
    expect(mockRelease).not.toHaveBeenCalled();
    await backend.close();
    expect(mockRelease).toHaveBeenCalledTimes(1);
    expect(mockPoolEnd).toHaveBeenCalledTimes(1);
  });

  // ─── query ───────────────────────────────────────────────────

  it('should query and return typed rows', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 1, name: 'Alice' }], rowCount: 1 });
    const rows = await backend.query('SELECT * FROM users');
    expect(rows).toEqual([{ id: 1, name: 'Alice' }]);
    expect(mockQuery).toHaveBeenCalledWith('SELECT * FROM users', undefined);
  });

  it('should handle query with params', async () => {
    await backend.query('SELECT * FROM users WHERE id = $1', [1]);
    expect(mockQuery).toHaveBeenCalledWith('SELECT * FROM users WHERE id = $1', [1]);
  });

  it('should throw on query failure', async () => {
    mockQuery.mockRejectedValueOnce(new Error('connection refused'));
    await expect(backend.query('SELECT * FROM users')).rejects.toThrow('PostgreSQL query failed');
  });

  it('should keep the session usable after a failed statement', async () => {
    mockQuery.mockRejectedValueOnce(new Error('boom'));
    await expect(backend.query('SELECT * FROM users')).rejects.toThrow();
    await backend.query('SELECT 1');
    expect(mockConnect).toHaveBeenCalledTimes(1);
    expect(mockRelease).not.toHaveBeenCalled();
  });

  // ─── createTempTable ─────────────────────────────────────────

  it('should drop, create and populate a temp table', async () => {
    await backend.createTempTable(
      [
        { name: 'Alice', city: 'NYC' },
        { name: 'Bob', city: 'LA' },
      ],
      { name: 'test_tbl' },
    );

    const sql = issuedSql();
    expect(sql[0]).toBe('DROP TABLE IF EXISTS "test_tbl"');
    expect(sql[1]).toBe(
      'CREATE TEMP TABLE "test_tbl" (__row_id__ INTEGER, "name" TEXT, "city" TEXT)',
    );
    expect(sql[2]).toBe(
      'INSERT INTO "test_tbl" (__row_id__, "name", "city") VALUES ($1, $2, $3), ($4, $5, $6)',
    );
    expect(mockQuery.mock.calls[2]?.[1]).toEqual([0, 'Alice', 'NYC', 1, 'Bob', 'LA']);
  });

  it('should not rely on ON COMMIT DROP (no implicit transaction exists)', async () => {
    await backend.createTempTable([{ a: 1 }], { name: 'no_commit' });
    expect(issuedSql().some((s) => s.includes('ON COMMIT'))).toBe(false);
  });

  it('should handle empty records gracefully', async () => {
    await backend.createTempTable([], { name: 'empty_tbl' });
    expect(issuedSql().filter((s) => s.startsWith('INSERT INTO'))).toHaveLength(0);
    expect(issuedSql()).toContain('CREATE TEMP TABLE "empty_tbl" (__row_id__ INTEGER)');
  });

  it('should batch insert large datasets with a shared row-id sequence', async () => {
    const records = Array.from({ length: 2500 }, (_, i) => ({ idx: i }));
    await backend.createTempTable(records, { name: 'batch_tbl' });

    const insertCalls = mockQuery.mock.calls.filter((c) => String(c[0]).startsWith('INSERT INTO'));
    expect(insertCalls).toHaveLength(3);

    const ids = insertCalls.flatMap((c) => {
      const params = c[1] as number[];
      // Two columns (__row_id__, idx) per row → row ids sit at even indices.
      return params.filter((_, i) => i % 2 === 0);
    });
    expect(ids).toHaveLength(2500);
    expect(new Set(ids).size).toBe(2500);
    expect(ids[0]).toBe(0);
    expect(ids[2499]).toBe(2499);
  });

  it('should throw on table creation failure', async () => {
    mockQuery.mockRejectedValueOnce(new Error('permission denied'));
    await expect(backend.createTempTable([{ x: 1 }], { name: 'fail_tbl' })).rejects.toThrow(
      'PostgreSQL createTempTable failed',
    );
  });

  it('should map missing values to SQL nulls and keep falsy values', async () => {
    await backend.createTempTable([{ name: null, city: 'NYC', active: false, score: 0 }], {
      name: 'null_tbl',
    });
    const insert = mockQuery.mock.calls.find((c) => String(c[0]).startsWith('INSERT INTO'));
    expect(insert?.[1]).toEqual([0, null, 'NYC', false, 0]);
  });

  it('should quote field names containing spaces, dashes or quotes', async () => {
    await backend.createTempTable([{ 'user-name': 'alice', 'last name': 'smith', 'a"b': 1 }], {
      name: 'special_chars',
    });
    expect(issuedSql()[1]).toBe(
      'CREATE TEMP TABLE "special_chars" (__row_id__ INTEGER, "user-name" TEXT, "last name" TEXT, "a""b" TEXT)',
    );
  });

  it('should honour explicit columns and ignore extra fields', async () => {
    await backend.createTempTable([{ a: 1, b: 2, c: 3 }], {
      name: 'cols_test',
      columns: ['a', 'b'],
    });
    const insert = mockQuery.mock.calls.find((c) => String(c[0]).startsWith('INSERT INTO'));
    expect(String(insert?.[0])).toBe(
      'INSERT INTO "cols_test" (__row_id__, "a", "b") VALUES ($1, $2, $3)',
    );
    expect(insert?.[1]).toEqual([0, 1, 2]);
  });

  it('stringifies non-Error rejections', async () => {
    mockQuery.mockRejectedValueOnce({ message: 'not an Error instance' });
    await expect(backend.query('SELECT 1')).rejects.toThrow(/\[object Object\]/);
  });

  it('wraps non-Error failures from createTempTable', async () => {
    mockQuery.mockRejectedValueOnce({ code: '42P07' });
    await expect(backend.createTempTable([{ a: 1 }], { name: 'weird_err' })).rejects.toThrow(
      /PostgreSQL createTempTable failed/,
    );
  });

  // ─── rowCount ────────────────────────────────────────────────

  it('should return row count', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ cnt: '42' }], rowCount: 1 });
    await expect(backend.rowCount('users')).resolves.toBe(42);
    expect(mockQuery).toHaveBeenCalledWith('SELECT COUNT(*) as cnt FROM "users"', undefined);
  });

  it('should return 0 for empty result', async () => {
    await expect(backend.rowCount('users')).resolves.toBe(0);
  });

  it('should return 0 on error', async () => {
    mockQuery.mockRejectedValueOnce(new Error('table not found'));
    await expect(backend.rowCount('nonexistent')).resolves.toBe(0);
  });

  // ─── dropTempTable ───────────────────────────────────────────

  it('should drop temp table', async () => {
    await backend.dropTempTable('old_tbl');
    expect(mockQuery).toHaveBeenCalledWith('DROP TABLE IF EXISTS "old_tbl"', undefined);
  });

  it('should handle drop failure gracefully', async () => {
    mockQuery.mockRejectedValueOnce(new Error('table dropped already'));
    await expect(backend.dropTempTable('gone')).resolves.toBeUndefined();
  });

  // ─── exec ────────────────────────────────────────────────────

  it('should execute SQL via exec', async () => {
    await backend.exec('CREATE INDEX idx_name ON users(name)');
    expect(mockQuery).toHaveBeenCalledWith('CREATE INDEX idx_name ON users(name)', undefined);
  });

  // ─── close ───────────────────────────────────────────────────

  it('should close an idle backend without releasing a session', async () => {
    await backend.close();
    expect(mockRelease).not.toHaveBeenCalled();
    expect(mockPoolEnd).toHaveBeenCalled();
  });

  // ─── streamToTable ───────────────────────────────────────────

  it('should stream fewer records than a batch into one table', async () => {
    async function* source(): AsyncGenerator<Record<string, unknown>> {
      yield { name: 'Alice' };
      yield { name: 'Bob' };
    }
    await backend.streamToTable(source(), { name: 'stream_tbl' });
    const inserts = mockQuery.mock.calls.filter((c) => String(c[0]).startsWith('INSERT INTO'));
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.[1]).toEqual([0, 'Alice', 1, 'Bob']);
  });

  it('should continue the row-id sequence across streamed batches', async () => {
    async function* source(): AsyncGenerator<Record<string, unknown>> {
      for (let i = 0; i < 5; i++) yield { idx: i };
    }
    await backend.streamToTable(source(), { name: 'stream_batch' }, 2);

    const inserts = mockQuery.mock.calls.filter((c) => String(c[0]).startsWith('INSERT INTO'));
    expect(inserts).toHaveLength(3);
    expect(inserts.map((c) => (c[1] as number[]).filter((_, i) => i % 2 === 0))).toEqual([
      [0, 1],
      [2, 3],
      [4],
    ]);
  });

  it('should use declared columns when streaming', async () => {
    async function* source(): AsyncGenerator<Record<string, unknown>> {
      yield { a: 1, b: 2 };
      yield { a: 3, b: 4 };
    }
    await backend.streamToTable(source(), { name: 'stream_cols', columns: ['a'] }, 1);
    const inserts = mockQuery.mock.calls.filter((c) => String(c[0]).startsWith('INSERT INTO'));
    expect(String(inserts[0]?.[0])).toBe(
      'INSERT INTO "stream_cols" (__row_id__, "a") VALUES ($1, $2)',
    );
    expect(inserts).toHaveLength(2);
  });

  it('should stream records that have no fields at all', async () => {
    async function* source(): AsyncGenerator<Record<string, unknown>> {
      yield {};
      yield {};
    }
    await backend.streamToTable(source(), { name: 'stream_bare' }, 1);
    expect(issuedSql()).toContain('CREATE TEMP TABLE "stream_bare" (__row_id__ INTEGER)');
  });

  it('should derive columns from the first streamed record', async () => {
    async function* source(): AsyncGenerator<Record<string, unknown>> {
      yield { a: 1 };
    }
    await backend.streamToTable(source(), { name: 'stream_derived' });
    expect(issuedSql()[1]).toBe(
      'CREATE TEMP TABLE "stream_derived" (__row_id__ INTEGER, "a" TEXT)',
    );
  });

  it('should not create a table for an empty stream', async () => {
    async function* empty(): AsyncGenerator<Record<string, unknown>> {
      /* no records */
    }
    await backend.streamToTable(empty(), { name: 'stream_empty' });
    expect(issuedSql().filter((s) => s.startsWith('CREATE TEMP TABLE'))).toHaveLength(0);
  });

  it('should treat a non-positive batch size as one record per flush', async () => {
    async function* source(): AsyncGenerator<Record<string, unknown>> {
      yield { idx: 0 };
      yield { idx: 1 };
    }
    await backend.streamToTable(source(), { name: 'stream_tiny' }, 0);
    const inserts = mockQuery.mock.calls.filter((c) => String(c[0]).startsWith('INSERT INTO'));
    expect(inserts).toHaveLength(2);
  });
});
