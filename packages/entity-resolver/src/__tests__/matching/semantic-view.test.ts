/**
 * Shipped semantic-view preset: calibrated ladders and the config builder.
 *
 * The preset exists so a product caller and the benchmark study instantiate
 * the *same* comparison — the measured composite ladder (`title` plus
 * `description`) cannot drift into a copied literal. The tests pin the ladders
 * (descending, distinct, wider in the composed case), the defaults by text
 * width, the validation guards and the run-time composition the spec feeds.
 */
import { describe, it, expect } from 'vitest';
import {
  COMPOSED_SEMANTIC_LEVELS,
  EMBEDDING_COSINE,
  TITLE_SEMANTIC_LEVELS,
  generateComparisonVectors,
  prepareEmbeddingScorer,
  semanticComparisonSpec,
  semanticViewLevels,
  withCompositeSemanticView,
  withSemanticView,
} from '../../index.js';
import type { ComparisonSpec, IEmbeddingProvider } from '../../index.js';

/** Provider that maps a marker word to an axis, so a cosine is exact. */
class MarkerProvider implements IEmbeddingProvider {
  readonly name = 'marker';
  readonly dimensions = 2;

  initialize(): Promise<void> {
    return Promise.resolve();
  }

  embed(texts: readonly string[]): Promise<Float32Array[]> {
    return Promise.resolve(
      texts.map((text) =>
        text.includes('beta')
          ? Float32Array.from([0, 1])
          : text.includes('alpha')
            ? Float32Array.from([1, 0])
            : Float32Array.from([0, 1]),
      ),
    );
  }

  dispose(): Promise<void> {
    return Promise.resolve();
  }
}

describe('semantic view ladders', () => {
  it('ships descending, distinct calibrated ladders', () => {
    for (const ladder of [TITLE_SEMANTIC_LEVELS, COMPOSED_SEMANTIC_LEVELS]) {
      const thresholds = ladder.map((level) => level.threshold);
      expect(thresholds).toEqual([...thresholds].sort((a, b) => b - a));
      expect(new Set(thresholds).size).toBe(thresholds.length);
    }
  });

  it('shifts every composed cut above its title counterpart', () => {
    // Long composite texts embed at higher cosines, so the same cut would
    // collapse the levels; the composed ladder is strictly wider.
    expect(COMPOSED_SEMANTIC_LEVELS.length).toBe(TITLE_SEMANTIC_LEVELS.length);
    for (let i = 0; i < TITLE_SEMANTIC_LEVELS.length; i++) {
      expect(COMPOSED_SEMANTIC_LEVELS[i]!.threshold).toBeGreaterThan(
        TITLE_SEMANTIC_LEVELS[i]!.threshold,
      );
    }
  });

  it('selects the ladder by text width', () => {
    expect(semanticViewLevels(['title'])).toBe(TITLE_SEMANTIC_LEVELS);
    expect(semanticViewLevels(['title', 'description'])).toBe(COMPOSED_SEMANTIC_LEVELS);
  });
});

describe('semanticComparisonSpec', () => {
  it('builds a title-only view with the title ladder and no textFields', () => {
    const spec = semanticComparisonSpec({ field: 'title' });
    expect(spec).toMatchObject({
      field: 'title',
      name: 'title_semantic',
      scorerName: EMBEDDING_COSINE,
    });
    expect(spec.textFields).toBeUndefined();
    expect(spec.levels).toEqual(TITLE_SEMANTIC_LEVELS);
    // The ladder is copied, so a caller editing one spec cannot edit the preset.
    expect(spec.levels).not.toBe(TITLE_SEMANTIC_LEVELS);
  });

  it('composes extra fields in order under the composed ladder', () => {
    const spec = semanticComparisonSpec({ field: 'title', extraFields: ['description'] });
    expect(spec.textFields).toEqual(['title', 'description']);
    expect(spec.levels).toEqual(COMPOSED_SEMANTIC_LEVELS);
  });

  it('accepts an explicit name and ladder', () => {
    const spec = semanticComparisonSpec({
      field: 'name',
      name: 'name_embedding',
      extraFields: ['brand', 'description'],
      levels: [{ label: 'match', threshold: 0.8 }],
    });
    expect(spec).toMatchObject({
      field: 'name',
      name: 'name_embedding',
      textFields: ['name', 'brand', 'description'],
      levels: [{ label: 'match', threshold: 0.8 }],
    });
  });

  it('rejects a blank field or name, a malformed or duplicated field list', () => {
    expect(() => semanticComparisonSpec({ field: '  ' })).toThrow(/field must be a non-empty/);
    expect(() => semanticComparisonSpec({ field: 7 as unknown as string })).toThrow(
      /field must be a non-empty/,
    );
    expect(() => semanticComparisonSpec({ field: 'title', name: ' ' })).toThrow(
      /name must be a non-empty/,
    );
    expect(() =>
      semanticComparisonSpec({ field: 'title', extraFields: 'description' as unknown as string[] }),
    ).toThrow(/extraFields must be an array/);
    expect(() => semanticComparisonSpec({ field: 'title', extraFields: [''] })).toThrow(
      /non-blank field names/,
    );
    expect(() =>
      semanticComparisonSpec({ field: 'title', extraFields: ['description', 'description'] }),
    ).toThrow(/duplicate text field/);
    expect(() => semanticComparisonSpec({ field: 'title', extraFields: ['title'] })).toThrow(
      /duplicate text field/,
    );
    expect(() => semanticComparisonSpec({ field: 'title', levels: [] })).toThrow(
      /levels must be a non-empty/,
    );
  });
});

