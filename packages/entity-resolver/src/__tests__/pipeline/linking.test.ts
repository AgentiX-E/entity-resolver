// Tests for Record Linking and Gazetteer matching APIs.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { gazetteerMatch, linkRecords, autoConfigure } from '../../index.js';
import { resetCircuitBreaker } from '../../llm/scorer.js';

// ═══════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════

function makeComparisons(records: Record<string, unknown>[]) {
  return autoConfigure(records).config.comparisons;
}

// ═══════════════════════════════════════════════════════════════
// Gazetteer Matching
// ═══════════════════════════════════════════════════════════════

describe('gazetteerMatch', () => {
  it('G1: matches identical records across query and index', async () => {
    const queries = [{ name: 'Alice', city: 'NYC' }];
    const index = [{ name: 'Alice', city: 'NYC' }];
    const comps = makeComparisons([...queries, ...index]);

    const result = await gazetteerMatch(queries, index, {
      comparisons: comps,
      matchThreshold: 0.5,
    });

    expect(result.queryToIndexMatches.length).toBeGreaterThanOrEqual(1);
    const match = result.queryToIndexMatches[0]!;
    expect(match.score).toBeGreaterThan(0.5);
  });

  it('G2: handles multi-query, multi-index records', async () => {
    const queries = [
      { name: 'Alice', city: 'NYC' },
      { name: 'Bob', city: 'LA' },
    ];
    const index = [
      { name: 'Alice', city: 'New York' },
      { name: 'Charlie', city: 'Chicago' },
    ];
    const comps = makeComparisons([...queries, ...index]);

    const result = await gazetteerMatch(queries, index, {
      comparisons: comps,
      matchThreshold: 0.3,
    });

    expect(result.statistics.totalRecords).toBe(4);
    // Alice should match Alice, but Bob may not match Charlie
    expect(result.queryToIndexMatches.length).toBeGreaterThanOrEqual(1);
    expect(result.queryToIndexMatches.length).toBeLessThanOrEqual(4);
  });

  it('G3: threshold filters weak matches', async () => {
    const queries = [
      { name: 'Alice', city: 'NYC' },
      { name: 'Zachary', city: 'Unknown' },
    ];
    const index = [
      { name: 'Alice', city: 'New York' },
      { name: 'Xavier', city: 'Paris' },
    ];
    const comps = makeComparisons([...queries, ...index]);

    const result = await gazetteerMatch(queries, index, {
      comparisons: comps,
      matchThreshold: 0.8,
    });

    // Only Alice-Alice should pass high threshold
    expect(result.queryToIndexMatches.every((p) => p.score >= 0.8)).toBe(true);
  });

  it('G4: scores are in [0, 1] range', async () => {
    const queries = [
      { name: 'A', city: 'X' },
      { name: 'B', city: 'Y' },
    ];
    const index = [
      { name: 'B', city: 'Y' },
      { name: 'C', city: 'Z' },
    ];
    const comps = makeComparisons([...queries, ...index]);

    const result = await gazetteerMatch(queries, index, {
      comparisons: comps,
      matchThreshold: 0,
    });

    for (const pair of result.queryToIndexMatches) {
      expect(pair.score).toBeGreaterThanOrEqual(0);
      expect(pair.score).toBeLessThanOrEqual(1);
    }
  });

  it('G5: returns empty matches when no pairs cross threshold', async () => {
    const queries = [{ given_name: 'john', surname: 'doe' }];
    const index = [{ given_name: 'mary', surname: 'jones' }];
    const comps = makeComparisons([...queries, ...index]);

    const result = await gazetteerMatch(queries, index, {
      comparisons: comps,
      matchThreshold: 0.99,
    });

    expect(result.queryToIndexMatches).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════
// Record Linking
// ═══════════════════════════════════════════════════════════════

describe('linkRecords', () => {
  it('L1: links identical records across datasets', async () => {
    const left = [{ name: 'Alice', city: 'NYC' }];
    const right = [{ name: 'Alice', city: 'New York' }];
    const comps = makeComparisons([...left, ...right]);

    const result = await linkRecords(left, right, {
      comparisons: comps,
      matchThreshold: 0.3,
    });

    expect(result.crossPairs.length).toBeGreaterThanOrEqual(1);
    // Only cross-dataset pairs should exist
    for (const p of result.crossPairs) {
      const isCross =
        (p.leftId < left.length && p.rightId >= left.length) ||
        (p.leftId >= left.length && p.rightId < left.length);
      expect(isCross).toBe(true);
    }
  });

  it('L2: handles multi-record datasets', async () => {
    const left = [
      { name: 'Alice', city: 'NYC' },
      { name: 'Bob', city: 'LA' },
    ];
    const right = [
      { name: 'Alice', city: 'New York' },
      { name: 'Bob', city: 'Los Angeles' },
      { name: 'Charlie', city: 'Chicago' },
    ];
    const comps = makeComparisons([...left, ...right]);

    const result = await linkRecords(left, right, {
      comparisons: comps,
      matchThreshold: 0.3,
    });

    expect(result.statistics.totalRecords).toBe(5);
    expect(result.crossPairs.length).toBeGreaterThanOrEqual(2);
    // All pairs must be cross-dataset
    for (const p of result.crossPairs) {
      const isCross = (p.leftId < 2 && p.rightId >= 2) || (p.leftId >= 2 && p.rightId < 2);
      expect(isCross).toBe(true);
    }
  });

  it('L3: high threshold filters out weak matches', async () => {
    const left = [
      { name: 'Alice', city: 'NYC' },
      { name: 'Zach', city: 'Mars' },
    ];
    const right = [
      { name: 'Alice', city: 'New York' },
      { name: 'Zoe', city: 'Venus' },
    ];
    const comps = makeComparisons([...left, ...right]);

    const result = await linkRecords(left, right, {
      comparisons: comps,
      matchThreshold: 0.95,
    });

    for (const p of result.crossPairs) {
      expect(p.score).toBeGreaterThanOrEqual(0.95);
    }
  });

  it('L4: all scores in [0, 1]', async () => {
    const left = [{ name: 'A' }, { name: 'B' }];
    const right = [{ name: 'C' }, { name: 'D' }];
    const comps = makeComparisons([...left, ...right]);

    const result = await linkRecords(left, right, {
      comparisons: comps,
      matchThreshold: 0,
    });

    for (const p of result.crossPairs) {
      expect(p.score).toBeGreaterThanOrEqual(0);
      expect(p.score).toBeLessThanOrEqual(1);
    }
  });

  it('L5: empty cross-set when no blocking pairs', async () => {
    const left = [{ given_name: 'unique_a', surname: 'xyz_a' }];
    const right = [{ given_name: 'unique_b', surname: 'xyz_b' }];
    const comps = makeComparisons([...left, ...right]);

    const result = await linkRecords(left, right, {
      comparisons: comps,
      matchThreshold: 0.99,
    });

    expect(result.crossPairs).toBeDefined();
    expect(result.statistics.totalRecords).toBe(2);
  });

  it('L6: handles empty left records', async () => {
    const comps = makeComparisons([{ name: 'A' }, { name: 'B' }]);
    const result = await linkRecords([], [{ name: 'A' }], {
      comparisons: comps,
      matchThreshold: 0.5,
    });
    expect(result.crossPairs).toHaveLength(0);
  });

  it('L7: uses blocking config for cross-set pair generation', async () => {
    const left = [
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'Jane', surname: 'Doe' },
    ];
    const right = [
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'Bob', surname: 'Wilson' },
    ];
    const comps = makeComparisons([...left, ...right]);
    const result = await linkRecords(left, right, {
      comparisons: comps,
      matchThreshold: 0.5,
      blocking: {
        passes: [{ fields: ['given_name'], transforms: ['lowercase'] }],
      },
    });
    expect(result.crossPairs).toBeDefined();
    expect(result.statistics.totalRecords).toBe(4);
  });

  it('L8: keeps only cross-set pairs when blocking also emits within-set ones', async () => {
    // Two left records share a surname, so the blocking pass produces a
    // left↔left pair that must not be compared as a cross-set match.
    const left = [
      { given_name: 'John', surname: 'Smith' },
      { given_name: 'Jane', surname: 'Smith' },
    ];
    const right = [{ given_name: 'Zoe', surname: 'Smith' }];
    const comps = makeComparisons([...left, ...right]);

    const result = await linkRecords(left, right, {
      comparisons: comps,
      matchThreshold: 0,
      blocking: { passes: [{ fields: ['surname'], transforms: ['lowercase'] }] },
    });

    // Every surviving pair joins one left-set record to the right-set one;
    // the left↔left pair is dropped.
    for (const pair of result.crossPairs) {
      expect(pair.leftId).toBeLessThan(2);
      expect(pair.rightId).toBe(2);
    }
    expect(result.crossPairs.length).toBeLessThanOrEqual(2);
  });
});

describe('gazetteerMatch — empty input', () => {
  it('G-empty: returns an empty result for an empty query set', async () => {
    const comps = makeComparisons([{ name: 'Ann' }]);
    const result = await gazetteerMatch([], [{ name: 'Ann' }], {
      comparisons: comps,
      matchThreshold: 0.5,
    });

    // A batch with nothing to match is a valid request, not a convergence
    // error from the parameter estimator.
    expect(result.queryToIndexMatches).toStrictEqual([]);
    expect(result.clusters.size).toBe(0);
    expect(result.singletons).toStrictEqual([0]);
    expect(result.statistics).toMatchObject({
      totalRecords: 1,
      matchedRecords: 0,
      matchRate: 0,
    });
  });

  it('G-empty: returns an empty result for an empty index', async () => {
    const comps = makeComparisons([{ name: 'Ann' }]);
    const result = await gazetteerMatch([{ name: 'Ann' }], [], {
      comparisons: comps,
      matchThreshold: 0.5,
    });

    expect(result.queryToIndexMatches).toStrictEqual([]);
    expect(result.statistics.totalRecords).toBe(1);
    expect(result.statistics.matchRate).toBe(0);
  });
});

describe('scored-pair weight contract', () => {
  it('linkRecords exposes the log-odds weight beside the probability', async () => {
    const left = [
      { name: 'Acme Corporation', city: 'Berlin', email: 'info@acme.example' },
      { name: 'Globex Ltd', city: 'Paris', email: 'contact@globex.example' },
    ];
    const right = [
      { name: 'Acme Corporation', city: 'Berlin', email: 'info@acme.example' },
      { name: 'Initech GmbH', city: 'Vienna', email: 'sales@initech.example' },
    ];
    const { config } = autoConfigure([...left, ...right]);
    const result = await linkRecords(left, right, { ...config, matchThreshold: 0 });

    expect(result.scoredPairs.length).toBeGreaterThan(0);
    for (const pair of result.scoredPairs) {
      expect(typeof pair.weight).toBe('number');
      expect(Number.isFinite(pair.weight)).toBe(true);
      // `weight` is the posterior log-odds in bits; the probability is the
      // same number on the saturated scale, so the two must agree.
      if (pair.weight! > -50 && pair.weight! < 50) {
        const odds = 2 ** pair.weight!;
        expect(pair.probability).toBeCloseTo(odds / (1 + odds), 10);
      }
    }
  });

  it('gazetteerMatch exposes the weight on every scored match', async () => {
    const queries = [{ name: 'Acme Corporation', city: 'Berlin' }];
    const index = [{ name: 'Acme Corporation', city: 'Berlin' }];
    const { config } = autoConfigure([...queries, ...index]);
    const result = await gazetteerMatch(queries, index, {
      comparisons: config.comparisons,
      matchThreshold: 0.5,
    });

    expect(result.queryToIndexMatches.length).toBeGreaterThan(0);
    expect(result.queryToIndexMatches.every((p) => typeof p.weight === 'number')).toBe(true);
  });
});

describe('linkRecords — bounded LLM gate', () => {
  const left = [
    { name: 'Alice', city: 'NYC' },
    { name: 'Bob', city: 'LA' },
  ];
  const right = [
    { name: 'Alice', city: 'New York' },
    { name: 'Bob', city: 'Los Angeles' },
  ];

  function verdict(score: number): Response {
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ score, reasoning: 'stub' }) } }],
        usage: { prompt_tokens: 12, completion_tokens: 4 },
      }),
      { status: 200 },
    );
  }

  function gate(overrides: Record<string, unknown> = {}) {
    return {
      apiKey: 'test-key',
      provider: 'deepseek' as const,
      model: 'stub-model',
      apiBaseUrl: 'https://gate.invalid/v1',
      maxRetries: 0,
      retryBaseMs: 0,
      pairsPerRun: 100,
      ...overrides,
    };
  }

  beforeEach(() => {
    resetCircuitBreaker();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('drops cross pairs the model rejects and reports what it spent', async () => {
    const comparisons = makeComparisons([...left, ...right]);
    vi.stubGlobal('fetch', () => Promise.resolve(verdict(0.1)));

    const result = await linkRecords(left, right, {
      comparisons,
      matchThreshold: 0,
      boundaryGate: gate(),
    });

    expect(result.boundaryGate).toBeDefined();
    expect(result.boundaryGate!.evaluated).toBe(4);
    expect(result.boundaryGate!.rejected).toBe(4);
    expect(result.boundaryGate!.accepted).toBe(0);
    expect(result.boundaryGate!.promptTokens).toBe(48);
    expect(result.boundaryGate!.completionTokens).toBe(16);
    expect(result.crossPairs).toHaveLength(0);
    expect(result.scoredPairs).toHaveLength(0);
  });

  it('keeps confirmed pairs at their calibrated score, matching the ungated run', async () => {
    const comparisons = makeComparisons([...left, ...right]);
    const ungated = await linkRecords(left, right, { comparisons, matchThreshold: 0 });
    vi.stubGlobal('fetch', () => Promise.resolve(verdict(0.9)));

    const gated = await linkRecords(left, right, {
      comparisons,
      matchThreshold: 0,
      boundaryGate: gate(),
    });

    expect(gated.boundaryGate!.accepted).toBe(4);
    expect(gated.crossPairs.map((p) => [p.leftId, p.rightId, p.score])).toStrictEqual(
      ungated.crossPairs.map((p) => [p.leftId, p.rightId, p.score]),
    );
  });

  it('leaves the result without a gate report when no gate is configured', async () => {
    const comparisons = makeComparisons([...left, ...right]);
    const result = await linkRecords(left, right, { comparisons, matchThreshold: 0 });
    expect(result.boundaryGate).toBeUndefined();
  });
});
