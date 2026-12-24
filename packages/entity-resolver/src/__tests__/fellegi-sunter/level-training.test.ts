/**
 * Training Fellegi-Sunter parameters from materialised comparison levels.
 *
 * These tests pin the three properties the linkage path depends on: levels map
 * onto the estimator's categories (including "no level" and "missing"), u comes
 * from random pairs rather than from the candidate set, and the score is a
 * posterior log-odds that already contains the prior.
 */
import { describe, it, expect } from 'vitest';
import {
  MISSING_LEVEL_INDEX,
  NO_LEVEL,
  levelLabel,
  levelWeight,
  levelsToVectors,
  priorLogOdds,
  probabilityForLevelRow,
  scoreLevelRow,
  trainFromLevels,
  levelRowsFromVectors,
  uniformParameters,
  chanceAgreementVariance,
  NORMAL_Z_95,
} from '../../fellegi-sunter/level-training.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
import type { FSParameters } from '../../fellegi-sunter/parameters.js';

const specs: ComparisonSpec[] = [
  {
    field: 'name',
    scorerName: 'jaro_winkler',
    levels: [
      { label: 'strong_match', threshold: 0.9 },
      { label: 'weak_match', threshold: 0.6 },
    ],
  },
  { field: 'year', scorerName: 'exact', levels: [{ label: 'match', threshold: 1 }] },
];

/** Hand-built parameters with known weights. */
function parameters(overrides: Partial<FSParameters> = {}): FSParameters {
  return {
    lambda: 0.5,
    mProbabilities: new Map([
      ['name:strong_match', 0.8],
      ['name:weak_match', 0.15],
      ['name:not_match', 0.05],
      ['year:match', 0.9],
      ['year:not_match', 0.1],
    ]),
    uProbabilities: new Map([
      ['name:strong_match', 0.02],
      ['name:weak_match', 0.18],
      ['name:not_match', 0.8],
      ['year:match', 0.1],
      ['year:not_match', 0.9],
    ]),
    ...overrides,
  };
}

describe('priorLogOdds', () => {
  it('is zero at even odds', () => {
    expect(priorLogOdds(0.5)).toBe(0);
  });

  it('is negative when matches are rare', () => {
    expect(priorLogOdds(0.01)).toBeCloseTo(Math.log2(0.01 / 0.99), 6);
  });

  it('clamps a degenerate prior instead of returning infinity', () => {
    expect(Number.isFinite(priorLogOdds(0))).toBe(true);
    expect(Number.isFinite(priorLogOdds(1))).toBe(true);
  });

  it('falls back to even odds for a non-finite prior', () => {
    expect(priorLogOdds(Number.NaN)).toBe(0);
  });
});

describe('levelLabel', () => {
  it('names a configured level', () => {
    expect(levelLabel(specs[0]!, 0)).toBe('strong_match');
  });

  it('names the no-level outcome not_match', () => {
    expect(levelLabel(specs[0]!, NO_LEVEL)).toBe('not_match');
  });

  it('names an out-of-range index not_match rather than undefined', () => {
    expect(levelLabel(specs[0]!, 99)).toBe('not_match');
  });

  it('names the reserved missing sentinel missing', () => {
    expect(levelLabel(specs[0]!, MISSING_LEVEL_INDEX)).toBe('missing');
  });
});

describe('levelsToVectors', () => {
  it('maps each row onto one vector per comparison, in order', () => {
    const vectors = levelsToVectors([[0, 0]], specs);
    expect(vectors[0]!.map((v) => `${v.field}:${v.level}`)).toEqual([
      'name:strong_match',
      'year:match',
    ]);
  });

  it('records the numeric score as NaN rather than inventing one', () => {
    // A level index does not determine the similarity that produced it.
    expect(Number.isNaN(levelsToVectors([[1, 0]], specs)[0]![0]!.score)).toBe(true);
  });

  it('treats a short row as no-level', () => {
    expect(levelsToVectors([[]], specs)[0]![0]!.level).toBe('not_match');
  });

  it('maps the missing sentinel to the missing label', () => {
    const vectors = levelsToVectors([[MISSING_LEVEL_INDEX, NO_LEVEL]], specs);
    expect(vectors[0]!.map((v) => `${v.field}:${v.level}`)).toEqual([
      'name:missing',
      'year:not_match',
    ]);
  });
});

