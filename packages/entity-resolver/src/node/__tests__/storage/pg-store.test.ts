import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Tests for PgEntityStore — mTLS config building, SQL operations, schema migration.

import type { PgStoreConfig } from '../../index.js';

// Real PEM files on disk: `readPemFile` uses `createRequire('fs')`, which no
// module mock can intercept, so the file-based path is exercised for real.
const pemDir = mkdtempSync(join(tmpdir(), 'er-pg-tls-'));
const pemFiles = new Map<string, string>();
function pemPath(name: string): string {
  const existing = pemFiles.get(name);
  if (existing !== undefined) return existing;
  const header = name.includes('key') ? 'PRIVATE KEY' : 'CERTIFICATE';
  const body = name.includes('key') ? 'MIIBOgIBAAJBAK' : 'MIIDazCCAlOgAwIBAgIU';
  const path = join(pemDir, name);
  writeFileSync(path, `-----BEGIN ${header}-----\n${body}\n-----END ${header}-----\n`);
  pemFiles.set(name, path);
  return path;
}

afterAll(() => {
  rmSync(pemDir, { recursive: true, force: true });
});

import { PgEntityStore, buildPoolConfig, ER_SCHEMA_SQL, resolveStorage } from '../../index.js';

// ══════════════════════════════════════════════════════════════
// mTLS Configuration Tests (pure function — no DB needed)
// ══════════════════════════════════════════════════════════════

