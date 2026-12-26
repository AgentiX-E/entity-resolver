/**
 * Conditional-dependence extension for Fellegi-Sunter.
 *
 * The estimator's conditional-independence assumption fails wherever two
 * comparisons carry the same evidence — two scorers reading one field, or
 * coupled fields such as a city and its county. This suite pins the extension
 * that prices those couplings: the log-linear interaction contrast
 *
 *   δ(a, b) = log2[m_ab / (m_a m_b)] − log2[u_ab / (u_a u_b)]
 *
 * estimated from the candidate posteriors (m) and the chance sample (u), with
 * shrinkage toward independence, and its additive contribution to the score.
 */
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_INTERACTION_PRIOR_STRENGTH,
  estimateConditionalInteractions,
  interactionWeightAt,
  resolveConditionalDependenceOption,
} from '../../fellegi-sunter/conditional-dependence.js';
import type {
  ConditionalDependenceOptions,
  FieldPairInteraction,
} from '../../fellegi-sunter/conditional-dependence.js';
import {
  computeAggregateMatchWeight,
  probabilityForLevelRow,
  scoreLevelRow,
  trainFromLevels,
  levelsToVectors,
  NO_LEVEL,
} from '../../index.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
import type { FSParameters } from '../../fellegi-sunter/parameters.js';
import {
  cloneParametersMutable,
  freezeParameters,
  validateParameters,
} from '../../fellegi-sunter/parameters.js';
import { estimateParameters } from '../../fellegi-sunter/em.js';
import {
  serializeFSParamsToJSON,
  deserializeFSParamsFromJSON,
  serializeModel,
  deserializeModel,
} from '../../fellegi-sunter/model-serialization.js';
import { linkRecords, gazetteerMatch } from '../../index.js';

/** A deterministic correlated candidate set: 40 matched pairs all on the
 *  diagonal and 40 non-matches spread evenly over the four cells. */
function correlatedSample(): {
  keys: string[];
  candidateRows: string[][];
  posteriors: number[];
} {
  const keys = ['a', 'b'];
  const candidateRows: string[][] = [];
  const posteriors: number[] = [];
  for (let i = 0; i < 20; i++) {
    candidateRows.push(['match', 'match']);
    posteriors.push(1);
    candidateRows.push(['not_match', 'not_match']);
    posteriors.push(1);
  }
  const combos: [string, string][] = [
    ['match', 'match'],
    ['match', 'not_match'],
    ['not_match', 'match'],
    ['not_match', 'not_match'],
  ];
  for (let i = 0; i < 10; i++) {
    for (const [a, b] of combos) {
      candidateRows.push([a, b]);
      posteriors.push(0);
    }
  }
  return { keys, candidateRows, posteriors };
}

