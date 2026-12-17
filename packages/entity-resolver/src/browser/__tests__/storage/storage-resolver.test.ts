// @vitest-environment jsdom
/**
 * Browser persistence-layer resolution — the same provider-injection and
 * binding contract as Node, with DuckDB WASM as the environment default.
 * Custom providers are real in-test implementations; no module mocks.
 */
import { describe, it, expect } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { createBrowserStorageRegistry, resolveBrowserStorage } from '../../storage-resolver.js';
import { IndexedDbEntityStore } from '../../storage/indexeddb-store.js';
import { ConfigurationError, MemoryEntityStore } from '../../../index.js';
import type {
  ICloseableStore,
  IEntityStore,
  IStorageProvider,
  StorageRegistry,
} from '../../../index.js';

class DegradedMemoryStore extends MemoryEntityStore implements IEntityStore {
  readonly degraded = true;
}

async function closeStore(store: IEntityStore): Promise<void> {
  await (store as unknown as ICloseableStore).close();
}

describe('resolveBrowserStorage — environment default', () => {
  it('selects durable IndexedDB when no backend is named', async () => {
    const resolved = await resolveBrowserStorage({
      indexedDb: { factory: new IDBFactory(), databaseName: 'default-indexeddb' },
    });
    expect(resolved.backend).toBe('indexeddb');
    expect(resolved.store).toBeInstanceOf(IndexedDbEntityStore);
    expect(resolved.degraded).toBe(false);
    expect(resolved.persistent).toBe(true);
    await closeStore(resolved.store);
  });

  it('honours an explicit auto request', async () => {
    const resolved = await resolveBrowserStorage({
      backend: 'auto',
      indexedDb: { factory: new IDBFactory(), databaseName: 'auto-indexeddb' },
    });
    expect(resolved.backend).toBe('indexeddb');
    expect(resolved.persistent).toBe(true);
    await closeStore(resolved.store);
  });

  it('degrades honestly to memory when IndexedDB is unavailable', async () => {
    const resolved = await resolveBrowserStorage();
    expect(resolved.backend).toBe('memory');
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  });

  it('keeps DuckDB WASM selectable explicitly', async () => {
    const resolved = await resolveBrowserStorage({
      backend: 'duckdb-wasm',
      duckdbWasm: { offline: true },
    });
    expect(resolved.backend).toBe('duckdb-wasm');
    // Offline WASM mode serves from the internal memory fallback.
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  });

  it('persists through the resolver across independent resolutions', async () => {
    const factory = new IDBFactory();
    const first = await resolveBrowserStorage({
      indexedDb: { factory, databaseName: 'resolver-durable' },
    });
    await first.store.upsertEntity({ clusterId: 'r1', memberIds: [4, 5], cohesion: 0.6 });
    await closeStore(first.store);

    const second = await resolveBrowserStorage({
      indexedDb: { factory, databaseName: 'resolver-durable' },
    });
    expect(await second.store.getEntity('r1')).toStrictEqual({
      clusterId: 'r1',
      memberIds: [4, 5],
      cohesion: 0.6,
    });
    await closeStore(second.store);
  });

  it('selects memory when requested explicitly', async () => {
    const resolved = await resolveBrowserStorage({ backend: 'memory' });
    expect(resolved.backend).toBe('memory');
    expect(resolved.store).toBeInstanceOf(MemoryEntityStore);
    expect(resolved.degraded).toBe(false);
    expect(resolved.persistent).toBe(false);
  });
});

