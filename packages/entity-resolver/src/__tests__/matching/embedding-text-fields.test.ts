/**
 * Composed-text embedding comparisons: a semantic view over several fields.
 *
 * Product titles alone miss the offer whose description carries the identity;
 * concatenating the configured fields gives the encoder both. The tests pin the
 * three places that must agree on the composed text — preparation, JavaScript
 * scoring and the SQL vector table — plus the configuration guards and the
 * serialized round trip.
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  EMBEDDING_COSINE,
  deserializeModel,
  embeddingSourceText,
  embeddingTextFields,
  generateComparisonVectors,
  prepareEmbeddingScorer,
  runSqlLinkage,
  serializeModel,
  validateComparisonTextFields,
} from '../../index.js';
import type { ComparisonSpec, IEmbeddingProvider } from '../../index.js';
import { NodeDuckDBBackend } from '../../node/duckdb-backend.js';

const COMPOSITE_SPEC: ComparisonSpec = {
  field: 'title',
  name: 'title_semantic',
  scorerName: EMBEDDING_COSINE,
  textFields: ['title', 'description'],
  levels: [
    { label: 'strong', threshold: 0.95 },
    { label: 'weak', threshold: 0.5 },
  ],
};

/** Deterministic provider: the composed text decides the vector exactly. */
class TextProvider implements IEmbeddingProvider {
  readonly name = 'composed-test';
  readonly dimensions = 3;
  readonly seen: string[] = [];

  initialize(): Promise<void> {
    return Promise.resolve();
  }

  embed(texts: readonly string[]): Promise<Float32Array[]> {
    this.seen.push(...texts);
    return Promise.resolve(
      texts.map((text) => {
        if (text.includes('first')) return Float32Array.from([1, 0, 0]);
        if (text.includes('second')) return Float32Array.from([0, 1, 0]);
        if (text.startsWith('alpha')) return Float32Array.from([1, 0, 0]);
        if (text.startsWith('beta')) return Float32Array.from([0, 1, 0]);
        return Float32Array.from([0, 0, 1]);
      }),
    );
  }

  dispose(): Promise<void> {
    return Promise.resolve();
  }
}

describe('composing text for a text-fitted comparison', () => {
  it('defaults to the comparison field alone', () => {
    expect(embeddingTextFields({ field: 'title' })).toEqual(['title']);
    expect(embeddingTextFields({ field: 'title', textFields: ['title', 'brand'] })).toEqual([
      'title',
      'brand',
    ]);
  });

  it('trims values, skips blanks and joins with single spaces in order', () => {
    const record = { title: '  Canon SD500  ', description: '   ', brand: 'Canon' };
    expect(embeddingSourceText(record, ['title', 'description', 'brand'])).toBe(
      'Canon SD500 Canon',
    );
    expect(
      embeddingSourceText({ title: null, description: ' only ' }, ['title', 'description']),
    ).toBe('only');
    expect(embeddingSourceText({ title: '   ' }, ['title'])).toBe('');
  });

  it('embeds the composed text and separates equal titles by description', async () => {
    const provider = new TextProvider();
    const records = [
      { title: 'alpha camera', description: 'first' },
      { title: 'alpha camera', description: 'second' },
      { title: 'alpha camera', description: '' },
    ];
    const prepared = await prepareEmbeddingScorer(records, [COMPOSITE_SPEC], { provider });
    expect(prepared).toBeDefined();
    expect(provider.seen).toEqual(['alpha camera first', 'alpha camera second', 'alpha camera']);
    const scorer = prepared!.scorer;
    // Same title, different description -> orthogonal vectors -> cosine 0.
    expect(scorer.score('title', 'alpha camera first', 'alpha camera second')).toBeCloseTo(0, 6);
    // A blank description composes to the title, which shares the leading word.
    expect(scorer.score('title', 'alpha camera first', 'alpha camera')).toBeCloseTo(1, 6);
    expect(scorer.textOf('title', records[0]!)).toBe('alpha camera first');
    expect(prepared!.stats.embedded).toBe(3);
    expect(prepared!.stats.texts).toBe(3);
  });

  it('reuses cached vectors for a composed text that did not change', async () => {
    const cache = new Map<string, Float32Array>();
    const provider = new TextProvider();
    const records = [{ title: 'alpha', description: 'kept' }];
    await prepareEmbeddingScorer(records, [COMPOSITE_SPEC], { provider, cache });
    await prepareEmbeddingScorer(records, [COMPOSITE_SPEC], { provider, cache });
    expect(provider.seen).toEqual(['alpha kept']);

    // Changing a source field changes the key, so the new text is embedded.
    await prepareEmbeddingScorer([{ title: 'alpha', description: 'changed' }], [COMPOSITE_SPEC], {
      provider,
      cache,
    });
    expect(provider.seen).toEqual(['alpha kept', 'alpha changed']);
  });
});