describe('buildPoolConfig', () => {
  it('builds basic config without TLS', () => {
    const config: PgStoreConfig = {
      host: 'db.example.com',
      port: 5432,
      database: 'er_db',
      user: 'er_user',
      password: 'secret',
    };
    const poolConfig = buildPoolConfig(config);
    expect(poolConfig.host).toBe('db.example.com');
    expect(poolConfig.port).toBe(5432);
    expect(poolConfig.database).toBe('er_db');
    expect(poolConfig.user).toBe('er_user');
    expect(poolConfig.password).toBe('secret');
    expect(poolConfig.ssl).toBeUndefined();
  });

  // Skipped: vi.mock cannot intercept createRequire('fs') used by pg-store.
  // File-path-based TLS tests require a real /etc/ssl/ca.pem to exist.
  it('builds config with TLS (verify-ca)', () => {
    const config: PgStoreConfig = {
      database: 'secure_db',
      tls: {
        ca: pemPath('ca'),
        rejectUnauthorized: true,
      },
    };
    const poolConfig = buildPoolConfig(config);
    expect(poolConfig.ssl).toBeDefined();
    expect((poolConfig.ssl as any).rejectUnauthorized).toBe(true);
    expect((poolConfig.ssl as any).ca).toContain('BEGIN CERTIFICATE');
  });

  it('builds config with full mTLS (client cert + key)', () => {
    const config: PgStoreConfig = {
      database: 'mtls_db',
      tls: {
        ca: pemPath('ca'),
        cert: pemPath('client.crt'),
        key: pemPath('client.key'),
        servername: 'pg.example.com',
        rejectUnauthorized: true,
      },
    };
    const poolConfig = buildPoolConfig(config);
    expect(poolConfig.ssl).toBeDefined();
    const ssl = poolConfig.ssl as Record<string, unknown>;
    expect(ssl.ca).toContain('BEGIN CERTIFICATE');
    expect(ssl.cert).toContain('BEGIN CERTIFICATE');
    expect(ssl.key).toContain('BEGIN PRIVATE KEY');
    expect(ssl.servername).toBe('pg.example.com');
    expect(ssl.rejectUnauthorized).toBe(true);
  });

  it('defaults to rejectUnauthorized=true when TLS enabled', () => {
    const config: PgStoreConfig = {
      database: 'test',
      tls: {},
    };
    const poolConfig = buildPoolConfig(config);
    expect((poolConfig.ssl as any).rejectUnauthorized).toBe(true);
  });

  it('allows disabling rejectUnauthorized', () => {
    const config: PgStoreConfig = {
      database: 'dev_db',
      tls: { rejectUnauthorized: false },
    };
    const poolConfig = buildPoolConfig(config);
    expect((poolConfig.ssl as any).rejectUnauthorized).toBe(false);
  });

  it('uses default values for host/port/user', () => {
    const poolConfig = buildPoolConfig({ database: 'test' });
    expect(poolConfig.host).toBe('localhost');
    expect(poolConfig.port).toBe(5432);
  });

  it('mTLS with rejectUnauthorized=false (dev mode)', () => {
    const config: PgStoreConfig = {
      database: 'dev',
      tls: {
        cert: pemPath('dev.crt'),
        key: pemPath('dev.key'),
        rejectUnauthorized: false,
        servername: 'localhost',
      },
    };
    const poolConfig = buildPoolConfig(config);
    const ssl = poolConfig.ssl as Record<string, unknown>;
    expect(ssl.cert).toContain('BEGIN CERTIFICATE');
    expect(ssl.key).toContain('BEGIN PRIVATE KEY');
    expect(ssl.rejectUnauthorized).toBe(false);
    expect(ssl.servername).toBe('localhost');
  });

  it('TLS file read error throws IOError (no silent fallback)', () => {
    const config: PgStoreConfig = {
      host: 'db.example.com',
      port: 5432,
      database: 'er_db',
      user: 'er_user',
      password: 'secret',
      tls: {
        ca: '/nonexistent/path/ca.pem',
        cert: '-----BEGIN CERTIFICATE-----\nnot-real\n-----END CERTIFICATE-----',
        key: '/nonexistent/path/key.pem',
      },
    };
    // Should throw IOError — no silent fallback to raw string
    expect(() => buildPoolConfig(config)).toThrow('Failed to read PEM CA certificate');
  });

  it('TLS client certificate read error throws IOError', () => {
    const config: PgStoreConfig = {
      database: 'er_db',
      tls: {
        ca: '-----BEGIN CERTIFICATE-----\nca\n-----END CERTIFICATE-----',
        cert: '/nonexistent/path/client.crt',
      },
    };
    expect(() => buildPoolConfig(config)).toThrow('Failed to read PEM client certificate');
  });

  it('TLS private key read error throws IOError', () => {
    const config: PgStoreConfig = {
      database: 'er_db',
      tls: {
        ca: '-----BEGIN CERTIFICATE-----\nca\n-----END CERTIFICATE-----',
        cert: '-----BEGIN CERTIFICATE-----\ncert\n-----END CERTIFICATE-----',
        key: '/nonexistent/path/client.key',
      },
    };
    expect(() => buildPoolConfig(config)).toThrow('Failed to read PEM private key');
  });

  it('passes through inline PEM-like content without path separators', () => {
    // Not a BEGIN-prefixed block and not a filesystem path: treat as content.
    const config: PgStoreConfig = {
      database: 'er_db',
      tls: { ca: 'inlineCaValue' },
    };
    const ssl = buildPoolConfig(config).ssl as Record<string, unknown>;
    expect(ssl.ca).toBe('inlineCaValue');
  });

  it('default poolSize is 10', () => {
    const config: PgStoreConfig = {
      host: 'db.example.com',
      port: 5432,
      database: 'db',
      user: 'u',
      password: 'p',
    };
    const result = buildPoolConfig(config);
    expect(result.max).toBe(10);
  });
});

// ══════════════════════════════════════════════════════════════
// Schema Migration Tests
// ══════════════════════════════════════════════════════════════

