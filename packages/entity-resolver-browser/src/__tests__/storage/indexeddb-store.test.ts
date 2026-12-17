/**
 * IndexedDbEntityStore — durable browser persistence backed by real IndexedDB.
 *
 * The test suite uses fake-indexeddb (a full IndexedDB implementation), so the
 * store runs against the real transactional API: upgrades, key lookups,
 * read-write transactions, aborts, and cross-instance persistence.
 */
import { describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { IOError } from '@agentix-e/entity-resolver-core';
import type { ILogger } from '@agentix-e/entity-resolver-core';
import type { EntityRecord } from '@agentix-e/entity-resolver-core';
import {
  DEFAULT_INDEXEDDB_DATABASE,
  DEFAULT_INDEXEDDB_STORE,
  IndexedDbEntityStore,
} from '../../storage/indexeddb-store.js';

const entity = (id: string, members: number[], cohesion = 0.5): EntityRecord => ({
  clusterId: id,
  memberIds: members,
  cohesion,
});

function freshFactory(): IDBFactory {
  return new IDBFactory();
}

describe('IndexedDbEntityStore — CRUD', () => {
  it('returns null for a missing entity', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    expect(await store.getEntity('missing')).toBeNull();
    await store.close();
  });

  it('stores and reads an entity with all fields intact', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('c1', [10, 11, 12], 0.87));
    expect(await store.getEntity('c1')).toStrictEqual({
      clusterId: 'c1',
      memberIds: [10, 11, 12],
      cohesion: 0.87,
    });
    await store.close();
  });

  it('upsert replaces an existing record', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('c1', [1], 0.1));
    await store.upsertEntity(entity('c1', [1, 2], 0.9));
    expect(await store.getEntity('c1')).toStrictEqual({
      clusterId: 'c1',
      memberIds: [1, 2],
      cohesion: 0.9,
    });
    await store.close();
  });

  it('copies memberIds so later mutation of the caller array cannot leak into the store', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    const members = [1, 2];
    await store.upsertEntity({ clusterId: 'c1', memberIds: members, cohesion: 0.5 });
    members.push(3);
    expect((await store.getEntity('c1'))?.memberIds).toStrictEqual([1, 2]);
    await store.close();
  });

  it('delete removes an entity and is idempotent', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('c1', [1]));
    await store.deleteEntity('c1');
    expect(await store.getEntity('c1')).toBeNull();
    await expect(store.deleteEntity('c1')).resolves.toBeUndefined();
    await expect(store.deleteEntity('never-there')).resolves.toBeUndefined();
    await store.close();
  });

  it('does not report degradation while open', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    expect(store.degraded).toBe(false);
    await store.close();
  });
});

describe('IndexedDbEntityStore — queryNeighbors', () => {
  async function seeded(): Promise<IndexedDbEntityStore> {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('a', [1, 2], 0.4));
    await store.upsertEntity(entity('b', [2, 3], 0.5));
    await store.upsertEntity(entity('c', [3, 4], 0.6));
    await store.upsertEntity(entity('d', [9], 0.7));
    return store;
  }

  it('returns an empty list when the starting entity does not exist', async () => {
    const store = await seeded();
    expect(await store.queryNeighbors('missing')).toStrictEqual([]);
    await store.close();
  });

  it('returns the entity itself plus direct shared-member neighbors', async () => {
    const store = await seeded();
    const result = await store.queryNeighbors('a');
    const ids = result.map((r) => r.clusterId).sort();
    expect(ids).toStrictEqual(['a', 'b']);
    expect(result[0]?.clusterId).toBe('a');
    await store.close();
  });

  it('treats hops <= 1 as a single-hop query (including hops = 0)', async () => {
    const store = await seeded();
    const zero = await store.queryNeighbors('a', 0);
    expect(zero.map((r) => r.clusterId).sort()).toStrictEqual(['a', 'b']);
    await store.close();
  });

  it('expands multiple hops via BFS without returning the start entity', async () => {
    const store = await seeded();
    const result = await store.queryNeighbors('a', 2);
    const ids = result.map((r) => r.clusterId).sort();
    expect(ids).toStrictEqual(['b', 'c']);
    await store.close();
  });

  it('does not revisit entities in a cyclic graph', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('x', [1, 2]));
    await store.upsertEntity(entity('y', [2, 3]));
    await store.upsertEntity(entity('z', [3, 1]));
    const result = await store.queryNeighbors('x', 5);
    const ids = result.map((r) => r.clusterId).sort();
    expect(ids).toStrictEqual(['y', 'z']);
    expect(new Set(ids).size).toBe(ids.length);
    await store.close();
  });

  it('returns copies of member lists rather than internal arrays', async () => {
    const store = await seeded();
    const result = await store.queryNeighbors('a');
    (result[0]?.memberIds as number[]).push(999);
    const reread = await store.getEntity('a');
    expect(reread?.memberIds).toStrictEqual([1, 2]);
    await store.close();
  });
});

