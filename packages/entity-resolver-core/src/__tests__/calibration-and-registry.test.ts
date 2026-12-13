/**
 * Pure calibration and diagnostic helpers that the pipeline exposes but that
 * no end-to-end path reaches: linear weight calibration, per-pair weight
 * extraction, the positive-evidence gate, blocking-field weighting, CJK
 * normalisation branches, skewed-block analysis and scorer validation.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { calibrateLinear, computePairWeights } from '../fellegi-sunter/em.js';
import { blockingFieldWeights, passesEvidenceGate } from '../fellegi-sunter/match-weight.js';
import { normalizeCJK } from '../preprocessing/cleaner.js';
import { analyzeBlockingRule } from '../blocking/analyzer.js';
import {
  initScorers,
  resetScorerCache,
  scorerCount,
  validateScorerRegistry,
} from '../matching/scorers/registry.js';
import type { IScorer } from '../interfaces/IScorer.js';
import type { ComparisonVector } from '../matching/comparison.js';
import type { FSParameters } from '../fellegi-sunter/parameters.js';

describe('calibrateLinear', () => {
  it('returns an empty list for no weights', () => {
    expect(calibrateLinear([])).toStrictEqual([]);
  });

  it('returns a neutral score for a single weight', () => {
    expect(calibrateLinear([7])).toStrictEqual([0.5]);
  });

  it('returns neutral scores when every weight is identical', () => {
    expect(calibrateLinear([2, 2, 2])).toStrictEqual([0.5, 0.5, 0.5]);
  });

  it('maps the weight range onto [0, 1]', () => {
    expect(calibrateLinear([-2, 0, 2])).toStrictEqual([0, 0.5, 1]);
  });
});

describe('computePairWeights', () => {
  const params: FSParameters = {
    mProbabilities: new Map([
      ['name:exact', 0.9],
      ['name:close', 0.3],
    ]),
    uProbabilities: new Map([
      ['name:exact', 0.1],
      ['name:close', 0.4],
    ]),
    lambda: 0.5,
  };

  it('sums log-likelihood ratios across fields', () => {
    const vectors: ComparisonVector[][] = [
      [
        { field: 'name', level: 'exact', score: 1, scorer: 'exact' },
        { field: 'name', level: 'close', score: 0.85, scorer: 'jaro_winkler' },
      ],
    ];
    const [weight] = computePairWeights(vectors, params);
    expect(weight).toBeCloseTo(Math.log2(0.9 / 0.1) + Math.log2(0.3 / 0.4), 10);
  });

  it('falls back to the field wildcard then to the 0.9/0.1 prior', () => {
    const withWildcard: FSParameters = {
      mProbabilities: new Map([['city:*', 0.8]]),
      uProbabilities: new Map([['city:*', 0.2]]),
      lambda: 0.5,
    };
    const [wildcard] = computePairWeights(
      [[{ field: 'city', level: 'missing', score: 0, scorer: 'exact' }]],
      withWildcard,
    );
    expect(wildcard).toBeCloseTo(2, 10);

    const empty: FSParameters = {
      mProbabilities: new Map(),
      uProbabilities: new Map(),
      lambda: 0.5,
    };
    const [prior] = computePairWeights(
      [[{ field: 'unknown', level: 'x', score: 0, scorer: 'exact' }]],
      empty,
    );
    expect(prior).toBeCloseTo(Math.log2(9), 10);
  });
});

describe('passesEvidenceGate', () => {
  it('accepts positive evidence only', () => {
    expect(passesEvidenceGate(0.1)).toBe(true);
    expect(passesEvidenceGate(0)).toBe(false);
    expect(passesEvidenceGate(-3)).toBe(false);
  });
});

describe('blockingFieldWeights', () => {
  it('returns a single zero weight below two levels', () => {
    expect(blockingFieldWeights(1)).toStrictEqual([0]);
    expect(blockingFieldWeights(0)).toStrictEqual([0]);
  });

  it('spaces weights linearly from -3 to +3', () => {
    expect(blockingFieldWeights(2)).toStrictEqual([-3, 3]);
    expect(blockingFieldWeights(3)).toStrictEqual([-3, 0, 3]);
  });
});

describe('normalizeCJK', () => {
  it('folds fullwidth digits and currency symbols via NFKC', () => {
    expect(normalizeCJK('１００￡')).toBe('100£');
  });

  it('keeps astral code points intact', () => {
    // U+1F600 GRINNING FACE is a surrogate pair that NFKC leaves alone.
    expect(normalizeCJK('😀bc')).toBe('😀bc');
  });
});

describe('analyzeBlocking skew detection', () => {
  it('flags a block that dwarfs the average', () => {
    // One block of 50 against 60 singleton blocks: the average block is ~1.8
    // members, so the largest one is ~28x the mean.
    const records = [
      ...Array.from({ length: 50 }, () => ({ name: 'common' })),
      ...Array.from({ length: 60 }, (_, i) => ({ name: `unique-${i}` })),
    ];
    const analysis = analyzeBlockingRule(records, {
      fields: ['name'],
      transforms: ['lowercase'],
    });
    expect(analysis.hasSkewedBlocks).toBe(true);
    expect(analysis.maxBlockRatio).toBeGreaterThan(20);
    expect(analysis.warning).toContain('Skewed blocks detected');
  });

  it('stays quiet for a balanced corpus', () => {
    const records = Array.from({ length: 6 }, (_, i) => ({ name: `p${i % 3}` }));
    const analysis = analyzeBlockingRule(records, {
      fields: ['name'],
      transforms: ['lowercase'],
    });
    expect(analysis.hasSkewedBlocks).toBe(false);
    expect(analysis.warning).toBeUndefined();
  });

  it('handles records that produce no blocks at all', () => {
    const analysis = analyzeBlockingRule([{ other: 1 }, { other: 2 }], {
      fields: ['name'],
      transforms: ['lowercase'],
    });
    expect(analysis.maxBlockRatio).toBe(0);
    expect(analysis.estimatedPairCount).toBe(0);
  });
});

describe('scorer registry injection', () => {
  const fakeScorer = (name: string, score = 0.5): IScorer => ({
    name,
    kernelized: false,
    score: () => score,
  });

  beforeEach(() => {
    resetScorerCache();
  });

  it('degrades to pure JS when the WASM loader throws', async () => {
    const warn = vi.fn();
    const result = await initScorers({ warn, debug: vi.fn(), info: vi.fn(), error: vi.fn() }, () =>
      Promise.reject(new Error('wasm binary missing')),
    );
    expect(result).toBe('js');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('wasm binary missing'));
    expect(scorerCount()).toBeGreaterThanOrEqual(20);
  });

  it('degrades to pure JS when the loader finds nothing', async () => {
    expect(await initScorers(undefined, () => Promise.resolve(null))).toBe('js');
    resetScorerCache();
    expect(await initScorers(undefined, () => Promise.resolve({}))).toBe('js');
  });

  it('merges WASM scorers over the JS set', async () => {
    expect(
      await initScorers(undefined, () => Promise.resolve({ exact: fakeScorer('exact') })),
    ).toBe('wasm');
    const { getScorer } = await import('../matching/scorers/registry.js');
    expect(
      getScorer('exact').score('a', 'b', {
        name: 'f',
        semanticType: 'string',
        cardinality: 1,
        isNumeric: false,
      }),
    ).toBe(0.5);
    // The cache short-circuits a second initialisation.
    expect(await initScorers(undefined, () => Promise.reject(new Error('unused')))).toBe('wasm');
  });

  it('reports a short registry', () => {
    const { valid, errors } = validateScorerRegistry({});
    expect(valid).toBe(false);
    expect(errors[0]).toMatch(/^Expected \d+ scorers, found 0$/);
  });

  it('reports a mismatched scorer name and an out-of-range score', () => {
    const { valid, errors } = validateScorerRegistry({ alias: fakeScorer('real_name', 2) });
    expect(valid).toBe(false);
    expect(errors.some((e) => e.includes('mismatched name'))).toBe(true);
    expect(errors.some((e) => e.includes('invalid score 2'))).toBe(true);
  });

  it('exempts the legacy qgram_tfidf alias from the name check', () => {
    const { errors } = validateScorerRegistry({
      qgram_tfidf: fakeScorer('qgram_tfidf_alias', 0.7),
    });
    expect(errors.filter((e) => e.includes('mismatched name'))).toHaveLength(0);
  });

  it('accepts the real registry', () => {
    expect(validateScorerRegistry().valid).toBe(true);
  });
});
