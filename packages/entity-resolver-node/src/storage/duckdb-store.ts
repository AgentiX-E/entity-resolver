// DuckDB embedded storage adapter for entity-resolver-node.
// Stores cluster membership as a JSON column and falls back to
// MemoryEntityStore when the engine is unavailable.
//
// The engine is reached through `ISqlBackend`, not through a concrete binding:
// the legacy `duckdb` package dragged an unpatchable install chain
// (`node-pre-gyp` → `tar`/`socks`/`ip-address`), so this store now runs on the
// same `@duckdb/node-api` backend as the pipeline, and a test can substitute a
// failing backend to exercise the fallback without a native module.

import type { EntityId } from '@agentix-e/entity-resolver-core';
import type { IEntityStore, ICloseableStore, EntityRecord } from '@agentix-e/entity-resolver-core';
import type { ISqlBackend } from '@agentix-e/entity-resolver-core';
import { MemoryEntityStore } from '@agentix-e/entity-resolver-core';
import { DuckDbSqlBackend } from './duckdb-sql-backend.js';

export interface DuckDBStoreConfig {
  readonly path?: string;
}

/** Row shape of `er_entities`, as SQL reports it. */
interface DuckDBRow {
  cluster_id: string;
  /**
   * NULL is reachable: the column default only applies to inserts that omit it,
   * and older writers (or external tooling) can store NULL explicitly.
   */
  members_json: string | null;
  cohesion: number | null;
}

/**
 * DuckDB-backed IEntityStore.
 * Member IDs are stored as JSON strings so the column stays VARCHAR-only and
 * survives round trips through engines that do not preserve array types.
 */
export class DuckDBStore implements IEntityStore, ICloseableStore {
  private readonly backend: ISqlBackend;
  private readonly fallback: MemoryEntityStore;
  private ready: boolean = false;

  /**
   * True when the engine could not be initialized and every operation is
   * served from the in-memory fallback. Resolvers surface this so callers do
   * not mistake a degraded store for a durable one.
   */
  get degraded(): boolean {
    return !this.ready;
  }

  constructor(backend: ISqlBackend) {
    this.backend = backend;
    this.fallback = new MemoryEntityStore();
  }

  static async create(config?: DuckDBStoreConfig): Promise<DuckDBStore> {
    const store = new DuckDBStore(new DuckDbSqlBackend({ path: config?.path ?? ':memory:' }));
    await store.init();
    return store;
  }