describe('ER_SCHEMA_SQL', () => {
  it('creates the er_entities table', () => {
    expect(ER_SCHEMA_SQL).toContain('CREATE TABLE IF NOT EXISTS er_entities');
    expect(ER_SCHEMA_SQL).toContain('cluster_id');
    expect(ER_SCHEMA_SQL).toContain('member_ids');
    expect(ER_SCHEMA_SQL).toContain('cohesion');
    expect(ER_SCHEMA_SQL).toContain('created_at');
    expect(ER_SCHEMA_SQL).toContain('updated_at');
  });

  it('creates the updated_at index', () => {
    expect(ER_SCHEMA_SQL).toContain('CREATE INDEX IF NOT EXISTS idx_er_entities_updated');
    expect(ER_SCHEMA_SQL).toContain('updated_at DESC');
  });

  it('is idempotent (IF NOT EXISTS)', () => {
    expect(ER_SCHEMA_SQL).toContain('IF NOT EXISTS');
  });
});

// ══════════════════════════════════════════════════════════════
// PgEntityStore SQL Operations (mock pool)
// ══════════════════════════════════════════════════════════════

describe('PgEntityStore CRUD operations', () => {
  let store: PgEntityStore;
  let queries: string[];

  class MockPool {
    query(sql: string, _params?: unknown[]) {
      queries.push(sql);
      // Simulate entity operations
      if (
        sql.includes('INSERT') ||
        sql.includes('UPDATE') ||
        sql.includes('DELETE') ||
        sql.includes('BEGIN') ||
        sql.includes('COMMIT') ||
        sql.includes('ROLLBACK') ||
        sql.includes('CREATE TABLE')
      ) {
        return Promise.resolve({ rows: [], rowCount: 1 });
      }
      if (sql.includes('SELECT')) {
        if (_params?.[0] === 'existing') {
          return Promise.resolve({
            rows: [{ cluster_id: 'existing', member_ids: [1, 2, 3], cohesion: 0.8 }],
          });
        }
        if (sql.includes('&&')) {
          return Promise.resolve({
            rows: [{ cluster_id: 'neighbor', member_ids: [1, 2], cohesion: 0.5 }],
          });
        }
        return Promise.resolve({ rows: [] });
      }
      return Promise.resolve({ rows: [] });
    }
    connect() {
      return Promise.resolve({
        query: (sql: string, _p?: unknown[]) => {
          queries.push(sql);
          return Promise.resolve({
            rows: sql.includes('SELECT') ? [{ member_ids: [1, 2, 3] }] : [],
            rowCount: 1,
          });
        },
        // eslint-disable-next-line @typescript-eslint/no-empty-function
        release: () => {},
      });
    }
    end() {
      return Promise.resolve();
    }
  }

  beforeEach(() => {
    queries = [];
    store = new PgEntityStore(new MockPool() as any);
  });

  it('getEntity returns null for missing entity', async () => {
    const result = await store.getEntity('missing');
    expect(result).toBeNull();
  });

  it('getEntity returns entity when found', async () => {
    const result = await store.getEntity('existing');
    expect(result).not.toBeNull();
    expect(result!.clusterId).toBe('existing');
    expect(result!.memberIds).toEqual([1, 2, 3]);
  });

  it('queryNeighbors returns neighbor entities', async () => {
    const result = await store.queryNeighbors('test-entity', 1);
    expect(Array.isArray(result)).toBe(true);
  });

  it('queryNeighbors uses default hops', async () => {
    const result = await store.queryNeighbors('test-entity');
    expect(Array.isArray(result)).toBe(true);
  });

  it('applyMerge with non-existent source still commits', async () => {
    // MockPool returns empty rows for SELECT of missing entity → should still COMMIT
    await store.applyMerge('missing-from', 'existing');
    expect(queries.some((q) => q.includes('COMMIT'))).toBe(true);
  });

  it('applyMerge rollback on error', async () => {
    // The failing statement is the UPDATE, while ROLLBACK itself succeeds — the
    // original error must surface (a failing ROLLBACK would mask it).
    const rolledBack: string[] = [];
    const failingPool = {
      query: () => Promise.resolve({ rows: [], rowCount: 0 }),
      connect: () =>
        Promise.resolve({
          query: (sql: string) => {
            if (sql === 'ROLLBACK') {
              rolledBack.push(sql);
              return Promise.resolve({ rows: [], rowCount: 0 });
            }
            if (sql === 'BEGIN' || sql === 'COMMIT') {
              return Promise.resolve({ rows: [], rowCount: 0 });
            }
            return Promise.reject(new Error('DB error'));
          },
          // eslint-disable-next-line @typescript-eslint/no-empty-function
          release: () => {},
        }),
      end: () => Promise.resolve(),
    };
    const errorStore = new PgEntityStore(failingPool as any);
    await expect(errorStore.applyMerge('a', 'b')).rejects.toThrow('DB error');
    expect(rolledBack).toStrictEqual(['ROLLBACK']);
  });

  it('applySplit rolls back when an insert fails', async () => {
    const rolledBack: string[] = [];
    const failingPool = {
      query: () => Promise.resolve({ rows: [], rowCount: 0 }),
      connect: () =>
        Promise.resolve({
          query: (sql: string) => {
            if (sql === 'ROLLBACK') {
              rolledBack.push(sql);
              return Promise.resolve({ rows: [], rowCount: 0 });
            }
            if (sql === 'BEGIN' || sql.startsWith('DELETE')) {
              return Promise.resolve({ rows: [], rowCount: 0 });
            }
            return Promise.reject(new Error('insert failed'));
          },
          // eslint-disable-next-line @typescript-eslint/no-empty-function
          release: () => {},
        }),
      end: () => Promise.resolve(),
    };
    const errorStore = new PgEntityStore(failingPool as any);
    await expect(errorStore.applySplit('entity', [['1'], ['2']])).rejects.toThrow('insert failed');
    expect(rolledBack).toStrictEqual(['ROLLBACK']);
  });

  it('upsertEntity runs INSERT ON CONFLICT', async () => {
    await store.upsertEntity({ clusterId: 'test', memberIds: [1, 2], cohesion: 0.9 });
    const hasUpsert = queries.some((q) => q.includes('INSERT') && q.includes('ON CONFLICT'));
    expect(hasUpsert).toBe(true);
  });

  it('deleteEntity runs DELETE', async () => {
    await store.deleteEntity('test');
    expect(queries.some((q) => q.includes('DELETE'))).toBe(true);
  });

  it('applyMerge uses transaction', async () => {
    await store.applyMerge('from', 'into');
    expect(queries.some((q) => q.includes('BEGIN'))).toBe(true);
    expect(queries.some((q) => q.includes('COMMIT'))).toBe(true);
  });

  it('applySplit uses transaction', async () => {
    await store.applySplit('entity', [['1'], ['2', '3']]);
    expect(queries.some((q) => q.includes('BEGIN'))).toBe(true);
    expect(queries.some((q) => q.includes('COMMIT'))).toBe(true);
  });

  it('close ends the pool', async () => {
    await store.close();
    // Should not throw
  });
});

// ══════════════════════════════════════════════════════════════
// Storage Resolution Tests
// ══════════════════════════════════════════════════════════════

describe('resolveStorage', () => {
  it('resolves to the Node environment default (embedded DuckDB)', async () => {
    const result = await resolveStorage();
    expect(result.backend).toBe('duckdb');
    expect(result.store).toBeDefined();
    await (result.store as unknown as { close(): Promise<void> }).close();
  }, 10000);

  it('resolves to memory when explicitly requested', async () => {
    const result = await resolveStorage({ backend: 'memory' });
    expect(result.backend).toBe('memory');
  });

  it('memory store supports CRUD', async () => {
    const { store } = await resolveStorage({ backend: 'memory' });
    await store.upsertEntity({ clusterId: 'test', memberIds: [1, 2], cohesion: 0.5 });
    const entity = await store.getEntity('test');
    expect(entity).not.toBeNull();
    expect((entity as any).clusterId).toBe('test');
  });
});