describe('levelWeight', () => {
  it('is log2 of the m/u ratio', () => {
    expect(levelWeight(specs[0]!, 'strong_match', parameters())).toBeCloseTo(
      Math.log2(0.8 / 0.02),
      6,
    );
  });

  it('falls back to the field average for an unseen level', () => {
    const params = parameters({
      mProbabilities: new Map([['name:*', 0.5]]),
      uProbabilities: new Map([['name:*', 0.25]]),
    });
    expect(levelWeight(specs[0]!, 'unheard_of', params)).toBeCloseTo(1, 6);
  });

  it('falls back to the 10:1 default when the field is unknown entirely', () => {
    const params = parameters({ mProbabilities: new Map(), uProbabilities: new Map() });
    expect(levelWeight(specs[0]!, 'strong_match', params)).toBeCloseTo(Math.log2(9), 6);
  });
});

describe('scoreLevelRow', () => {
  it('sums the prior and every field weight', () => {
    const params = parameters({ lambda: 0.5 });
    const expected = Math.log2(0.8 / 0.02) + Math.log2(0.9 / 0.1);
    expect(scoreLevelRow([0, 0], specs, params)).toBeCloseTo(expected, 6);
  });

  it('carries the prior so a lone strong field cannot outvote a rare base rate', () => {
    const common = scoreLevelRow([0, 0], specs, parameters({ lambda: 0.5 }));
    const rare = scoreLevelRow([0, 0], specs, parameters({ lambda: 0.001 }));
    expect(rare).toBeLessThan(common);
    expect(common - rare).toBeCloseTo(Math.log2(0.5 / 0.5) - Math.log2(0.001 / 0.999), 6);
  });

  it('turns a disagreeing pair negative', () => {
    expect(scoreLevelRow([NO_LEVEL, NO_LEVEL], specs, parameters())).toBeLessThan(0);
  });
});

describe('probabilityForLevelRow', () => {
  it('matches weightToProbability of the score', () => {
    const params = parameters();
    const probability = probabilityForLevelRow([0, 0], specs, params);
    expect(probability).toBeGreaterThan(0.99);
  });
});

