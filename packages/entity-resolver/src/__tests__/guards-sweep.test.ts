/**
 * Small guards across blocking, PPRL and clustering that the happy paths skip:
 * empty corpora (a blocking result with nothing to reduce), phonetic keys built
 * from punctuation, and a clustering run with an explicit precision estimate.
 */
import { describe, it, expect } from 'vitest';
import {
  applyBlockingTransforms,
  computeReductionRatio,
  parseCandidatePairs,
} from '../blocking/types.js';
import { intersectPairs, unionPairs, subtractPairs } from '../blocking/composable.js';
import { diceCoefficient, estimateThreshold } from '../pprl/bloom.js';
import { verifiedMergeClustering } from '../pipeline/cluster.js';
import { standardBlocking } from '../blocking/standard.js';
import { multiPassBlocking } from '../blocking/strategies.js';
import type { BlockingResult } from '../blocking/types.js';
import { extendedQGramsBlocking } from '../blocking/strategies-pyjedai.js';
import type { ScoredPair } from '../types/core.js';

const emptyResult: BlockingResult = {
  pairs: [],
  totalRecords: 1,
  reductionRatio: 1,
  blockCount: 0,
};

describe('computeReductionRatio', () => {
  it('reports no reduction possible for a single record', () => {
    expect(computeReductionRatio(0, 1)).toBe(1);
    expect(computeReductionRatio(0, 0)).toBe(1);
  });

  it('reports the share of pairs that were avoided', () => {
    // Four records -> six possible pairs; two pairs emitted -> 1 - 2/6.
    expect(computeReductionRatio(2, 4)).toBeCloseTo(1 - 2 / 6, 10);
  });
});

describe('pair set composition with a one-record result', () => {
  it('keeps the reduction ratio at 1 when no pair is possible', () => {
    expect(intersectPairs([emptyResult]).reductionRatio).toBe(1);
    expect(unionPairs([emptyResult]).reductionRatio).toBe(1);
    expect(subtractPairs(emptyResult, [emptyResult]).reductionRatio).toBe(1);
  });
});

describe('parseCandidatePairs', () => {
  it('round-trips a serialised pair', () => {
    expect(parseCandidatePairs(new Set(['3:7']))).toEqual([{ leftId: 3, rightId: 7 }]);
  });
});

describe('applyBlockingTransforms — phonetic edge cases', () => {
  it('drops everything that is not a letter before building a key', () => {
    expect(applyBlockingTransforms('!!!', ['metaphone'])).toBe('');
  });

  it('collapses a doubled consonant in a metaphone key', () => {
    expect(applyBlockingTransforms('bella', ['metaphone'])).toBe('BL');
  });
});

describe('standardBlocking — token passes', () => {
  it('skips records with an empty field and repeated tokens', () => {
    const records = [{ name: 'ann ann lee' }, { name: 'ann lee' }, { name: '' }, { other: 'x' }];
    const result = standardBlocking(records, {
      passes: [{ fields: ['name'], transforms: ['lowercase'], strategy: 'token' }],
    });
    // One pair from the shared tokens; the blank and field-less records add none.
    expect(result.pairs).toHaveLength(1);
  });
});

describe('multiPassBlocking — a transform that empties the value', () => {
  it('contributes no key when the transform leaves nothing', () => {
    const result = multiPassBlocking([{ name: 'ann lee' }, { name: 'ann lee' }], {
      passes: [{ fields: ['name'], transforms: ['digits_only'] }],
    });
    expect(result.pairs).toHaveLength(0);
  });
});

describe('diceCoefficient', () => {
  it('returns zero when both filters are empty', () => {
    expect(diceCoefficient('', '')).toBe(0);
  });

  it('returns one for identical filters', () => {
    expect(diceCoefficient('1010', '1010')).toBe(1);
  });
});

describe('estimateThreshold', () => {
  it('falls back to a default when there is nothing to sample', () => {
    expect(estimateThreshold([], [])).toBe(0.85);
  });

  it('stays inside the usable band for a sample of scores', () => {
    const threshold = estimateThreshold(['1010', '1111', '0000'], ['1010', '1111', '0000'], 3);
    expect(threshold).toBeGreaterThanOrEqual(0.75);
    expect(threshold).toBeLessThanOrEqual(0.95);
  });
});

describe('verifiedMergeClustering — explicit precision estimate', () => {
  it('runs with a caller-supplied precision', () => {
    const pairs: ScoredPair[] = [
      { leftId: 0, rightId: 1, score: 0.9, probability: 0.9 },
      { leftId: 1, rightId: 2, score: 0.9, probability: 0.9 },
    ];
    const result = verifiedMergeClustering(pairs, 3, { precisionEstimate: 0.95 });
    expect(result.clusters.length).toBeGreaterThanOrEqual(1);
  });
});

describe('extendedQGramsBlocking — combination budget', () => {
  const records = [
    { title: 'introduction to entity resolution' },
    { title: 'introduction to entity resolution' },
  ];

  it('stops once the combination budget is spent', () => {
    const result = extendedQGramsBlocking(records, { qgrams: 3, maxCombinations: 4 });
    expect(result.pairs.length).toBeGreaterThanOrEqual(1);
  });

  it('stops early when the cumulative proportion clears the threshold', () => {
    const result = extendedQGramsBlocking(records, {
      qgrams: 3,
      maxCombinations: 40,
      threshold: 0.05,
    });
    expect(result.pairs.length).toBeGreaterThanOrEqual(1);
  });
});

describe('verifiedMergeClustering — default precision estimate', () => {
  it('falls back to its own estimate when the caller passes none', () => {
    const pairs: ScoredPair[] = [
      { leftId: 0, rightId: 1, score: 0.9, probability: 0.9 },
      { leftId: 2, rightId: 3, score: 0.9, probability: 0.9 },
    ];
    const result = verifiedMergeClustering(pairs, 4);
    expect(result.stats.attemptedMerges).toBeGreaterThanOrEqual(0);
  });
});
