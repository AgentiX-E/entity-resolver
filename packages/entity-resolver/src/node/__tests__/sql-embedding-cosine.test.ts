/**
 * SQL path: an embedding-fitted comparison must compute what the JavaScript
 * scorer computes, from the same vectors, through a real DuckDB engine.
 *
 * The provider is a deterministic double with a tiny fixed vocabulary, so a
 * drift between `list_dot_product` and the JavaScript loop is a test failure
 * rather than a leaderboard number nobody can explain.
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  EMBEDDING_COSINE,
  generateComparisonVectors,
  prepareEmbeddingScorer,
  runPipeline,
  runSqlLinkage,
  runSqlPipeline,
} from '../../index.js';
import type { EmbeddingCosineScorer } from '../../index.js';
import type { IEmbeddingProvider } from '../../index.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

/** Deterministic vectors by leading word, so the cosine of every pair is exact. */
function vectorFor(text: string): readonly number[] {
  if (text.includes('negative')) return [-1, 0, 0];
  if (text.includes('canon')) return [1, 0, 0];
  if (text.includes('nikon')) return [0, 1, 0];
  return [0, 0, 1];
}

class FakeProvider implements IEmbeddingProvider {
  readonly name = 'fake-embedder';
  readonly dimensions = 3;
  calls = 0;
  embedded = 0;

  initialize(): Promise<void> {
    return Promise.resolve();
  }

  embed(texts: readonly string[]): Promise<Float32Array[]> {
    this.calls++;
    this.embedded += texts.length;
    return Promise.resolve(texts.map((text) => Float32Array.from(vectorFor(text))));
  }

  dispose(): Promise<void> {
    return Promise.resolve();
  }
}

const backends: NodeDuckDBBackend[] = [];
function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  for (const backend of backends.splice(0)) await backend.close();
});

const LEFT = [
  ...Array.from({ length: 8 }, (_, i) => ({ id: `lc${i}`, title: `canon camera left${i}` })),
  ...Array.from({ length: 8 }, (_, i) => ({ id: `ln${i}`, title: `nikon camera left${i}` })),
  ...Array.from({ length: 2 }, (_, i) => ({ id: `lx${i}`, title: `negative canon left${i}` })),
];

const RIGHT = [
  ...Array.from({ length: 8 }, (_, i) => ({ id: `rc${i}`, title: `canon camera right${i}` })),
  ...Array.from({ length: 8 }, (_, i) => ({ id: `rn${i}`, title: `nikon camera right${i}` })),
];

function oneLevelConfig(threshold: number) {
  return {
    comparisons: [
      {
        field: 'title',
        scorerName: EMBEDDING_COSINE,
        levels: [{ label: 'match', threshold }],
      },
    ],
    blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
    matchThreshold: 0.5,
  } as const;
}

/**
 * The JavaScript answer for every blocked pair, keyed `leftId:rightId` in the
 * pools' own index spaces. Every record shares the token "camera", so blocking
 * keeps the whole cross product.
 */
async function jsMatchedPairs(threshold: number): Promise<Set<string>> {
  const prepared = await prepareEmbeddingScorer(
    [...LEFT, ...RIGHT],
    oneLevelConfig(threshold).comparisons,
    { provider: new FakeProvider() },
  );
  const scorer: EmbeddingCosineScorer = prepared!.scorer;
  const matched = new Set<string>();
  for (let i = 0; i < LEFT.length; i++) {
    for (let j = 0; j < RIGHT.length; j++) {
      const [vector] = generateComparisonVectors(
        LEFT[i]!,
        RIGHT[j]!,
        oneLevelConfig(threshold).comparisons,
        new Map(),
        undefined,
        scorer,
      );
      if (vector!.score >= threshold) matched.add(`${i}:${j}`);
    }
  }
  return matched;
}

