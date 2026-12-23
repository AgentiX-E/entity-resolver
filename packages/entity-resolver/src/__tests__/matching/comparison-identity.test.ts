/**
 * Comparison identity: two comparisons may read the same field through
 * different scorers without colliding in level columns or parameter keys.
 *
 * A lexical and a semantic view of one title is the motivating case; before
 * `name` existed the second comparison silently overwrote the first's level
 * column, so the ensemble weighed one view twice and the other not at all.
 */
import { describe, it, expect } from 'vitest';
import { buildComparisonQuery, comparisonKey, generateComparisonVectors } from '../../index.js';
import type { ComparisonSpec } from '../../index.js';

const META = new Map();
const EMBEDDING_SCORER = {
  name: 'test',
  dimensions: 2,
  initialize: () => Promise.resolve(),
  dispose: () => Promise.resolve(),
  embed: (texts: readonly string[]) =>
    Promise.resolve(texts.map((t) => Float32Array.from([t.length % 2, 1]))),
};

describe('comparisonKey', () => {
  it('defaults to the field and prefers an explicit name', () => {
    expect(comparisonKey({ field: 'title' })).toBe('title');
    expect(comparisonKey({ field: 'title', name: 'title_semantic' })).toBe('title_semantic');
  });
});

describe('named comparisons over one field', () => {
  const specs: readonly ComparisonSpec[] = [
    {
      field: 'title',
      name: 'title_lexical',
      scorerName: 'exact',
      levels: [{ label: 'match', isExact: true }],
    },
    {
      field: 'title',
      name: 'title_semantic',
      scorerName: 'embedding_cosine',
      levels: [{ label: 'close', threshold: 0.5 }],
    },
  ];

  it('emits one vector per comparison, identified by name and reading the field', async () => {
    const prepared = await import('../../matching/embedding-cosine.js').then((m) =>
      m.prepareEmbeddingScorer([{ title: 'canon' }, { title: 'canon' }], specs, {
        provider: EMBEDDING_SCORER,
      }),
    );
    const vectors = generateComparisonVectors(
      { title: 'canon' },
      { title: 'canon' },
      specs,
      META,
      undefined,
      prepared!.scorer,
    );
    expect(vectors.map((v) => v.field)).toEqual(['title_lexical', 'title_semantic']);
    expect(vectors[0]!.score).toBe(1);
    expect(vectors[1]!.score).toBeCloseTo(1, 6);
  });

  it('names the SQL columns after the comparison, not the field', () => {
    const sql = buildComparisonQuery({
      comparisons: [
        {
          field: 'title',
          name: 'title_lexical',
          scorerName: 'exact',
          levels: [{ label: 'match', isExact: true }],
        },
        {
          field: 'title',
          name: 'title_semantic',
          scorerName: 'jaro_winkler',
          levels: [{ label: 'close', threshold: 0.8 }],
        },
      ],
    });
    expect(sql).toContain('"title_lexical__level"');
    expect(sql).toContain('"title_semantic__level"');
    expect(sql).not.toContain('"title__level"');
    // The data access still reads the field itself.
    expect(sql).toContain('l."title"');
  });
});
