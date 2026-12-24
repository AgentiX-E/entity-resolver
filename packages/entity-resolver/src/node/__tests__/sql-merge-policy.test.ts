/**
 * SQL pushdown: the configured merge policy has to reach the partition.
 *
 * The pushdown path rebuilds the result from the engine's pairs; a policy that
 * only works on the in-memory pipeline would make the measured one-to-one
 * partition unreachable for the path every benchmark runs. These tests use a
 * real in-memory DuckDB and assert the partition of four identical records:
 * connected components produce one cluster of four, unique matching produces
 * two clusters of two.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { runPipeline } from '../../index.js';
import type { PipelineConfig } from '../../index.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

const CONFIG: PipelineConfig = {
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.99 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  blocking: { passes: [{ fields: ['city'], transforms: ['lowercase'] }] },
  matchThreshold: 0.5,
};

const RECORDS = [
  { name: 'acme widget', city: 'paris' },
  { name: 'acme widget', city: 'paris' },
  { name: 'acme widget', city: 'paris' },
  { name: 'acme widget', city: 'paris' },
];

describe('runPipeline with sqlBackend — merge policy', () => {
  it('chains all four records with the default connected policy', async () => {
    const result = await runPipeline(RECORDS, CONFIG, { sqlBackend: create() });
    expect(result.statistics.maxClusterSize).toBe(4);
    expect(result.statistics.totalClusters).toBe(1);
  });

  it('layers the partition into two pairs with the unique policy', async () => {
    const result = await runPipeline(
      RECORDS,
      { ...CONFIG, mergePolicy: 'unique' },
      {
        sqlBackend: create(),
      },
    );
    expect(result.statistics.maxClusterSize).toBe(2);
    expect(result.statistics.totalClusters).toBe(2);
    const members = [...result.clusters.values()].flatMap((c) => [...c.memberIds]).sort();
    expect(members).toStrictEqual([0, 1, 2, 3]);
  });

  it('rejects an unknown policy before touching the engine', async () => {
    await expect(
      runPipeline(
        RECORDS,
        {
          ...CONFIG,
          mergePolicy: 'pairwise' as unknown as NonNullable<PipelineConfig['mergePolicy']>,
        },
        { sqlBackend: create() },
      ),
    ).rejects.toThrow(/config\.mergePolicy must be "connected" or "unique"/);
  });
});