describe('embedding_cosine on the SQL path', () => {
  it('assigns the same pairs the JavaScript scorer would', async () => {
    const backend = create();
    const provider = new FakeProvider();
    const threshold = 0.7;
    const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(threshold), backend, {
      provider,
    });
    expect(provider.calls).toBeGreaterThan(0);

    const weights = [...new Set(result.pairs.map((p) => p.weight))];
    const matchedWeight = Math.max(...weights);
    const sqlMatched = new Set(
      result.pairs.filter((p) => p.weight === matchedWeight).map((p) => `${p.leftId}:${p.rightId}`),
    );

    const expected = await jsMatchedPairs(threshold);
    expect(expected.size).toBeGreaterThan(0);
    expect([...sqlMatched].sort()).toEqual([...expected].sort());
  });

  it('scores a negative cosine below every positive threshold', async () => {
    const backend = create();
    const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.1), backend, {
      provider: new FakeProvider(),
    });
    const weights = [...new Set(result.pairs.map((p) => p.weight))];
    const matchedWeight = Math.max(...weights);
    const matched = result.pairs
      .filter((p) => p.weight === matchedWeight)
      .map((p) => `${p.leftId}:${p.rightId}`);
    // negative [-1,0,0] against canon [1,0,0] has cosine -1: never matches.
    // Indices 16-17 are the negative records; 0-7 are the canon records.
    expect(matched).not.toContain('16:0');
    expect(matched).not.toContain('17:7');
  });

  it('is deterministic across runs', async () => {
    const run = async (): Promise<string[]> => {
      const backend = create();
      const result = await runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), backend, {
        provider: new FakeProvider(),
      });
      return result.pairs.map((p) => `${p.leftId}:${p.rightId}=${p.weight.toFixed(9)}`).sort();
    };
    expect(await run()).toEqual(await run());
  });

  it('works on the dedupe entry point', async () => {
    const backend = create();
    const result = await runSqlPipeline(
      [
        { title: 'canon camera one' },
        { title: 'canon camera two' },
        { title: 'canon camera three' },
      ],
      oneLevelConfig(0.7),
      backend,
      { provider: new FakeProvider() },
    );
    // Three canon records all share a token and all have cosine 1: three pairs.
    expect(result.pairs).toHaveLength(3);
  });

  it('fails loudly when a config names the scorer without a provider', async () => {
    const backend = create();
    await expect(runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), backend)).rejects.toThrow(
      /needs embeddings, but no embedding provider/,
    );
  });

  it('does not call the provider when the corpus has no candidates', async () => {
    const backend = create();
    const provider = new FakeProvider();
    const config = {
      comparisons: [
        { field: 'title', scorerName: EMBEDDING_COSINE, levels: [{ label: 'm', threshold: 0.5 }] },
      ],
      blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
      matchThreshold: 0.5,
    } as const;
    const result = await runSqlLinkage(
      [{ id: 'a', title: 'zzz' }],
      [{ id: 'b', title: 'qqq' }],
      config,
      backend,
      { provider },
    );
    expect(result.pairs).toEqual([]);
    expect(provider.calls).toBe(0);
  });

  it('handles an all-blank field without creating an embedding table', async () => {
    const backend = create();
    const provider = new FakeProvider();
    const result = await runSqlLinkage(
      [
        { id: 'a', title: '' },
        { id: 'b', title: '  ' },
      ],
      [{ id: 'c', title: '' }],
      {
        comparisons: [
          {
            field: 'title',
            scorerName: EMBEDDING_COSINE,
            levels: [{ label: 'm', threshold: 0.5 }],
          },
        ],
        blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
      { provider },
    );
    // Blank titles share no blocking key, so no candidate can exist; the
    // embedding stage is never reached and nothing is spent.
    expect(result.pairs).toEqual([]);
    expect(provider.calls).toBe(0);
  });

  it('keeps a blank embedding field at zero evidence while other fields still score', async () => {
    const backend = create();
    const provider = new FakeProvider();
    const result = await runSqlLinkage(
      [
        { id: 'l0', title: 'canon', note: '' },
        { id: 'l1', title: 'canon', note: '  ' },
      ],
      [{ id: 'r0', title: 'canon', note: '' }],
      {
        comparisons: [
          { field: 'title', scorerName: 'exact', levels: [{ label: 'same', isExact: true }] },
          {
            field: 'note',
            scorerName: EMBEDDING_COSINE,
            levels: [{ label: 'close', threshold: 0.5 }],
          },
        ],
        blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
        matchThreshold: 0.5,
      },
      backend,
      { provider },
    );
    expect(result.pairs.length).toBeGreaterThan(0);
    expect(provider.calls).toBe(0);
  });

  it('combines a lexical and an embedding comparison on the same field', async () => {
    const backend = create();
    const config = {
      comparisons: [
        {
          field: 'title',
          name: 'title_lexical',
          scorerName: 'exact',
          levels: [{ label: 'same', isExact: true }],
        },
        {
          field: 'title',
          name: 'title_semantic',
          scorerName: EMBEDDING_COSINE,
          levels: [{ label: 'close', threshold: 0.9 }],
        },
      ],
      blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
      matchThreshold: 0.5,
    } as const;
    const left = [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `lc${i}`, title: `canon camera p${i}` })),
      ...Array.from({ length: 20 }, (_, i) => ({ id: `ls${i}`, title: `sony camera q${i}` })),
    ];
    const right = [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `rc${i}`, title: `canon camera p${i}` })),
      ...Array.from({ length: 20 }, (_, i) => ({ id: `rn${i}`, title: `nikon camera p${i}` })),
    ];
    const result = await runSqlLinkage(left, right, config, backend, {
      provider: new FakeProvider(),
    });
    // 0:0 is identical on both views; 0:10 shares only "camera".
    const weight = (l: number, r: number): number =>
      result.pairs.find((p) => p.leftId === l && p.rightId === r)?.weight ?? Number.NaN;
    expect(weight(0, 0)).toBeGreaterThan(weight(0, 10));
  });

  it('enforces the text budget before any provider call', async () => {
    const backend = create();
    const provider = new FakeProvider();
    await expect(
      runSqlLinkage(LEFT, RIGHT, oneLevelConfig(0.5), backend, { provider, maxTexts: 2 }),
    ).rejects.toThrow(/Embedding budget exceeded/);
    expect(provider.calls).toBe(0);
  });
});

describe('embedding_cosine on the in-memory path', () => {
  it('scores through runPipeline with an embedding provider', async () => {
    const result = await runPipeline(
      [{ title: 'canon camera' }, { title: 'canon sd500' }, { title: 'diagonal' }],
      oneLevelConfig(0.7),
      { embedding: { provider: new FakeProvider() } },
    );
    expect(result.scoredPairs.length).toBeGreaterThan(0);
    expect(result.statistics.totalRecords).toBe(3);
  });

  it('fails loudly without a provider on the in-memory path', async () => {
    await expect(
      runPipeline([{ title: 'a' }, { title: 'a' }], oneLevelConfig(0.5), {}),
    ).rejects.toThrow(/needs embeddings, but no embedding provider/);
  });
});
