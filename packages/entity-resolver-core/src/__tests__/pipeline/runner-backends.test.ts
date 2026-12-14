/**
 * Pipeline runner integration points that the default in-memory path never
 * reaches: the SQL-pushdown backend, the candidate-pair sampler floor, the
 * streaming source adapter and the boundary gate (including its failure
 * containment).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import type { ISqlBackend, SqlRow } from '../../interfaces/ISqlBackend.js';
import { runPipeline, runPipelineFromSource } from '../../pipeline/runner.js';
import { resetCircuitBreaker } from '../../llm/scorer.js';
import type { PipelineConfig, RawRecord } from '../../index.js';

const config: PipelineConfig = {
  blocking: { passes: [{ fields: ['name'], transforms: ['lowercase'] }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact', threshold: 0.95 },
        { label: 'close', threshold: 0.8 },
      ],
    },
  ],
  matchThreshold: 0.5,
};

/** Minimal ISqlBackend that answers every query from a script. */
class ScriptedBackend implements ISqlBackend {
  readonly queries: string[] = [];
  readonly dropped: string[] = [];

  constructor(private readonly answer: (sql: string) => SqlRow[]) {}

  query(sql: string): Promise<SqlRow[]> {
    this.queries.push(sql);
    return Promise.resolve(this.answer(sql));
  }
  createTempTable(): Promise<void> {
    return Promise.resolve();
  }
  streamToTable(): Promise<void> {
    return Promise.resolve();
  }
  rowCount(tableName: string): Promise<number> {
    // The pipeline asks for the candidate-pair count before comparing; any
    // other table reports empty.
    return Promise.resolve(tableName.startsWith('__er_b_') ? 2 : 0);
  }
  dropTempTable(name: string): Promise<void> {
    this.dropped.push(name);
    return Promise.resolve();
  }
  exec(): Promise<void> {
    return Promise.resolve();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
  createFunction(): Promise<void> {
    return Promise.resolve();
  }
}

const records: RawRecord[] = [
  { name: 'ann lee' },
  { name: 'ann lee' },
  { name: 'bob ray' },
  { name: 'bob ray' },
];

describe('runPipeline — SQL pushdown backend', () => {
  it('clusters the pairs the backend returns', async () => {
    const backend = new ScriptedBackend((sql) =>
      sql.includes('match_weight')
        ? [
            { left_id: 0, right_id: 1, match_weight: 2.5 },
            { left_id: 2, right_id: 3, match_weight: -3 },
          ]
        : [],
    );

    const result = await runPipeline(records, config, { sqlBackend: backend });

    expect(result.clusters.size).toBe(1);
    expect([...[...result.clusters.values()][0]!.memberIds].sort()).toStrictEqual([0, 1]);
    expect([...result.singletons].sort((a, b) => a - b)).toStrictEqual([2, 3]);
    expect(result.scoredPairs).toHaveLength(2);
    expect(result.scoredPairs[0]).toMatchObject({ leftId: 0, rightId: 1 });
    expect(result.scoredPairs[0]!.score).toBeCloseTo(0.8497, 3);
    expect(result.scoredPairs[1]).toMatchObject({ leftId: 2, rightId: 3 });
    expect(result.scoredPairs[1]!.score).toBeCloseTo(0.1111, 3);
    expect(result.statistics).toMatchObject({
      totalRecords: 4,
      matchedRecords: 2,
      matchRate: 0.5,
      totalClusters: 1,
    });
    expect(result.diagnostics.muParameters.size).toBe(0);
    // Input, key, blocked and level tables are all released.
    expect(backend.dropped.length).toBeGreaterThanOrEqual(4);
  });

  it('reports a zero match count when the backend yields no cluster', async () => {
    const backend = new ScriptedBackend(() => []);
    const result = await runPipeline(records, config, { sqlBackend: backend });
    expect(result.clusters.size).toBe(0);
    expect(result.statistics.matchedRecords).toBe(0);
    expect(result.statistics.matchRate).toBe(0);
  });
});

describe('runPipeline — candidate sampling', () => {
  it('keeps a floor of ten candidates when the sampler under-samples', async () => {
    const wide: RawRecord[] = Array.from({ length: 40 }, (_, i) => ({
      name: i % 2 === 0 ? 'john smith' : 'jon smith',
    }));
    const result = await runPipeline(wide, config, { maxPairs: 1 });
    // 380 candidate pairs exist; the sampler keeps ~1, then the floor tops it
    // up to ten, so the result stays two orders of magnitude below the pool.
    expect(result.scoredPairs.length).toBeGreaterThanOrEqual(10);
    expect(result.scoredPairs.length).toBeLessThan(30);
  });
});

describe('runPipeline — immutable input', () => {
  it('leaves the caller corpus untouched when mutateInput is false', async () => {
    const corpus: RawRecord[] = [{ name: 'ANN  LEE' }, { name: 'ann lee' }, { name: 'bob ray' }];
    const snapshot = JSON.stringify(corpus);
    await runPipeline(corpus, config, { mutateInput: false });
    expect(JSON.stringify(corpus)).toBe(snapshot);
  });
});

describe('runPipelineFromSource', () => {
  it('drains the async iterable before running', async () => {
    async function* read(): AsyncIterable<RawRecord> {
      yield { name: 'ann lee' };
      yield { name: 'ann lee' };
    }
    const result = await runPipelineFromSource({ read }, config);
    expect(result.statistics.totalRecords).toBe(2);
    expect(result.clusters.size).toBe(1);
  });
});

describe('runPipeline — boundary gate', () => {
  beforeEach(() => {
    // The breaker is module-level state shared across runs, keyed by
    // provider:model, so a previous test's failures must not decide this one.
    resetCircuitBreaker();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const corpus: RawRecord[] = [{ name: 'ann lee' }, { name: 'ann lee' }, { name: 'bob ray' }];

  function gate(): PipelineConfig {
    return {
      ...config,
      matchThreshold: 0.5,
      boundaryGate: {
        apiKey: 'test-key',
        model: 'stub-model-gate',
        apiBaseUrl: 'https://llm.invalid/v1',
        pairsPerRun: 10,
      },
    };
  }

  function stubVerdict(score: number): void {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [
              { message: { content: JSON.stringify({ score, reasoning: 'stub verdict' }) } },
            ],
            usage: { prompt_tokens: 12, completion_tokens: 4 },
          }),
          { status: 200 },
        ),
      ),
    );
  }

  it('drops the pairs the model rejects and reports what it read', async () => {
    stubVerdict(0.05);
    const result = await runPipeline(corpus, gate());

    expect(result.scoredPairs).toStrictEqual([]);
    expect(result.boundaryGate?.rejected).toBeGreaterThan(0);
    expect(result.boundaryGate?.accepted).toBe(0);
    // Every pair the gate kept is gone; the ran-but-rejected count is the evidence.
    expect(result.boundaryGate?.evaluated).toBe(result.boundaryGate?.rejected);
  });

  it('keeps the calibrated score of the pairs the model confirms', async () => {
    const baseline = await runPipeline(corpus, config);
    stubVerdict(0.95);
    const gated = await runPipeline(corpus, gate());

    expect(gated.scoredPairs).toHaveLength(baseline.scoredPairs.length);
    // Gating decides membership, not ranking: the score must survive untouched
    // even though the model answered 0.95.
    expect(gated.scoredPairs.map((p) => p.probability)).toStrictEqual(
      baseline.scoredPairs.map((p) => p.probability),
    );
    expect(gated.boundaryGate?.accepted).toBeGreaterThan(0);
  });

  it('never calls the provider when the run is budgeted to zero pairs', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const baseline = await runPipeline(corpus, config);

    const result = await runPipeline(corpus, {
      ...config,
      boundaryGate: { apiKey: 'test-key', pairsPerRun: 0 },
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.scoredPairs).toHaveLength(baseline.scoredPairs.length);
    expect(result.boundaryGate?.evaluated).toBe(0);
  });

  it('contains a provider failure and keeps the Fellegi-Sunter ranking', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const baseline = await runPipeline(corpus, config);

    // An unknown provider has no defaults entry, so provider resolution throws
    // before any request is issued; the pipeline must degrade, not abort.
    const result = await runPipeline(corpus, {
      ...config,
      boundaryGate: {
        apiKey: 'test-key',
        provider: 'unknown-provider' as unknown as 'custom',
        pairsPerRun: 10,
      },
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.statistics.totalRecords).toBe(corpus.length);
    expect(result.scoredPairs).toHaveLength(baseline.scoredPairs.length);
    expect(result.boundaryGate?.evaluated).toBe(0);
  });
});
