// @vitest-environment jsdom
/**
 * DuckDB WASM OPFS persistence — the durable mode of the browser WASM store.
 *
 * The wasm binary cannot run in jsdom, so the module boundary is represented
 * by an in-memory double that records the exact open/connect/query order. The
 * store's tier selection, OPFS path validation, persistence metadata, and
 * degradation behavior are all real code under test.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigurationError } from '../../../index.js';

interface OpenCall {
  path?: string;
  accessMode?: number;
}

const state = {
  events: [] as string[],
  openCalls: [] as OpenCall[],
  terminateCalls: 0,
  failOpenRemaining: 0,
};

function makeModule(): Record<string, unknown> {
  return {
    getJsDelivrBundles: () => [{ mainModule: 'cdn/duckdb.wasm', mainWorker: 'cdn/worker.js' }],
    selectBundle: async () => ({
      mainModule: 'cdn/duckdb-eh.wasm',
      mainWorker: 'cdn/worker.eh.js',
    }),
    AsyncDuckDB: class {
      async instantiate(): Promise<void> {
        state.events.push('instantiate');
      }
      async open(config: OpenCall): Promise<void> {
        state.openCalls.push(config);
        state.events.push(`open:${config.path ?? 'memory'}`);
        if (state.failOpenRemaining > 0) {
          state.failOpenRemaining -= 1;
          throw new Error('opfs unavailable');
        }
      }
      async connect(): Promise<unknown> {
        state.events.push('connect');
        return {
          query: (sql: string) => {
            state.events.push(`query:${sql.slice(0, 20)}`);
            return Promise.resolve({ toArray: () => [] });
          },
          close: () => Promise.resolve(),
        };
      }
      async terminate(): Promise<void> {
        state.terminateCalls += 1;
      }
    },
    ConsoleLogger: class {
      level = 'silent';
    },
  };
}

vi.mock('@duckdb/duckdb-wasm', () => makeModule());

const { DuckDBWasmStore } = await import('../../storage/duckdb-wasm-store.js');
const { DEFAULT_OPFS_DATABASE, resolveBrowserStorage } = await import('../../storage-resolver.js');

class StubWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  constructor(readonly url: string) {}
}

beforeEach(() => {
  state.events = [];
  state.openCalls = [];
  state.terminateCalls = 0;
  state.failOpenRemaining = 0;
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

describe('DuckDBWasmStore — OPFS persistence option', () => {
  it('keeps the default mode non-persistent and never opens an OPFS database', async () => {
    const store = new DuckDBWasmStore({ wasmUrl: 'https://cdn.invalid/duckdb.wasm' });
    await store.init();
    expect(store.persistent).toBe(false);
    expect(store.degraded).toBe(false);
    expect(state.openCalls).toStrictEqual([]);
  });

  it('opens the default OPFS database before connecting when persistence is opfs', async () => {
    const store = new DuckDBWasmStore({
      wasmUrl: 'https://cdn.invalid/duckdb.wasm',
      persistence: 'opfs',
    });
    const result = await store.init();
    expect(result.wasmActive).toBe(true);
    expect(store.persistent).toBe(true);
    expect(store.degraded).toBe(false);
    expect(state.openCalls).toStrictEqual([
      { path: `opfs://${DEFAULT_OPFS_DATABASE}`, accessMode: 1 },
    ]);
    expect(DEFAULT_OPFS_DATABASE).toBe('entity-resolver.duckdb');
    const openIndex = state.events.indexOf(`open:opfs://${DEFAULT_OPFS_DATABASE}`);
    const connectIndex = state.events.indexOf('connect');
    expect(openIndex).toBeGreaterThanOrEqual(0);
    expect(connectIndex).toBeGreaterThan(openIndex);
  });

  it('accepts a custom OPFS path', async () => {
    const store = new DuckDBWasmStore({
      wasmUrl: 'https://cdn.invalid/duckdb.wasm',
      persistence: 'opfs',
      opfsPath: 'tenant-a.duckdb',
    });
    await store.init();
    expect(state.openCalls[0]).toStrictEqual({ path: 'opfs://tenant-a.duckdb', accessMode: 1 });
    expect(store.persistent).toBe(true);
  });

  it('rejects OPFS paths that escape the origin-private filesystem', () => {
    for (const bad of ['', '../escape.duckdb', 'sub/dir.duckdb', 'a\\b.duckdb', 'opfs://x', '..']) {
      expect(
        () =>
          new DuckDBWasmStore({
            wasmUrl: 'https://cdn.invalid/duckdb.wasm',
            persistence: 'opfs',
            opfsPath: bad,
          }),
      ).toThrow(ConfigurationError);
    }
  });

  it('rejects an unknown persistence mode at construction', () => {
    expect(
      () =>
        new DuckDBWasmStore({
          wasmUrl: 'https://cdn.invalid/duckdb.wasm',
          persistence: 'indexeddb' as 'memory',
        }),
    ).toThrow(ConfigurationError);
  });

  it('accepts an explicit memory persistence mode', async () => {
    const store = new DuckDBWasmStore({
      wasmUrl: 'https://cdn.invalid/duckdb.wasm',
      persistence: 'memory',
    });
    await store.init();
    expect(store.persistent).toBe(false);
    expect(store.degraded).toBe(false);
    expect(state.openCalls).toStrictEqual([]);
  });

  it('falls back to memory with degraded metadata when OPFS is unavailable', async () => {
    state.failOpenRemaining = Number.MAX_SAFE_INTEGER;
    const store = new DuckDBWasmStore({
      wasmUrl: 'https://cdn.invalid/duckdb.wasm',
      persistence: 'opfs',
      downloadTimeout: 500,
    });
    const result = await store.init();
    expect(result.wasmActive).toBe(false);
    expect(result.tier).toBe('memory_fallback');
    expect(store.persistent).toBe(false);
    expect(store.degraded).toBe(true);
    // Every failed engine attempt must release its database handle.
    expect(state.terminateCalls).toBeGreaterThan(0);
  });

  it('escalates to the next URL tier when the first OPFS open fails', async () => {
    state.failOpenRemaining = 1;
    const store = new DuckDBWasmStore({
      wasmUrl: 'https://cdn.invalid/duckdb.wasm',
      persistence: 'opfs',
    });
    const result = await store.init();
    expect(result.wasmActive).toBe(true);
    expect(result.tier).toBe('bundled');
    expect(store.persistent).toBe(true);
    expect(state.openCalls.length).toBeGreaterThanOrEqual(2);
  });

  it('offline mode always degrades to memory even when opfs is requested', async () => {
    const store = new DuckDBWasmStore({ offline: true, persistence: 'opfs' });
    await store.init();
    expect(store.persistent).toBe(false);
    expect(store.degraded).toBe(true);
    expect(state.openCalls).toStrictEqual([]);
  });

  it('resolves persistent metadata through resolveBrowserStorage for opfs', async () => {
    const resolved = await resolveBrowserStorage({
      backend: 'duckdb-wasm',
      duckdbWasm: { wasmUrl: 'https://cdn.invalid/duckdb.wasm', persistence: 'opfs' },
    });
    expect(resolved.backend).toBe('duckdb-wasm');
    expect(resolved.persistent).toBe(true);
    expect(resolved.degraded).toBe(false);
  });

  it('reports duckdb-wasm as non-persistent without opfs', async () => {
    const resolved = await resolveBrowserStorage({
      backend: 'duckdb-wasm',
      duckdbWasm: { wasmUrl: 'https://cdn.invalid/duckdb.wasm' },
    });
    expect(resolved.backend).toBe('duckdb-wasm');
    expect(resolved.persistent).toBe(false);
    expect(resolved.degraded).toBe(false);
  });
});