describe('IndexedDbEntityStore — applyMerge and applySplit', () => {
  it('merges members into the target and removes the source', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('from', [2, 3], 0.2));
    await store.upsertEntity(entity('into', [1, 2], 0.8));
    await store.applyMerge('from', 'into');
    expect(await store.getEntity('from')).toBeNull();
    expect(await store.getEntity('into')).toStrictEqual({
      clusterId: 'into',
      memberIds: [1, 2, 3],
      cohesion: 0.8,
    });
    await store.close();
  });

  it('does nothing when either side of the merge is missing', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('only', [1], 0.5));
    await store.applyMerge('missing', 'only');
    expect(await store.getEntity('only')).toStrictEqual({
      clusterId: 'only',
      memberIds: [1],
      cohesion: 0.5,
    });
    await store.applyMerge('only', 'missing');
    expect(await store.getEntity('only')).toStrictEqual({
      clusterId: 'only',
      memberIds: [1],
      cohesion: 0.5,
    });
    await store.close();
  });

  it('splits an entity into numbered child entities', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('p', [1, 2, 3], 0.9));
    await store.applySplit('p', [['1', '2'], ['3']]);
    expect(await store.getEntity('p')).toBeNull();
    expect(await store.getEntity('p_split_0')).toStrictEqual({
      clusterId: 'p_split_0',
      memberIds: [1, 2],
      cohesion: 0,
    });
    expect(await store.getEntity('p_split_1')).toStrictEqual({
      clusterId: 'p_split_1',
      memberIds: [3],
      cohesion: 0,
    });
    await store.close();
  });

  it('deletes the original when splitting into zero groups', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('p', [1], 0.9));
    await store.applySplit('p', []);
    expect(await store.getEntity('p')).toBeNull();
    expect(await store.getEntity('p_split_0')).toBeNull();
    await store.close();
  });
});

describe('IndexedDbEntityStore — durability and configuration', () => {
  it('persists entities across independent store instances (reload simulation)', async () => {
    const factory = freshFactory();
    const first = await IndexedDbEntityStore.create({ factory, databaseName: 'reload-test' });
    await first.upsertEntity(entity('durable', [7, 8], 0.75));
    await first.close();

    const second = await IndexedDbEntityStore.create({ factory, databaseName: 'reload-test' });
    expect(await second.getEntity('durable')).toStrictEqual({
      clusterId: 'durable',
      memberIds: [7, 8],
      cohesion: 0.75,
    });
    await second.close();
  });

  it('falls back to the documented default names', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.upsertEntity(entity('default-db', [1]));
    await store.close();

    // Reopening without explicit names hits the same database/store.
    const factory = freshFactory();
    const first = await IndexedDbEntityStore.create({ factory });
    await first.upsertEntity(entity('defaults', [2]));
    await first.close();
    const second = await IndexedDbEntityStore.create({ factory });
    expect((await second.getEntity('defaults'))?.memberIds).toStrictEqual([2]);
    expect(DEFAULT_INDEXEDDB_DATABASE).toBe('entity-resolver');
    expect(DEFAULT_INDEXEDDB_STORE).toBe('entities');
    await second.close();
  });

  it('keeps separate databases isolated', async () => {
    const factory = freshFactory();
    const a = await IndexedDbEntityStore.create({ factory, databaseName: 'db-a' });
    const b = await IndexedDbEntityStore.create({ factory, databaseName: 'db-b' });
    await a.upsertEntity(entity('only-a', [1]));
    expect(await b.getEntity('only-a')).toBeNull();
    await a.close();
    await b.close();
  });

  it('creates a missing object store when reopening an existing database with a new store name', async () => {
    const factory = freshFactory();
    const first = await IndexedDbEntityStore.create({
      factory,
      databaseName: 'shared-db',
      storeName: 'first-store',
    });
    await first.upsertEntity(entity('one', [1]));
    await first.close();

    const second = await IndexedDbEntityStore.create({
      factory,
      databaseName: 'shared-db',
      storeName: 'second-store',
    });
    await second.upsertEntity(entity('two', [2]));
    expect((await second.getEntity('two'))?.memberIds).toStrictEqual([2]);
    await second.close();

    // The first store's data survived the schema upgrade.
    const third = await IndexedDbEntityStore.create({
      factory,
      databaseName: 'shared-db',
      storeName: 'first-store',
    });
    expect((await third.getEntity('one'))?.memberIds).toStrictEqual([1]);
    await third.close();
  });

  it('rejects creation when no IndexedDB factory is available', async () => {
    const original = globalThis.indexedDB;
    // Simulate an environment without IndexedDB (SSR, older worker).
    Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true });
    try {
      await expect(IndexedDbEntityStore.create()).rejects.toThrow(IOError);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: original,
        configurable: true,
        writable: true,
      });
    }
  });

  it('rejects operations after close with IOError', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await store.close();
    await expect(store.getEntity('x')).rejects.toThrow(IOError);
    await expect(store.upsertEntity(entity('x', [1]))).rejects.toThrow(IOError);
    await expect(store.deleteEntity('x')).rejects.toThrow(IOError);
    expect(store.degraded).toBe(true);
  });

  it('closes idempotently', async () => {
    const store = await IndexedDbEntityStore.create({ factory: freshFactory() });
    await expect(store.close()).resolves.toBeUndefined();
    await expect(store.close()).resolves.toBeUndefined();
  });

  it('rejects with IOError when the factory fails to open', async () => {
    const failing = {
      open: () => {
        throw new Error('quota exceeded');
      },
    } as unknown as IDBFactory;
    await expect(IndexedDbEntityStore.create({ factory: failing })).rejects.toThrow(IOError);
  });
});