  /**
   * Create the table, and record whether the engine answered.
   *
   * A store that cannot initialise must still satisfy the interface: callers
   * ask `resolveStorage` for a store, not for an error, and the resolver
   * reports the degradation instead.
   */
  private async init(): Promise<void> {
    try {
      await this.backend.exec(
        `CREATE TABLE IF NOT EXISTS er_entities (
           cluster_id VARCHAR PRIMARY KEY,
           members_json VARCHAR DEFAULT '[]',
           cohesion DOUBLE DEFAULT 0
         )`,
      );
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  /** Read rows; a failed read is an empty result, as it was before. */
  private async queryAll(sql: string, ...params: unknown[]): Promise<DuckDBRow[]> {
    try {
      const rows = await this.backend.query(sql, params);
      return rows as unknown as DuckDBRow[];
    } catch {
      return [];
    }
  }

  /** Write; a failed write leaves the store as it was. */
  private async queryRun(sql: string, ...params: unknown[]): Promise<void> {
    try {
      await this.backend.exec(this.interpolate(sql, params));
    } catch {
      // Deliberately swallowed: the fallback path is the caller's signal.
    }
  }

  /** Inline `$N` parameters with the same escaping the backend's query path uses. */
  private interpolate(sql: string, params: readonly unknown[]): string {
    return sql.replace(/\$(\d+)/g, (match, digits: string) => {
      const index = Number(digits) - 1;
      if (index < 0 || index >= params.length) return match;
      const value = params[index];
      if (value === null || value === undefined) return 'NULL';
      if (typeof value === 'number') return String(value);
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- values are scalars; String() is the SQL literal
      return `'${String(value).replace(/'/g, "''")}'`;
    });
  }

  private rowToEntity(row: DuckDBRow): EntityRecord {
    return {
      clusterId: row.cluster_id,
      memberIds: JSON.parse(row.members_json ?? '[]') as number[],
      cohesion: row.cohesion ?? 0,
    };
  }

  async getEntity(id: EntityId): Promise<EntityRecord | null> {
    if (!this.ready) return this.fallback.getEntity(id);
    const rows = await this.queryAll(
      'SELECT cluster_id, members_json, cohesion FROM er_entities WHERE cluster_id = $1 LIMIT 1',
      id,
    );
    return rows.length > 0 ? this.rowToEntity(rows[0]!) : null;
  }

  async queryNeighbors(id: EntityId, hops = 1): Promise<EntityRecord[]> {
    if (!this.ready) return this.fallback.queryNeighbors(id, hops);
    const allRows = await this.queryAll(
      'SELECT cluster_id, members_json, cohesion FROM er_entities',
    );

    const target = allRows.find((r) => r.cluster_id === id);
    if (!target) return [];

    const targetMembers: number[] = JSON.parse(target.members_json ?? '[]') as number[];
    const result: EntityRecord[] = [this.rowToEntity(target)];

    if (hops <= 0) return result;

    // BFS via member overlap
    const visited = new Set<string>([id]);
    let frontier = new Set<number>(targetMembers);
    let remaining = hops;

    while (remaining > 0 && frontier.size > 0) {
      remaining--;
      const nextFrontier = new Set<number>();
      for (const row of allRows) {
        if (visited.has(row.cluster_id)) continue;
        const members: number[] = JSON.parse(row.members_json ?? '[]') as number[];
        if (members.some((m) => frontier.has(m))) {
          visited.add(row.cluster_id);
          result.push(this.rowToEntity(row));
          members.forEach((m) => nextFrontier.add(m));
        }
      }
      frontier = nextFrontier;
    }

    return result;
  }

  async upsertEntity(entity: EntityRecord): Promise<void> {
    if (!this.ready) {
      await this.fallback.upsertEntity(entity);
      return;
    }
    await this.queryRun(
      'INSERT OR REPLACE INTO er_entities (cluster_id, members_json, cohesion) VALUES ($1, $2, $3)',
      entity.clusterId,
      JSON.stringify(entity.memberIds),
      entity.cohesion,
    );
  }

  async deleteEntity(id: EntityId): Promise<void> {
    if (!this.ready) {
      await this.fallback.deleteEntity(id);
      return;
    }
    await this.queryRun('DELETE FROM er_entities WHERE cluster_id = $1', id);
  }

  async applyMerge(from: EntityId, into: EntityId): Promise<void> {
    if (!this.ready) {
      await this.fallback.applyMerge(from, into);
      return;
    }
    const fromEntity = await this.getEntity(from);
    const intoEntity = await this.getEntity(into);
    if (fromEntity && intoEntity) {
      const merged = [...new Set([...intoEntity.memberIds, ...fromEntity.memberIds])];
      await this.upsertEntity({
        clusterId: intoEntity.clusterId,
        memberIds: merged,
        cohesion: intoEntity.cohesion,
      });
      await this.deleteEntity(from);
    }
  }

  async applySplit(entityId: EntityId, memberGroups: EntityId[][]): Promise<void> {
    if (!this.ready) {
      await this.fallback.applySplit(entityId, memberGroups);
      return;
    }
    await this.deleteEntity(entityId);
    for (let i = 0; i < memberGroups.length; i++) {
      await this.upsertEntity({
        clusterId: `${entityId}_split_${String(i)}`,
        memberIds: memberGroups[i]!.map(Number),
        cohesion: 0,
      });
    }
  }

  async close(): Promise<void> {
    await this.backend.close();
  }
}
