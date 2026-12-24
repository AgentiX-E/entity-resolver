/**
 * Embedding-fitted cosine comparison: provider-agnostic preparation, cost
 * guards, cache behaviour and the cosine itself.
 *
 * A hidden dependence on a vendor model or an environment variable would make
 * the leaderboard unreproducible, and a silent 0 would make a missing provider
 * look like "no evidence". Every test here is therefore about the contract at
 * the boundary: what gets sent to the provider, what does not, and what the
 * scorer returns for the pair.
 */
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_EMBEDDING_BATCH,
  DEFAULT_EMBEDDING_MAX_TEXTS,
  EMBEDDING_COSINE,
  embeddingCacheKey,
  prepareEmbeddingScorer,
  requiresEmbedding,
} from '../../matching/embedding-cosine.js';
import type { EmbeddingCosineScorer } from '../../matching/embedding-cosine.js';
import type { IEmbeddingProvider } from '../../interfaces/IEmbeddingProvider.js';
import { generateComparisonVectors } from '../../matching/comparison.js';
import type { ComparisonSpec } from '../../matching/comparison.js';

/** Fixed vocabulary so cosine values are exact and hand-checkable. */
const VECTORS: Readonly<Record<string, readonly number[]>> = {
  'canon camera': [1, 0, 0],
  'canon sd500': [1, 0, 0],
  'nikon camera': [0, 1, 0],
  opposite: [-1, 0, 0],
  scaled: [3, 0, 0],
  zeroish: [0, 0, 0],
  diagonal: [1, 1, 0],
};

/** Deterministic stand-in for a model; records every batch it is asked for. */
class FakeProvider implements IEmbeddingProvider {
  readonly name = 'fake-provider';
  readonly dimensions: number;
  readonly calls: string[][] = [];
  initCalls = 0;
  private readonly table: Readonly<Record<string, readonly number[]>>;

  constructor(table: Readonly<Record<string, readonly number[]>> = VECTORS, dimensions = 3) {
    this.table = table;
    this.dimensions = dimensions;
  }

  initialize(): Promise<void> {
    this.initCalls++;
    return Promise.resolve();
  }

  embed(texts: readonly string[]): Promise<Float32Array[]> {
    this.calls.push([...texts]);
    return Promise.resolve(texts.map((text) => Float32Array.from(this.table[text] ?? [0, 0, 1])));
  }

  dispose(): Promise<void> {
    return Promise.resolve();
  }
}

const EMBEDDING_SPEC: ComparisonSpec = {
  field: 'title',
  scorerName: EMBEDDING_COSINE,
  levels: [
    { label: 'strong', threshold: 0.9 },
    { label: 'weak', threshold: 0.4 },
  ],
};

describe('requiresEmbedding', () => {
  it('recognises the embedding scorer and nothing else', () => {
    expect(requiresEmbedding(EMBEDDING_COSINE)).toBe(true);
    expect(requiresEmbedding('idf_cosine')).toBe(false);
    expect(requiresEmbedding('exact')).toBe(false);
  });
});

