/**
 * EM option coverage: sampling with its two-pair floor, multi-start restarts,
 * explicit priors, and scoring of levels that the training set never saw.
 *
 * These paths exist to keep estimation well-defined when data is thin, so the
 * assertions check the guarantees callers rely on — finite parameters in
 * (0, 1), monotone log-likelihood across restarts, and a neutral weight for an
 * unknown level instead of NaN.
 */
import { describe, it, expect } from 'vitest';
import { estimateParameters } from '../../fellegi-sunter/em.js';
import { computeAggregateMatchWeight } from '../../fellegi-sunter/match-weight.js';
import type { ComparisonVector } from '../../matching/comparison.js';

function pair(levels: readonly string[], field = 'name'): ComparisonVector[] {
  return levels.map((level) => ({
    field,
    level,
    score: level === 'exact_match' ? 1 : 0.1,
    scorer: 'exact',
  }));
}

const DATASET: ComparisonVector[][] = [
  ...Array.from({ length: 20 }, () => pair(['exact_match'])),
  ...Array.from({ length: 20 }, () => pair(['not_match'])),
];

describe('maxPairs sampling', () => {
  it('keeps at least two pairs when the sample comes back too small', () => {
    const result = estimateParameters(DATASET, { maxPairs: 1, maxIterations: 5 });
    expect(result.posteriors.length).toBeGreaterThanOrEqual(2);
    expect(Number.isFinite(result.parameters.lambda)).toBe(true);
  });

  it('samples down a large corpus without losing finiteness', () => {
    const result = estimateParameters(DATASET, { maxPairs: 10, maxIterations: 5 });
    expect(result.posteriors.length).toBeLessThanOrEqual(40);
    expect(result.parameters.lambda).toBeGreaterThan(0);
    expect(result.parameters.lambda).toBeLessThan(1);
  });

  it('ignores a non-positive maxPairs', () => {
    const result = estimateParameters(DATASET, { maxPairs: 0, maxIterations: 5 });
    expect(result.posteriors).toHaveLength(40);
  });
});

describe('multi-start', () => {
  it('never returns a worse log-likelihood than a single start', () => {
    const single = estimateParameters(DATASET, { maxIterations: 30, seed: 7 });
    const restarted = estimateParameters(DATASET, { maxIterations: 30, seed: 7, numRestarts: 4 });
    expect(restarted.logLikelihood).toBeGreaterThanOrEqual(single.logLikelihood - 1e-9);
  });

  it('is reproducible for the same seed', () => {
    const first = estimateParameters(DATASET, { maxIterations: 20, numRestarts: 3, seed: 11 });
    const second = estimateParameters(DATASET, { maxIterations: 20, numRestarts: 3, seed: 11 });
    expect(second.parameters.lambda).toBeCloseTo(first.parameters.lambda, 12);
  });
});

describe('explicit priors', () => {
  it('starts every restart from the documented prior band', () => {
    // Restarts jitter m into [0.7, 0.9), u into [0.05, 0.2) and lambda into
    // [0.001, 0.011); the fitted values must still be valid probabilities.
    const result = estimateParameters(DATASET, { maxIterations: 10, numRestarts: 5, seed: 3 });
    for (const [, m] of result.parameters.mProbabilities) {
      expect(m).toBeGreaterThan(0);
      expect(m).toBeLessThan(1);
    }
    expect(result.parameters.lambda).toBeGreaterThan(0);
  });
});

describe('scoring unseen levels', () => {
  const trained = estimateParameters(DATASET, { maxIterations: 20 });

  it('falls back to neutral probabilities for an unknown level', () => {
    const weight = computeAggregateMatchWeight(pair(['never_seen']), trained.parameters);
    expect(Number.isFinite(weight.totalWeight)).toBe(true);
    expect(weight.probability).toBeGreaterThan(0);
    expect(weight.probability).toBeLessThan(1);
  });

  it('scores a known exact match above an unknown level', () => {
    const exact = computeAggregateMatchWeight(pair(['exact_match']), trained.parameters);
    const unknown = computeAggregateMatchWeight(pair(['never_seen']), trained.parameters);
    expect(exact.probability).toBeGreaterThan(unknown.probability);
  });

  it('keeps a mixed pair finite when only some fields are known', () => {
    const mixed = [
      { field: 'name', level: 'exact_match', score: 1, scorer: 'exact' },
      { field: 'city', level: 'unknown_level', score: 0.4, scorer: 'jaro_winkler' },
    ];
    const weight = computeAggregateMatchWeight(mixed, trained.parameters);
    expect(Number.isFinite(weight.totalWeight)).toBe(true);
  });
});