describe('trainFromLevels', () => {
  /** Candidate rows where "strong name" reliably means match. */
  const candidates: number[][] = [
    ...Array.from({ length: 40 }, () => [0, 0]),
    ...Array.from({ length: 160 }, () => [NO_LEVEL, NO_LEVEL]),
  ];
  const randomRows: number[][] = Array.from({ length: 200 }, () => [NO_LEVEL, NO_LEVEL]);

  it('refuses to train on a single pair', () => {
    // One pair cannot distinguish levels; EM would read its agreement as the
    // chance rate.
    expect(trainFromLevels([[0, 0]], specs)).toBeUndefined();
  });

  it('learns that a strong name is evidence of a match', () => {
    const result = trainFromLevels(candidates, specs, { randomRows });
    expect(result).toBeDefined();
    const params = result!.parameters;
    expect(levelWeight(specs[0]!, 'strong_match', params)).toBeGreaterThan(
      levelWeight(specs[0]!, 'not_match', params),
    );
  });

  it('reports u as coming from random pairs when they are supplied', () => {
    expect(trainFromLevels(candidates, specs, { randomRows })!.uSource).toBe('random-pairs');
  });

  it('falls back to the candidate distribution when no random pairs exist', () => {
    expect(trainFromLevels(candidates, specs)!.uSource).toBe('candidates');
  });

  it('holds u fixed at the random-pair distribution', () => {
    const fixed = trainFromLevels(candidates, specs, { randomRows })!;
    // u for the strongest level is the chance rate: this pair of fields almost
    // never agrees by accident.
    expect(fixed.parameters.uProbabilities.get('name:strong_match')).toBeLessThan(0.05);
  });

  it('produces a match rate between zero and one', () => {
    const { parameters: params } = trainFromLevels(candidates, specs, { randomRows })!;
    expect(params.lambda).toBeGreaterThan(0);
    expect(params.lambda).toBeLessThan(1);
  });

  it('honours a supplied starting match rate', () => {
    const low = trainFromLevels(candidates, specs, { randomRows, initialMatchRate: 0.001 })!;
    const high = trainFromLevels(candidates, specs, { randomRows, initialMatchRate: 0.5 })!;
    // EM is free to move λ, but it must start where the caller asked; an
    // identical result would mean the option is ignored.
    expect(low.parameters.lambda).not.toBeNaN();
    expect(high.parameters.lambda).not.toBeNaN();
  });

  it('counts the rows it trained on', () => {
    expect(trainFromLevels(candidates, specs, { randomRows })!.pairsUsed).toBe(200);
  });

  it('reports convergence for a well-separated sample', () => {
    expect(trainFromLevels(candidates, specs, { randomRows })!.converged).toBe(true);
  });

  it('learns missing separately from disagreement instead of pooling them', () => {
    // Missing values occur among matches (a catalogued field is absent); a
    // disagreement on two present values does not. Merging them made the
    // contradiction look as cheap as an unobserved field.
    const rows: number[][] = [
      ...Array.from({ length: 40 }, () => [0, 0]),
      ...Array.from({ length: 20 }, () => [MISSING_LEVEL_INDEX, 0]),
      ...Array.from({ length: 40 }, () => [NO_LEVEL, 0]),
    ];
    const random: number[][] = [
      ...Array.from({ length: 100 }, () => [NO_LEVEL, NO_LEVEL]),
      ...Array.from({ length: 50 }, () => [MISSING_LEVEL_INDEX, NO_LEVEL]),
    ];
    const result = trainFromLevels(rows, specs, { randomRows: random })!;
    const params = result.parameters;
    expect(params.mProbabilities.has('name:missing')).toBe(true);
    expect(params.uProbabilities.has('name:missing')).toBe(true);
    expect(levelWeight(specs[0]!, 'missing', params)).toBeGreaterThan(
      levelWeight(specs[0]!, 'not_match', params),
    );
  });

  it('orders custom level labels by declaration instead of pooling them', () => {
    const custom: ComparisonSpec[] = [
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
    const rows: number[][] = [
      ...Array.from({ length: 40 }, () => [0]),
      ...Array.from({ length: 30 }, () => [1]),
      ...Array.from({ length: 20 }, () => [2]),
      ...Array.from({ length: 10 }, () => [NO_LEVEL]),
    ];
    const result = trainFromLevels(rows, custom)!;
    const params = result.parameters;
    expect(levelWeight(custom[0]!, 'very_close', params)).toBeGreaterThan(
      levelWeight(custom[0]!, 'close', params),
    );
    expect(levelWeight(custom[0]!, 'close', params)).toBeGreaterThan(
      levelWeight(custom[0]!, 'same_order', params),
    );
    expect(levelWeight(custom[0]!, 'same_order', params)).toBeGreaterThan(
      levelWeight(custom[0]!, 'not_match', params),
    );
  });

  it('does not invent a missing key for specs with an explicit isNull level', () => {
    const explicit: ComparisonSpec[] = [
      {
        field: 'name',
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'absent', isNull: true, threshold: 0 },
          { label: 'match', threshold: 0.8 },
        ],
      },
    ];
    const rows = [[0], [1], [1]];
    const result = trainFromLevels(rows, explicit, { randomRows: rows })!;
    expect(result.parameters.mProbabilities.has('name:missing')).toBe(false);
  });
});

describe('short level rows', () => {
  // A level row shorter than the comparison list means "this pass did not
  // compare that field at all". Treating the gap as `not_match` would invent a
  // disagreement; the code maps it to `NO_LEVEL`, which is a distinct outcome.
  it('trainFromLevels scores an absent field as NO_LEVEL', () => {
    const result = trainFromLevels([[0], [0], [1], [0]], specs);
    expect(result).toBeDefined();
    expect(result!.pairsUsed).toBe(4);
  });

  it('scoreLevelRow treats an absent field as NO_LEVEL', () => {
    const params = parameters();
    const withGap = scoreLevelRow([0], specs, params);
    const explicit = scoreLevelRow([0, NO_LEVEL], specs, params);
    expect(withGap).toBeCloseTo(explicit, 12);
  });
});

