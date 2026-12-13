/**
 * Comparison vectors: routing a corpus-fitted spec to the corpus, and failing
 * loudly when there is none.
 *
 * A silent 0 for every pair would look like "this field never agrees", which is
 * indistinguishable from a corpus that genuinely shares no vocabulary — and it
 * would be reported as a benchmark result rather than as a mistake.
 */
import { describe, it, expect } from 'vitest';
import { generateComparisonVectors } from '../../matching/comparison.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
import { buildCorpusStatistics, IdfCosineScorer } from '../../matching/corpus-stats.js';

const SPECS: readonly ComparisonSpec[] = [
  {
    field: 'name',
    scorerName: 'idf_cosine',
    levels: [
      { label: 'strong', threshold: 0.9 },
      { label: 'weak', threshold: 0.3 },
    ],
  },
];

const META = new Map();

const CORPUS = [
  { name: 'Canon PowerShot SD500' },
  { name: 'Canon SD500 battery' },
  { name: 'Nikon D40' },
];

describe('generateComparisonVectors with a corpus-fitted comparison', () => {
  it('scores through the corpus and assigns the matching level', () => {
    const corpus = new IdfCosineScorer(buildCorpusStatistics(CORPUS, ['name']));
    const [vector] = generateComparisonVectors(
      { name: 'Canon SD500' },
      { name: 'canon sd500' },
      SPECS,
      META,
      corpus,
    );

    expect(vector).toBeDefined();
    // Identical token sets are a cosine of 1 up to floating point; the level
    // ladder is what turns the value into evidence.
    expect(vector!.score).toBeCloseTo(1, 12);
    expect(vector!.level).toBe('strong');
    expect(vector!.scorer).toBe('idf_cosine');
  });

  it('assigns not_match when the values share nothing', () => {
    const corpus = new IdfCosineScorer(buildCorpusStatistics(CORPUS, ['name']));
    const [vector] = generateComparisonVectors(
      { name: 'Nikon D40' },
      { name: 'Canon SD500' },
      SPECS,
      META,
      corpus,
    );
    expect(vector!.score).toBe(0);
    expect(vector!.level).toBe('not_match');
  });

  it('throws when the pipeline forgot to build corpus statistics', () => {
    expect(() => generateComparisonVectors({ name: 'a' }, { name: 'b' }, SPECS, META)).toThrow(
      /needs corpus statistics/,
    );
  });

  it('still routes stateless scorers through the registry', () => {
    const [vector] = generateComparisonVectors(
      { name: 'canon' },
      { name: 'canon' },
      [{ field: 'name', scorerName: 'exact', levels: [{ label: 'match', isExact: true }] }],
      META,
    );
    expect(vector!.score).toBe(1);
    expect(vector!.level).toBe('match');
  });
});
