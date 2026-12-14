/**
 * Tests for DuckDBStore edge cases — queryNeighbors variants, init failure, fallback.
 *
 * The store talks to `ISqlBackend`, so these tests substitute a backend that
 * answers with fixed rows or fails on demand. No native module is involved,
 * which is also what lets the failing paths be exercised deterministically.
 */
import { describe, it, expect } from 'vitest';
import { DuckDBStore } from '../duckdb-store.js';
import type { EntityRecord } from '@agentix-e/entity-resolver-core';
import type { ISqlBackend, SqlRow } from '@agentix-e/entity-resolver-core';

// ── Mock backend factory ──

interface MockRow {
  cluster_id: string;
  members_json: string;
  cohesion: number;
}

interface MockBackend extends ISqlBackend {
  readonly execCalls: string[];
  readonly queryCalls: string[];
}

function createMockBackend(
  opts: {
    initFails?: boolean;
    rows?: MockRow[];
    queryError?: Error | null;
    runError?: Error | null;
  } = {},
): MockBackend {
  const execCalls: string[] = [];
  const queryCalls: string[] = [];
  return {
    execCalls,
    queryCalls,
    async exec(sql: string): Promise<void> {
      execCalls.push(sql);
      if (opts.initFails === true && sql.includes('CREATE TABLE')) {
        throw new Error('init failed');
      }
      // `runError` models a write failure *after* a successful init, so the
      // table creation itself must still succeed; otherwise the store never
      // becomes ready and the write path under test is not reached.
      if (opts.runError !== null && opts.runError !== undefined && !sql.includes('CREATE TABLE')) {
        throw opts.runError;
      }
    },
    async query(sql: string, params?: unknown[]): Promise<SqlRow[]> {
      queryCalls.push(sql);
      if (opts.queryError !== null && opts.queryError !== undefined) throw opts.queryError;
      const rows = opts.rows ?? [];
      // `getEntity` filters by `$1`; a mock that ignored the parameter would
      // return the first row for every id and hide exactly the bug that
      // `applyMerge` has to avoid (writing the source's members into the
      // target's row).
      const id = params?.[0];
      const filtered = id === undefined ? rows : rows.filter((r) => r.cluster_id === String(id));
      return filtered as unknown as SqlRow[];
    },
    async createTempTable(): Promise<void> {
      // Unused by the store.
    },
    async streamToTable(): Promise<void> {
      // Unused by the store.
    },
    async dropTempTable(): Promise<void> {
      // Unused by the store.
    },
    async rowCount(): Promise<number> {
      return 0;
    },
    async close(): Promise<void> {
      // Nothing to release in a mock.
    },
  };
}

// ── Test records ──

const recordA: EntityRecord = {
  clusterId: 'A',
  memberIds: [1, 2, 3],
  cohesion: 0.9,
};

const recordB: EntityRecord = {
  clusterId: 'B',
  memberIds: [3, 4, 5],
  cohesion: 0.8,
};

const recordC: EntityRecord = {
  clusterId: 'C',
  memberIds: [5, 6, 7],
  cohesion: 0.7,
};

function entityToRow(e: EntityRecord): MockRow {
  return {
    cluster_id: e.clusterId,
    members_json: JSON.stringify(e.memberIds),
    cohesion: e.cohesion,
  };
}

/**
 * `init` is private because the factory always calls it; these tests drive the
 * store the same way the factory does, including the failure path.
 */
async function initWith(store: DuckDBStore): Promise<void> {
  await (store as unknown as { init(): Promise<void> }).init();
}

