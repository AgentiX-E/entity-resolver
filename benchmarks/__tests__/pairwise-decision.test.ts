// Tests for the per-pair LLM decision protocol arm: stratified pair sampling,
// confusion arithmetic (neutral counted as no match), the product-path run
// against a stubbed endpoint, the budget guard and the CLI flags.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  confusionAt,
  renderPairwiseDecisionMarkdown,
  runPairwiseDecisionArm,
  stratifiedPairSample,
} from '../lib/pairwise-decision-arm.js';
import {
  blueprintRoundsOptionsFromFlags,
  readPairwiseCardFile,
  ROUNDS_PROTOCOLS,
} from '../blueprint-rounds.js';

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

  it('scores both record orders and stores the two components when bidirectional', async () => {
    const scores = [0.9, 0.1, 0.5, 0.3];
    let call = 0;
    vi.stubGlobal('fetch', async () => OK(scores[Math.min(call++, scores.length - 1)]!));
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'wdc-products',
      concurrency: 1,
      bidirectional: true,
      maxTokens: 4000,
    });
    const reading = outcome.reading;
    expect(reading.bidirectional).toBe(true);
    expect(reading.calls).toBe(4);
    expect(reading.confusion).toMatchObject({ tp: 1, fp: 0, fn: 0, tn: 1 });
    expect(reading.scores[0]).toMatchObject({
      score: 0.7,
      positive: true,
      neutral: false,
      forwardScore: 0.9,
      swappedScore: 0.5,
    });
    expect(reading.scores[1]).toMatchObject({
      score: 0.2,
      positive: false,
      neutral: false,
      forwardScore: 0.1,
      swappedScore: 0.3,
    });
    expect(renderPairwiseDecisionMarkdown(reading)).toContain(
      '- Bidirectional: both record orders',
    );
  });

  it('forwards the thinking switch and the decision token cap to the endpoint', async () => {
    const bodies: { thinking?: { type: string }; max_tokens?: number; model?: string }[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      bodies.push(JSON.parse(init?.body ?? '{}') as (typeof bodies)[number]);
      return OK(0.9);
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'wdc-products',
      model: 'deepseek-flash',
      thinking: 'enabled',
      maxTokens: 4000,
    });
    expect(bodies[0]?.thinking).toEqual({ type: 'enabled' });
    expect(bodies[0]?.max_tokens).toBe(4000);
    expect(bodies[0]?.model).toBe('deepseek-flash');
    expect(outcome.reading.thinking).toBe('enabled');
    expect(outcome.reading.maxTokens).toBe(4000);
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

  it('parses the bidirectional and thinking switches', () => {
    const flags: Record<string, string> = {
      'blueprint-rounds': '1',
      'blueprint-rounds-pairwise-bidirectional': '1',
      'blueprint-rounds-pairwise-thinking': 'enabled',
      'blueprint-rounds-decision-max-tokens': '4000',
    };
    const options = blueprintRoundsOptionsFromFlags((name) => flags[name], env);
    expect(options?.pairwiseBidirectional).toBe(true);
    expect(options?.pairwiseThinking).toBe('enabled');
    expect(options?.decisionMaxTokens).toBe(4000);
    const defaults = blueprintRoundsOptionsFromFlags(
      (name) => (name === 'blueprint-rounds' ? '1' : undefined),
      env,
    );
    expect(defaults?.pairwiseBidirectional).toBe(false);
    expect(defaults?.pairwiseThinking).toBeUndefined();
  });

  it('rejects an unknown thinking switch', () => {
    const flags = {
      'blueprint-rounds': '1',
      'blueprint-rounds-pairwise-thinking': 'maybe',
    };
    expect(() =>
      blueprintRoundsOptionsFromFlags((name) => flags[name as keyof typeof flags], env),
    ).toThrow(/--blueprint-rounds-pairwise-thinking must be enabled or disabled/);
  });
});