describe('resolveConditionalDependenceOption', () => {
  it('treats absent and false as disabled', () => {
    expect(resolveConditionalDependenceOption(undefined)).toBeUndefined();
    expect(resolveConditionalDependenceOption(false)).toBeUndefined();
  });

  it('resolves true to the documented defaults', () => {
    expect(resolveConditionalDependenceOption(true)).toEqual({
      priorStrength: DEFAULT_INTERACTION_PRIOR_STRENGTH,
      minWeightBits: 0,
    });
    expect(DEFAULT_INTERACTION_PRIOR_STRENGTH).toBeGreaterThan(0);
  });

  it('keeps explicit options and defaults the omitted ones', () => {
    const options: ConditionalDependenceOptions = { priorStrength: 3 };
    expect(resolveConditionalDependenceOption(options)).toEqual({
      priorStrength: 3,
      minWeightBits: 0,
    });
    expect(
      resolveConditionalDependenceOption({
        pairs: [['b', 'a']],
        priorStrength: 2,
        minWeightBits: 0.2,
      }),
    ).toEqual({
      pairs: [['a', 'b']],
      priorStrength: 2,
      minWeightBits: 0.2,
    });
  });

  it('rejects a non-positive or non-finite prior strength', () => {
    expect(() => resolveConditionalDependenceOption({ priorStrength: 0 })).toThrow('priorStrength');
    expect(() => resolveConditionalDependenceOption({ priorStrength: -1 })).toThrow(
      'priorStrength',
    );
    expect(() => resolveConditionalDependenceOption({ priorStrength: Number.NaN })).toThrow(
      'priorStrength',
    );
  });

  it('rejects a negative or non-finite minimum weight', () => {
    expect(() => resolveConditionalDependenceOption({ minWeightBits: -0.1 })).toThrow(
      'minWeightBits',
    );
    expect(() =>
      resolveConditionalDependenceOption({ minWeightBits: Number.POSITIVE_INFINITY }),
    ).toThrow('minWeightBits');
  });

  it('rejects malformed pairs', () => {
    expect(() =>
      resolveConditionalDependenceOption({
        pairs: [['a'] as unknown as readonly [string, string]],
      }),
    ).toThrow('pairs');
    expect(() =>
      resolveConditionalDependenceOption({
        pairs: [['a', 'a']],
      }),
    ).toThrow('pairs');
    expect(() =>
      resolveConditionalDependenceOption({
        pairs: [[1, 'b'] as unknown as readonly [string, string]],
      }),
    ).toThrow('pairs');
    expect(() =>
      resolveConditionalDependenceOption({
        pairs: 'a,b' as unknown as readonly (readonly [string, string])[],
      }),
    ).toThrow('pairs');
  });
});