describe('DuckDBStore — queryNeighbors', () => {
  it('single hop — returns self and neighbours', async () => {
    const rows = [entityToRow(recordA), entityToRow(recordB), entityToRow(recordC)];
    const store = new DuckDBStore(createMockBackend({ rows }));
    await initWith(store);

    const result = await store.queryNeighbors('A', 1);

    // Should include self (A) and B (shares member 3)
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result[0]!.clusterId).toBe('A');
  });

  it('single hop — returns 1 result from small set', async () => {
    const store = new DuckDBStore(createMockBackend({ rows: [entityToRow(recordA)] }));
    await initWith(store);

    const result = await store.queryNeighbors('A', 1);
    expect(result).toHaveLength(1);
    expect(result[0]!.clusterId).toBe('A');
  });

  it('multi-hop BFS — traverses 2 levels', async () => {
    const rows = [entityToRow(recordA), entityToRow(recordB), entityToRow(recordC)];
    const store = new DuckDBStore(createMockBackend({ rows }));
    await initWith(store);

    const result = await store.queryNeighbors('A', 2);

    // Should include A, B (level 1), C (level 2)
    const clusterIds = result.map((r) => r.clusterId);
    expect(clusterIds).toContain('A');
    expect(clusterIds).toContain('B');
    expect(clusterIds).toContain('C');
    expect(result.length).toBeGreaterThanOrEqual(2);
  });

  it('cycle — does not loop (mutual references)', async () => {
    const aRow = entityToRow({ clusterId: 'A', memberIds: [1, 2], cohesion: 0.9 });
    const bRow = entityToRow({ clusterId: 'B', memberIds: [2, 1], cohesion: 0.8 });

    const store = new DuckDBStore(createMockBackend({ rows: [aRow, bRow] }));
    await initWith(store);

    const result = await store.queryNeighbors('A', 5);

    // The visited set is what stops this from looping.
    expect(result.length).toBe(2); // A and B
  });

  it('max depth 0 — returns only self', async () => {
    const rows = [entityToRow(recordA), entityToRow(recordB)];
    const store = new DuckDBStore(createMockBackend({ rows }));
    await initWith(store);

    const result = await store.queryNeighbors('A', 0);

    expect(result).toHaveLength(1);
    expect(result[0]!.clusterId).toBe('A');
  });

  it('no matching entity — returns empty array', async () => {
    const store = new DuckDBStore(createMockBackend({ rows: [entityToRow(recordA)] }));
    await initWith(store);

    const result = await store.queryNeighbors('NONEXISTENT', 2);

    expect(result).toEqual([]);
  });

  it('empty database — returns empty array', async () => {
    const store = new DuckDBStore(createMockBackend({ rows: [] }));
    await initWith(store);

    const result = await store.queryNeighbors('ANY', 1);
    expect(result).toEqual([]);
  });

  it('a failing read is an empty result, not a throw', async () => {
    const store = new DuckDBStore(createMockBackend({ queryError: new Error('read failed') }));
    await initWith(store);

    await expect(store.queryNeighbors('A', 1)).resolves.toEqual([]);
    await expect(store.getEntity('A')).resolves.toBeNull();
  });

  it('a candidate row with a NULL member list contributes nothing to the frontier', async () => {
    // Rows written before the column had a default carry NULL, and the BFS
    // parses every row it walks past — not only the rows it accepts.
    const rows = [
      { cluster_id: 'A', members_json: '[1]', cohesion: 0.5 },
      { cluster_id: 'B', members_json: null as unknown as string, cohesion: 0.5 },
    ];
    const store = new DuckDBStore(createMockBackend({ rows }));
    await initWith(store);

    const result = await store.queryNeighbors('A', 2);
    expect(result.map((r) => r.clusterId)).toEqual(['A']);
  });
});

describe('DuckDBStore — init failure', () => {
  it('ready stays false', async () => {
    const store = new DuckDBStore(createMockBackend({ initFails: true }));
    await initWith(store);

    const inner = store as unknown as { ready: boolean };
    expect(inner.ready).toBe(false);
  });

  it('upsertEntity falls back to memory store', async () => {
    const store = new DuckDBStore(createMockBackend({ initFails: true }));
    await initWith(store);

    await expect(
      store.upsertEntity({ clusterId: 'test', memberIds: [1], cohesion: 1 }),
    ).resolves.toBeUndefined();

    const entity = await store.getEntity('test');
    expect(entity).not.toBeNull();
    expect(entity!.clusterId).toBe('test');
  });
});

