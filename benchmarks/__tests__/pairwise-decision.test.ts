// Tests for the per-pair LLM decision protocol arm: stratified pair sampling,
// confusion arithmetic (neutral counted as no match), the product-path run
// against a stubbed endpoint, the budget guard and the CLI flags.
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  confusionAt,
  renderPairwiseDecisionMarkdown,
  runPairwiseDecisionArm,
  stratifiedPairSample,
} from '../lib/pairwise-decision-arm.js';
import { blueprintRoundsOptionsFromFlags, ROUNDS_PROTOCOLS } from '../blueprint-rounds.js';

const LEFT = [
  { id: 'l1', title: 'Acme Widget 5d', brand: 'Acme', description: 'widget' },
  { id: 'l2', title: 'Zenith Bracket', brand: 'Zenith', description: 'bracket' },
];
const RIGHT = [
  { id: 'r1', title: 'Acme Widget 5d', brand: 'Acme', description: 'widget' },
  { id: 'r2', title: 'Zenith Bracket', brand: 'Zenith', description: 'bracket' },
];

const PAIRS = [
  { leftId: 'l1', rightId: 'r1', positive: true },
  { leftId: 'l1', rightId: 'r2', positive: false },
];

const OK = (score: number) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ score, reasoning: 'stub' }) } }],
      usage: { prompt_tokens: 100, completion_tokens: 10 },
    }),
    { status: 200 },
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('stratifiedPairSample', () => {
  it('keeps the positive ratio and the input order', () => {
    const pairs = Array.from({ length: 10 }, (_, index) => ({
      index,
      positive: index < 2,
    }));
    const sample = stratifiedPairSample(pairs, 5);
    expect(sample).toHaveLength(5);
    expect(sample.filter((pair) => pair.positive)).toHaveLength(1);
    expect(sample.map((pair) => pair.index)).toEqual(
      [...sample.map((pair) => pair.index)].sort((a, b) => a - b),
    );
  });

  it('returns every pair when the cap is not binding', () => {
    expect(stratifiedPairSample([{ positive: true }], 5)).toHaveLength(1);
  });

  it('rejects a non-positive cap', () => {
    expect(() => stratifiedPairSample([], 0)).toThrow(/maxPairs/);
  });
});

describe('confusionAt', () => {
  it('counts a neutral verdict as no match and computes P/R/F1', () => {
    const pairs = [
      { left: 0, right: 0, positive: true, score: 0.9, neutral: false },
      { left: 0, right: 1, positive: false, score: 0.9, neutral: false },
      { left: 1, right: 1, positive: true, score: 0.5, neutral: true },
      { left: 1, right: 0, positive: false, score: 0.1, neutral: false },
    ];
    const at = confusionAt(pairs, 0.5);
    expect(at).toMatchObject({ tp: 1, fp: 1, fn: 1, tn: 1 });
    expect(at.precision).toBeCloseTo(0.5);
    expect(at.recall).toBeCloseTo(0.5);
    expect(at.f1).toBeCloseTo(0.5);
  });
});