describe('estimateConditionalInteractions', () => {
  it('measures the diagonal coupling and the off-diagonal penalty', () => {
    const sample = correlatedSample();
    const tables = estimateConditionalInteractions({
      keys: sample.keys,
      candidateRows: sample.candidateRows,
      posteriors: sample.posteriors,
      categories: [
        ['match', 'not_match'],
        ['match', 'not_match'],
      ],
      option: { priorStrength: 10 },
    });
    expect(tables).toHaveLength(1);
    const table = tables[0]!;
    expect(table.fieldA).toBe('a');
    expect(table.fieldB).toBe('b');

    // Match side: diagonal count 20 against an independence expectation of
    // 40 × 0.5 × 0.5 = 10, so the ratio is 2; the off-diagonal count is 0, so
    // the ratio is 0. With κ = 10:
    //   diagonal: log2((2 + 10) / 11)
    //   off:      log2((0 + 10) / 11)
    // Non-match side: independent uniform counts, ratio 1 → 0 bits.
    const diagonal = Math.log2(12 / 11);
    const off = Math.log2(10 / 11);
    expect(table.weights.get('match')!.get('match')).toBeCloseTo(diagonal, 10);
    expect(table.weights.get('not_match')!.get('not_match')).toBeCloseTo(diagonal, 10);
    expect(table.weights.get('match')!.get('not_match')).toBeCloseTo(off, 10);
    expect(table.weights.get('not_match')!.get('match')).toBeCloseTo(off, 10);
  });

  it('changes the contrast with the shrinkage strength', () => {
    const sample = correlatedSample();
    const tables = estimateConditionalInteractions({
      keys: sample.keys,
      candidateRows: sample.candidateRows,
      posteriors: sample.posteriors,
      option: { priorStrength: 2 },
    });
    const table = tables[0]!;
    expect(table.weights.get('match')!.get('match')).toBeCloseTo(Math.log2(4 / 3), 10);
    expect(table.weights.get('match')!.get('not_match')).toBeCloseTo(Math.log2(2 / 3), 10);
  });

  it('reads the chance-side joint from the chance rows when supplied', () => {
    const sample = correlatedSample();
    const chanceRows: string[][] = [];
    const combos: [string, string][] = [
      ['match', 'match'],
      ['match', 'not_match'],
      ['not_match', 'match'],
      ['not_match', 'not_match'],
    ];
    for (let i = 0; i < 10; i++) for (const combo of combos) chanceRows.push([...combo]);
    // The candidate non-match rows are deliberately diagonal-only here: using
    // them for u would cancel most of the match-side coupling, so the contrast
    // reveals which sample was read.
    const rows: string[][] = [];
    const posteriors: number[] = [];
    for (let i = 0; i < 20; i++) {
      rows.push(['match', 'match']);
      posteriors.push(1);
      rows.push(['not_match', 'not_match']);
      posteriors.push(1);
    }
    const tables = estimateConditionalInteractions({
      keys: sample.keys,
      candidateRows: rows,
      posteriors,
      chanceRows,
      option: { priorStrength: 10 },
    });
    expect(tables).toHaveLength(1);
    expect(tables[0]!.weights.get('match')!.get('match')).toBeCloseTo(Math.log2(12 / 11), 10);
    expect(tables[0]!.weights.get('match')!.get('not_match')).toBeCloseTo(Math.log2(10 / 11), 10);
  });

  it('returns nothing for an independent sample', () => {
    const rows: string[][] = [];
    const posteriors: number[] = [];
    for (let i = 0; i < 80; i++) {
      const a = i % 2 === 0 ? 'match' : 'not_match';
      const b = (i >> 1) % 2 === 0 ? 'match' : 'not_match';
      rows.push([a, b]);
      posteriors.push(1);
    }
    const tables = estimateConditionalInteractions({
      keys: ['a', 'b'],
      candidateRows: rows,
      posteriors,
      option: true,
    });
    for (const table of tables) {
      for (const row of table.weights.values()) {
        for (const weight of row.values()) {
          expect(Math.abs(weight)).toBeLessThan(0.05);
        }
      }
    }
  });

  it('prunes cells below the minimum weight threshold', () => {
    const sample = correlatedSample();
    const tables = estimateConditionalInteractions({
      keys: sample.keys,
      candidateRows: sample.candidateRows,
      posteriors: sample.posteriors,
      option: { priorStrength: 10, minWeightBits: 0.13 },
    });
    expect(tables).toHaveLength(1);
    const table = tables[0]!;
    expect(table.weights.get('match')?.get('match')).toBeUndefined();
    expect(table.weights.get('match')!.get('not_match')).toBeCloseTo(Math.log2(10 / 11), 10);

    const pruned = estimateConditionalInteractions({
      keys: sample.keys,
      candidateRows: sample.candidateRows,
      posteriors: sample.posteriors,
      option: { priorStrength: 10, minWeightBits: 3 },
    });
    expect(pruned).toEqual([]);
  });

  it('canonicalises field order and swaps the level axes with it', () => {
    const rows: string[][] = [];
    const posteriors: number[] = [];
    for (let i = 0; i < 10; i++) {
      rows.push(['x', 'p']);
      rows.push(['y', 'q']);
      posteriors.push(1, 1);
    }
    const nonMatch: [string, string][] = [
      ['x', 'p'],
      ['x', 'q'],
      ['y', 'p'],
      ['y', 'q'],
    ];
    for (let i = 0; i < 5; i++) {
      for (const combo of nonMatch) {
        rows.push([...combo]);
        posteriors.push(0);
      }
    }
    const tables = estimateConditionalInteractions({
      keys: ['z', 'a'],
      candidateRows: rows,
      posteriors,
      categories: [
        ['x', 'y'],
        ['p', 'q'],
      ],
      option: { priorStrength: 1 },
    });
    expect(tables).toHaveLength(1);
    const table = tables[0]!;
    expect(table.fieldA).toBe('a');
    expect(table.fieldB).toBe('z');
    // The match-side diagonal (z='x', a='p') / (z='y', a='q') maps to
    // (a='p', z='x') / (a='q', z='y') under the canonical field order.
    expect(table.weights.get('p')!.get('x')!).toBeGreaterThan(0);
    expect(table.weights.get('q')!.get('y')!).toBeGreaterThan(0);
  });

  it('honours an explicit pair list and rejects unknown keys', () => {
    const rows: string[][] = [];
    const posteriors: number[] = [];
    for (let i = 0; i < 20; i++) {
      rows.push(['m', 'm', 'm']);
      posteriors.push(1);
      rows.push(['n', 'n', 'n']);
      posteriors.push(1);
    }
    const combos = ['m', 'n'];
    for (const a of combos) {
      for (const b of combos) {
        for (const c of combos) {
          rows.push([a, b, c]);
          posteriors.push(0);
        }
      }
    }
    const categories = [
      ['m', 'n'],
      ['m', 'n'],
      ['m', 'n'],
    ];
    const explicit = estimateConditionalInteractions({
      keys: ['a', 'b', 'c'],
      candidateRows: rows,
      posteriors,
      categories,
      option: { pairs: [['c', 'a']], priorStrength: 2 },
    });
    expect(explicit).toHaveLength(1);
    expect(explicit[0]!.fieldA).toBe('a');
    expect(explicit[0]!.fieldB).toBe('c');

    const all = estimateConditionalInteractions({
      keys: ['a', 'b', 'c'],
      candidateRows: rows,
      posteriors,
      categories,
      option: { priorStrength: 2 },
    });
    expect(all.map((table) => `${table.fieldA}|${table.fieldB}`)).toEqual(['a|b', 'a|c', 'b|c']);

    expect(() =>
      estimateConditionalInteractions({
        keys: ['a', 'b'],
        candidateRows: rows,
        posteriors,
        option: { pairs: [['a', 'zzz']] },
      }),
    ).toThrow('unknown comparison');
    expect(() =>
      estimateConditionalInteractions({
        keys: ['a', 'b'],
        candidateRows: rows,
        posteriors,
        option: { pairs: [['zzz', 'a']] },
      }),
    ).toThrow('unknown comparison');
  });

  it('rejects duplicate comparison keys', () => {
    expect(() =>
      estimateConditionalInteractions({
        keys: ['a', 'a'],
        candidateRows: [['m', 'm']],
        posteriors: [1],
        option: true,
      }),
    ).toThrow('distinct');
  });

  it('returns nothing without a pair to couple or without candidates', () => {
    expect(
      estimateConditionalInteractions({
        keys: ['a'],
        candidateRows: [['m']],
        posteriors: [1],
        option: true,
      }),
    ).toEqual([]);
    expect(
      estimateConditionalInteractions({
        keys: ['a', 'b'],
        candidateRows: [],
        posteriors: [],
        option: true,
      }),
    ).toEqual([]);
    // Disabled option is a no-op even with usable rows.
    expect(
      estimateConditionalInteractions({
        keys: ['a', 'b'],
        candidateRows: [['m', 'm']],
        posteriors: [1],
        option: false,
      }),
    ).toEqual([]);
  });

  it('skips a pair whose only category collapses the contrast to zero', () => {
    const tables = estimateConditionalInteractions({
      keys: ['a', 'b'],
      candidateRows: [
        ['m', 'm'],
        ['m', 'm'],
      ],
      posteriors: [1, 0],
      option: true,
    });
    expect(tables).toEqual([]);
  });

  it('falls back to observed categories and ignores short rows', () => {
    const sample = correlatedSample();
    const mixedRows = [...sample.candidateRows, ['match']]; // missing second position
    const mixedPosteriors = [...sample.posteriors, 1];
    const tables = estimateConditionalInteractions({
      keys: sample.keys,
      candidateRows: mixedRows,
      posteriors: mixedPosteriors,
      option: { priorStrength: 10 },
    });
    expect(tables).toHaveLength(1);
    expect(tables[0]!.weights.get('match')!.get('match')).toBeGreaterThan(0);

    // Short chance rows are skipped the same way, and duplicate categories
    // collapse to one vocabulary entry.
    const withChance = estimateConditionalInteractions({
      keys: sample.keys,
      candidateRows: sample.candidateRows,
      posteriors: sample.posteriors,
      chanceRows: [...sample.candidateRows, ['match']],
      categories: [
        ['match', 'match', 'not_match'],
        ['match', 'not_match', 'not_match'],
      ],
      option: { priorStrength: 10 },
    });
    expect(withChance).toHaveLength(1);
  });

  it('clamps invalid weights instead of producing non-finite counts', () => {
    const tables = estimateConditionalInteractions({
      keys: ['a', 'b'],
      candidateRows: [
        ['match', 'match'],
        ['not_match', 'not_match'],
      ],
      posteriors: [Number.NaN, -1],
      option: { priorStrength: 2 },
    });
    for (const table of tables) {
      for (const row of table.weights.values()) {
        for (const weight of row.values()) expect(Number.isFinite(weight)).toBe(true);
      }
    }
  });
});

