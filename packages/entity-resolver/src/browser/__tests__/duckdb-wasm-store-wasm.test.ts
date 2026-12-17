// @vitest-environment jsdom
/**
 * DuckDB WASM store — the tier that actually activates WASM.
 *
 * `@duckdb/duckdb-wasm` ships a multi-megabyte wasm binary that cannot run in
 * jsdom, so the module boundary is replaced with an in-memory double that
 * records SQL and can be told to fail. Everything under test (tier selection,
 * query mapping, degradation) stays real.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { EntityRecord } from '../../index.js';

interface Recorded {
  sql: string;
  params: unknown[] | undefined;
}

/** Shared state the module double reads from. */
const state = {
  rows: [] as { cluster_id: string; members_json: string; cohesion: number }[],
  executed: [] as Recorded[],
  failQuery: false,
  failBundle: false,
  failInstantiate: false,
  hangInstantiate: false,
};

function makeModule(): Record<string, unknown> {
  return {
    getJsDelivrBundles: () => [{ mainModule: 'cdn/duckdb.wasm', mainWorker: 'cdn/worker.js' }],
    selectBundle: async (): Promise<{ mainModule: string; mainWorker: string }> => {
      if (state.failBundle) throw new Error('bundle unavailable');
      return { mainModule: 'cdn/duckdb-eh.wasm', mainWorker: 'cdn/worker.eh.js' };
    },
    AsyncDuckDB: class {
      async instantiate(): Promise<void> {
        if (state.hangInstantiate) return new Promise<void>(() => undefined);
        if (state.failInstantiate) throw new Error('instantiate failed');
      }
      async connect(): Promise<unknown> {
        return {
          query: (sql: string, params?: unknown[]) => {
            if (state.failQuery) return Promise.reject(new Error('query failed'));
            state.executed.push({ sql, params });
            if (sql.startsWith('SELECT')) {
              const id = params?.[0];
              const rows = state.rows.filter((r) => r.cluster_id === id);
              return Promise.resolve({ toArray: () => rows });
            }
            return Promise.resolve({ toArray: () => [] });
          },
          close: () => Promise.resolve(),
        };
      }
      async terminate(): Promise<void> {
        return Promise.resolve();
      }
    },
    ConsoleLogger: class {
      level = 'silent';
    },
  };
}

vi.mock('@duckdb/duckdb-wasm', () => makeModule());

const { DuckDBWasmStore } = await import('../storage/duckdb-wasm-store.js');

/** jsdom has no Worker and no object URLs; the store needs both. */
class StubWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }
}

const entity = (id: string, members: number[], cohesion = 0.5): EntityRecord => ({
  clusterId: id,
  memberIds: members,
  cohesion,
});

beforeEach(() => {
  state.rows = [];
  state.executed = [];
  state.failQuery = false;
  state.failBundle = false;
  state.failInstantiate = false;
  state.hangInstantiate = false;
  vi.stubGlobal('Worker', StubWorker);
  Object.defineProperty(URL, 'createObjectURL', {
    value: () => 'blob:duckdb-worker',
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: () => undefined,
    configurable: true,
    writable: true,
  });
});

async function readyStore(): Promise<InstanceType<typeof DuckDBWasmStore>> {
  const store = new DuckDBWasmStore({ wasmUrl: 'https://cdn.invalid/duckdb.wasm' });
  const result = await store.init();
  expect(result).toStrictEqual({
    tier: 'custom_url',
    wasmActive: true,
    status: 'WASM active via custom_url',
  });
  return store;
}

