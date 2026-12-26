/**
 * In-memory and SQL two-stage rerank parity, against a real DuckDB engine.
 *
 * The rerank fuses a lexical top-`pool` ranking with an embedding cosine by
 * reciprocal rank fusion. Both engines compute the same two rankings, so a
 * drift in either the vector table join, the window rank or the fusion
 * expression shows up as a different candidate set. The fixture is built so
 * the rerank changes the cut: the lexical winner is not the semantic winner.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { runPipeline, linkRecords, runSqlLinkage } from '../../index.js';
import type { PipelineConfig } from '../../index.js';
import type { IEmbeddingProvider } from '../../interfaces/IEmbeddingProvider.js';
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

/** Topic axes keyed by a marker token carried in the tag field. */
class AxisProvider implements IEmbeddingProvider {
  readonly name = 'axis';
  readonly dimensions = 3;
  readonly calls: string[][] = [];

  initialize(): Promise<void> {
    return Promise.resolve();
  }

  dispose(): Promise<void> {
    return Promise.resolve();
  }

  embed(texts: readonly string[]): Promise<Float32Array[]> {
    this.calls.push([...texts]);
    return Promise.resolve(
      texts.map((text) => {
        const values = new Float32Array([0.01, 0.02, 0.03]);
        if (text.includes('shoe')) values.set([1, 0, 0]);
        if (text.includes('boot')) values.set([0.8, 0.6, 0]);
        if (text.includes('shirt')) values.set([0, 1, 0]);
        return values;
      }),
    );
  }
}

function provider(): AxisProvider {
  return new AxisProvider();
}

interface PairLike {
  leftId: number;
  rightId: number;
  score: number;
}

function pairKeys(pairs: readonly PairLike[]): string[] {
  return pairs.map((p) => `${p.leftId}:${p.rightId}`).sort();
}

const COMPARISONS: PipelineConfig['comparisons'] = [
  {
    field: 'title',
    scorerName: 'jaro_winkler',
    levels: [
      { label: 'exact_match', threshold: 0.99 },
      { label: 'strong_match', threshold: 0.85 },
      { label: 'weak_match', threshold: 0.5 },
    ],
  },
];

const LEFT = [{ id: 'l0', title: 'alpha beta', tag: 'shoe' }];
const RIGHT = [
  { id: 'r0', title: 'alpha beta', tag: 'hat' },
  { id: 'r1', title: 'alpha', tag: 'boot' },
  { id: 'r2', title: 'beta', tag: 'shoe' },
  { id: 'r3', title: 'alpha gamma', tag: 'shirt' },
];

const RERANK_CONFIG: PipelineConfig = {
  comparisons: COMPARISONS,
  blocking: {
    passes: [
      {
        fields: ['title'],
        transforms: ['lowercase'],
        strategy: 'topk',
        topK: 1,
        rerank: { textFields: ['title', 'tag'], pool: 4, rrfK: 20 },
      },
    ],
  },
  matchThreshold: 0,
};

describe('rerank topk blocking in-memory and SQL parity', () => {
  it('links two pools to the same reranked candidate set', async () => {
    const memory = await linkRecords(
      LEFT.map((r) => ({ ...r })),
      RIGHT.map((r) => ({ ...r })),
      RERANK_CONFIG,
      { embedding: { provider: provider() } },
    );
    const memoryKeys = memory.scoredPairs
      .map((p) => `${p.leftId}:${p.rightId - LEFT.length}`)
      .sort();
    expect(memoryKeys).toStrictEqual(['0:2']);

    const sql = await runSqlLinkage(
      LEFT.map((r) => ({ ...r })),
      RIGHT.map((r) => ({ ...r })),
      RERANK_CONFIG,
      create(),
      { provider: provider() },
    );
    expect(pairKeys(sql.pairs)).toStrictEqual(memoryKeys);
  });

  it('keeps the plain lexical cut without the rerank on the same fixture', async () => {
    const plain: PipelineConfig = {
      ...RERANK_CONFIG,
      blocking: {
        passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', topK: 1 }],
      },
    };
    const sql = await runSqlLinkage(
      LEFT.map((r) => ({ ...r })),
      RIGHT.map((r) => ({ ...r })),
      plain,
      create(),
    );
    expect(pairKeys(sql.pairs)).toStrictEqual(['0:0']);
  });

  it('dedupes to the same candidate set on both paths', async () => {
    const records = [
      { id: '0', title: 'alpha beta', tag: 'shoe' },
      { id: '1', title: 'alpha beta', tag: 'hat' },
      { id: '2', title: 'alpha', tag: 'boot' },
      { id: '3', title: 'beta', tag: 'shoe' },
      { id: '4', title: 'alpha gamma', tag: 'shirt' },
    ];
    const memory = await runPipeline(
      records.map((r) => ({ ...r })),
      RERANK_CONFIG,
      { embedding: { provider: provider() } },
    );
    const sql = await runPipeline(
      records.map((r) => ({ ...r })),
      RERANK_CONFIG,
      { sqlBackend: create(), embedding: { provider: provider() } },
    );
    expect(sql.scoredPairs.length).toBeGreaterThan(0);
    expect(pairKeys(sql.scoredPairs)).toStrictEqual(pairKeys(memory.scoredPairs));
  });

  it('shares a prepared vector table between two passes with the same text fields', async () => {
    const p = provider();
    const config: PipelineConfig = {
      comparisons: COMPARISONS,
      blocking: {
        passes: [
          {
            fields: ['title'],
            transforms: ['lowercase'],
            strategy: 'topk',
            topK: 1,
            rerank: { textFields: ['title', 'tag'], pool: 4, rrfK: 20 },
          },
          {
            fields: ['title'],
            transforms: ['lowercase'],
            strategy: 'topk',
            topK: 2,
            rerank: { textFields: ['title', 'tag'], pool: 4, rrfK: 20 },
          },
        ],
      },
      matchThreshold: 0.5,
    };
    const sql = await runSqlLinkage(
      LEFT.map((r) => ({ ...r })),
      RIGHT.map((r) => ({ ...r })),
      config,
      create(),
      { provider: p },
    );
    expect(sql.pairs.length).toBeGreaterThan(0);
    // Five distinct texts over the concatenated pool, sent once and shared.
    expect(p.calls.flat()).toHaveLength(5);
  });
});
