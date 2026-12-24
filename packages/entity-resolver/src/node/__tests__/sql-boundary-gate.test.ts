/**
 * SQL path: the boundary gate must filter what the engine scored.
 *
 * The benchmark that justified the gate ran on `runSqlLinkage`, so the shipped
 * path has to be the measured one — a gate that exists only on the in-memory
 * pipeline would be a feature the numbers never covered. These tests run a real
 * in-memory DuckDB; only the provider is stubbed, because it is the one process
 * boundary the pipeline cannot own.
 *
 * Two properties are asserted, and both were measured rather than assumed:
 *   1. A rejection removes the row and nothing else changes — the survivors keep
 *      the engine's own `weight`, which the pair type does not even carry.
 *   2. A confirmation leaves the score alone: gating decides membership, not
 *      ranking.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { runPipeline, runSqlLinkage, runSqlPipeline } from '../../index.js';
import type { PipelineConfig } from '../../index.js';
import { NodeDuckDBBackend } from '../duckdb-backend.js';

const backends: NodeDuckDBBackend[] = [];

function create(): NodeDuckDBBackend {
  const backend = new NodeDuckDBBackend(':memory:');
  backends.push(backend);
  return backend;
}

afterEach(async () => {
  vi.unstubAllGlobals();
  for (const backend of backends.splice(0)) await backend.close();
});

const BASE: PipelineConfig = {
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.99 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  // City blocks, name compares: a blocking key has to be equal on both sides,
  // so the near-miss names can only be scored if they share a different field.
  blocking: { passes: [{ fields: ['city'], transforms: ['lowercase'] }] },
  matchThreshold: 0.5,
};

const LEFT = [
  { name: 'acme widget', city: 'paris' },
  { name: 'zenith bracket', city: 'paris' },
];
const RIGHT = [
  { name: 'acme widgets', city: 'paris' },
  { name: 'zenith brackets', city: 'paris' },
];

/** A provider that answers every pair with one verdict. */
function stubVerdict(score: number): void {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ score, reasoning: 'stub' }) } }],
          usage: { prompt_tokens: 10, completion_tokens: 4 },
        }),
        { status: 200 },
      ),
    ),
  );
}

/** The same pipeline, with the gate attached. */
function gated(): PipelineConfig {
  return {
    ...BASE,
    boundaryGate: {
      apiKey: 'test-key',
      model: 'stub',
      apiBaseUrl: 'https://gate.invalid/v1',
      pairsPerRun: 10,
      maxRetries: 0,
    },
  };
}

describe('runSqlLinkage — boundary gate', () => {
  it('keeps the engine weight of every pair the model confirms', async () => {
    const backend = create();
    const baseline = await runSqlLinkage(LEFT, RIGHT, BASE, backend);
    expect(baseline.pairs.length).toBeGreaterThan(0);

    stubVerdict(0.95);
    const result = await runSqlLinkage(LEFT, RIGHT, gated(), backend);

    expect(result.pairs).toHaveLength(baseline.pairs.length);
    // `weight` survives only if the gate selected rows by key instead of
    // rebuilding them: a rebuilt pair carries no log-odds.
    expect(result.pairs.map((p) => p.weight)).toStrictEqual(baseline.pairs.map((p) => p.weight));
    expect(result.pairs.map((p) => p.probability)).toStrictEqual(
      baseline.pairs.map((p) => p.probability),
    );
    expect(result.boundaryGate?.accepted).toBeGreaterThan(0);
  });

  it('drops every pair the model rejects and reports the read count', async () => {
    const backend = create();
    const baseline = await runSqlLinkage(LEFT, RIGHT, BASE, backend);

    stubVerdict(0.02);
    const result = await runSqlLinkage(LEFT, RIGHT, gated(), backend);

    expect(baseline.pairs.length).toBeGreaterThan(0);
    expect(result.pairs).toStrictEqual([]);
    expect(result.boundaryGate?.rejected).toBe(baseline.pairs.length);
    expect(result.boundaryGate?.costUSD).toBeGreaterThan(0);
  });

  it('prompts one record from each pool, never the left one twice', async () => {
    // Both pools hold distinct names. Without the id rebase the right-hand id
    // indexes the left pool, so the prompt shows a left record on both sides —
    // which reads as a near-duplicate and inflates every verdict.
    const prompts: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { messages: { content: string }[] };
      prompts.push(body.messages.map((m) => m.content).join('\n'));
      return Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"score":0.9,"reasoning":"same"}' } }],
          }),
          { status: 200 },
        ),
      );
    });

    const backend = create();
    await runSqlLinkage(LEFT, RIGHT, gated(), backend);

    const leftNames = LEFT.map((r) => r.name);
    const rightNames = RIGHT.map((r) => r.name);
    expect(prompts.length).toBeGreaterThan(0);
    for (const prompt of prompts) {
      const [before, after] = prompt.split('Record B:');
      const nameOf = (block: string | undefined): string =>
        /name: (.+)/.exec(block ?? '')?.[1]?.trim() ?? '';
      expect(leftNames).toContain(nameOf(before));
      expect(rightNames).toContain(nameOf(after));
    }
  });
});

