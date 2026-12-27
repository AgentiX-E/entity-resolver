// Tests for the canonical projection of a pipeline result.

import { describe, it, expect } from 'vitest';
import { runPipeline, toCanonicalResult } from '../../index.js';
import type {
  Cluster,
  FieldMuParams,
  MatchWeightBin,
  PipelineConfig,
  PipelineResult,
  RawRecord,
  ScoredPair,
} from '../../index.js';

function syntheticResult(overrides: Partial<PipelineResult> = {}): PipelineResult {
  const clusters = new Map<string, Cluster>([
    ['cc_3', { clusterId: 'cc_3', memberIds: [5, 2], cohesion: 0.25 }],
    ['cc_1', { clusterId: 'cc_1', memberIds: [4, 0], cohesion: 0.5 }],
  ]);

  const scoredPairs: ScoredPair[] = [
    { leftId: 2, rightId: 5, score: 0.9, probability: 0.9, weight: 3.2 },
    { leftId: 0, rightId: 4, score: 0.8, weight: 2 },
    { leftId: 0, rightId: 3, score: 0.1, probability: 0.1 },
  ];

  const muParameters = new Map<string, FieldMuParams>([
    [
      'name',
      {
        mProbabilities: new Map([
          ['name:weak_match', 0.2],
          ['name:exact_match', 0.8],
        ]),
        uProbabilities: new Map([
          ['name:weak_match', 0.5],
          ['name:exact_match', 0.1],
        ]),
      },
    ],
    [
      'city',
      {
        mProbabilities: new Map([['city:exact_match', 0.7]]),
        uProbabilities: new Map([['city:exact_match', 0.3]]),
      },
    ],
  ]);

  const matchWeightDistribution: MatchWeightBin[] = [
    { minWeight: 0, maxWeight: 2, count: 2 },
    { minWeight: -2, maxWeight: 0, count: 1 },
  ];

  return {
    clusters,
    scoredPairs,
    singletons: [3, 1],
    statistics: {
      totalRecords: 6,
      totalClusters: 2,
      matchedRecords: 4,
      matchRate: 4 / 6,
      averageClusterSize: 2,
      maxClusterSize: 2,
      executionTimeMs: 123.456,
    },
    diagnostics: {
      muParameters,
      matchWeightDistribution,
      unlinkableCount: 7,
    },
    ...overrides,
  };
}