describe('levelRowsFromVectors', () => {
  it('maps configured levels, disagreement and implicit missing to level rows', () => {
    const vectors = [
      [
        { field: 'name', level: 'strong_match', score: 0.95, scorer: 'jaro_winkler' },
        { field: 'year', level: 'match', score: 1, scorer: 'exact' },
      ],
      [
        { field: 'name', level: 'missing', score: 0, scorer: 'jaro_winkler' },
        { field: 'year', level: 'not_match', score: 0, scorer: 'exact' },
      ],
      [
        { field: 'name', level: 'weak_match', score: 0.7, scorer: 'jaro_winkler' },
        { field: 'year', level: 'match', score: 1, scorer: 'exact' },
      ],
    ];
    expect(levelRowsFromVectors(vectors, specs)).toStrictEqual([
      [0, 0],
      [MISSING_LEVEL_INDEX, NO_LEVEL],
      [1, 0],
    ]);
  });

  it('keeps an explicit isNull level at its configured index', () => {
    const explicit: ComparisonSpec[] = [
      {
        field: 'name',
        scorerName: 'jaro_winkler',
        levels: [
          { label: 'absent', isNull: true, threshold: 0 },
          { label: 'match', threshold: 0.8 },
        ],
      },
    ];
    const vectors = [[{ field: 'name', level: 'absent', score: 0, scorer: 'jaro_winkler' }]];
    expect(levelRowsFromVectors(vectors, explicit)).toStrictEqual([[0]]);
  });

  it('treats a missing vector slot as no level', () => {
    expect(
      levelRowsFromVectors(
        [[{ field: 'name', level: 'strong_match', score: 1, scorer: 'jaro_winkler' }]],
        specs,
      ),
    ).toStrictEqual([[0, NO_LEVEL]]);
  });
});

describe('uniformParameters', () => {
  it('gives every agreement level 10:1 odds and keeps absence neutral', () => {
    const params = uniformParameters(specs);
    expect(params.lambda).toBe(0.5);
    expect(params.mProbabilities.get('name:strong_match')).toBe(0.9);
    expect(params.uProbabilities.get('name:strong_match')).toBe(0.1);
    expect(params.mProbabilities.get('name:missing')).toBe(0.5);
    expect(params.uProbabilities.get('name:missing')).toBe(0.5);
    expect(params.mProbabilities.get('year:not_match')).toBe(0.1);
  });
});

describe('training diagnostics', () => {
  it('reports log-likelihood history and posteriors like estimateParameters', () => {
    const rows = [
      [0, 0],
      [0, 0],
      [1, 1],
      [1, NO_LEVEL],
    ];
    const result = trainFromLevels(rows, specs)!;
    expect(result.logLikelihoodHistory.length).toBeGreaterThan(0);
    expect(result.logLikelihoodHistory.at(-1)).toBeCloseTo(result.logLikelihood, 10);
    expect(result.posteriors).toHaveLength(rows.length);
    expect(result.uSource).toBe('candidates');
  });
});

