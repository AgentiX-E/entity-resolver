/**
 * Corpus-fitted token similarity: the statistics, the arithmetic, and the
 * failure modes.
 *
 * The claim under test is narrow and falsifiable: weighting a token by how rare
 * it is in the corpus makes a shared rare token count for more than a shared
 * common one, and everything else follows from that.
 */
import { describe, it, expect } from 'vitest';
import {
  buildCorpusStatistics,
  CORPUS_SCORERS,
  IDF_COSINE,
  IdfCosineScorer,
  inverseDocumentFrequency,
  requiresCorpus,
} from '../../matching/corpus-stats.js';

describe('inverseDocumentFrequency', () => {
  it('is log((N + 1) / (df + 0.5))', () => {
    expect(inverseDocumentFrequency(4, 10)).toBeCloseTo(Math.log(11 / 4.5), 12);
    expect(inverseDocumentFrequency(0, 10)).toBeCloseTo(Math.log(11 / 0.5), 12);
  });

  it('stays positive when a token appears in every document', () => {
    // A weight of exactly zero would make the token invisible rather than
    // merely uninformative, and a cosine with no weights is undefined.
    expect(inverseDocumentFrequency(10, 10)).toBeGreaterThan(0);
  });

  it('decreases as a token becomes more common', () => {
    const rare = inverseDocumentFrequency(1, 100);
    const common = inverseDocumentFrequency(90, 100);
    expect(rare).toBeGreaterThan(common);
  });

  it('is defined for an empty corpus', () => {
    expect(Number.isFinite(inverseDocumentFrequency(0, 0))).toBe(true);
  });
});

describe('buildCorpusStatistics', () => {
  const records = [
    { name: 'Canon SD500' },
    { name: 'canon sd500 silver' },
    { name: '' },
    { other: 'unrelated' },
  ];

  it('counts documents, not mentions', () => {
    const stats = buildCorpusStatistics(records, ['name']).get('name')!;
    expect(stats.documentCount).toBe(2);
    expect(stats.documentFrequency.get('canon')).toBe(2);
    expect(stats.documentFrequency.get('sd500')).toBe(2);
    expect(stats.documentFrequency.get('silver')).toBe(1);
  });

  it('does not count a token twice for one record', () => {
    const repeated = buildCorpusStatistics([{ name: 'canon canon canon' }], ['name']).get('name')!;
    expect(repeated.documentFrequency.get('canon')).toBe(1);
    expect(repeated.documentCount).toBe(1);
  });

  it('skips records with no tokens in that field', () => {
    const stats = buildCorpusStatistics(records, ['name']).get('name')!;
    // The blank record and the record without the field both contribute
    // nothing; counting them would deflate every weight.
    expect(stats.documentCount).toBe(2);
  });

  it('gives a field with no values an entry rather than a missing key', () => {
    const stats = buildCorpusStatistics(records, ['absent']).get('absent')!;
    expect(stats.documentCount).toBe(0);
    expect(stats.documentFrequency.size).toBe(0);
  });
});

describe('IdfCosineScorer', () => {
  // df: canon 4, sd500 1, nikon 2 — a corpus where rarity differs sharply.
  const corpus = [
    { name: 'canon sd500' },
    { name: 'canon nikon' },
    { name: 'canon nikon' },
    { name: 'canon' },
  ];
  const scorer = new IdfCosineScorer(buildCorpusStatistics(corpus, ['name']));

  it('scores identical values 1', () => {
    expect(scorer.score('name', 'Canon SD500', 'canon  sd500')).toBe(1);
  });

  it('scores disjoint values 0', () => {
    expect(scorer.score('name', 'canon', 'nikon')).toBe(0);
  });

  it('ranks a shared rare token above a shared common one', () => {
    // This is the whole reason for the module: "canon" is in every record and
    // separates nothing, "sd500" is in one and separates almost everything.
    const sharedRare = scorer.score('name', 'canon sd500', 'sd500 nikon');
    const sharedCommon = scorer.score('name', 'canon sd500', 'canon nikon');
    expect(sharedRare).toBeGreaterThan(sharedCommon);
  });

  it('computes the exact IDF-weighted cosine', () => {
    const w = (df: number): number => Math.log(5 / (df + 0.5));
    const canon = w(4);
    const sd500 = w(1);
    const nikon = w(2);
    const left = Math.sqrt(canon ** 2 + sd500 ** 2);
    const right = Math.sqrt(canon ** 2 + nikon ** 2);
    expect(scorer.score('name', 'canon sd500', 'canon nikon')).toBeCloseTo(
      (canon * canon) / (left * right),
      12,
    );
  });

  it('treats absence as no evidence, not as agreement', () => {
    expect(scorer.score('name', '', '')).toBe(0);
    expect(scorer.score('name', 'canon', '')).toBe(0);
    expect(scorer.score('name', undefined, 'canon')).toBe(0);
  });

  it('is symmetric', () => {
    expect(scorer.score('name', 'canon sd500', 'canon nikon')).toBe(
      scorer.score('name', 'canon nikon', 'canon sd500'),
    );
  });

  it('returns the same value on repeat calls', () => {
    const first = scorer.score('name', 'canon nikon', 'nikon');
    const second = scorer.score('name', 'canon nikon', 'nikon');
    expect(second).toBe(first);
  });

  it('refuses a field it was never given statistics for', () => {
    // Silently scoring 0 would report "no evidence" for a configuration error.
    expect(() => scorer.score('title', 'a', 'b')).toThrow(/no corpus statistics/);
  });

  it('handles a corpus with one record', () => {
    const tiny = new IdfCosineScorer(buildCorpusStatistics([{ n: 'only' }], ['n']));
    expect(tiny.score('n', 'only', 'only')).toBe(1);
    expect(tiny.score('n', 'only', 'other')).toBe(0);
  });
});

describe('requiresCorpus', () => {
  it('is true only for the corpus-fitted scorers', () => {
    expect(requiresCorpus(IDF_COSINE)).toBe(true);
    expect(requiresCorpus('token_set')).toBe(false);
    expect(requiresCorpus('jaro_winkler')).toBe(false);
    expect(CORPUS_SCORERS).toEqual([IDF_COSINE]);
  });
});