describe('interactionWeightAt', () => {
  const tables: FieldPairInteraction[] = [
    {
      fieldA: 'a',
      fieldB: 'b',
      weights: new Map([['m', new Map([['m', 1.5]])]]),
    },
    {
      fieldA: 'a',
      fieldB: 'c',
      weights: new Map([['m', new Map([['m', -0.25]])]]),
    },
  ];

  it('sums every table whose fields are present', () => {
    expect(
      interactionWeightAt(
        tables,
        new Map([
          ['a', 'm'],
          ['b', 'm'],
          ['c', 'm'],
        ]),
      ),
    ).toBe(1.25);
  });

  it('is zero when interactions are absent or fields are missing', () => {
    expect(interactionWeightAt(undefined, new Map([['a', 'm']]))).toBe(0);
    expect(interactionWeightAt([], new Map([['a', 'm']]))).toBe(0);
    expect(
      interactionWeightAt(
        tables,
        new Map([
          ['a', 'm'],
          ['b', 'm'],
        ]),
      ),
    ).toBe(1.5);
    expect(
      interactionWeightAt(
        tables,
        new Map([
          ['a', 'm'],
          ['b', 'n'],
        ]),
      ),
    ).toBe(0);
    expect(
      interactionWeightAt(
        tables,
        new Map([
          ['a', 'q'],
          ['b', 'm'],
        ]),
      ),
    ).toBe(0);
  });
});