describe('scoring a composed comparison', () => {
  it('scores and classifies pairs from the composed text on the JavaScript path', async () => {
    const provider = new TextProvider();
    const left = [
      { title: 'alpha camera', description: 'body' },
      { title: 'alpha camera', description: 'beta' },
      { title: '', description: '' },
    ];
    const right = [
      { title: 'alpha camera', description: 'body' },
      { title: 'alpha camera', description: 'body' },
      { title: 'alpha camera', description: 'body' },
    ];
    const prepared = await prepareEmbeddingScorer([...left, ...right], [COMPOSITE_SPEC], {
      provider,
    });
    const scorer = prepared!.scorer;
    const vectorOf = (a: Record<string, unknown>, b: Record<string, unknown>) =>
      generateComparisonVectors(a, b, [COMPOSITE_SPEC], new Map(), undefined, scorer)[0]!;

    const exact = vectorOf(left[0]!, right[0]!);
    expect(exact.score).toBeCloseTo(1, 6);
    expect(exact.level).toBe('strong');
    expect(exact.field).toBe('title_semantic');

    // "alpha camera beta" starts with alpha just like the partner: still 1.
    expect(vectorOf(left[1]!, right[1]!).level).toBe('strong');

    // Both source fields blank: the comparison is missing rather than scored.
    expect(vectorOf(left[2]!, right[0]!)).toMatchObject({ score: 0, level: 'missing' });
  });

  it('keeps a blank-description pair observable when the title matched', async () => {
    const provider = new TextProvider();
    const prepared = await prepareEmbeddingScorer(
      [
        { title: 'alpha', description: '' },
        { title: 'alpha', description: 'body' },
      ],
      [COMPOSITE_SPEC],
      { provider },
    );
    // The blank description collapses to the title; both start with alpha.
    expect(prepared!.stats.texts).toBe(2);
    expect(provider.seen).toEqual(['alpha', 'alpha body']);
  });
});

describe('textFields validation', () => {
  it('accepts the option only on embedding comparisons', () => {
    expect(() => {
      validateComparisonTextFields(COMPOSITE_SPEC);
    }).not.toThrow();
    expect(() => {
      validateComparisonTextFields({
        field: 'title',
        scorerName: 'idf_cosine',
        textFields: ['title', 'description'],
        levels: [{ label: 'match', threshold: 0.9 }],
      });
    }).toThrow(/does not read text embeddings/);
  });

  it('rejects empty, blank and duplicated source fields', () => {
    expect(() => {
      validateComparisonTextFields({ ...COMPOSITE_SPEC, textFields: [] });
    }).toThrow(/at least one text field/);
    expect(() => {
      validateComparisonTextFields({ ...COMPOSITE_SPEC, textFields: ['title', ' '] });
    }).toThrow(/empty text field name/);
    expect(() => {
      validateComparisonTextFields({ ...COMPOSITE_SPEC, textFields: ['title', 'title'] });
    }).toThrow(/lists a text field twice/);
  });

  it('rejects textFields on a non-embedding comparison through both paths', async () => {
    const spec = {
      field: 'title',
      scorerName: 'idf_cosine',
      textFields: ['title', 'description'],
      levels: [{ label: 'match', threshold: 0.9 }],
    } as ComparisonSpec;
    await expect(
      prepareEmbeddingScorer([{ title: 'x' }], [spec], { provider: new TextProvider() }),
    ).rejects.toThrow(/does not read text embeddings/);
    expect(() =>
      generateComparisonVectors(
        { title: 'x' },
        { title: 'x' },
        [spec],
        new Map(),
        undefined,
        undefined,
      ),
    ).toThrow(/does not read text embeddings/);
  });

  it('rejects conflicting textFields for the same field', async () => {
    const second: ComparisonSpec = {
      field: 'title',
      name: 'title_semantic_alt',
      scorerName: EMBEDDING_COSINE,
      textFields: ['title'],
      levels: [{ label: 'match', threshold: 0.9 }],
    };
    await expect(
      prepareEmbeddingScorer([{ title: 'x', description: 'y' }], [COMPOSITE_SPEC, second], {
        provider: new TextProvider(),
      }),
    ).rejects.toThrow(/conflicting textFields/);
  });
});

describe('textFields persistence', () => {
  const params = {
    lambda: 0.5,
    mProbabilities: new Map([['title_semantic:strong', 0.9]]),
    uProbabilities: new Map([['title_semantic:strong', 0.1]]),
  };
  const emResult = {
    parameters: params,
    iterations: 2,
    converged: true,
    logLikelihood: -1,
    logLikelihoodHistory: [-1],
    posteriors: [0.5],
  };
  const blocking = { passes: [{ fields: ['title'], transforms: ['lowercase'] as const }] };

  it('round-trips the source fields through JSON', () => {
    const json = serializeModel(emResult, [COMPOSITE_SPEC], blocking, 0.5);
    const parsed = JSON.parse(json) as { comparisons: { textFields?: string[] }[] };
    expect(parsed.comparisons[0]?.textFields).toEqual(['title', 'description']);
    const restored = deserializeModel(json);
    expect(restored.valid).toBe(true);
    expect(restored.model?.comparisons[0]?.textFields).toEqual(['title', 'description']);
  });

  it('reports a malformed textFields payload as invalid instead of loading it', () => {
    const json = serializeModel(emResult, [COMPOSITE_SPEC], blocking, 0.5);
    for (const broken of [[], ['title', 7], ['  '], 'title']) {
      const payload = JSON.parse(json) as { comparisons: { textFields?: unknown }[] };
      payload.comparisons[0]!.textFields = broken;
      const result = deserializeModel(JSON.stringify(payload));
      expect(result.valid).toBe(false);
      expect(result.errors.join(' ')).toContain('textFields');
    }
  });
});