describe('runSqlPipeline — boundary gate', () => {
  it('gates a dedupe run without rebasing ids', async () => {
    const backend = create();
    const records = [
      { name: 'ann lee', city: 'paris' },
      { name: 'ann lee', city: 'paris' },
      { name: 'bob ray', city: 'paris' },
    ];
    const baseline = await runSqlPipeline(records, BASE, backend);
    expect(baseline.pairs.length).toBeGreaterThan(0);

    stubVerdict(0.01);
    const result = await runSqlPipeline(records, gated(), backend);

    expect(result.pairs).toStrictEqual([]);
    expect(result.boundaryGate?.rejected).toBe(baseline.pairs.length);
    expect(result.stats.scoredPairs).toBe(baseline.stats.scoredPairs);
  });
});

describe('blocking rules that name a column the data lacks', () => {
  it('returns no candidates instead of failing on an uncreated key table', async () => {
    // A pass on `city` cannot key records that have no `city`. The engine would
    // never create the key table, and the next statement used to die with a
    // catalog error — while the in-memory path returned an empty result.
    const config: PipelineConfig = {
      ...BASE,
      blocking: { passes: [{ fields: ['city'], transforms: ['lowercase'] }] },
    };
    const result = await runSqlPipeline(
      [{ name: 'ann lee' }, { name: 'ann lee' }],
      config,
      create(),
    );

    expect(result.pairs).toStrictEqual([]);
    expect(result.stats.blockedPairs).toBe(0);
    expect(result.stats.inputRows).toBe(2);
  });

  it('keeps the passes that do name a present column', async () => {
    const config: PipelineConfig = {
      ...BASE,
      blocking: {
        passes: [
          { fields: ['city'], transforms: ['lowercase'] },
          { fields: ['name'], transforms: ['lowercase'] },
        ],
      },
    };
    const result = await runSqlPipeline(
      [{ name: 'ann lee' }, { name: 'ann lee' }, { name: 'bob ray' }],
      config,
      create(),
    );
    expect(result.pairs.length).toBeGreaterThan(0);
  });
});

describe('runPipeline with sqlBackend — boundary gate', () => {
  it('reports the gate on the pushdown result instead of dropping it', async () => {
    // The pushdown path converts the SQL result to ScoredPair for clustering;
    // the gate report has to travel with it, or a caller who configured a
    // budget cannot see what the gate read, rejected or spent.
    const records = [
      { name: 'ann lee', city: 'paris' },
      { name: 'ann lee', city: 'paris' },
      { name: 'bob ray', city: 'paris' },
    ];
    const baseline = await runPipeline(records, BASE, { sqlBackend: create() });
    expect(baseline.scoredPairs.length).toBeGreaterThan(0);
    expect(baseline.boundaryGate).toBeUndefined();

    stubVerdict(0.01);
    const result = await runPipeline(records, gated(), { sqlBackend: create() });
    expect(result.boundaryGate?.rejected).toBe(baseline.scoredPairs.length);
    expect(result.boundaryGate?.evaluated).toBeGreaterThan(0);
    expect(result.boundaryGate?.costUSD).toBeGreaterThan(0);
    expect(result.scoredPairs).toStrictEqual([]);
  });
});
