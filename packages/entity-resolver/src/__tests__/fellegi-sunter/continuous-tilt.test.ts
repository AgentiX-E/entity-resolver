/**
 * Tests for label-free continuous-score aggregation (exponential tilt).
 *
 * The unit tier pins the estimator's math against hand-derived fixed points,
 * the input contract, and numerical edge cases; the integration tier runs the
 * continuous model end-to-end through both the in-memory and the SQL-pushdown
 * pipelines and checks the two paths agree on the same pairs.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTINUOUS_ITERATIONS,
  DEFAULT_CONTINUOUS_PRIOR,
  DEFAULT_CONTINUOUS_RIDGE,
  DEFAULT_CONTINUOUS_SAMPLE_PER_SIDE,
  ValidationError,
  continuousTiltWeight,
  fitContinuousTilt,
  resolveContinuousAggregation,
  runPipeline,
  runSqlLinkage,
  runSqlPipeline,
  sampleRecordIndices,
  withContinuousAggregation,
} from '../../index.js';
import type {
  ContinuousTiltModel,
  IEmbeddingProvider,
  PipelineConfig,
  RawRecord,
} from '../../index.js';
import { NodeDuckDBBackend } from '../../node/duckdb-backend.js';

function expectInvalid(fn: () => unknown, fragment: string): void {
  expect(fn).toThrow(ValidationError);
  expect(fn).toThrow(fragment);
}

describe('resolveContinuousAggregation', () => {
  it('fills every default when called without options or with an empty object', () => {
    const expected = {
      prior: DEFAULT_CONTINUOUS_PRIOR,
      ridge: DEFAULT_CONTINUOUS_RIDGE,
      iterations: DEFAULT_CONTINUOUS_ITERATIONS,
      samplePerSide: DEFAULT_CONTINUOUS_SAMPLE_PER_SIDE,
    };
    expect(resolveContinuousAggregation()).toEqual(expected);
    expect(resolveContinuousAggregation({})).toEqual(expected);
  });

  it('keeps explicit options and returns a fresh object', () => {
    const resolved = resolveContinuousAggregation({
      prior: 0.1,
      ridge: 0.5,
      iterations: 12,
      samplePerSide: 7,
    });
    expect(resolved).toEqual({ prior: 0.1, ridge: 0.5, iterations: 12, samplePerSide: 7 });
    expect(resolveContinuousAggregation()).not.toBe(resolveContinuousAggregation());
  });

  it('rejects a non-object options argument', () => {
    for (const bad of [null, [], 1, 'options', true]) {
      expectInvalid(
        () => resolveContinuousAggregation(bad as never),
        'resolveContinuousAggregation: options must be an object',
      );
    }
  });

  it('rejects every invalid prior', () => {
    for (const prior of [0, 1, -0.1, 1.5, Number.NaN, Infinity, -Infinity, '0.03']) {
      expectInvalid(
        () => resolveContinuousAggregation({ prior: prior as number }),
        'prior must be a finite number in (0, 1)',
      );
    }
  });

  it('rejects every invalid ridge', () => {
    for (const ridge of [-0.0001, Number.NaN, Infinity, '0.1']) {
      expectInvalid(
        () => resolveContinuousAggregation({ ridge: ridge as number }),
        'ridge must be a finite number >= 0',
      );
    }
    expect(resolveContinuousAggregation({ ridge: 0 }).ridge).toBe(0);
  });

  it('rejects every invalid iteration count', () => {
    for (const iterations of [0, -1, 1.5, Number.NaN, Infinity, '10']) {
      expectInvalid(
        () => resolveContinuousAggregation({ iterations: iterations as number }),
        'iterations must be an integer >= 1',
      );
    }
  });

  it('rejects every invalid sample size', () => {
    for (const samplePerSide of [0, -5, 2.5, Number.NaN, Infinity, '400']) {
      expectInvalid(
        () => resolveContinuousAggregation({ samplePerSide: samplePerSide as number }),
        'samplePerSide must be an integer >= 1',
      );
    }
  });
});

describe('withContinuousAggregation', () => {
  const base: PipelineConfig = {
    blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
    comparisons: [
      {
        field: 'name',
        scorerName: 'jaro_winkler',
        levels: [{ label: 'match', threshold: 0.8 }],
      },
    ],
    matchThreshold: 0.5,
  };

  it('returns a copy carrying the resolved options without mutating the input', () => {
    const withTilt = withContinuousAggregation(base, { prior: 0.05 });
    expect(withTilt).not.toBe(base);
    expect('continuousAggregation' in base).toBe(false);
    expect(withTilt.continuousAggregation).toEqual({
      prior: 0.05,
      ridge: DEFAULT_CONTINUOUS_RIDGE,
      iterations: DEFAULT_CONTINUOUS_ITERATIONS,
      samplePerSide: DEFAULT_CONTINUOUS_SAMPLE_PER_SIDE,
    });
    expect(withTilt.comparisons).toEqual(base.comparisons);
    expect(withTilt.blocking).toEqual(base.blocking);
    expect(withTilt.matchThreshold).toBe(0.5);
  });

  it('fills defaults when no options are supplied', () => {
    const withTilt = withContinuousAggregation(base);
    expect(withTilt.continuousAggregation).toEqual(resolveContinuousAggregation());
  });

  it('rejects malformed hosts', () => {
    for (const bad of [null, 'config', [], {}]) {
      expectInvalid(
        () => withContinuousAggregation(bad as never),
        'config must carry a comparisons array',
      );
    }
    expectInvalid(
      () => withContinuousAggregation({ comparisons: 'nope' } as never),
      'config must carry a comparisons array',
    );
  });

  it('rejects a configuration that already declares continuous aggregation', () => {
    const once = withContinuousAggregation(base);
    expectInvalid(() => withContinuousAggregation(once), 'already declares continuousAggregation');
  });

  it('rejects an empty comparison list', () => {
    expectInvalid(
      () => withContinuousAggregation({ comparisons: [] }, {}),
      'at least one comparison',
    );
  });

  it('propagates option validation failures', () => {
    expectInvalid(
      () => withContinuousAggregation(base, { iterations: 0 }),
      'iterations must be an integer >= 1',
    );
  });
});

describe('sampleRecordIndices', () => {
  it('rejects invalid counts', () => {
    for (const total of [-1, 1.5, Number.NaN, Infinity]) {
      expectInvalid(() => sampleRecordIndices(total, 4), 'total must be a non-negative integer');
    }
    for (const perSide of [0, -2, 1.5, Number.NaN, Infinity]) {
      expectInvalid(() => sampleRecordIndices(10, perSide), 'perSide must be a positive integer');
    }
  });

  it('returns no indices for an empty corpus', () => {
    expect(sampleRecordIndices(0, 4)).toEqual([]);
  });

  it('returns every index when the sample covers the corpus', () => {
    expect(sampleRecordIndices(3, 3)).toEqual([0, 1, 2]);
    expect(sampleRecordIndices(2, 9)).toEqual([0, 1]);
  });

  it('spreads the sample evenly and deterministically across a larger corpus', () => {
    const indices = sampleRecordIndices(10, 3);
    expect(indices).toEqual([1, 5, 8]);
    expect(sampleRecordIndices(10, 3)).toEqual(indices);
    for (let perSide = 1; perSide <= 12; perSide++) {
      const picked = sampleRecordIndices(50, perSide);
      expect(picked).toHaveLength(Math.min(perSide, 50));
      for (let i = 0; i < picked.length; i++) {
        expect(picked[i]).toBeGreaterThanOrEqual(0);
        expect(picked[i]).toBeLessThan(50);
        if (i > 0) expect(picked[i]).toBeGreaterThan(picked[i - 1]!);
      }
    }
  });
});

describe('fitContinuousTilt validation', () => {
  const fields = ['a'];
  const chance = [[0.5]];
  const candidates = [[0.8]];

  it('rejects malformed field lists', () => {
    for (const bad of [undefined, 'a', [], [''], ['  '], [7]]) {
      expectInvalid(() => fitContinuousTilt(bad as never, candidates, chance), 'fields must be');
    }
    expectInvalid(() => fitContinuousTilt(['a', 'a'], candidates, chance), 'fields must be unique');
  });

  it('rejects malformed candidate score matrices', () => {
    expectInvalid(
      () => fitContinuousTilt(fields, 'nope' as never, chance),
      'candidateScores must be an array of score rows',
    );
    expectInvalid(() => fitContinuousTilt(fields, [5] as never, chance), 'candidateScores row 0');
    expectInvalid(
      () => fitContinuousTilt(['a', 'b'], [[0.5]], chance),
      'candidateScores row 0 must carry 2 scores',
    );
    for (const value of [Number.NaN, Infinity, '0.5']) {
      expectInvalid(
        () => fitContinuousTilt(fields, [[value as number]], chance),
        'candidateScores row 0 score 0 must be finite',
      );
    }
    expectInvalid(() => fitContinuousTilt(fields, [], chance), 'candidateScores must contain');
  });

  it('rejects malformed chance score matrices', () => {
    expectInvalid(
      () => fitContinuousTilt(fields, candidates, 'nope' as never),
      'chanceScores must be an array of score rows',
    );
    expectInvalid(() => fitContinuousTilt(fields, candidates, [5] as never), 'chanceScores row 0');
    expectInvalid(
      () => fitContinuousTilt(['a', 'b'], [[0.5, 0.5]], [[0.5]]),
      'chanceScores row 0 must carry 2 scores',
    );
    expectInvalid(
      () => fitContinuousTilt(fields, candidates, [[Number.NaN]]),
      'chanceScores row 0 score 0 must be finite',
    );
    expectInvalid(() => fitContinuousTilt(fields, candidates, []), 'chanceScores must contain');
  });

  it('propagates option validation failures', () => {
    expectInvalid(
      () => fitContinuousTilt(fields, candidates, chance, { prior: 2 }),
      'prior must be a finite number in (0, 1)',
    );
  });
});

describe('fitContinuousTilt math', () => {
  it('recovers the exact tilt of a hand-built two-point mixture', () => {
    // Chance: x is uniform on {0, 1}. Match density tilts by exp(theta * x)
    // with theta = ln 2, so m(1)/m(0) = 2. With a true prior of 1/2 the
    // observation distribution is (5/12, 7/12): 5 zeros and 7 ones.
    // At theta = ln 2 and ridge 0: Z = (1 + 2)/2 = 3/2; posterior(0) = 2/5,
    // posterior(1) = 4/7; the M-step gradient vanishes exactly.
    const chance = [[0], [1], [0], [1]];
    const candidates = [...Array<number[]>(5).fill([0]), ...Array<number[]>(7).fill([1])];
    const fields = ['f'];
    const model = fitContinuousTilt(fields, candidates, chance, { prior: 0.5, ridge: 0 });
    fields.push('mutated');
    expect(model.fields).toEqual(['f']);
    expect(model.prior).toBe(0.5);
    expect(model.converged).toBe(true);
    expect(model.iterations).toBeGreaterThan(1);
    expect(model.iterations).toBeLessThanOrEqual(DEFAULT_CONTINUOUS_ITERATIONS);
    // theta = ln 2 -> weight in log2 bits is theta / ln 2 = 1.
    expect(model.weights[0]).toBeCloseTo(1, 6);
    // intercept in bits = (priorLogit - log Z) / ln 2 = -log2(3/2).
    expect(model.intercept).toBeCloseTo(-Math.log2(1.5), 6);
  });

  it('shrinks the tilt under a stronger ridge penalty', () => {
    const chance = [[0], [1], [0], [1]];
    const candidates = [...Array<number[]>(5).fill([0]), ...Array<number[]>(7).fill([1])];
    const unpenalized = fitContinuousTilt(['f'], candidates, chance, { prior: 0.5, ridge: 0 });
    const penalized = fitContinuousTilt(['f'], candidates, chance, { prior: 0.5, ridge: 0.5 });
    expect(penalized.converged).toBe(true);
    expect(penalized.weights[0]!).toBeGreaterThan(0);
    expect(penalized.weights[0]!).toBeLessThan(unpenalized.weights[0]!);
  });

  it('leaves the tilt at zero when the candidates and chance share a distribution', () => {
    const grid = [[0], [0.2], [0.5], [0.8], [1]];
    const model = fitContinuousTilt(['f'], grid, grid);
    expect(model.weights[0]).toBeCloseTo(0, 12);
    expect(model.converged).toBe(true);
    expect(model.iterations).toBe(1);
    // Intercept is the prior log-odds in bits when the tilt is zero.
    expect(model.intercept).toBeCloseTo(
      Math.log2(DEFAULT_CONTINUOUS_PRIOR / (1 - DEFAULT_CONTINUOUS_PRIOR)),
      10,
    );
  });

  it('satisfies the normalisation identity and increases monotonically with the score', () => {
    const chance = [[0.4], [0.45], [0.5], [0.55], [0.6]];
    const shift = [[0.75], [0.8], [0.85], [0.9], [0.95], [1]];
    const options = { prior: 0.05, ridge: 0.01 };
    const model = fitContinuousTilt(['sim'], shift, chance, options);
    expect(model.converged).toBe(true);
    expect(model.weights[0]!).toBeGreaterThan(0);
    // log Z(theta) with theta = weight * ln 2; intercept = (priorLogit - logZ)/ln2.
    const theta = model.weights[0]! * Math.LN2;
    const logZ = Math.log(
      chance.reduce((sum, row) => sum + Math.exp(theta * row[0]!), 0) / chance.length,
    );
    const priorLogit = Math.log(options.prior / (1 - options.prior));
    expect(model.intercept).toBeCloseTo((priorLogit - logZ) / Math.LN2, 8);
    expect(continuousTiltWeight([1], model)).toBeGreaterThan(continuousTiltWeight([0.75], model));
    expect(continuousTiltWeight([0.5], model)).toBeGreaterThan(continuousTiltWeight([0], model));
  });

  it('fits several fields independently in one joint tilt', () => {
    const chance = [
      [0.2, 0.3],
      [0.7, 0.4],
      [0.3, 0.8],
      [0.6, 0.2],
    ];
    const candidates = [
      [0.9, 0.9],
      [0.85, 0.8],
      [0.1, 0.1],
      [0.8, 0.7],
      [0.2, 0.9],
    ];
    const model = fitContinuousTilt(['a', 'b'], candidates, chance, { prior: 0.2 });
    expect(model.fields).toEqual(['a', 'b']);
    expect(model.weights).toHaveLength(2);
    expect(model.weights[0]!).toBeGreaterThan(0);
    expect(model.weights[1]!).toBeGreaterThan(0);
  });

  it('stops at the iteration limit and reports not converged', () => {
    const chance = [[0], [1], [0], [1]];
    const candidates = [...Array<number[]>(5).fill([0]), ...Array<number[]>(7).fill([1])];
    const model = fitContinuousTilt(['f'], candidates, chance, {
      prior: 0.5,
      ridge: 0,
      iterations: 1,
    });
    expect(model.iterations).toBe(1);
    expect(model.converged).toBe(false);
    // One outer iteration moves theta only partway to the fixed point.
    expect(model.weights[0]!).toBeLessThan(1);
  });

  it('converges immediately when every posterior vanishes', () => {
    // A prior so small that no candidate has a numerically nonzero posterior.
    const model = fitContinuousTilt(['f'], [[1], [0.5], [0.2]], [[1], [0], [0.5]], {
      prior: 1e-16,
    });
    expect(model.converged).toBe(true);
    expect(model.iterations).toBe(1);
    expect(model.weights[0]).toBe(0);
    expect(Number.isFinite(model.intercept)).toBe(true);
  });

  it('handles a singular Hessian from collinear scores without NaN', () => {
    // Both columns are affine copies of each other, so the unpenalized
    // covariance is rank one: pivoting swaps rows and one direction has no
    // step, which the solver must leave at zero instead of dividing by it.
    const chance = [
      [0, 0],
      [1, 2],
      [0.5, 1],
      [0.2, 0.4],
    ];
    const candidates = [
      [1, 2],
      [0.8, 1.6],
      [0.9, 1.8],
      [0.1, 0.2],
    ];
    const model = fitContinuousTilt(['a', 'b'], candidates, chance, { ridge: 0 });
    expect(model.converged).toBe(true);
    expect(model.weights.every((weight) => Number.isFinite(weight))).toBe(true);
    expect(Math.abs(model.weights[1]!)).toBeLessThan(1e-9);
    expect(Number.isFinite(model.intercept)).toBe(true);
  });
});

describe('continuousTiltWeight', () => {
  const model: ContinuousTiltModel = {
    fields: ['a', 'b'],
    prior: 0.5,
    intercept: -1,
    weights: [2, 0.5],
    iterations: 3,
    converged: true,
  };

  it('returns the intercept plus the weighted score sum', () => {
    expect(continuousTiltWeight([1, 2], model)).toBeCloseTo(2, 12);
    expect(continuousTiltWeight([0, 0], model)).toBe(-1);
  });

  it('returns the intercept alone for a model without weights', () => {
    const empty: ContinuousTiltModel = {
      fields: [],
      prior: 0.5,
      intercept: -2,
      weights: [],
      iterations: 1,
      converged: true,
    };
    expect(continuousTiltWeight([], empty)).toBe(-2);
  });

  it('rejects malformed score vectors', () => {
    expectInvalid(() => continuousTiltWeight('nope' as never, model), 'scores must carry 2 values');
    expectInvalid(() => continuousTiltWeight([1], model), 'scores must carry 2 values');
    expectInvalid(() => continuousTiltWeight([1, 2, 3], model), 'scores must carry 2 values');
    for (const value of [Number.NaN, Infinity, '2']) {
      expectInvalid(
        () => continuousTiltWeight([1, value as number], model),
        'score 1 must be finite',
      );
    }
  });
});

describe('continuous aggregation through the pipelines', () => {
  const GROUP_CONFIG: PipelineConfig = {
    blocking: { passes: [{ fields: ['group'], transforms: ['strip', 'lowercase'] }] },
    comparisons: [
      {
        field: 'name',
        scorerName: 'jaro_winkler',
        levels: [{ label: 'match', threshold: 0.4 }],
      },
    ],
    matchThreshold: 0.5,
  };

  const records: RawRecord[] = [
    { group: 'g1', name: 'alpha-beta' },
    { group: 'g1', name: 'alpha-betb' },
    { group: 'g1', name: 'alphx-betb' },
    { group: 'g1', name: 'zzzzz-zzzzz' },
    { group: 'other', name: 'zzzzz-zzzzz' },
  ];

  const pairWeights = (
    pairs: readonly { leftId: number; rightId: number; weight?: number; probability?: number }[],
  ): Map<string, number> => {
    const map = new Map<string, number>();
    for (const pair of pairs) {
      map.set(`${pair.leftId}:${pair.rightId}`, pair.weight ?? pair.probability ?? 0);
    }
    return map;
  };

  it('orders pairs inside one discrete level by their raw similarity on the in-memory path', async () => {
    const graded = await runPipeline(records, GROUP_CONFIG);
    const tilted = await runPipeline(records, {
      ...GROUP_CONFIG,
      continuousAggregation: { prior: 0.3, samplePerSide: 100 },
    });
    const gradedWeights = pairWeights(graded.scoredPairs);
    const tiltedWeights = pairWeights(tilted.scoredPairs);

    // The first two pairs agree on 'alpha-bet' with different jaro scores but
    // land in the same discrete level: level weights score them identically.
    expect(gradedWeights.get('0:1')).toBe(gradedWeights.get('0:2'));
    // The continuous tilt keeps the raw ordering: the closer pair scores higher.
    expect(tiltedWeights.get('0:1')!).toBeGreaterThan(tiltedWeights.get('0:2')!);
    expect(tiltedWeights.get('0:1')!).toBeGreaterThan(tiltedWeights.get('0:3')!);
    for (const weight of tiltedWeights.values()) expect(Number.isFinite(weight)).toBe(true);

    // The continuous fit has no mu/level parameters to report.
    expect(tilted.diagnostics.muParameters.size).toBe(0);
    expect(tilted.diagnostics.matchWeightDistribution).toEqual([]);
    expect(tilted.diagnostics.unlinkableCount).toBe(0);
    expect(tilted.statistics.totalRecords).toBe(records.length);
  });

  it('rejects invalid continuous options before scoring', async () => {
    await expect(
      runPipeline(records, { ...GROUP_CONFIG, continuousAggregation: { prior: 1.5 } }),
    ).rejects.toThrow(ValidationError);
  });

  it('fails loudly when no candidate pair exists to fit on', async () => {
    await expect(
      runPipeline([{ group: 'g1', name: 'solo' }], {
        ...GROUP_CONFIG,
        continuousAggregation: {},
      }),
    ).rejects.toThrow('candidateScores must contain at least one pair');
  });

  it('matches the SQL pushdown on the same candidate pairs', async () => {
    const config: PipelineConfig = {
      ...GROUP_CONFIG,
      comparisons: [
        {
          field: 'group',
          scorerName: 'exact',
          levels: [{ label: 'match', threshold: 0.5 }],
        },
        {
          field: 'name',
          scorerName: 'jaro_winkler',
          levels: [
            { label: 'strong', threshold: 0.85 },
            { label: 'weak', threshold: 0.5 },
          ],
        },
      ],
      continuousAggregation: { prior: 0.2, samplePerSide: 100 },
    };
    const memory = await runPipeline(records, config);
    const backend = new NodeDuckDBBackend(':memory:');
    try {
      const sql = await runSqlPipeline(records, config, backend);
      const memoryWeights = pairWeights(memory.scoredPairs);
      const sqlWeights = pairWeights(sql.pairs);
      expect(sqlWeights.size).toBe(memoryWeights.size);
      for (const [key, weight] of sqlWeights) {
        expect(memoryWeights.has(key)).toBe(true);
        expect(Math.abs(weight - memoryWeights.get(key)!)).toBeLessThan(2e-5);
      }
      // The exact comparison is constant on candidates and cannot separate
      // them, while the raw similarity still orders the pairs.
      expect(sql.pairs.every((pair) => Number.isFinite(pair.weight))).toBe(true);
    } finally {
      await backend.close();
    }
  });

  it('fits continuous aggregation on the linkage path (right ids rebased)', async () => {
    const left: RawRecord[] = [
      { group: 'g1', name: 'alpha-beta' },
      { group: 'g1', name: 'alphx-betb' },
      { group: 'other', name: 'zzzzzz' },
    ];
    const right: RawRecord[] = [
      { group: 'g1', name: 'alpha-betb' },
      { group: 'g1', name: 'zzzzzz' },
    ];
    const discreteBackend = new NodeDuckDBBackend(':memory:');
    const continuousBackend = new NodeDuckDBBackend(':memory:');
    try {
      const discrete = await runSqlLinkage(left, right, GROUP_CONFIG, discreteBackend);
      const continuous = await runSqlLinkage(
        left,
        right,
        { ...GROUP_CONFIG, continuousAggregation: { prior: 0.2, samplePerSide: 100 } },
        continuousBackend,
      );
      expect(discrete.pairs.length).toBeGreaterThan(0);
      expect(continuous.pairs.length).toBe(discrete.pairs.length);
      const discreteWeights = pairWeights(discrete.pairs);
      const continuousWeights = pairWeights(continuous.pairs);
      expect([...continuousWeights.keys()].sort()).toEqual([...discreteWeights.keys()].sort());
      // The linkage chance sample differs from the discrete one; the scores
      // stay finite and move, proving the continuous branch actually ran.
      const moved = continuous.pairs.filter(
        (pair) =>
          Math.abs(
            (continuousWeights.get(`${pair.leftId}:${pair.rightId}`) ?? 0) -
              (discreteWeights.get(`${pair.leftId}:${pair.rightId}`) ?? 0),
          ) > 1e-6,
      );
      expect(moved.length).toBeGreaterThan(0);
    } finally {
      await discreteBackend.close();
      await continuousBackend.close();
    }
  });

  it('refuses continuous aggregation when no comparison applies to both sides', async () => {
    const backend = new NodeDuckDBBackend(':memory:');
    try {
      const config: PipelineConfig = {
        blocking: { passes: [{ fields: ['group'], transforms: ['lowercase'] }] },
        comparisons: [
          {
            field: 'missing_column',
            scorerName: 'exact',
            levels: [{ label: 'match', threshold: 0.5 }],
          },
        ],
        matchThreshold: 0.5,
        continuousAggregation: {},
      };
      await expect(runSqlLinkage(records, records, config, backend)).rejects.toThrow(
        'continuousAggregation requires at least one comparison',
      );
    } finally {
      await backend.close();
    }
  });
});

describe('continuous aggregation with embedding comparisons', () => {
  afterEach(() => {
    // Each test owns its own backend and closes it in a finally block.
  });

  /**
   * Deterministic provider: the text names its unit axis, so identical text is
   * cosine 1, siblings on other axes are 0 and the offer identity is explicit.
   */
  class UnitProvider implements IEmbeddingProvider {
    readonly name = 'unit-8';
    readonly dimensions = 8;
    initialize(): Promise<void> {
      return Promise.resolve();
    }
    embed(texts: readonly string[]): Promise<Float32Array[]> {
      return Promise.resolve(
        texts.map((text) => {
          const vector = new Float32Array(8);
          const match = /unit-(\d+)/.exec(text);
          vector[match === null ? 7 : Number(match[1])] = 1;
          return vector;
        }),
      );
    }
    dispose(): Promise<void> {
      return Promise.resolve();
    }
  }

  const embeddingSpec = {
    field: 'title',
    name: 'title_semantic',
    scorerName: 'embedding_cosine',
    textFields: ['title', 'description'],
    levels: [
      { label: 'strong', threshold: 0.9 },
      { label: 'weak', threshold: 0.1 },
    ],
  } as const;

  it('scores an embedding comparison through the continuous tilt on the SQL path', async () => {
    // Two blocking groups: the g1 duplicate agrees semantically while its
    // sibling differs; every cross-group pair is absent from the candidates
    // but present in the chance sample, so the fitted tilt is positive.
    const records: RawRecord[] = [
      { group: 'g1', title: 'alpha', description: 'unit-0' },
      { group: 'g1', title: 'alpha', description: 'unit-0' },
      { group: 'g1', title: 'alpha', description: 'unit-1' },
      { group: 'g2', title: 'beta', description: 'unit-2' },
      { group: 'g2', title: 'beta', description: 'unit-3' },
    ];
    const config: PipelineConfig = {
      blocking: { passes: [{ fields: ['group'], transforms: ['lowercase'] }] },
      comparisons: [embeddingSpec],
      matchThreshold: 0.5,
      continuousAggregation: { prior: 0.2, samplePerSide: 100 },
    };
    const backend = new NodeDuckDBBackend(':memory:');
    try {
      const result = await runSqlPipeline(records, config, backend, {
        provider: new UnitProvider(),
      });
      expect(result.pairs.length).toBe(4);
      const weights = new Map(result.pairs.map((p) => [`${p.leftId}:${p.rightId}`, p.weight]));
      expect(weights.get('0:1')!).toBeGreaterThan(weights.get('0:2')!);
      expect(result.pairs.every((p) => Number.isFinite(p.weight))).toBe(true);
    } finally {
      await backend.close();
    }
  });

  it('treats blank embedding values as a zero similarity on the continuous SQL path', async () => {
    // Every composed text is blank: no vector table is materialised and the
    // raw similarity column resolves to 0 for every candidate pair.
    const records: RawRecord[] = [
      { group: 'g1', title: '   ', description: '' },
      { group: 'g1', title: '', description: '  ' },
      { group: 'g1', title: null, description: null },
    ];
    const config: PipelineConfig = {
      blocking: { passes: [{ fields: ['group'], transforms: ['lowercase'] }] },
      comparisons: [embeddingSpec],
      matchThreshold: 0.5,
      continuousAggregation: { prior: 0.2, samplePerSide: 100 },
    };
    const backend = new NodeDuckDBBackend(':memory:');
    try {
      const result = await runSqlPipeline(records, config, backend, {
        provider: new UnitProvider(),
      });
      expect(result.pairs.length).toBe(3);
      expect(result.pairs.every((p) => Number.isFinite(p.weight))).toBe(true);
    } finally {
      await backend.close();
    }
  });
});
