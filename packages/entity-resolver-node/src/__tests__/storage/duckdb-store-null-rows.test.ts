/**
 * DuckDBStore with legacy/NULL rows.
 *
 * Rows written by an older schema (or by external tooling) can carry NULL in
 * `members_json` / `cohesion`. The store must degrade to sensible defaults
 * instead of throwing on `JSON.parse(null)`.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import { DuckDBStore } from '../../storage/duckdb-store.js';

const dbPath = join(tmpdir(), `er-null-rows-${String(process.pid)}-${String(Date.now())}.duckdb`);

afterAll(() => {
  rmSync(dbPath, { force: true });
});

describe('DuckDBStore with NULL member payloads', () => {
  it('treats a NULL member list as empty and a NULL cohesion as zero', async () => {
    const { Database } = await import('duckdb');
    const raw = new Database(dbPath);
    await new Promise<void>((resolve, reject) => {
      raw.run(
        `CREATE TABLE IF NOT EXISTS er_entities (
           cluster_id VARCHAR PRIMARY KEY,
           members_json VARCHAR DEFAULT '[]',
           cohesion DOUBLE DEFAULT 0
         )`,
        (err: Error | null) => {
          if (err) reject(err);
          else resolve();
        },
      );
    });
    await new Promise<void>((resolve, reject) => {
      raw.run(
        "INSERT INTO er_entities (cluster_id, members_json, cohesion) VALUES ('nullrow', NULL, NULL), ('peer', '[7, 8]', 0.5)",
        (err: Error | null) => {
          if (err) reject(err);
          else resolve();
        },
      );
    });
    await new Promise<void>((resolve, reject) => {
      raw.close((err: Error | null) => {
        if (err) reject(err);
        else resolve();
      });
    });

    const store = await DuckDBStore.create({ path: dbPath });
    try {
      const entity = await store.getEntity('nullrow');
      expect(entity?.clusterId).toBe('nullrow');
      expect(entity?.memberIds).toStrictEqual([]);
      expect(entity?.cohesion).toBe(0);

      // Traversal parses the same NULL payloads while building the BFS frontier.
      const neighbors = await store.queryNeighbors('nullrow', 1);
      expect(neighbors.map((n) => n.clusterId)).toStrictEqual(['nullrow']);
    } finally {
      await store.close();
    }
  });
});