describe('composed comparison on DuckDB', () => {
  const backends: NodeDuckDBBackend[] = [];
  afterEach(async () => {
    for (const backend of backends.splice(0)) await backend.close();
  });

  it('scores a description-only identity match as strong and the sibling as not', async () => {
    // Each entity gets its own orthogonal axis from its description; the title
    // is identical for all of them, so only the composed text separates them.
    class OneHotProvider implements IEmbeddingProvider {
      readonly name = 'one-hot-composed';
      readonly dimensions = 8;
      initialize(): Promise<void> {
        return Promise.resolve();
      }
      embed(texts: readonly string[]): Promise<Float32Array[]> {
        return Promise.resolve(
          texts.map((text) => {
            const match = /unit-(\d+)/.exec(text);
            const axis = match === null ? 7 : Number(match[1]);
            const vector = new Float32Array(8);
            vector[axis] = 1;
            return vector;
          }),
        );
      }
      dispose(): Promise<void> {
        return Promise.resolve();
      }
    }
    const make = (prefix: string) =>
      Array.from({ length: 8 }, (_, i) => ({
        id: `${prefix}${i}`,
        title: 'alpha product',
        description: `unit-${i}`,
      }));
    const left = make('l');
    const right = make('r');
    const config = {
      comparisons: [
        {
          field: 'title',
          name: 'title_semantic',
          scorerName: EMBEDDING_COSINE,
          textFields: ['title', 'description'],
          levels: [
            { label: 'strong', threshold: 0.9 },
            { label: 'weak', threshold: 0.1 },
          ],
        },
      ],
      blocking: {
        passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }],
      },
      matchThreshold: 0.5,
    } as const;
    const backend = new NodeDuckDBBackend(':memory:');
    backends.push(backend);
    const result = await runSqlLinkage(left, right, config, backend, {
      provider: new OneHotProvider(),
    });
    const weights = new Map(result.pairs.map((p) => [`${p.leftId}:${p.rightId}`, p.weight]));
    expect(weights.size).toBe(64);
    // Same description composes identical text -> cosine 1 -> strong; a sibling
    // differs only in the description -> orthogonal -> no evidence.
    expect(weights.get('0:0')).toBeGreaterThan(weights.get('0:1')!);
    expect(weights.get('7:7')).toBeGreaterThan(weights.get('7:0')!);
  });

  it('treats a blank title with a description as present on the SQL path', async () => {
    class AxisProvider implements IEmbeddingProvider {
      readonly name = 'axis-composed';
      readonly dimensions = 4;
      initialize(): Promise<void> {
        return Promise.resolve();
      }
      embed(texts: readonly string[]): Promise<Float32Array[]> {
        return Promise.resolve(
          texts.map((text) => {
            const match = /unit-(\d+)/.exec(text);
            const vector = new Float32Array(4);
            vector[match === null ? 3 : Number(match[1])] = 1;
            return vector;
          }),
        );
      }
      dispose(): Promise<void> {
        return Promise.resolve();
      }
    }
    const make = (prefix: string) =>
      Array.from({ length: 4 }, (_, i) => ({
        id: `${prefix}${i}`,
        title: i % 2 === 0 ? '' : '  ',
        description: `unit-${i === 0 ? 0 : i < 2 ? 0 : i}`,
      }));
    const left = make('l');
    const right = make('r');
    const config = {
      comparisons: [
        {
          field: 'title',
          name: 'title_semantic',
          scorerName: EMBEDDING_COSINE,
          textFields: ['title', 'description'],
          levels: [
            { label: 'identical', isExact: true },
            { label: 'strong', threshold: 0.9 },
            { label: 'weak', threshold: 0.1 },
          ],
        },
      ],
      blocking: {
        passes: [{ fields: ['description'], transforms: ['lowercase'], strategy: 'token' }],
      },
      matchThreshold: 0.5,
    } as const;
    const backend = new NodeDuckDBBackend(':memory:');
    backends.push(backend);
    const result = await runSqlLinkage(left, right, config, backend, {
      provider: new AxisProvider(),
    });
    const weights = new Map(result.pairs.map((p) => [`${p.leftId}:${p.rightId}`, p.weight]));
    // Every record has a description, so no pair is missing despite blank
    // titles: the identical pair reaches the exact level and outscores the
    // sibling whose description points at another axis.
    expect(weights.size).toBe(16);
    expect(weights.get('0:1')).toBeGreaterThan(weights.get('0:2')!);
  });
});