describe('prepareEmbeddingScorer', () => {
  it('returns undefined and never touches the provider when no comparison needs embeddings', async () => {
    const provider = new FakeProvider();
    const result = await prepareEmbeddingScorer(
      [{ title: 'canon camera' }],
      [{ field: 'title', scorerName: 'exact', levels: [{ label: 'm', isExact: true }] }],
      { provider },
    );
    expect(result).toBeUndefined();
    expect(provider.calls).toEqual([]);
    expect(provider.initCalls).toBe(0);
  });

  it('throws when a comparison needs embeddings and no options were given', async () => {
    await expect(
      prepareEmbeddingScorer([{ title: 'a' }], [EMBEDDING_SPEC], undefined),
    ).rejects.toThrow(/needs embeddings, but no embedding provider/);
  });

  it('embeds each distinct trimmed text once and reports the cost', async () => {
    const provider = new FakeProvider();
    const prepared = await prepareEmbeddingScorer(
      [
        { title: 'canon camera' },
        { title: '  canon camera  ' },
        { title: 'nikon camera' },
        { title: '   ' },
        { title: null },
        {},
      ],
      [EMBEDDING_SPEC, EMBEDDING_SPEC],
      { provider },
    );
    expect(prepared).toBeDefined();
    expect(provider.initCalls).toBe(1);
    expect(provider.calls).toEqual([['canon camera', 'nikon camera']]);
    expect(prepared!.stats).toEqual({
      fields: ['title'],
      texts: 2,
      embedded: 2,
      cacheHits: 0,
      dimensions: 3,
    });
    expect(prepared!.scorer.fields).toEqual(['title']);
  });

  it('keeps the same text in two fields as two entries', async () => {
    const provider = new FakeProvider();
    const prepared = await prepareEmbeddingScorer(
      [{ title: 'canon camera', description: 'canon camera' }],
      [EMBEDDING_SPEC, { field: 'description', scorerName: EMBEDDING_COSINE, levels: [] }],
      { provider },
    );
    expect(provider.calls).toEqual([['canon camera', 'canon camera']]);
    expect(prepared!.stats.texts).toBe(2);
    expect(prepared!.stats.fields).toEqual(['title', 'description']);
  });

  it('produces no vectors and no provider call when every value is blank', async () => {
    const provider = new FakeProvider();
    const prepared = await prepareEmbeddingScorer([{ title: '  ' }, {}], [EMBEDDING_SPEC], {
      provider,
    });
    expect(prepared).toBeDefined();
    expect(prepared!.stats).toMatchObject({ texts: 0, embedded: 0 });
    expect(provider.calls).toEqual([]);
    expect(provider.initCalls).toBe(0);
  });

  it('reads the cache before calling the provider and fills it afterwards', async () => {
    const provider = new FakeProvider();
    const cache = new Map<string, Float32Array>();
    const first = await prepareEmbeddingScorer([{ title: 'canon camera' }], [EMBEDDING_SPEC], {
      provider,
      cache,
    });
    expect(first!.stats).toMatchObject({ embedded: 1, cacheHits: 0 });
    expect(cache.has(embeddingCacheKey('fake-provider', 'title', 'canon camera'))).toBe(true);

    const second = await prepareEmbeddingScorer(
      [{ title: 'canon camera' }, { title: 'nikon camera' }],
      [EMBEDDING_SPEC],
      { provider, cache },
    );
    expect(second!.stats).toMatchObject({ embedded: 1, cacheHits: 1, texts: 2 });
    expect(provider.calls).toEqual([['canon camera'], ['nikon camera']]);
  });

  it('touches neither provider nor initialize when every text is cached', async () => {
    const provider = new FakeProvider();
    const cache = new Map<string, Float32Array>([
      [embeddingCacheKey('fake-provider', 'title', 'canon camera'), Float32Array.from([1, 0, 0])],
    ]);
    const prepared = await prepareEmbeddingScorer([{ title: 'canon camera' }], [EMBEDDING_SPEC], {
      provider,
      cache,
    });
    expect(prepared!.stats).toMatchObject({ embedded: 0, cacheHits: 1 });
    expect(provider.calls).toEqual([]);
    expect(provider.initCalls).toBe(0);
  });

  it('aborts before spending when the pending texts exceed maxTexts', async () => {
    const provider = new FakeProvider();
    const records = [{ title: 'canon camera' }, { title: 'nikon camera' }, { title: 'diagonal' }];
    await expect(
      prepareEmbeddingScorer(records, [EMBEDDING_SPEC], { provider, maxTexts: 2 }),
    ).rejects.toThrow(/Embedding budget exceeded: 3 distinct texts.*maxTexts is 2/);
    expect(provider.calls).toEqual([]);
    expect(provider.initCalls).toBe(0);
  });

  it('allows a run that lands exactly on the budget', async () => {
    const provider = new FakeProvider();
    const prepared = await prepareEmbeddingScorer(
      [{ title: 'canon camera' }, { title: 'nikon camera' }],
      [EMBEDDING_SPEC],
      { provider, maxTexts: 2 },
    );
    expect(prepared!.stats.embedded).toBe(2);
  });

  it('splits work into batches of the requested size', async () => {
    const provider = new FakeProvider();
    const records = ['a', 'b', 'c', 'd', 'e'].map((title) => ({ title }));
    const prepared = await prepareEmbeddingScorer(records, [EMBEDDING_SPEC], {
      provider,
      batchSize: 2,
    });
    expect(provider.calls).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
    expect(prepared!.stats.embedded).toBe(5);
  });

  it('defaults to the documented budget and batch constants', () => {
    expect(DEFAULT_EMBEDDING_MAX_TEXTS).toBe(4096);
    expect(DEFAULT_EMBEDDING_BATCH).toBe(64);
  });

  it('refuses a non-positive batch size', async () => {
    const provider = new FakeProvider();
    await expect(
      prepareEmbeddingScorer([{ title: 'a' }], [EMBEDDING_SPEC], { provider, batchSize: 0 }),
    ).rejects.toThrow(/batchSize must be a positive integer/);
    expect(provider.calls).toEqual([]);
  });

  it('refuses a provider that declares an invalid width', async () => {
    const provider = new FakeProvider(VECTORS, 0);
    await expect(
      prepareEmbeddingScorer([{ title: 'a' }], [EMBEDDING_SPEC], { provider }),
    ).rejects.toThrow(/invalid dimension: 0/);
  });

  it('refuses a provider that returns the wrong number of vectors', async () => {
    const provider = new FakeProvider();
    provider.embed = (texts) =>
      Promise.resolve(texts.slice(1).map(() => Float32Array.from([1, 0, 0])));
    await expect(
      prepareEmbeddingScorer([{ title: 'a' }, { title: 'b' }], [EMBEDDING_SPEC], { provider }),
    ).rejects.toThrow(/returned 1 vectors for 2 texts/);
  });

  it('refuses a provider that returns the wrong width', async () => {
    const provider = new FakeProvider();
    provider.embed = () => Promise.resolve([Float32Array.from([1, 0])]);
    await expect(
      prepareEmbeddingScorer([{ title: 'a' }], [EMBEDDING_SPEC], { provider }),
    ).rejects.toThrow(/2-dimensional vector for a 3-dimensional model/);
  });

  it('validates cached vector widths too', async () => {
    const provider = new FakeProvider();
    const cache = new Map<string, Float32Array>([
      [embeddingCacheKey('fake-provider', 'title', 'canon camera'), Float32Array.from([1, 0])],
    ]);
    await expect(
      prepareEmbeddingScorer([{ title: 'canon camera' }], [EMBEDDING_SPEC], { provider, cache }),
    ).rejects.toThrow(/2-dimensional vector for a 3-dimensional model/);
  });
});