describe('scoring with interactions', () => {
  const base: FSParameters = {
    lambda: 0.5,
    mProbabilities: new Map([
      ['city:match', 0.9],
      ['city:not_match', 0.1],
      ['county:match', 0.9],
      ['county:not_match', 0.1],
    ]),
    uProbabilities: new Map([
      ['city:match', 0.1],
      ['city:not_match', 0.9],
      ['county:match', 0.1],
      ['county:not_match', 0.9],
    ]),
  };
  const withInteraction: FSParameters = {
    ...base,
    interactions: [
      {
        fieldA: 'city',
        fieldB: 'county',
        weights: new Map([['match', new Map([['match', 1.5]])]]),
      },
    ],
  };
  const vectors = [
    { field: 'city', level: 'match', score: 1, scorer: 'exact' },
    { field: 'county', level: 'match', score: 1, scorer: 'exact' },
  ];

  it('adds the interaction term to the aggregate weight and probability', () => {
    const without = computeAggregateMatchWeight(vectors, base);
    const withTerm = computeAggregateMatchWeight(vectors, withInteraction);
    expect(withTerm.interactionWeight).toBeCloseTo(1.5, 12);
    expect(withTerm.totalWeight).toBeCloseTo(without.totalWeight + 1.5, 12);
    expect(withTerm.probability).toBeCloseTo(weightProbability(withTerm.totalWeight), 12);
  });

  it('only adds a term when both fields are present', () => {
    const partial = computeAggregateMatchWeight(vectors.slice(0, 1), withInteraction);
    expect(partial.interactionWeight).toBe(0);
    const expected = computeAggregateMatchWeight(vectors.slice(0, 1), base);
    expect(partial.totalWeight).toBeCloseTo(expected.totalWeight, 12);
  });

  it('carries interactions through parameter cloning and freezing', () => {
    const cloned = cloneParametersMutable(withInteraction);
    expect(cloned.interactions).toBe(withInteraction.interactions);
    const frozen = freezeParameters(cloned);
    expect(frozen.interactions).toBe(withInteraction.interactions);
    const plainClone = cloneParametersMutable(base);
    expect(plainClone.interactions).toBeUndefined();
    const plainFrozen = freezeParameters(cloneParametersMutable(base));
    expect(plainFrozen.interactions).toBeUndefined();
  });

  it('rejects malformed or non-finite interaction parameters', () => {
    expect(() => {
      validateParameters({
        ...base,
        interactions: [
          {
            fieldA: 'city',
            fieldB: 'county',
            weights: new Map([['match', new Map([['match', Number.POSITIVE_INFINITY]])]]),
          },
        ],
      });
    }).toThrow('interaction');
    expect(() => {
      validateParameters({
        ...base,
        interactions: [
          {
            fieldA: 1 as unknown as string,
            fieldB: 'county',
            weights: new Map(),
          },
        ],
      });
    }).toThrow('interaction');
    expect(() => {
      validateParameters({
        ...base,
        interactions: 'nope' as unknown as readonly FieldPairInteraction[],
      });
    }).toThrow('interaction');
    expect(() => {
      validateParameters({
        ...base,
        interactions: [
          {
            fieldA: 'city',
            fieldB: 'county',
            weights: new Map([['match', null as unknown as ReadonlyMap<string, number>]]),
          },
        ],
      });
    }).toThrow('interaction weight rows');
    expect(() => {
      validateParameters({
        ...base,
        interactions: [
          {
            fieldA: 'city',
            fieldB: 'county',
            weights: new Map([['match', new Map([['bad', Number.NaN]])]]),
          },
        ],
      });
    }).toThrow('finite');
  });
});

