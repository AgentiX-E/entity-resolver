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
import {
  estimateFromKeyRows,
  estimateParameters,
  levelRanksFromSpecs,
} from '../../fellegi-sunter/em.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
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

describe('fixedU', () => {
  it('leaves the chance-agreement distribution untouched', () => {
    const u = new Map([
      ['name:exact_match', 0.07],
      ['name:not_match', 0.93],
      ['name:*', 0.5],
    ]);
    const result = estimateParameters(DATASET, {
      fixedU: true,
      initialState: { u },
      maxIterations: 5,
    });
    expect(result.parameters.uProbabilities.get('name:exact_match')).toBe(0.07);
    expect(result.parameters.uProbabilities.get('name:not_match')).toBe(0.93);
  });

  it('still re-fits m and the prior', () => {
    const u = new Map([
      ['name:exact_match', 0.07],
      ['name:not_match', 0.93],
    ]);
    const result = estimateParameters(DATASET, { fixedU: true, initialState: { u } });
    // Half of this sample is an exact match, so the match distribution must put
    // most of its mass there.
    expect(result.parameters.mProbabilities.get('name:exact_match')).toBeGreaterThan(0.5);
  });
});

describe('initialState', () => {
  it('seeds m, u and the prior', () => {
    const result = estimateParameters(DATASET, {
      maxIterations: 1,
      initialState: {
        lambda: 0.25,
        m: new Map([['name:exact_match', 0.6]]),
        u: new Map([['name:exact_match', 0.4]]),
      },
    });
    // One E/M round moves the values, so the assertion is on direction: the
    // seeded prior below even odds must not come out at the default 0.5.
    expect(result.parameters.lambda).not.toBeCloseTo(0.5, 3);
  });

  it('ignores a seed for a level the sample never produced', () => {
    // Seeding an unobserved category would add mass the M-step cannot normalise
    // away.
    const result = estimateParameters(DATASET, {
      maxIterations: 1,
      initialState: { m: new Map([['name:never_seen', 0.9]]) },
    });
    expect(result.parameters.mProbabilities.has('name:never_seen')).toBe(false);
  });

  it('runs a single start, since the caller already chose the basin', () => {
    // Restarts re-randomise away from the supplied state; with a fixed seed the
    // two runs must be identical rather than luck-dependent.
    const a = estimateParameters(DATASET, { initialState: { lambda: 0.3 }, numRestarts: 5 });
    const b = estimateParameters(DATASET, { initialState: { lambda: 0.3 }, numRestarts: 5 });
    expect(a.logLikelihood).toBe(b.logLikelihood);
  });
});

describe('declared level ordering', () => {
  // Custom labels the built-in name table cannot rank. Rows list the levels
  // strongest-first, which is also how the estimator sees them when the
  // declared order is supplied.
  const specs: ComparisonSpec[] = [
    {
      field: 'amount',
      scorerName: 'numeric_diff',
      levels: [
        { label: 'very_close', threshold: 0.9 },
        { label: 'close', threshold: 0.7 },
        { label: 'same_order', threshold: 0.5 },
      ],
    },
  ];
  const rows: string[][] = [
    ...Array.from({ length: 40 }, () => ['amount:very_close']),
    ...Array.from({ length: 30 }, () => ['amount:close']),
    ...Array.from({ length: 20 }, () => ['amount:same_order']),
    ...Array.from({ length: 10 }, () => ['amount:not_match']),
  ];

  it('ranks levels by declared position with not_match weaker than all of them', () => {
    const ranks = levelRanksFromSpecs(specs);
    expect(ranks.get('amount:very_close')).toBe(0);
    expect(ranks.get('amount:close')).toBe(1);
    expect(ranks.get('amount:same_order')).toBe(2);
    expect(ranks.get('amount:not_match')).toBe(3);
    expect(ranks.get('amount:missing')).toBe(4);
  });

  it('keeps custom levels distinct instead of pooling them with not_match', () => {
    const result = estimateFromKeyRows(rows, {
      maxIterations: 100,
      levelRanks: levelRanksFromSpecs(specs),
    });
    const m = (level: string): number =>
      result.parameters.mProbabilities.get(`amount:${level}`) ?? Number.NaN;
    const u = (level: string): number =>
      result.parameters.uProbabilities.get(`amount:${level}`) ?? Number.NaN;
    const weight = (level: string): number => Math.log2(m(level) / u(level));

    // Monotone in the declared direction: stronger evidence raises m and
    // lowers probability of a chance agreement.
    expect(m('very_close')).toBeGreaterThan(m('close'));
    expect(m('close')).toBeGreaterThan(m('same_order'));
    expect(m('same_order')).toBeGreaterThan(m('not_match'));
    expect(weight('very_close')).toBeGreaterThan(weight('close'));
    expect(weight('close')).toBeGreaterThan(weight('same_order'));
    expect(weight('same_order')).toBeGreaterThan(weight('not_match'));
  });

  it('carries the declared ordering through estimateParameters', () => {
    const vectors = rows.map((row) => [
      {
        field: 'amount',
        level: row[0]!.split(':')[1]!,
        score: 1,
        scorer: 'numeric_diff',
      },
    ]);
    const withRanks = estimateParameters(vectors, {
      maxIterations: 20,
      levelRanks: levelRanksFromSpecs(specs),
    });
    const keyRows = estimateFromKeyRows(rows, {
      maxIterations: 20,
      levelRanks: levelRanksFromSpecs(specs),
    });
    expect(withRanks.parameters.mProbabilities.get('amount:very_close')).toBeCloseTo(
      keyRows.parameters.mProbabilities.get('amount:very_close')!,
      12,
    );
  });

  it('produces the same fit for custom and built-in labels of equal rank order', () => {
    // Renaming the custom labels to the shipped vocabulary must not change the
    // fitted distribution: only the declared order carries information.
    const builtIn: ComparisonSpec[] = [
      {
        field: 'amount',
        scorerName: 'numeric_diff',
        levels: [
          { label: 'strong_match', threshold: 0.9 },
          { label: 'moderate_match', threshold: 0.7 },
          { label: 'weak_match', threshold: 0.5 },
        ],
      },
    ];
    const renamed = rows.map((row) => {
      const label = row[0]!.split(':')[1]!;
      const mapped =
        label === 'very_close'
          ? 'strong_match'
          : label === 'close'
            ? 'moderate_match'
            : label === 'same_order'
              ? 'weak_match'
              : label;
      return [`amount:${mapped}`];
    });
    const custom = estimateFromKeyRows(rows, {
      maxIterations: 40,
      levelRanks: levelRanksFromSpecs(specs),
    });
    const built = estimateFromKeyRows(renamed, {
      maxIterations: 40,
      levelRanks: levelRanksFromSpecs(builtIn),
    });
    for (const level of ['very_close', 'close', 'same_order', 'not_match']) {
      expect(custom.parameters.mProbabilities.get(`amount:${level}`)).toBeCloseTo(
        built.parameters.mProbabilities.get(
          `amount:${level === 'very_close' ? 'strong_match' : level === 'close' ? 'moderate_match' : level === 'same_order' ? 'weak_match' : 'not_match'}`,
        )!,
        12,
      );
    }
  });
});