describe('EmbeddingCosineScorer.score', () => {
  const setup = async (
    records: readonly Record<string, unknown>[] = [
      { title: 'canon camera' },
      { title: 'canon sd500' },
      { title: 'nikon camera' },
      { title: 'opposite' },
      { title: 'scaled' },
      { title: 'zeroish' },
      { title: 'diagonal' },
    ],
  ): Promise<EmbeddingCosineScorer> => {
    const prepared = await prepareEmbeddingScorer(records, [EMBEDDING_SPEC], {
      provider: new FakeProvider(),
    });
    return prepared!.scorer;
  };

  it('returns 1 for equal directions, even at different lengths', async () => {
    const scorer = await setup();
    expect(scorer.score('title', 'canon camera', 'canon sd500')).toBeCloseTo(1, 6);
    expect(scorer.score('title', 'canon camera', 'scaled')).toBeCloseTo(1, 6);
    expect(scorer.score('title', 'canon camera', 'canon camera')).toBeCloseTo(1, 6);
  });

  it('returns 0 for orthogonal vectors and -1 for opposite ones', async () => {
    const scorer = await setup();
    expect(scorer.score('title', 'canon camera', 'nikon camera')).toBeCloseTo(0, 6);
    expect(scorer.score('title', 'canon camera', 'opposite')).toBeCloseTo(-1, 6);
  });

  it('computes a cosine in between', async () => {
    const scorer = await setup();
    // [1,0,0] · [1,1,0] / (1 * sqrt(2))
    expect(scorer.score('title', 'canon camera', 'diagonal')).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('returns 0 for a zero-norm vector, a blank value and an unseen text', async () => {
    const scorer = await setup();
    expect(scorer.score('title', 'zeroish', 'canon camera')).toBe(0);
    expect(scorer.score('title', '   ', 'canon camera')).toBe(0);
    expect(scorer.score('title', 'canon camera', 'never embedded')).toBe(0);
  });

  it('throws for a field that was never prepared', async () => {
    const scorer = await setup();
    expect(() => scorer.score('description', 'a', 'b')).toThrow(/no embeddings were prepared/);
    expect(() => scorer.vectorOf('description', 'a')).toThrow(/no embeddings were prepared/);
  });

  it('exposes the prepared vector and its norm, and undefined for a blank value', async () => {
    const scorer = await setup();
    const vector = scorer.vectorOf('title', 'scaled');
    expect(vector).toBeDefined();
    expect(Array.from(vector!.values)).toEqual([3, 0, 0]);
    expect(vector!.norm).toBe(3);
    expect(scorer.vectorOf('title', '  ')).toBeUndefined();
    expect(scorer.vectorOf('title', null)).toBeUndefined();
  });

  it('builds cache keys from provider, field and text', () => {
    expect(embeddingCacheKey('p', 'f', 't')).toBe('p\u0000f\u0000t');
  });
});

describe('generateComparisonVectors with an embedding-fitted comparison', () => {
  const META = new Map();

  it('routes the comparison through the prepared scorer', async () => {
    const prepared = await prepareEmbeddingScorer(
      [{ title: 'canon camera' }, { title: 'canon sd500' }],
      [EMBEDDING_SPEC],
      { provider: new FakeProvider() },
    );
    const [vector] = generateComparisonVectors(
      { title: 'canon camera' },
      { title: 'canon sd500' },
      [EMBEDDING_SPEC],
      META,
      undefined,
      prepared!.scorer,
    );
    expect(vector!.score).toBeCloseTo(1, 6);
    expect(vector!.level).toBe('strong');
    expect(vector!.scorer).toBe(EMBEDDING_COSINE);
  });

  it('throws when the pipeline did not prepare embeddings', () => {
    expect(() =>
      generateComparisonVectors({ title: 'a' }, { title: 'b' }, [EMBEDDING_SPEC], META),
    ).toThrow(/needs embeddings, but the pipeline did not prepare any/);
  });

  it('treats a missing value as no evidence without calling the scorer', async () => {
    const prepared = await prepareEmbeddingScorer([{ title: 'canon camera' }], [EMBEDDING_SPEC], {
      provider: new FakeProvider(),
    });
    const [vector] = generateComparisonVectors(
      { title: '' },
      { title: 'canon camera' },
      [EMBEDDING_SPEC],
      META,
      undefined,
      prepared!.scorer,
    );
    expect(vector!.score).toBe(0);
    expect(vector!.level).toBe('missing');
  });
});