describe('runPairwiseDecisionArm', () => {
  it('scores each labelled pair through the product path', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
      const prompt = body.messages.map((message) => message.content).join('\n');
      prompts.push(prompt);
      return OK(prompt.includes('Zenith') ? 0.1 : 0.9);
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'wdc-products',
      concurrency: 2,
    });
    const reading = outcome.reading;
    expect(prompts).toHaveLength(2);
    expect(reading.protocol).toBe('pairwise');
    expect(reading.evaluatedPairs).toBe(2);
    expect(reading.sampledPairs).toBe(2);
    expect(reading.confusion).toMatchObject({ tp: 1, fp: 0, fn: 0, tn: 1 });
    expect(reading.confusion.f1).toBe(1);
    expect(reading.costUSD).toBeGreaterThan(0);
    expect(reading.costPerThousandPairs).toBeGreaterThan(0);
    expect(reading.sweep).toHaveLength(5);
    expect(reading.scores).toHaveLength(2);
    expect(reading.scores.map((row) => row.positive)).toEqual([true, false]);
    expect(reading.scores[0]!.score).toBeCloseTo(0.9);
    expect(reading.neutral.requestFailed).toBe(0);
  });

  it('counts an unparseable answer as no match', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'no json here' } }],
            usage: { prompt_tokens: 100, completion_tokens: 10 },
          }),
          { status: 200 },
        ),
    );
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'wdc-products',
    });
    expect(outcome.reading.neutral.unparseable).toBe(2);
    expect(outcome.reading.confusion).toMatchObject({ tp: 0, fn: 1, tn: 1 });
  });

  it('refuses a run whose estimate exceeds the cap before any call', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(
      runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
        apiKey: 'k',
        dataset: 'wdc-products',
        maxCostUSD: 1e-9,
      }),
    ).rejects.toThrow(/exceeds the \$/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('stops between chunks when the actual spend reaches the cap', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ score: 0.9 }) } }],
            usage: { prompt_tokens: 100_000, completion_tokens: 10_000 },
          }),
          { status: 200 },
        ),
    );
    const many = Array.from({ length: 6 }, (_, index) => ({
      leftId: 'l1',
      rightId: index < 3 ? 'r1' : 'r2',
      positive: index === 0,
    }));
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, many, {
      apiKey: 'k',
      dataset: 'wdc-products',
      concurrency: 1,
      maxCostUSD: 0.02,
    });
    expect(outcome.reading.stoppedForBudget).toBe(true);
    expect(outcome.reading.sampledPairs).toBe(6);
    expect(outcome.reading.calls).toBeLessThan(6);
  });

  it('renders a Markdown report with the reading and the sweep', async () => {
    vi.stubGlobal('fetch', async () => OK(0.9));
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'wdc-products',
    });
    const markdown = renderPairwiseDecisionMarkdown(outcome.reading);
    expect(markdown).toContain('# Per-pair LLM decision — wdc-products');
    expect(markdown).toContain('| threshold 0.5 |');
    expect(markdown).toContain('| Threshold | Precision | Recall | F1 |');
  });
});

describe('the protocol flag', () => {
  const env = { DEEPSEEK_API_KEY: 'k' };

  it('defaults to the two-round protocol', () => {
    const options = blueprintRoundsOptionsFromFlags(
      (name) => (name === 'blueprint-rounds' ? '1' : undefined),
      env,
    );
    expect(options?.protocol).toBe('two-round');
    expect(options?.pairwisePromptStyle).toBe('similarity');
  });

  it('selects the pairwise protocol and its prompt style', () => {
    const flags: Record<string, string> = {
      'blueprint-rounds': '1',
      'blueprint-rounds-protocol': 'pairwise',
      'blueprint-rounds-pairwise-prompt-style': 'anchored',
    };
    const options = blueprintRoundsOptionsFromFlags((name) => flags[name], env);
    expect(options?.protocol).toBe('pairwise');
    expect(options?.pairwisePromptStyle).toBe('anchored');
  });

  it('rejects an unknown protocol or prompt style', () => {
    const bad = { 'blueprint-rounds': '1', 'blueprint-rounds-protocol': 'three-round' };
    expect(() =>
      blueprintRoundsOptionsFromFlags((name) => bad[name as keyof typeof bad], env),
    ).toThrow(/--blueprint-rounds-protocol must be one of/);
    const badStyle = {
      'blueprint-rounds': '1',
      'blueprint-rounds-pairwise-prompt-style': 'pairwise',
    };
    expect(() =>
      blueprintRoundsOptionsFromFlags((name) => badStyle[name as keyof typeof badStyle], env),
    ).toThrow(/--blueprint-rounds-pairwise-prompt-style must be one of/);
  });

  it('lists both protocols', () => {
    expect(ROUNDS_PROTOCOLS).toEqual(['two-round', 'pairwise']);
  });
});