describe('frozen identity card', () => {
  const env = { DEEPSEEK_API_KEY: 'k' };

  it('uses the supplied card and skips the design call', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
      prompts.push(body.messages.map((message) => message.content).join('\n'));
      return OK(0.9);
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'billiger-de',
      promptStyle: 'anchored',
      identityCard: 'FROZEN CARD SENTINEL',
      concurrency: 2,
    });
    // Two pairs, two calls: no design call was made.
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain('FROZEN CARD SENTINEL');
    expect(outcome.reading.identityCard).toBe('FROZEN CARD SENTINEL');
    expect(outcome.reading.identityCardSource).toBe('frozen');
    expect(outcome.reading.designCostUSD).toBe(0);
  });

  it('rejects an empty frozen card instead of falling back to a design call', async () => {
    await expect(
      runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
        apiKey: 'k',
        dataset: 'billiger-de',
        promptStyle: 'anchored',
        identityCard: '   ',
      }),
    ).rejects.toThrow(/identityCard must be a non-empty string/);
  });

  it('parses the card-file flag and reads the card verbatim', () => {
    const dir = mkdtempSync(join(tmpdir(), 'card-'));
    const path = join(dir, 'card.txt');
    writeFileSync(path, '  CARD BODY  \n', 'utf8');
    try {
      const flags: Record<string, string> = {
        'blueprint-rounds': '1',
        'blueprint-rounds-protocol': 'pairwise',
        'blueprint-rounds-pairwise-prompt-style': 'anchored',
        'blueprint-rounds-pairwise-card-file': path,
      };
      const options = blueprintRoundsOptionsFromFlags((name) => flags[name], env);
      expect(options?.pairwiseCardFile).toBe(path);
      expect(readPairwiseCardFile(path)).toBe('CARD BODY');
      const empty = join(dir, 'empty.txt');
      writeFileSync(empty, '   \n', 'utf8');
      expect(() => readPairwiseCardFile(empty)).toThrow(/is empty/);
      expect(() => readPairwiseCardFile(join(dir, 'missing.txt'))).toThrow(/ENOENT/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('cross-lingual prompt note', () => {
  it('forwards the flag and records it on the reading', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
      prompts.push(body.messages.map((message) => message.content).join('\n'));
      return OK(0.9);
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'billiger-de',
      promptStyle: 'rule-guided',
      crossLingual: true,
      concurrency: 2,
    });
    expect(prompts).toHaveLength(2);
    for (const prompt of prompts) {
      expect(prompt).toContain('may be written in different languages');
    }
    expect(outcome.reading.crossLingual).toBe(true);
    const markdown = renderPairwiseDecisionMarkdown(outcome.reading);
    expect(markdown).toContain('Cross-lingual note: on');
  });

  it('defaults the flag off and keeps the note out of the prompt', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
      prompts.push(body.messages.map((message) => message.content).join('\n'));
      return OK(0.9);
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'billiger-de',
      promptStyle: 'rule-guided',
      concurrency: 2,
    });
    expect(outcome.reading.crossLingual).toBe(false);
    for (const prompt of prompts) {
      expect(prompt).not.toContain('may be written in different languages');
    }
    expect(renderPairwiseDecisionMarkdown(outcome.reading)).not.toContain('Cross-lingual note');
  });

  it('parses the CLI toggle', () => {
    const base: Record<string, string> = {
      'blueprint-rounds': '1',
      'blueprint-rounds-protocol': 'pairwise',
    };
    const env = { DEEPSEEK_API_KEY: 'k' };
    expect(blueprintRoundsOptionsFromFlags((n) => base[n], env)?.pairwiseCrossLingual).toBe(false);
    const on: Record<string, string> = {
      ...base,
      'blueprint-rounds-pairwise-cross-lingual': '1',
    };
    expect(blueprintRoundsOptionsFromFlags((n) => on[n], env)?.pairwiseCrossLingual).toBe(true);
  });
});