describe('withSemanticView', () => {
  const base: { comparisons: readonly ComparisonSpec[]; matchThreshold: number } = {
    comparisons: [
      { field: 'title', scorerName: 'idf_cosine', levels: [{ label: 'm', threshold: 0.5 }] },
    ],
    matchThreshold: 0.5,
  };

  it('appends the semantic view without mutating the input config', () => {
    const extended = withSemanticView(base, { field: 'title', extraFields: ['description'] });
    expect(extended).not.toBe(base);
    expect(base.comparisons).toHaveLength(1);
    expect(extended.matchThreshold).toBe(0.5);
    expect(extended.comparisons).toHaveLength(2);
    expect(extended.comparisons.at(-1)).toMatchObject({
      field: 'title',
      name: 'title_semantic',
      scorerName: EMBEDDING_COSINE,
      textFields: ['title', 'description'],
      levels: COMPOSED_SEMANTIC_LEVELS,
    });
  });

  it('keeps the lexical and semantic views distinct on one field', () => {
    const extended = withSemanticView(base, { field: 'title' });
    const keys = extended.comparisons.map((c) => c.name ?? c.field);
    expect(keys).toEqual(['title', 'title_semantic']);
  });

  it('refuses a duplicate comparison key or a malformed config', () => {
    const once = withSemanticView(base, { field: 'title' });
    expect(() => withSemanticView(once, { field: 'title' })).toThrow(
      /already has a comparison named "title_semantic"/,
    );
    expect(() => withSemanticView(base, { field: 'title', name: 'title' })).toThrow(
      /already has a comparison named "title"/,
    );
    expect(() => withSemanticView(null as unknown as typeof base, { field: 'title' })).toThrow(
      /must carry a comparisons array/,
    );
    expect(() => withSemanticView({} as unknown as typeof base, { field: 'title' })).toThrow(
      /must carry a comparisons array/,
    );
  });

  it('feeds the composed text and ladder into the pipeline vector output', async () => {
    const config = withSemanticView(
      {
        comparisons: [
          { field: 'title', scorerName: 'exact', levels: [{ label: 'same', isExact: true }] },
        ],
      },
      { field: 'title', extraFields: ['description'] },
    );
    const records = [
      { title: 'alpha', description: 'alpha body' },
      { title: 'alpha', description: 'beta body' },
    ];
    const prepared = await prepareEmbeddingScorer(records, config.comparisons, {
      provider: new MarkerProvider(),
    });
    const vectors = generateComparisonVectors(
      records[0]!,
      records[1]!,
      config.comparisons,
      new Map(),
      undefined,
      prepared!.scorer,
    );
    const semantic = vectors[1]!;
    expect(semantic.field).toBe('title_semantic');
    expect(semantic.scorer).toBe(EMBEDDING_COSINE);
    // The titles are identical; only the composed text separates the offers:
    // "alpha alpha body" and "alpha beta body" sit on orthogonal axes, so the
    // composite cosine is 0 and falls below every composite cut.
    expect(semantic.score).toBe(0);
    expect(semantic.level).toBe('not_match');
    // The lexical exact comparison still sees the same title.
    expect(vectors[0]).toMatchObject({ field: 'title', level: 'same' });
  });
});

describe('withCompositeSemanticView', () => {
  const base: { comparisons: readonly ComparisonSpec[]; matchThreshold: number } = {
    comparisons: [
      { field: 'title', scorerName: 'idf_cosine', levels: [{ label: 'm', threshold: 0.5 }] },
    ],
    matchThreshold: 0.5,
  };

  it('appends the measured composite view with the shipped defaults', () => {
    const extended = withCompositeSemanticView(base);
    expect(extended).not.toBe(base);
    expect(base.comparisons).toHaveLength(1);
    expect(extended.comparisons).toHaveLength(2);
    expect(extended.comparisons.at(-1)).toEqual(
      semanticComparisonSpec({ field: 'title', extraFields: ['description'] }),
    );
    expect(extended.comparisons.at(-1)).toMatchObject({
      field: 'title',
      name: 'title_semantic',
      scorerName: EMBEDDING_COSINE,
      textFields: ['title', 'description'],
      levels: COMPOSED_SEMANTIC_LEVELS,
    });
  });

  it('accepts explicit field, companion, name and ladder overrides', () => {
    const extended = withCompositeSemanticView(base, {
      field: 'name',
      extraFields: ['brand'],
      name: 'name_semantic',
      levels: [{ label: 'strong', threshold: 0.9 }],
    });
    expect(extended.comparisons.at(-1)).toMatchObject({
      field: 'name',
      name: 'name_semantic',
      textFields: ['name', 'brand'],
      levels: [{ label: 'strong', threshold: 0.9 }],
    });
  });

  it('rejects malformed options and propagates config validation', () => {
    for (const bad of [null, [], 'options', 3]) {
      expect(() => withCompositeSemanticView(base, bad as never)).toThrow(
        /options must be an object/,
      );
    }
    expect(() => withCompositeSemanticView(null as unknown as typeof base)).toThrow(
      /must carry a comparisons array/,
    );
    const once = withCompositeSemanticView(base);
    expect(() => withCompositeSemanticView(once)).toThrow(
      /already has a comparison named "title_semantic"/,
    );
  });
});
