// IndexedDbEntityStore — durable browser entity storage backed by IndexedDB.
//
// IndexedDB is the default durable engine in the browser resolver: it is
// available in windows, workers, and service workers, survives reloads, and
// needs no WASM download. Every mutation runs in a single read-write
// transaction, so merge/split stay atomic across reload boundaries.
//
// The store talks to the standard IDBFactory interface: pass `factory` to
// inject an isolated database in tests (fake-indexeddb) or a custom adapter.

import type {
  EntityId,
  EntityRecord,
  ICloseableStore,
  IEntityStore,
  ILogger,
} from '@agentix-e/entity-resolver-core';
import { IOError, NoopLogger } from '@agentix-e/entity-resolver-core';

/** Default database name when the host does not configure one. */
export const DEFAULT_INDEXEDDB_DATABASE = 'entity-resolver';
/** Default object store name when the host does not configure one. */
export const DEFAULT_INDEXEDDB_STORE = 'entities';

/** Configuration for {@link IndexedDbEntityStore}. */
export interface IndexedDbOptions {
  /** Database name (default: `entity-resolver`). */
  readonly databaseName?: string;
  /** Object store name (default: `entities`). */
  readonly storeName?: string;
  /**
   * Explicit IndexedDB factory. Defaults to the global `indexedDB`. Useful for
   * tests (fake-indexeddb), workers, or polyfilled environments.
   */
  readonly factory?: IDBFactory;
  /** Optional logger for diagnostics. */
  readonly logger?: ILogger;
}

/** Row shape persisted in the object store. */
interface StoredEntity {
  clusterId: string;
  memberIds: number[];
  cohesion: number;
}

function toRecord(stored: StoredEntity): EntityRecord {
  return {
    clusterId: stored.clusterId,
    memberIds: [...stored.memberIds],
    cohesion: stored.cohesion,
  };
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(
        new IOError('IndexedDB request failed', {
          operation: 'IndexedDbEntityStore.request',
          cause: request.error,
        }),
      );
    };
  });
}

function ensureStore(db: IDBDatabase, storeName: string): void {
  db.createObjectStore(storeName, { keyPath: 'clusterId' });
}

function openDatabase(
  factory: IDBFactory,
  databaseName: string,
  storeName: string,
  version?: number,
): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request =
        version === undefined ? factory.open(databaseName) : factory.open(databaseName, version);
    } catch (error) {
      reject(
        new IOError(`Failed to open IndexedDB database "${databaseName}"`, {
          operation: 'IndexedDbEntityStore.create',
          cause: error,
        }),
      );
      return;
    }
    request.onupgradeneeded = () => {
      ensureStore(request.result, storeName);
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(
        new IOError(`Failed to open IndexedDB database "${databaseName}"`, {
          operation: 'IndexedDbEntityStore.create',
          cause: request.error,
        }),
      );
    };
    request.onblocked = () => {
      reject(
        new IOError(`IndexedDB database "${databaseName}" is blocked by another connection`, {
          operation: 'IndexedDbEntityStore.create',
        }),
      );
    };
  });
}

/**
 * Durable {@link IEntityStore} backed by a browser IndexedDB object store.
 *
 * Records are stored with `keyPath: 'clusterId'`; member IDs are cloned on
 * read and write so callers never share mutable arrays with the database.
 */
export class IndexedDbEntityStore implements IEntityStore, ICloseableStore {
  private readonly db: IDBDatabase;
  private readonly storeName: string;
  private closed = false;
  private readonly logger: ILogger;

  private constructor(db: IDBDatabase, storeName: string, logger: ILogger) {
    this.db = db;
    this.storeName = storeName;
    this.logger = logger;
  }

  /**
   * Open (or create) the database and return a ready store.
   *
   * Rejects with {@link IOError} when IndexedDB is unavailable or the open
   * request fails, so resolvers can report degradation truthfully.
   */
  static async create(options: IndexedDbOptions = {}): Promise<IndexedDbEntityStore> {
    const factory = options.factory ?? (typeof indexedDB === 'undefined' ? undefined : indexedDB);
    if (!factory) {
      throw new IOError('IndexedDB is not available in this environment', {
        operation: 'IndexedDbEntityStore.create',
      });
    }
    const databaseName = options.databaseName ?? DEFAULT_INDEXEDDB_DATABASE;
    const storeName = options.storeName ?? DEFAULT_INDEXEDDB_STORE;
    const logger = options.logger ?? NoopLogger;

    const db = await openDatabase(factory, databaseName, storeName);
    if (db.objectStoreNames.contains(storeName)) {
      return new IndexedDbEntityStore(db, storeName, logger);
    }
    // The database exists at an older schema without this object store: bump
    // the version once to add it without touching sibling stores.
    const nextVersion = db.version + 1;
    db.close();
    const upgraded = await openDatabase(factory, databaseName, storeName, nextVersion);
    return new IndexedDbEntityStore(upgraded, storeName, logger);
  }

  /**
   * True when the store can no longer serve operations (it has been closed).
   * A live IndexedDB store is never degraded: initialization failures reject
   * from {@link create} instead of producing a silent fallback.
   */
  get degraded(): boolean {
    return this.closed;
  }