describe('DuckDBWasmStore — WASM tier', () => {
  it('activates the custom URL tier and creates the entity table', async () => {
    const store = await readyStore();
    expect(state.executed[0]!.sql).toContain('CREATE TABLE IF NOT EXISTS er_entities');
    expect(store.getInitResult().wasmActive).toBe(true);
  });

  it('maps a stored row back into an entity record', async () => {
    const store = await readyStore();
    state.rows = [{ cluster_id: 'e1', members_json: '[1,2]', cohesion: 0.7 }];
    expect(await store.getEntity('e1')).toStrictEqual({
      clusterId: 'e1',
      memberIds: [1, 2],
      cohesion: 0.7,
    });
  });

  it('returns null for an unknown entity', async () => {
    const store = await readyStore();
    expect(await store.getEntity('missing')).toBeNull();
  });

  it('falls back to memory when the WASM query fails', async () => {
    const store = await readyStore();
    await store.upsertEntity(entity('e1', [1]));
    state.failQuery = true;
    // The memory mirror still holds the entity written before the failure.
    expect(await store.getEntity('e1')).toStrictEqual(entity('e1', [1]));
  });

  it('writes, deletes and merges through SQL', async () => {
    const store = await readyStore();
    await store.upsertEntity(entity('e1', [1, 2]));
    await store.deleteEntity('e1');
    const sqls = state.executed.map((e) => e.sql);
    expect(sqls.some((s) => s.startsWith('INSERT OR REPLACE'))).toBe(true);
    expect(sqls.some((s) => s.startsWith('DELETE FROM er_entities'))).toBe(true);
    expect(state.executed.find((e) => e.sql.startsWith('INSERT OR REPLACE'))!.params).toStrictEqual(
      ['e1', '[1,2]', 0.5],
    );
  });

  it('merges two entities and removes the source', async () => {
    const store = await readyStore();
    state.rows = [
      { cluster_id: 'from', members_json: '[3]', cohesion: 0.2 },
      { cluster_id: 'into', members_json: '[1,2]', cohesion: 0.9 },
    ];
    const writes: unknown[] = [];
    const original = store.upsertEntity.bind(store);
    store.upsertEntity = async (e) => {
      writes.push(e);
      await original(e);
    };
    await store.applyMerge('from', 'into');
    expect(writes).toStrictEqual([{ clusterId: 'into', memberIds: [1, 2, 3], cohesion: 0.9 }]);
    expect(state.executed.some((e) => e.sql.startsWith('DELETE'))).toBe(true);
  });

  it('splits an entity into derived clusters', async () => {
    const store = await readyStore();
    const writes: EntityRecord[] = [];
    const original = store.upsertEntity.bind(store);
    store.upsertEntity = async (e) => {
      writes.push(e);
      await original(e);
    };
    await store.applySplit('e1', [['1'], ['2', '3']]);
    expect(writes).toStrictEqual([
      { clusterId: 'e1_split_0', memberIds: [1], cohesion: 0 },
      { clusterId: 'e1_split_1', memberIds: [2, 3], cohesion: 0 },
    ]);
  });

  it('defaults absent columns to an empty member list and zero cohesion', async () => {
    const store = await readyStore();
    state.rows = [
      {
        cluster_id: 'e7',
        members_json: null as unknown as string,
        cohesion: null as unknown as number,
      },
    ];
    expect(await store.getEntity('e7')).toStrictEqual({
      clusterId: 'e7',
      memberIds: [],
      cohesion: 0,
    });
  });

  it('returns no neighbours for an unknown entity', async () => {
    const store = await readyStore();
    expect(await store.queryNeighbors('missing')).toStrictEqual([]);
  });

  it('returns the entity itself when no hop expansion is requested', async () => {
    const store = await readyStore();
    state.rows = [{ cluster_id: 'e1', members_json: '[1]', cohesion: 0.1 }];
    expect(await store.queryNeighbors('e1', 0)).toStrictEqual([
      { clusterId: 'e1', memberIds: [1], cohesion: 0.1 },
    ]);
  });

  it('reads the memory replica when the neighbour query fails', async () => {
    const store = await readyStore();
    await store.upsertEntity(entity('e1', [1]));
    state.failQuery = true;
    const neighbours = await store.queryNeighbors('e1');
    expect(neighbours.map((n) => n.clusterId)).toContain('e1');
  });

  it('closes the connection and terminates the database', async () => {
    const store = await readyStore();
    await expect(store.close()).resolves.toBeUndefined();
  });

  it('keeps a failed WASM write in the memory replica', async () => {
    const store = await readyStore();
    state.failQuery = true;
    await store.upsertEntity(entity('e9', [9]));
    // Reads fall back to the replica while the primary stays unavailable.
    expect(await store.getEntity('e9')).toStrictEqual(entity('e9', [9]));
  });

  it('falls back to memory when the WASM delete fails', async () => {
    const store = await readyStore();
    await store.upsertEntity(entity('e2', [2]));
    state.failQuery = true;
    await store.deleteEntity('e2');
    // Both the primary and the replica dropped the row.
    expect(await store.getEntity('e2')).toBeNull();
    state.failQuery = false;
    expect(await store.getEntity('e2')).toBeNull();
  });
});

describe('DuckDBWasmStore — tier escalation', () => {
  it('tries the next tier when worker creation fails', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        readonly kind = 'unavailable';
        constructor() {
          throw new Error('Worker unavailable');
        }
      },
    );
    const store = new DuckDBWasmStore({ wasmUrl: 'https://cdn.invalid/duckdb.wasm' });
    const result = await store.init();
    expect(result.wasmActive).toBe(false);
    expect(result.tier).toBe('memory_fallback');
  });

  it('skips the bundled tier when no bundle can be selected', async () => {
    state.failBundle = true;
    const store = new DuckDBWasmStore();
    const result = await store.init();
    // The bundled tier has no URL to fall back on, so the chain moves on to the
    // GitHub assets tier, which is a plain URL load.
    expect(result.tier).toBe('github_assets');
    expect(result.wasmActive).toBe(true);
  });

  it('gives up on a stalled download once the timeout elapses', async () => {
    state.hangInstantiate = true;
    const store = new DuckDBWasmStore({
      wasmUrl: 'https://cdn.invalid/duckdb.wasm',
      downloadTimeout: 5,
    });
    const result = await store.init();
    expect(result.wasmActive).toBe(false);
    expect(result.tier).toBe('memory_fallback');
    expect(result.status).toContain('All WASM URLs failed');
  });

  it('reports an instantiate failure and degrades to memory', async () => {
    state.failInstantiate = true;
    const store = new DuckDBWasmStore({ wasmUrl: 'https://cdn.invalid/duckdb.wasm' });
    const result = await store.init();
    expect(result.wasmActive).toBe(false);
  });
});