describe('DuckDBStore — fallback behavior', () => {
  it('upsertEntity with ready=false — falls back to memory store', async () => {
    const store = new DuckDBStore(createMockBackend());
    // Deliberately never initialised: `ready` stays false.

    await store.upsertEntity({ clusterId: 'fallback-1', memberIds: [100], cohesion: 0.5 });

    const entity = await store.getEntity('fallback-1');
    expect(entity).not.toBeNull();
    expect(entity!.clusterId).toBe('fallback-1');
    expect(entity!.memberIds).toEqual([100]);
    expect(entity!.cohesion).toBe(0.5);
  });

  it('upsertEntity with ready=true — writes through the backend', async () => {
    const backend = createMockBackend();
    const store = new DuckDBStore(backend);
    await initWith(store);

    await expect(
      store.upsertEntity({ clusterId: 'db-1', memberIds: [1], cohesion: 0.9 }),
    ).resolves.toBeUndefined();

    // The JSON payload and cohesion are inlined into the statement.
    const insert = backend.execCalls.find((sql) => sql.startsWith('INSERT OR REPLACE'));
    expect(insert).toContain(`'db-1'`);
    expect(insert).toContain(`'[1]'`);
    expect(insert).toContain('0.9');
  });

  it('deleteEntity with ready=false — falls back to memory store', async () => {
    const store = new DuckDBStore(createMockBackend());

    await store.upsertEntity({ clusterId: 'to-delete', memberIds: [42], cohesion: 0 });
    await store.deleteEntity('to-delete');

    expect(await store.getEntity('to-delete')).toBeNull();
  });

  it('applyMerge with ready=false — falls back to memory store', async () => {
    const store = new DuckDBStore(createMockBackend());

    await store.upsertEntity({ clusterId: 'from', memberIds: [1, 2], cohesion: 0.8 });
    await store.upsertEntity({ clusterId: 'into', memberIds: [3, 4], cohesion: 0.7 });

    await store.applyMerge('from', 'into');

    expect(await store.getEntity('from')).toBeNull();
    const merged = await store.getEntity('into');
    expect(merged).not.toBeNull();
    const sortedMembers = [...merged!.memberIds].sort((a, b) => a - b);
    expect(sortedMembers).toEqual([1, 2, 3, 4]);
  });

  it('applyMerge with ready=true — writes the union and removes the source', async () => {
    const backend = createMockBackend({
      rows: [
        { cluster_id: 'from', members_json: '[1,2]', cohesion: 0.8 },
        { cluster_id: 'into', members_json: '[3,4]', cohesion: 0.7 },
      ],
    });
    const store = new DuckDBStore(backend);
    await initWith(store);

    await expect(store.applyMerge('from', 'into')).resolves.toBeUndefined();

    const insert = backend.execCalls.find(
      (sql) => sql.startsWith('INSERT OR REPLACE') && sql.includes(`'into'`),
    );
    expect(insert).toContain(`'[3,4,1,2]'`);
    expect(
      backend.execCalls.some((sql) => sql.startsWith(`DELETE FROM`) && sql.includes(`'from'`)),
    ).toBe(true);
  });

  it('applyMerge with non-existent source — no-op', async () => {
    const backend = createMockBackend({
      rows: [{ cluster_id: 'into', members_json: '[3,4]', cohesion: 0.7 }],
    });
    const store = new DuckDBStore(backend);
    await initWith(store);

    await store.applyMerge('nonexistent', 'into');

    expect(backend.execCalls.some((sql) => sql.startsWith('INSERT OR REPLACE'))).toBe(false);
    expect(await store.getEntity('into')).not.toBeNull();
  });

  it('applySplit with ready=false — falls back to memory store', async () => {
    const store = new DuckDBStore(createMockBackend());

    await store.upsertEntity({ clusterId: 'split-me', memberIds: [1, 2, 3, 4], cohesion: 0.9 });

    await store.applySplit('split-me', [
      ['1', '2'],
      ['3', '4'],
    ]);

    expect(await store.getEntity('split-me')).toBeNull();
    const split1 = await store.getEntity('split-me_split_0');
    expect(split1).not.toBeNull();
    expect(split1!.memberIds).toEqual([1, 2]);
    const split2 = await store.getEntity('split-me_split_1');
    expect(split2).not.toBeNull();
    expect(split2!.memberIds).toEqual([3, 4]);
  });

  it('applySplit with ready=true — deletes the source and writes each group', async () => {
    const backend = createMockBackend({
      rows: [{ cluster_id: 'split-me', members_json: '[1,2,3,4]', cohesion: 0.9 }],
    });
    const store = new DuckDBStore(backend);
    await initWith(store);

    await expect(
      store.applySplit('split-me', [
        ['1', '2'],
        ['3', '4'],
      ]),
    ).resolves.toBeUndefined();

    const inserts = backend.execCalls.filter((sql) => sql.startsWith('INSERT OR REPLACE'));
    expect(inserts).toHaveLength(2);
    expect(inserts[0]).toContain(`'split-me_split_0'`);
    expect(inserts[1]).toContain(`'split-me_split_1'`);
  });
});

describe('DuckDBStore — getEntity', () => {
  it('with ready=false — uses fallback', async () => {
    const store = new DuckDBStore(createMockBackend());

    await store.upsertEntity({ clusterId: 'fb-get', memberIds: [99], cohesion: 0.3 });

    const entity = await store.getEntity('fb-get');
    expect(entity).not.toBeNull();
    expect(entity!.clusterId).toBe('fb-get');
  });

  it('returns null for a missing entity (ready=true)', async () => {
    const store = new DuckDBStore(createMockBackend({ rows: [] }));
    await initWith(store);

    const result = await store.getEntity('nonexistent');
    expect(result).toBeNull();
  });
});

describe('DuckDBStore — write failure', () => {
  it('a failed write leaves the store unchanged and does not throw', async () => {
    const backend = createMockBackend({ runError: new Error('write failed') });
    const store = new DuckDBStore(backend);
    await initWith(store);

    await expect(
      store.upsertEntity({ clusterId: 'lost', memberIds: [1], cohesion: 0.5 }),
    ).resolves.toBeUndefined();
    expect(await store.getEntity('lost')).toBeNull();
  });
});

describe('DuckDBStore — close', () => {
  it('closes the backend it was given', async () => {
    let closed = false;
    const backend = createMockBackend();
    const store = new DuckDBStore({
      ...backend,
      async close(): Promise<void> {
        closed = true;
      },
    });

    await expect(store.close()).resolves.toBeUndefined();
    expect(closed).toBe(true);
  });
});

describe('DuckDBStore — parameter inlining', () => {
  it('inlines numbers, quotes strings, maps nullish to NULL and leaves gaps alone', () => {
    const store = new DuckDBStore(createMockBackend());
    const interpolate = (
      store as unknown as { interpolate(sql: string, params: readonly unknown[]): string }
    ).interpolate.bind(store);

    // `$2` before `$1` proves the replacement is positional, not sequential;
    // `$9` has no parameter and must survive for the engine to reject.
    expect(interpolate('SELECT $2, $1, $9', ["O'Brien", 42])).toBe(`SELECT 42, 'O''Brien', $9`);
    expect(interpolate('SELECT $1, $2', [null, undefined])).toBe('SELECT NULL, NULL');
  });
});