function weightProbability(weight: number): number {
  const pow = 2 ** weight;
  return pow / (1 + pow);
}

describe('estimation and training integration', () => {
  const specs: ComparisonSpec[] = [
    { field: 'city', scorerName: 'exact', levels: [{ label: 'match', isExact: true }] },
    { field: 'county', scorerName: 'exact', levels: [{ label: 'match', isExact: true }] },
  ];
  const candidateRows: number[][] = [];
  for (let i = 0; i < 20; i++) {
    candidateRows.push([0, 0]);
    candidateRows.push([NO_LEVEL, NO_LEVEL]);
  }
  const randomRows: number[][] = [];
  const combos: [number, number][] = [
    [0, 0],
    [0, NO_LEVEL],
    [NO_LEVEL, 0],
    [NO_LEVEL, NO_LEVEL],
  ];
  for (let i = 0; i < 5; i++) for (const combo of combos) randomRows.push([...combo]);

  it('estimateParameters attaches interactions when enabled and none otherwise', () => {
    const vectors = candidateRows.map((row) =>
      specs.map((spec, i) => ({
        field: spec.field,
        level: row[i] === 0 ? 'match' : 'not_match',
        score: row[i] === 0 ? 1 : 0,
        scorer: spec.scorerName,
      })),
    );
    const plain = estimateParameters(vectors, { maxIterations: 10 });
    expect(plain.parameters.interactions).toBeUndefined();
    const dependent = estimateParameters(vectors, {
      maxIterations: 10,
      conditionalDependence: { priorStrength: 2 },
    });
    expect(dependent.parameters.interactions?.length).toBe(1);
    for (let i = 0; i < vectors.length; i++) {
      const scored = computeAggregateMatchWeight(vectors[i]!, dependent.parameters);
      expect(dependent.posteriors[i]).toBeCloseTo(scored.probability, 6);
    }
  });

  it('trainFromLevels estimates one interaction and scores rows coherently', () => {
    const trained = trainFromLevels(candidateRows, specs, {
      randomRows,
      conditionalDependence: { priorStrength: 2 },
    });
    expect(trained).toBeDefined();
    const interactions = trained!.parameters.interactions;
    expect(interactions).toHaveLength(1);
    expect(interactions![0]!.fieldA).toBe('city');
    expect(interactions![0]!.fieldB).toBe('county');
    expect(interactions![0]!.weights.get('match')!.get('match')).toBeGreaterThan(0);
    for (let i = 0; i < candidateRows.length; i++) {
      expect(trained!.posteriors[i]).toBeCloseTo(
        probabilityForLevelRow(candidateRows[i]!, specs, trained!.parameters),
        6,
      );
      expect(scoreLevelRow(candidateRows[i]!, specs, trained!.parameters)).toBeCloseTo(
        computeAggregateMatchWeight(
          levelsToVectors([candidateRows[i]!], specs)[0]!,
          trained!.parameters,
        ).totalWeight,
        9,
      );
    }
  });

  it('leaves parameters untouched when the fitted tables are empty', () => {
    const constant = [
      [{ field: 'city', level: 'match', score: 1, scorer: 'exact' }],
      [{ field: 'city', level: 'match', score: 1, scorer: 'exact' }],
    ];
    const result = estimateParameters(constant, { conditionalDependence: true });
    expect(result.parameters.interactions).toBeUndefined();

    const vectors = candidateRows.map((row) =>
      specs.map((spec, i) => ({
        field: spec.field,
        level: row[i] === 0 ? 'match' : 'not_match',
        score: row[i] === 0 ? 1 : 0,
        scorer: spec.scorerName,
      })),
    );
    const pruned = estimateParameters(vectors, {
      maxIterations: 10,
      conditionalDependence: { priorStrength: 2, minWeightBits: 0.6 },
    });
    const interactions = pruned.parameters.interactions;
    expect(interactions?.length).toBe(1);
    // Some cells are pruned; scoring a pair whose cell is absent still treats
    // its correction as zero and keeps the refreshed posterior finite.
    for (let i = 0; i < vectors.length; i++) {
      const scored = computeAggregateMatchWeight(vectors[i]!, pruned.parameters);
      expect(pruned.posteriors[i]).toBeCloseTo(scored.probability, 6);
    }
  });

  it('trainFromLevels without the option leaves parameters unchanged', () => {
    const plain = trainFromLevels(candidateRows, specs, { randomRows });
    expect(plain).toBeDefined();
    expect(plain!.parameters.interactions).toBeUndefined();
  });

  it('trainFromLevels ignores the option for a single comparison', () => {
    const single = trainFromLevels(
      candidateRows.map((row) => [row[0]!]),
      specs.slice(0, 1),
      {
        randomRows: randomRows.map((row) => [row[0]!]),
        conditionalDependence: true,
      },
    );
    expect(single).toBeDefined();
    expect(single!.parameters.interactions).toBeUndefined();
  });

  it('trainFromLevels without chance rows reads both sides from candidates', () => {
    const trained = trainFromLevels(candidateRows, specs, {
      conditionalDependence: { pairs: [['county', 'city']], priorStrength: 1 },
    });
    expect(trained).toBeDefined();
    expect(trained!.uSource).toBe('candidates');
    expect(trained!.parameters.interactions?.[0]?.fieldA).toBe('city');
    expect(probabilityForLevelRow(candidateRows[0]!, specs, trained!.parameters)).toBeCloseTo(
      trained!.posteriors[0]!,
      6,
    );
  });
});