describe('toCanonicalResult', () => {
  it('turns clusters into a sorted array with ascending members', () => {
    const canonical = toCanonicalResult(syntheticResult());

    expect(canonical.clusters).toEqual([
      { clusterId: 'cc_1', memberIds: [0, 4], cohesion: 0.5 },
      { clusterId: 'cc_3', memberIds: [2, 5], cohesion: 0.25 },
    ]);
  });

  it('sorts clusters with no members by clusterId and keeps them last', () => {
    const result = syntheticResult({
      clusters: new Map<string, Cluster>([
        ['cc_b', { clusterId: 'cc_b', memberIds: [], cohesion: 0 }],
        ['cc_a', { clusterId: 'cc_a', memberIds: [], cohesion: 0 }],
        ['cc_0', { clusterId: 'cc_0', memberIds: [1], cohesion: 0 }],
      ]),
    });

    const canonical = toCanonicalResult(result);

    expect(canonical.clusters.map((c) => c.clusterId)).toEqual(['cc_0', 'cc_a', 'cc_b']);
  });

  it('orders clusters by smallest member and breaks ties by clusterId', () => {
    const result = syntheticResult({
      clusters: new Map<string, Cluster>([
        ['cc_z', { clusterId: 'cc_z', memberIds: [3, 4], cohesion: 0 }],
        ['cc_b', { clusterId: 'cc_b', memberIds: [3, 5], cohesion: 0 }],
        ['cc_a', { clusterId: 'cc_a', memberIds: [1, 2], cohesion: 0 }],
      ]),
    });

    const canonical = toCanonicalResult(result);

    expect(canonical.clusters.map((c) => c.clusterId)).toEqual(['cc_a', 'cc_b', 'cc_z']);
  });

  it('sorts scored pairs by leftId then rightId and preserves optional fields', () => {
    const canonical = toCanonicalResult(syntheticResult());

    expect(canonical.scoredPairs).toEqual([
      { leftId: 0, rightId: 3, score: 0.1, probability: 0.1 },
      { leftId: 0, rightId: 4, score: 0.8, weight: 2 },
      { leftId: 2, rightId: 5, score: 0.9, probability: 0.9, weight: 3.2 },
    ]);
  });

  it('omits optional fields that were absent instead of writing undefined', () => {
    const canonical = toCanonicalResult(syntheticResult());
    const [first] = canonical.scoredPairs;

    expect(Object.keys(first!)).toEqual(['leftId', 'rightId', 'score', 'probability']);
  });

  it('sorts singletons ascending', () => {
    const canonical = toCanonicalResult(syntheticResult());
    expect(canonical.singletons).toEqual([1, 3]);
  });

  it('drops executionTimeMs and keeps the remaining statistics', () => {
    const canonical = toCanonicalResult(syntheticResult());

    expect('executionTimeMs' in canonical.statistics).toBe(false);
    expect(canonical.statistics).toEqual({
      totalRecords: 6,
      totalClusters: 2,
      matchedRecords: 4,
      matchRate: 4 / 6,
      averageClusterSize: 2,
      maxClusterSize: 2,
    });
  });

  it('flattens mu parameters into field-sorted arrays with sorted keys', () => {
    const canonical = toCanonicalResult(syntheticResult());

    expect(canonical.diagnostics.muParameters).toEqual([
      {
        field: 'city',
        m: [{ key: 'city:exact_match', value: 0.7 }],
        u: [{ key: 'city:exact_match', value: 0.3 }],
      },
      {
        field: 'name',
        m: [
          { key: 'name:exact_match', value: 0.8 },
          { key: 'name:weak_match', value: 0.2 },
        ],
        u: [
          { key: 'name:exact_match', value: 0.1 },
          { key: 'name:weak_match', value: 0.5 },
        ],
      },
    ]);
  });

  it('sorts three fields in code-unit order regardless of insertion order', () => {
    const result = syntheticResult({
      diagnostics: {
        muParameters: new Map([
          [
            'zeta',
            {
              mProbabilities: new Map([
                ['zeta:b', 0.2],
                ['zeta:a', 0.1],
              ]),
              uProbabilities: new Map(),
            },
          ],
          ['alpha', { mProbabilities: new Map([['alpha:a', 0.3]]), uProbabilities: new Map() }],
          [
            'mu',
            {
              mProbabilities: new Map([
                ['mu:z', 0.4],
                ['mu:a', 0.5],
              ]),
              uProbabilities: new Map(),
            },
          ],
        ]),
        matchWeightDistribution: [],
        unlinkableCount: 0,
      },
    });

    const canonical = toCanonicalResult(result);
    expect(canonical.diagnostics.muParameters.map((p) => p.field)).toEqual(['alpha', 'mu', 'zeta']);
    expect(canonical.diagnostics.muParameters[2]!.m.map((p) => p.key)).toEqual([
      'zeta:a',
      'zeta:b',
    ]);
  });

  it('sorts the match-weight distribution by bounds', () => {
    const canonical = toCanonicalResult(syntheticResult());

    expect(canonical.diagnostics.matchWeightDistribution).toEqual([
      { minWeight: -2, maxWeight: 0, count: 1 },
      { minWeight: 0, maxWeight: 2, count: 2 },
    ]);
  });

  it('breaks equal minWeight ties by maxWeight', () => {
    const result = syntheticResult({
      diagnostics: {
        muParameters: new Map(),
        matchWeightDistribution: [
          { minWeight: 1, maxWeight: 4, count: 1 },
          { minWeight: 1, maxWeight: 2, count: 1 },
        ],
        unlinkableCount: 0,
      },
    });

    const canonical = toCanonicalResult(result);
    expect(canonical.diagnostics.matchWeightDistribution.map((b) => b.maxWeight)).toEqual([2, 4]);
  });

  it('keeps unlinkableCount and boundaryGate when present, omits it when absent', () => {
    const gate = {
      mode: 'gate' as const,
      threshold: 0.5,
      pairsPerRun: 10,
      evaluated: 4,
      accepted: 2,
      rejected: 1,
      belowPairs: 0,
      belowEvaluated: 0,
      promoted: 0,
      promotionThreshold: 0.5,
      beyondPairs: 0,
      beyondEvaluated: 0,
      uncertain: 0,
      neutral: 1,
      secondOpinionEvaluated: 0,
      secondOpinionRecovered: 0,
      secondOpinionThreshold: 0.5,
      secondOpinionBaseFloor: 0,
      secondOpinionUnparseable: 0,
      secondOpinionCircuitOpen: 0,
      secondOpinionRequestFailed: 0,
      secondOpinionDeclined: 0,
      reviewerEvaluated: 0,
      reviewerRecovered: 0,
      reviewerThreshold: 0.5,
      reviewerBaseFloor: 0.9,
      reviewerUnparseable: 0,
      reviewerCircuitOpen: 0,
      reviewerRequestFailed: 0,
      reviewerDeclined: 0,
      policyOverruledRejections: 0,
      policyOverruledAcceptances: 0,
      unparseable: 0,
      circuitOpen: 0,
      requestFailed: 0,
      declined: 0,
      promptTokens: 100,
      completionTokens: 20,
      costUSD: 0.001,
      stoppedForBudget: false,
    };

    const without = toCanonicalResult(syntheticResult());
    expect(without.diagnostics.unlinkableCount).toBe(7);
    expect('boundaryGate' in without).toBe(false);

    const withGate = toCanonicalResult(syntheticResult({ boundaryGate: gate }));
    expect(withGate.boundaryGate).toEqual(gate);
  });

  it('does not mutate the input result', () => {
    const result = syntheticResult();
    const originalOrder = [...result.scoredPairs].map((p) => `${p.leftId}-${p.rightId}`);
    const originalMembers = [...result.clusters.get('cc_3')!.memberIds];

    toCanonicalResult(result);

    expect(result.scoredPairs.map((p) => `${p.leftId}-${p.rightId}`)).toEqual(originalOrder);
    expect(result.clusters.get('cc_3')!.memberIds).toEqual(originalMembers);
    expect(result.singletons).toEqual([3, 1]);
  });

  it('serialises to identical JSON across repeated runs of the same input', async () => {
    const config: PipelineConfig = {
      blocking: { passes: [{ fields: ['name'], transforms: ['strip', 'lowercase'] }] },
      comparisons: [
        {
          field: 'name',
          scorerName: 'jaro_winkler',
          levels: [
            { label: 'exact_match', threshold: 0.95 },
            { label: 'weak_match', threshold: 0.5 },
          ],
        },
      ],
      matchThreshold: 0.5,
    };
    const records: RawRecord[] = [
      { name: 'John Smith' },
      { name: 'Jon Smith' },
      { name: 'Jane Doe' },
      { name: 'John Smith' },
    ];

    const first = await runPipeline(
      records.map((r) => ({ ...r })),
      config,
    );
    const second = await runPipeline(
      records.map((r) => ({ ...r })),
      config,
    );

    const firstJson = JSON.stringify(toCanonicalResult(first));
    const secondJson = JSON.stringify(toCanonicalResult(second));

    expect(firstJson).toBe(secondJson);
    // The raw result still carries a wall clock, which is exactly why the
    // canonical projection exists.
    expect(typeof first.statistics.executionTimeMs).toBe('number');
    expect('executionTimeMs' in JSON.parse(firstJson).statistics).toBe(false);
  });

  it('produces a stable JSON string for a synthetic result', () => {
    const json = JSON.stringify(toCanonicalResult(syntheticResult()));

    expect(json).toBe(
      JSON.stringify({
        clusters: [
          { clusterId: 'cc_1', memberIds: [0, 4], cohesion: 0.5 },
          { clusterId: 'cc_3', memberIds: [2, 5], cohesion: 0.25 },
        ],
        scoredPairs: [
          { leftId: 0, rightId: 3, score: 0.1, probability: 0.1 },
          { leftId: 0, rightId: 4, score: 0.8, weight: 2 },
          { leftId: 2, rightId: 5, score: 0.9, probability: 0.9, weight: 3.2 },
        ],
        singletons: [1, 3],
        statistics: {
          totalRecords: 6,
          totalClusters: 2,
          matchedRecords: 4,
          matchRate: 4 / 6,
          averageClusterSize: 2,
          maxClusterSize: 2,
        },
        diagnostics: {
          muParameters: [
            {
              field: 'city',
              m: [{ key: 'city:exact_match', value: 0.7 }],
              u: [{ key: 'city:exact_match', value: 0.3 }],
            },
            {
              field: 'name',
              m: [
                { key: 'name:exact_match', value: 0.8 },
                { key: 'name:weak_match', value: 0.2 },
              ],
              u: [
                { key: 'name:exact_match', value: 0.1 },
                { key: 'name:weak_match', value: 0.5 },
              ],
            },
          ],
          matchWeightDistribution: [
            { minWeight: -2, maxWeight: 0, count: 1 },
            { minWeight: 0, maxWeight: 2, count: 2 },
          ],
          unlinkableCount: 7,
        },
      }),
    );
  });
});
