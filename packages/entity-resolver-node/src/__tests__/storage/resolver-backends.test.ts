/**
 * `resolveStorage` backend selection — real DuckDB, real TCP failure for
 * PostgreSQL. No module mocks: the DuckDB branch gets a live in-memory store and
 * the PostgreSQL branch fails against a closed local port.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { resolveStorage } from '../../storage-resolver.js';
import type { ICloseableStore } from '@agentix-e/entity-resolver-core';

const closables: ICloseableStore[] = [];

afterEach(async () => {
  for (const store of closables.splice(0)) await store.close();
});

describe('resolveStorage — duckdb backend', () => {
  it('creates a live DuckDB store', async () => {
    const resolved = await resolveStorage({ backend: 'duckdb' });
    expect(resolved.backend).toBe('duckdb');
    closables.push(resolved.store as unknown as ICloseableStore);

    await resolved.store.upsertEntity({ clusterId: 'c1', memberIds: [1, 2], cohesion: 0.5 });
    const entity = await resolved.store.getEntity('c1');
    expect(entity?.clusterId).toBe('c1');
  });

  it('creates a file-backed DuckDB store', async () => {
    const path = `/tmp/er-resolver-${String(process.pid)}-${String(Date.now())}.duckdb`;
    const resolved = await resolveStorage({ backend: 'duckdb', duckdbPath: path });
    expect(resolved.backend).toBe('duckdb');
    closables.push(resolved.store as unknown as ICloseableStore);
    await expect(resolved.store.getEntity('missing')).resolves.toBeNull();
  });

  it('degrades to the internal memory fallback when DuckDB cannot open the path', async () => {
    // DuckDB opens lazily, so a bad path surfaces on first use rather than at
    // create time. The store keeps working through its in-memory fallback.
    const resolved = await resolveStorage({
      backend: 'duckdb',
      duckdbPath: '/nonexistent-directory/edb/er.duckdb',
    });
    closables.push(resolved.store as unknown as ICloseableStore);
    expect(resolved.backend).toBe('duckdb');
    expect(resolved.degraded).toBe(true);
    expect(resolved.persistent).toBe(false);
    await resolved.store.upsertEntity({ clusterId: 'c2', memberIds: [7], cohesion: 0 });
    const entity = await resolved.store.getEntity('c2');
    expect(entity?.memberIds).toStrictEqual([7]);
  });
});

describe('resolveStorage — postgres backend', () => {
  it('falls back to memory when the server is unreachable', async () => {
    const resolved = await resolveStorage({
      backend: 'postgres',
      pgConfig: { host: '127.0.0.1', port: 1, database: 'er', user: 'u', password: 'p' },
    });
    expect(resolved.backend).toBe('memory');
    await expect(resolved.store.getEntity('any')).resolves.toBeNull();
  });

  it('defaults the database name when no pgConfig is provided', async () => {
    const resolved = await resolveStorage({ backend: 'postgres' });
    expect(resolved.backend).toBe('memory');
  });

  it('applies pgConfig defaults when only the database is given', async () => {
    const resolved = await resolveStorage({
      backend: 'postgres',
      pgConfig: { database: 'er_only' },
    });
    // No server at the default host/port in the sandbox → memory fallback.
    expect(resolved.backend).toBe('memory');
  });
});

describe('DuckDBStore degradation', () => {
  it('serves every operation from the memory fallback when the database is unusable', async () => {
    // An unwritable path makes the init statement fail, which flips the store
    // onto its in-memory fallback for all CRUD and traversal calls.
    const { DuckDBStore } = await import('../../storage/duckdb-store.js');
    const store = await DuckDBStore.create({ path: '/nonexistent-directory/edb/er.duckdb' });
    closables.push(store);

    await store.upsertEntity({ clusterId: 'a', memberIds: [1, 2], cohesion: 0.4 });
    const entity = await store.getEntity('a');
    expect(entity?.clusterId).toBe('a');
    expect(entity?.memberIds).toStrictEqual([1, 2]);

    await store.upsertEntity({ clusterId: 'b', memberIds: [2, 3], cohesion: 0.2 });
    const neighbors = await store.queryNeighbors('a', 2);
    expect(neighbors.map((n) => n.clusterId)).toContain('b');

    await store.deleteEntity('a');
    await expect(store.getEntity('a')).resolves.toBeNull();
  });
});

describe('resolveStorage — environment default', () => {
  it('selects the embedded DuckDB engine when no backend is requested', async () => {
    const resolved = await resolveStorage();
    closables.push(resolved.store as unknown as ICloseableStore);
    expect(resolved.backend).toBe('duckdb');
    expect(resolved.degraded).toBe(false);
  }, 10000);
});