describe('serialization of interactions', () => {
  const params: FSParameters = {
    lambda: 0.2,
    mProbabilities: new Map([['a:m', 0.8]]),
    uProbabilities: new Map([['a:m', 0.2]]),
    interactions: [
      {
        fieldA: 'a',
        fieldB: 'b',
        weights: new Map([['m', new Map([['m', 0.75]])]]),
      },
    ],
  };

  it('round-trips interactions through the lightweight JSON', () => {
    const json = serializeFSParamsToJSON(params);
    const restored = deserializeFSParamsFromJSON(json);
    expect(restored.interactions).toHaveLength(1);
    expect(restored.interactions![0]!.fieldA).toBe('a');
    expect(restored.interactions![0]!.weights.get('m')!.get('m')).toBe(0.75);
  });

  it('omits interactions from the JSON when the model has none', () => {
    const plain: FSParameters = {
      lambda: 0.2,
      mProbabilities: new Map([['a:m', 0.8]]),
      uProbabilities: new Map([['a:m', 0.2]]),
    };
    expect(serializeFSParamsToJSON(plain)).not.toContain('interactions');
  });

  it('keeps interactions through serializeModel / deserializeModel', () => {
    const em = {
      parameters: params,
      iterations: 1,
      converged: true,
      logLikelihood: 0,
      logLikelihoodHistory: [],
      posteriors: [],
    };
    const json = serializeModel(
      em,
      [{ field: 'a', scorerName: 'exact', levels: [{ label: 'm', isExact: true }] }],
      { passes: [] },
      0.5,
    );
    const parsed = deserializeModel(json);
    expect(parsed.valid).toBe(true);
    expect(parsed.model!.parameters.interactions?.[0]?.weights.m!.m).toBe(0.75);
  });

  it('rejects malformed serialized interactions', () => {
    const raw = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    raw.interactions = 'nope';
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(raw))).toThrow('Invalid FS parameters');
    expect(
      deserializeModel(
        JSON.stringify({ ...raw, comparisons: [], blocking: {}, matchThreshold: 0.5 }),
      ).valid,
    ).toBe(false);

    const badFields = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    badFields.interactions = [{ fieldA: 1, fieldB: 'b', weights: {} }];
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(badFields))).toThrow(
      'Invalid FS parameters',
    );

    const badWeights = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    badWeights.interactions = [{ fieldA: 'a', fieldB: 'b', weights: { m: { m: 'x' } } }];
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(badWeights))).toThrow(
      'Invalid FS parameters',
    );

    const badRow = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    badRow.interactions = [{ fieldA: 'a', fieldB: 'b', weights: { m: 'x' } }];
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(badRow))).toThrow(
      'Invalid FS parameters',
    );

    const notArrayEntry = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    notArrayEntry.interactions = [42];
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(notArrayEntry))).toThrow(
      'Invalid FS parameters',
    );

    const notWeights = JSON.parse(serializeFSParamsToJSON(params)) as Record<string, unknown>;
    notWeights.interactions = [{ fieldA: 'a', fieldB: 'b', weights: 'x' }];
    expect(() => deserializeFSParamsFromJSON(JSON.stringify(notWeights))).toThrow(
      'Invalid FS parameters',
    );
  });
});