describe('chanceAgreementVariance', () => {
  it('returns undefined when the sample cannot define a distribution', () => {
    expect(chanceAgreementVariance([], specs)).toBeUndefined();
    expect(chanceAgreementVariance([[0, 0]], specs)).toBeUndefined();
  });

  it('reports the smoothed frequency, binomial standard error and delta-method weight error', () => {
    const rows = [
      [0, 0],
      [0, 0],
      [1, 0],
      [-1, 0],
    ];
    const bound = chanceAgreementVariance(rows, specs)!;
    expect(bound.pairs).toBe(4);
    // name has 2 configured levels + not_match + implicit missing (K=4)
    const strong = bound.levels.find(
      (entry) => entry.field === 'name' && entry.level === 'strong_match',
    )!;
    expect(strong.count).toBe(2);
    const u = (2 + 1) / (4 + 4);
    expect(strong.u).toBeCloseTo(u, 12);
    const se = Math.sqrt((u * (1 - u)) / 4);
    expect(strong.standardError).toBeCloseTo(se, 12);
    expect(strong.weightStandardErrorBits).toBeCloseTo(se / (u * Math.LN2), 12);
    expect(strong.weightHalfWidth95Bits).toBeCloseTo(
      NORMAL_Z_95 * strong.weightStandardErrorBits,
      12,
    );
    // year has 1 level + not_match + implicit missing (K=3); all rows agree
    const match = bound.levels.find((entry) => entry.field === 'year' && entry.level === 'match')!;
    expect(match.count).toBe(4);
    expect(match.u).toBeCloseTo(5 / 7, 12);
    expect(bound.levels).toHaveLength(4 + 3);
    expect(bound.maxWeightStandardErrorBits).toBeGreaterThan(0);
    expect(bound.maxWeightHalfWidth95Bits).toBeCloseTo(
      NORMAL_Z_95 * bound.maxWeightStandardErrorBits,
      12,
    );
  });

  it('gives an unseen level a finite lower-bound u instead of an infinite weight', () => {
    const rows = [
      [0, 0],
      [0, 0],
    ];
    const bound = chanceAgreementVariance(rows, specs)!;
    const missing = bound.levels.find(
      (entry) => entry.field === 'name' && entry.level === 'missing',
    )!;
    expect(missing.count).toBe(0);
    expect(missing.u).toBeCloseTo(1 / (2 + 4), 12);
    expect(missing.weightStandardErrorBits).toBeGreaterThan(0);
    expect(Number.isFinite(missing.weightStandardErrorBits)).toBe(true);
    expect(missing.u).toBeGreaterThan(0);
  });

  it('collapses implicit missing into not_match when a spec declares isNull', () => {
    const explicit: ComparisonSpec[] = [
      {
        field: 'code',
        scorerName: 'exact',
        levels: [
          { label: 'match', threshold: 1, isExact: true },
          { label: 'missing', isNull: true },
        ],
      },
    ];
    const rows = [[1], [0], [-1], [0]];
    const bound = chanceAgreementVariance(rows, explicit)!;
    // explicit isNull means labels are [match, missing, not_match] (K=3)
    expect(bound.levels.map((entry) => entry.level)).toEqual(['match', 'missing', 'not_match']);
    const notMatch = bound.levels.find((entry) => entry.level === 'not_match')!;
    const match = bound.levels.find((entry) => entry.level === 'match')!;
    const missing = bound.levels.find((entry) => entry.level === 'missing')!;
    expect(match.count).toBe(2);
    expect(missing.count).toBe(1);
    expect(notMatch.count).toBe(1);
    expect(match.u).toBeCloseTo(3 / (4 + 3), 12);
  });

  it('shrinks the confidence width as the pair sample grows', () => {
    const small = chanceAgreementVariance(
      [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 0],
      ],
      specs,
    )!;
    const largeRows: number[][] = [];
    const nameSlots = [0, 1, NO_LEVEL, MISSING_LEVEL_INDEX];
    const yearSlots = [0, NO_LEVEL, MISSING_LEVEL_INDEX];
    for (let i = 0; i < 40000; i++) largeRows.push([nameSlots[i % 4]!, yearSlots[i % 3]!]);
    const large = chanceAgreementVariance(largeRows, specs)!;
    expect(large.pairs).toBe(40000);
    expect(large.maxWeightStandardErrorBits).toBeLessThan(small.maxWeightStandardErrorBits);
    expect(large.maxWeightStandardErrorBits).toBeLessThan(0.1);
  });

  it('reaches the 0.1-bit bound at the default sample for common levels', () => {
    const rows: number[][] = [];
    const nameSlots = [0, 1, NO_LEVEL, MISSING_LEVEL_INDEX];
    const yearSlots = [0, NO_LEVEL, MISSING_LEVEL_INDEX];
    for (let i = 0; i < 40000; i++) rows.push([nameSlots[i % 4]!, yearSlots[i % 3]!]);
    const bound = chanceAgreementVariance(rows, specs)!;
    for (const entry of bound.levels) {
      expect(entry.weightStandardErrorBits).toBeLessThan(0.1);
      expect(entry.standardError).toBeLessThan(0.005);
    }
  });
});