  private run<T>(
    mode: IDBTransactionMode,
    body: (store: IDBObjectStore) => Promise<T> | T,
  ): Promise<T> {
    if (this.closed) {
      return Promise.reject(
        new IOError('IndexedDbEntityStore is closed', { operation: 'IndexedDbEntityStore' }),
      );
    }
    return new Promise<T>((resolve, reject) => {
      let transaction: IDBTransaction;
      try {
        transaction = this.db.transaction(this.storeName, mode);
      } catch (error) {
        reject(
          new IOError('Failed to start IndexedDB transaction', {
            operation: 'IndexedDbEntityStore.transaction',
            cause: error,
          }),
        );
        return;
      }

      let result!: T;
      transaction.oncomplete = () => {
        resolve(result);
      };
      transaction.onerror = () => {
        reject(
          new IOError('IndexedDB transaction failed', {
            operation: 'IndexedDbEntityStore.transaction',
            cause: transaction.error,
          }),
        );
      };
      transaction.onabort = () => {
        reject(
          new IOError('IndexedDB transaction aborted', {
            operation: 'IndexedDbEntityStore.transaction',
            cause: transaction.error ?? new Error('transaction aborted'),
          }),
        );
      };

      Promise.resolve()
        .then(() => body(transaction.objectStore(this.storeName)))
        .then(
          (value) => {
            result = value;
          },
          (error: unknown) => {
            this.logger.warn('IndexedDB operation failed; aborting transaction', {
              operation: 'IndexedDbEntityStore.run',
              cause: String(error),
            });
            try {
              transaction.abort();
            } catch {
              // Transaction already finished; the rejection below still wins.
            }
            reject(
              new IOError('IndexedDB operation failed', {
                operation: 'IndexedDbEntityStore.run',
                cause: error,
              }),
            );
          },
        );
    });
  }

  async getEntity(id: EntityId): Promise<EntityRecord | null> {
    return this.run('readonly', async (store) => {
      const stored = await requestResult<StoredEntity | undefined>(
        store.get(id) as IDBRequest<StoredEntity | undefined>,
      );
      return stored ? toRecord(stored) : null;
    });
  }

  async queryNeighbors(id: EntityId, hops = 1): Promise<EntityRecord[]> {
    return this.run('readonly', async (store) => {
      const all = await requestResult<StoredEntity[]>(store.getAll() as IDBRequest<StoredEntity[]>);
      const start = all.find((entity) => entity.clusterId === id);
      if (!start) return [];

      if (hops <= 1) {
        const result: EntityRecord[] = [toRecord(start)];
        const memberSet = new Set(start.memberIds);
        for (const entity of all) {
          if (entity.clusterId === id) continue;
          if (entity.memberIds.some((member) => memberSet.has(member))) {
            result.push(toRecord(entity));
          }
        }
        return result;
      }

      const byId = new Map(all.map((entity) => [entity.clusterId, entity]));
      const visited = new Set<EntityId>([id]);
      let frontier: EntityId[] = [id];
      const result: EntityRecord[] = [];
      for (let hop = 0; hop < hops; hop++) {
        const next: EntityId[] = [];
        for (const currentId of frontier) {
          const current = byId.get(currentId)!;
          const memberSet = new Set(current.memberIds);
          for (const neighbor of all) {
            if (visited.has(neighbor.clusterId)) continue;
            if (neighbor.memberIds.some((member) => memberSet.has(member))) {
              visited.add(neighbor.clusterId);
              next.push(neighbor.clusterId);
              result.push(toRecord(neighbor));
            }
          }
        }
        frontier = next;
      }
      return result;
    });
  }

  async upsertEntity(entity: EntityRecord): Promise<void> {
    await this.run('readwrite', (store) => {
      store.put({
        clusterId: entity.clusterId,
        memberIds: [...entity.memberIds],
        cohesion: entity.cohesion,
      } satisfies StoredEntity);
      return undefined;
    });
  }

  async deleteEntity(id: EntityId): Promise<void> {
    await this.run('readwrite', (store) => {
      store.delete(id);
      return undefined;
    });
  }

  async applyMerge(from: EntityId, into: EntityId): Promise<void> {
    await this.run('readwrite', async (store) => {
      const [fromEntity, intoEntity] = await Promise.all([
        requestResult<StoredEntity | undefined>(
          store.get(from) as IDBRequest<StoredEntity | undefined>,
        ),
        requestResult<StoredEntity | undefined>(
          store.get(into) as IDBRequest<StoredEntity | undefined>,
        ),
      ]);
      if (!fromEntity || !intoEntity) return;
      store.put({
        clusterId: intoEntity.clusterId,
        memberIds: [...new Set([...intoEntity.memberIds, ...fromEntity.memberIds])],
        cohesion: intoEntity.cohesion,
      } satisfies StoredEntity);
      store.delete(from);
    });
  }

  async applySplit(id: EntityId, groups: EntityId[][]): Promise<void> {
    await this.run('readwrite', (store) => {
      store.delete(id);
      for (let i = 0; i < groups.length; i++) {
        const group = groups[i]!;
        store.put({
          clusterId: `${id}_split_${String(i)}`,
          memberIds: group.map(Number),
          cohesion: 0,
        } satisfies StoredEntity);
      }
    });
  }

  /** Close the underlying database connection. Idempotent. */
  close(): Promise<void> {
    if (!this.closed) {
      this.closed = true;
      this.db.close();
    }
    return Promise.resolve();
  }
}