describe('pipeline models honour the option', () => {
  const records = [
    { id: '0', city: 'Paris', county: 'Ile', title: 'acme one' },
    { id: '1', city: 'Paris', county: 'Ile', title: 'acme two' },
    { id: '2', city: 'Paris', county: 'Ile', title: 'acme three' },
    { id: '3', city: 'Lyon', county: 'Rhone', title: 'acme four' },
    { id: '4', city: 'Lyon', county: 'Rhone', title: 'acme five' },
    { id: '5', city: 'Lyon', county: 'Rhone', title: 'acme six' },
  ];
  const comparisons: ComparisonSpec[] = [
    { field: 'city', scorerName: 'exact', levels: [{ label: 'match', isExact: true }] },
    { field: 'county', scorerName: 'exact', levels: [{ label: 'match', isExact: true }] },
  ];
  const blocking = {
    passes: [{ fields: ['title'], transforms: ['lowercase' as const], strategy: 'token' as const }],
  };

  it('linkRecords accepts conditionalDependence', async () => {
    const result = await linkRecords(
      records.slice(0, 3).map((r) => ({ ...r, id: `l${r.id}` })),
      records.slice(3).map((r) => ({ ...r, id: `r${r.id}` })),
      {
        comparisons,
        blocking,
        matchThreshold: 0.1,
        conditionalDependence: { priorStrength: 2 },
      },
    );
    expect(result.scoredPairs.length).toBeGreaterThan(0);
    for (const pair of result.scoredPairs) {
      expect(pair.probability).toBeGreaterThan(0);
      expect(pair.probability).toBeLessThan(1);
    }
  });

  it('gazetteerMatch accepts conditionalDependence', async () => {
    const result = await gazetteerMatch(
      records.slice(0, 3).map((r) => ({ ...r })),
      records.slice(3).map((r) => ({ ...r })),
      { comparisons, matchThreshold: 0.1, conditionalDependence: true },
    );
    expect(result.scoredPairs.length).toBeGreaterThan(0);
    expect(result.queryToIndexMatches.length).toBeGreaterThan(0);
  });
});
