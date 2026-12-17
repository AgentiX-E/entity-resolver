/**
 * Persistence-layer resolution — provider injection, environment defaults and
 * honest degradation metadata. No module mocks: custom providers are real
 * in-test implementations and PostgreSQL is probed on a closed local port.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createNodeStorageRegistry, resolveStorage } from '../../storage-resolver.js';
import { ConfigurationError, MemoryEntityStore } from '@agentix-e/entity-resolver-core';
import type {
  ICloseableStore,
  IEntityStore,
  IStorageProvider,
  StorageRegistry,
} from '@agentix-e/entity-resolver-core';

class DegradedMemoryStore extends MemoryEntityStore implements IEntityStore {
  readonly degraded = true;
}

const closables: ICloseableStore[] = [];

afterEach(async () => {
  for (const store of closables.splice(0)) await store.close();
});

describe('resolveStorage — environment default', () => {
  it('selects the embedded DuckDB engine in Node when no backend is named', async () => {
    const resolved = await resolveStorage();
    if ('close' in resolved.store) closables.push(resolved.store as unknown as ICloseableStore);

    expect(resolved.backend).toBe('duckdb');
    expect(resolved.degraded).toBe(false);
    // Default DuckDB path is :memory:, so the engine is present but not durable.
    expect(resolved.persistent).toBe(false);
  }, 15000);

  it('reports a file-backed DuckDB store as persistent', async () => {
    const path = `/tmp/er-storage-${String(process.pid)}-${String(Date.now())}.duckdb`;
    const resolved = await resolveStorage({ duckdbPath: path });
    closables.push(resolved.store as unknown as ICloseableStore);

    expect(resolved.backend).toBe('duckdb');
    expect(resolved.degraded).toBe(false);
    expect(resolved.persistent).toBe(true);
  }, 15000);

  it('honours an explicit auto request', async () => {
    const resolved = await resolveStorage({ backend: 'auto' });
    closables.push(resolved.store as unknown as ICloseableStore);
    expect(resolved.backend).toBe('duckdb');
  }, 15000);
});

describe('resolveStorage — degradation metadata', () => {
  it('marks an unusable DuckDB path as degraded and non-persistent', async () => {
    const resolved = await resolveStorage({
      backend: 'duckdb',
      duckdbPath: '/nonexistent-directory/edb/er.duckdb',
    });
    closables.push(resolved.store as unknown as ICloseableStore);

    expect(resolved.backend).toBe('duckdb');
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  }, 15000);

  it('marks a memory fallback after an unreachable PostgreSQL as degraded', async () => {
    const resolved = await resolveStorage({
      backend: 'postgres',
      pgConfig: { host: '127.0.0.1', port: 1, database: 'er', user: 'u', password: 'p' },
    });

    expect(resolved.backend).toBe('memory');
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  }, 15000);

  it('throws instead of degrading when fallbackToMemory is false', async () => {
    await expect(
      resolveStorage({
        backend: 'postgres',
        pgConfig: { host: '127.0.0.1', port: 1, database: 'er', user: 'u', password: 'p' },
        fallbackToMemory: false,
      }),
    ).rejects.toThrow();
  }, 15000);
});

describe('resolveStorage — host provider injection', () => {
  it('uses a singular provider when no backend is named', async () => {
    const seen: unknown[] = [];
    const provider: IStorageProvider<{ url: string }> = {
      name: 'host-ledger',
      persistent: true,
      create: (config) => {
        seen.push(config);
        return Promise.resolve(new MemoryEntityStore());
      },
    };

    const resolved = await resolveStorage({ provider, config: { url: 'ledger://primary' } });

    expect(resolved.backend).toBe('host-ledger');
    expect(resolved.persistent).toBe(true);
    expect(resolved.degraded).toBe(false);
    expect(seen).toStrictEqual([{ url: 'ledger://primary' }]);
  });

  it('selects an injected provider by name from the providers list', async () => {
    const provider: IStorageProvider = {
      name: 'host-kv',
      persistent: true,
      create: () => Promise.resolve(new MemoryEntityStore()),
    };

    const resolved = await resolveStorage({ backend: 'host-kv', providers: [provider] });
    expect(resolved.backend).toBe('host-kv');
    expect(resolved.persistent).toBe(true);
  });

  it('resolves a provider from a host-supplied registry', async () => {
    const provider: IStorageProvider = {
      name: 'host-registry-store',
      persistent: true,
      create: () => Promise.resolve(new MemoryEntityStore()),
    };
    const registry = createNodeStorageRegistry().extend([provider]);

    const resolved = await resolveStorage({ backend: 'host-registry-store', registry });
    expect(resolved.backend).toBe('host-registry-store');
  });

  it('rejects a provider whose name collides with a built-in engine', async () => {
    await expect(
      resolveStorage({
        backend: 'duckdb',
        providers: [
          {
            name: 'duckdb',
            persistent: false,
            create: () => Promise.resolve(new MemoryEntityStore()),
          },
        ],
      }),
    ).rejects.toThrow(ConfigurationError);
  });

  it('fails fast on an unknown backend name', async () => {
    await expect(resolveStorage({ backend: 'typo-engine' })).rejects.toThrow(ConfigurationError);
    await expect(resolveStorage({ backend: 'typo-engine' })).rejects.toThrow(
      'Unknown storage backend "typo-engine"',
    );
  });

  it('propagates a degraded flag from a host provider store', async () => {
    const provider: IStorageProvider = {
      name: 'degraded-host-store',
      persistent: true,
      create: () => Promise.resolve(new DegradedMemoryStore()),
    };

    const resolved = await resolveStorage({ provider });
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  });
});

describe('resolveStorage — direct store injection', () => {
  it('returns an injected store without initializing any engine', async () => {
    const store = new MemoryEntityStore();
    const resolved = await resolveStorage({ store });

    expect(resolved.backend).toBe('custom');
    expect(resolved.store).toBe(store);
    expect(resolved.persistent).toBe(false);
    expect(resolved.degraded).toBe(false);
  });

  it('accepts a label and durability hint for the injected store', async () => {
    const store = new MemoryEntityStore();
    const resolved = await resolveStorage({
      store,
      backend: 'host-store',
      persistent: true,
    });

    expect(resolved.backend).toBe('host-store');
    expect(resolved.persistent).toBe(true);
  });

  it('reports an injected degraded store honestly', async () => {
    const resolved = await resolveStorage({
      store: new DegradedMemoryStore(),
      persistent: true,
    });
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
  });
});

describe('createNodeStorageRegistry', () => {
  it('registers the built-in node engines in order', () => {
    const registry = createNodeStorageRegistry();
    expect(registry.list()).toStrictEqual(['memory', 'duckdb', 'postgres']);
  });

  it('returns an independent registry on each call', () => {
    const first = createNodeStorageRegistry();
    const second = createNodeStorageRegistry();
    first.register({
      name: 'only-first',
      persistent: false,
      create: () => Promise.resolve(new MemoryEntityStore()),
    });
    expect(second.has('only-first')).toBe(false);
  });

  it('can be extended into a StorageRegistry for a host resolver', () => {
    const registry: StorageRegistry = createNodeStorageRegistry().extend([
      {
        name: 'host',
        persistent: true,
        create: () => Promise.resolve(new MemoryEntityStore()),
      },
    ]);
    expect(registry.has('host')).toBe(true);
  });
});