describe('resolveBrowserStorage — host provider injection', () => {
  it('uses a singular provider when no backend is named', async () => {
    const seen: unknown[] = [];
    const provider: IStorageProvider<{ namespace: string }> = {
      name: 'idb-ledger',
      persistent: true,
      create: (config) => {
        seen.push(config);
        return Promise.resolve(new MemoryEntityStore());
      },
    };

    const resolved = await resolveBrowserStorage({
      provider,
      config: { namespace: 'entities' },
    });

    expect(resolved.backend).toBe('idb-ledger');
    expect(resolved.persistent).toBe(true);
    expect(resolved.degraded).toBe(false);
    expect(seen).toStrictEqual([{ namespace: 'entities' }]);
  });

  it('selects the built-in indexeddb provider with provider-specific config', async () => {
    const resolved = await resolveBrowserStorage({
      backend: 'indexeddb',
      config: { indexedDb: { factory: new IDBFactory(), databaseName: 'explicit-idb' } },
    });
    expect(resolved.backend).toBe('indexeddb');
    expect(resolved.persistent).toBe(true);
    await closeStore(resolved.store);
  });

  it('selects an injected provider by name from the providers list', async () => {
    const provider: IStorageProvider = {
      name: 'idb',
      persistent: true,
      create: () => Promise.resolve(new MemoryEntityStore()),
    };
    const resolved = await resolveBrowserStorage({ backend: 'idb', providers: [provider] });
    expect(resolved.backend).toBe('idb');
    expect(resolved.persistent).toBe(true);
  });

  it('resolves a provider from a host-supplied registry', async () => {
    const provider: IStorageProvider = {
      name: 'host-cache',
      persistent: true,
      create: () => Promise.resolve(new MemoryEntityStore()),
    };
    const registry = createBrowserStorageRegistry().extend([provider]);
    const resolved = await resolveBrowserStorage({ backend: 'host-cache', registry });
    expect(resolved.backend).toBe('host-cache');
  });

  it('falls back to memory when a provider rejects', async () => {
    const provider: IStorageProvider = {
      name: 'broken',
      persistent: true,
      create: () => Promise.reject(new Error('no quota')),
    };
    const resolved = await resolveBrowserStorage({ provider });
    expect(resolved.backend).toBe('memory');
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  });

  it('fails closed when fallbackToMemory is false', async () => {
    const provider: IStorageProvider = {
      name: 'broken',
      persistent: true,
      create: () => Promise.reject(new Error('no quota')),
    };
    await expect(resolveBrowserStorage({ provider, fallbackToMemory: false })).rejects.toThrow(
      'no quota',
    );
  });

  it('fails fast on an unknown backend name', async () => {
    await expect(resolveBrowserStorage({ backend: 'typo' })).rejects.toThrow(ConfigurationError);
  });

  it('rejects a provider colliding with a built-in name', async () => {
    await expect(
      resolveBrowserStorage({
        backend: 'memory',
        providers: [
          {
            name: 'memory',
            persistent: true,
            create: () => Promise.resolve(new MemoryEntityStore()),
          },
        ],
      }),
    ).rejects.toThrow(ConfigurationError);
  });

  it('propagates a degraded store flag from a host provider', async () => {
    const provider: IStorageProvider = {
      name: 'degraded',
      persistent: true,
      create: () => Promise.resolve(new DegradedMemoryStore()),
    };
    const resolved = await resolveBrowserStorage({ provider });
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  });
});

describe('resolveBrowserStorage — direct store injection', () => {
  it('returns an injected store with default metadata', async () => {
    const store = new MemoryEntityStore();
    const resolved = await resolveBrowserStorage({ store });
    expect(resolved.backend).toBe('custom');
    expect(resolved.store).toBe(store);
    expect(resolved.persistent).toBe(false);
    expect(resolved.degraded).toBe(false);
  });

  it('accepts a label and durability hint', async () => {
    const resolved = await resolveBrowserStorage({
      store: new MemoryEntityStore(),
      backend: 'opfs-ledger',
      persistent: true,
    });
    expect(resolved.backend).toBe('opfs-ledger');
    expect(resolved.persistent).toBe(true);
  });

  it('reports an injected degraded store honestly', async () => {
    const resolved = await resolveBrowserStorage({
      store: new DegradedMemoryStore(),
      persistent: true,
    });
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  });
});

describe('createBrowserStorageRegistry', () => {
  it('registers the built-in browser engines in order', () => {
    const registry = createBrowserStorageRegistry();
    expect(registry.list()).toStrictEqual(['memory', 'indexeddb', 'duckdb-wasm']);
  });

  it('returns independent registries', () => {
    const first = createBrowserStorageRegistry();
    const second = createBrowserStorageRegistry();
    first.register({
      name: 'only-first',
      persistent: false,
      create: () => Promise.resolve(new MemoryEntityStore()),
    });
    expect(second.has('only-first')).toBe(false);
  });

  it('can be extended into a StorageRegistry for a host resolver', () => {
    const registry: StorageRegistry = createBrowserStorageRegistry().extend([
      {
        name: 'host',
        persistent: true,
        create: () => Promise.resolve(new MemoryEntityStore()),
      },
    ]);
    expect(registry.has('host')).toBe(true);
  });
});

describe('DuckDBWasmStore degraded flag', () => {
  it('reports degraded before initialization', async () => {
    const { DuckDBWasmStore } = await import('../../storage/duckdb-wasm-store.js');
    const store = new DuckDBWasmStore({ offline: true });
    expect(store.degraded).toBe(true);
    await store.init();
    expect(store.degraded).toBe(true);
  });

  it('reports not-degraded when the WASM engine initialized', async () => {
    const { DuckDBWasmStore } = await import('../../storage/duckdb-wasm-store.js');
    const store = new DuckDBWasmStore({ offline: true });
    // Simulate an initialized engine by driving the same state the init path sets.
    (
      store as unknown as { initResult: { tier: string; wasmActive: boolean; status: string } }
    ).initResult = {
      tier: 'bundled',
      wasmActive: true,
      status: 'test',
    };
    expect(store.degraded).toBe(false);
  });
});