function factoryWithDatabase(db: unknown): IDBFactory {
  const request = { result: db } as unknown as {
    result: unknown;
    onsuccess?: (event: Event) => void;
    onerror?: (event: Event) => void;
    onblocked?: (event: Event) => void;
    onupgradeneeded?: (event: Event) => void;
  };
  return {
    open: () => {
      queueMicrotask(() => {
        request.onsuccess?.(new Event('success'));
      });
      return request;
    },
  } as unknown as IDBFactory;
}

function openedDatabase(transaction: unknown): unknown {
  return {
    objectStoreNames: { contains: () => true },
    close: () => undefined,
    transaction: () => transaction,
  };
}

describe('IndexedDbEntityStore — failure paths', () => {
  it('uses the global indexedDB factory when no factory option is supplied', async () => {
    const original = globalThis.indexedDB;
    Object.defineProperty(globalThis, 'indexedDB', {
      value: new IDBFactory(),
      configurable: true,
      writable: true,
    });
    try {
      const store = await IndexedDbEntityStore.create({ databaseName: 'global-factory' });
      await store.upsertEntity(entity('g1', [3]));
      expect((await store.getEntity('g1'))?.memberIds).toStrictEqual([3]);
      await store.close();
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: original,
        configurable: true,
        writable: true,
      });
    }
  });

  it('wraps an asynchronous open error as IOError', async () => {
    const request: Record<string, unknown> = { error: new Error('denied') };
    const factory = {
      open: () => {
        queueMicrotask(() => {
          (request.onerror as ((event: Event) => void) | undefined)?.(new Event('error'));
        });
        return request;
      },
    } as unknown as IDBFactory;
    await expect(IndexedDbEntityStore.create({ factory })).rejects.toThrow(IOError);
  });

  it('reports a blocked open as IOError', async () => {
    const request: Record<string, unknown> = {};
    const factory = {
      open: () => {
        queueMicrotask(() => {
          (request.onblocked as ((event: Event) => void) | undefined)?.(new Event('blocked'));
        });
        return request;
      },
    } as unknown as IDBFactory;
    await expect(IndexedDbEntityStore.create({ factory })).rejects.toThrow(IOError);
  });

  it('wraps a transaction creation failure as IOError', async () => {
    const db = {
      objectStoreNames: { contains: () => true },
      close: () => undefined,
      transaction: () => {
        throw new Error('database closed');
      },
    };
    const store = await IndexedDbEntityStore.create({ factory: factoryWithDatabase(db) });
    await expect(store.getEntity('x')).rejects.toThrow(IOError);
  });

  it('wraps a request failure, logs it, and aborts the transaction', async () => {
    const logger = { warn: vi.fn() } as unknown as ILogger;
    const tx: Record<string, unknown> = {
      error: new Error('abort cause'),
      abortCalls: 0,
      abort() {
        this.abortCalls = (this.abortCalls as number) + 1;
        (this.onabort as (() => void) | undefined)?.();
      },
      objectStore() {
        return {
          get() {
            const request: Record<string, unknown> = { error: new Error('read failed') };
            queueMicrotask(() => {
              (request.onerror as (() => void) | undefined)?.();
            });
            return request;
          },
        };
      },
    };
    const store = await IndexedDbEntityStore.create({
      factory: factoryWithDatabase(openedDatabase(tx)),
      logger,
    });
    await expect(store.getEntity('x')).rejects.toThrow(IOError);
    expect(tx.abortCalls).toBe(1);
    expect(logger.warn).toHaveBeenCalled();
  });

  it('wraps a transaction-level error as IOError', async () => {
    const tx: Record<string, unknown> = {
      error: new Error('tx failed'),
      objectStore() {
        return {
          get() {
            setTimeout(() => {
              (tx.onerror as (() => void) | undefined)?.();
            }, 0);
            return {};
          },
        };
      },
    };
    const store = await IndexedDbEntityStore.create({
      factory: factoryWithDatabase(openedDatabase(tx)),
    });
    await expect(store.getEntity('x')).rejects.toThrow('IndexedDB transaction failed');
  });

  it('handles an abort without a transaction error and a throwing abort()', async () => {
    const tx: Record<string, unknown> = {
      error: null,
      abort() {
        (tx.onabort as (() => void) | undefined)?.();
        throw new Error('already finished');
      },
      objectStore() {
        return {
          get() {
            const request: Record<string, unknown> = { error: null };
            queueMicrotask(() => {
              (request.onerror as (() => void) | undefined)?.();
            });
            return request;
          },
        };
      },
    };
    const store = await IndexedDbEntityStore.create({
      factory: factoryWithDatabase(openedDatabase(tx)),
    });
    await expect(store.getEntity('x')).rejects.toThrow(IOError);
  });
});