describe('second-opinion escalation', () => {
  const env = { DEEPSEEK_API_KEY: 'k' };

  it('asks the second framing only about the primary-negative pairs', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
      const prompt = body.messages.map((message) => message.content).join('\n');
      prompts.push(prompt);
      if (prompt.includes('CONFLICTS')) return OK(0.2);
      return OK(prompt.includes('Zenith') ? 0.1 : 0.9);
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'billiger-de',
      promptStyle: 'rule-guided',
      escalation: 'conflict',
      concurrency: 2,
    });
    const reading = outcome.reading;
    // Two primary prompts plus one escalation prompt, for the one negative pair.
    expect(prompts).toHaveLength(3);
    expect(prompts.filter((prompt) => prompt.includes('CONFLICTS'))).toHaveLength(1);
    expect(reading.escalation).toBe('conflict');
    expect(reading.escalationOn).toBe('negative');
    expect(reading.escalatedPairs).toBe(1);
    expect(reading.escalationCalls).toBe(1);
    expect(reading.calls).toBe(2);
    expect(reading.escalationCostUSD).toBeGreaterThan(0);
    expect(reading.costUSD).toBeGreaterThan(0);
    expect(reading.scores[0]!.secondOpinionScore).toBeUndefined();
    expect(reading.scores[1]!.secondOpinionScore).toBeCloseTo(0.2);
    expect(reading.escalationNeutral).toEqual({
      unparseable: 0,
      circuitOpen: 0,
      requestFailed: 0,
      declined: 0,
    });
    expect(renderPairwiseDecisionMarkdown(reading)).toContain(
      'Escalation: `conflict` asked of the primary `negative` pairs only — 1 pairs, 1 calls',
    );
  });

  it('escalates only the pairs whose two record orders disagree', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
      const prompt = body.messages.map((message) => message.content).join('\n');
      prompts.push(prompt);
      if (prompt.includes('CONFLICTS')) return OK(1);
      // Forward order of the l1/r2 pair reads Acme first, swapped reads Zenith first.
      const acme = prompt.indexOf('Acme');
      const zenith = prompt.indexOf('Zenith');
      return OK(acme < zenith ? 0.9 : 0.1);
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'billiger-de',
      promptStyle: 'rule-guided',
      bidirectional: true,
      escalation: 'conflict',
      escalationOn: 'disagreement',
      concurrency: 1,
      maxPairs: 2,
    });
    const reading = outcome.reading;
    // The identical-record pair agrees in both orders; the cross pair disagrees.
    expect(reading.escalatedPairs).toBe(1);
    expect(reading.escalationCalls).toBe(1);
    const second = reading.scores.filter((row) => row.secondOpinionScore !== undefined);
    expect(second).toHaveLength(1);
    expect(second[0]!.secondOpinionScore).toBe(1);
    expect(reading.scores.find((row) => row.score === 0.5)!.secondOpinionScore).toBe(1);
  });

  it('records a neutral second answer without replacing the primary verdict', async () => {
    vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
      const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
      const prompt = body.messages.map((message) => message.content).join('\n');
      if (!prompt.includes('CONFLICTS')) return OK(prompt.includes('Zenith') ? 0.1 : 0.9);
      return new Response(JSON.stringify({ choices: [{ message: { content: 'no json' } }] }), {
        status: 200,
      });
    });
    const outcome = await runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, {
      apiKey: 'k',
      dataset: 'billiger-de',
      promptStyle: 'rule-guided',
      escalation: 'conflict',
      concurrency: 2,
    });
    const reading = outcome.reading;
    expect(reading.escalationNeutral.unparseable).toBe(1);
    expect(reading.scores[1]!.secondOpinionScore).toBeUndefined();
    expect(reading.confusion).toMatchObject({ tp: 1, tn: 1 });
  });

  it('rejects an unknown framing, an unknown policy and disagreement without bidirectional', async () => {
    const base = { apiKey: 'k', dataset: 'billiger-de' as const };
    await expect(
      runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, { ...base, escalation: 'bogus' as never }),
    ).rejects.toThrow(/escalation must be/);
    await expect(
      runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, { ...base, escalationOn: 'bogus' as never }),
    ).rejects.toThrow(/escalationOn must be/);
    await expect(
      runPairwiseDecisionArm(LEFT, RIGHT, PAIRS, { ...base, escalationOn: 'disagreement' }),
    ).rejects.toThrow(/requires bidirectional/);
  });

  it('parses the escalation flags and rejects a bad framing or policy', () => {
    const base: Record<string, string> = {
      'blueprint-rounds': '1',
      'blueprint-rounds-protocol': 'pairwise',
    };
    expect(
      blueprintRoundsOptionsFromFlags((n) => base[n], env)?.pairwiseEscalation,
    ).toBeUndefined();
    const on: Record<string, string> = {
      ...base,
      'blueprint-rounds-pairwise-escalation': 'conflict',
      'blueprint-rounds-pairwise-escalation-on': 'disagreement',
    };
    const options = blueprintRoundsOptionsFromFlags((n) => on[n], env);
    expect(options?.pairwiseEscalation).toBe('conflict');
    expect(options?.pairwiseEscalationOn).toBe('disagreement');
    const defaults: Record<string, string> = {
      ...base,
      'blueprint-rounds-pairwise-escalation': 'conflict',
    };
    expect(blueprintRoundsOptionsFromFlags((n) => defaults[n], env)?.pairwiseEscalationOn).toBe(
      'negative',
    );
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (n) => ({ ...base, 'blueprint-rounds-pairwise-escalation': 'bogus' })[n],
        env,
      ),
    ).toThrow(/--blueprint-rounds-pairwise-escalation must be/);
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (n) => ({ ...base, 'blueprint-rounds-pairwise-escalation-on': 'bogus' })[n],
        env,
      ),
    ).toThrow(/--blueprint-rounds-pairwise-escalation-on must be/);
  });
});
