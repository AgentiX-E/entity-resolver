// Tests for the bidirectional (order-swapped) per-pair scoring switch.
//
// The scorer sends each pair twice — (A, B) and (B, A) — and merges the two
// verdicts. These tests pin the merge rules, the cost sum, the single-pair
// restriction and the thinking-mode request field.

import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import { scoreWithLLM, resetCircuitBreaker } from '../../index.js';
import type { ScoredPair } from '../../index.js';

const records = [
  { name: 'Acme Widget 5d', brand: 'Acme' },
  { name: 'Acme Widget 6d', brand: 'Acme' },
];

const pair: ScoredPair[] = [{ leftId: 0, rightId: 1, score: 0.5, probability: 0.5 }];

const reply = (score: number, usage = true) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ score, reasoning: `r${score}` }) } }],
      ...(usage ? { usage: { prompt_tokens: 100, completion_tokens: 10 } } : {}),
    }),
    { status: 200 },
  );

const unparseable = (usage = true) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: 'not json' } }],
      ...(usage ? { usage: { prompt_tokens: 100, completion_tokens: 10 } } : {}),
    }),
    { status: 200 },
  );

/** Stub fetch with a sequence of responses, one per request, in call order. */
function stubSequence(responses: (() => Response)[]): string[] {
  const bodies: string[] = [];
  let index = 0;
  globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
    bodies.push(init?.body ?? '');
    const build = responses[Math.min(index, responses.length - 1)]!;
    index++;
    return build();
  }) as typeof globalThis.fetch;
  return bodies;
}

const originalFetch = globalThis.fetch;

beforeAll(() => {
  globalThis.fetch = originalFetch;
});

afterEach(() => {
  resetCircuitBreaker();
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

describe('scoreWithLLM bidirectional', () => {
  it('averages both orders, keeps the components and sums the cost', async () => {
    stubSequence([() => reply(0.8), () => reply(0.4)]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      bidirectional: true,
    });
    expect(results).toHaveLength(1);
    const result = results[0]!;
    expect(result.llmScore).toBeCloseTo(0.6);
    expect(result.forwardScore).toBeCloseTo(0.8);
    expect(result.swappedScore).toBeCloseTo(0.4);
    expect(result.reasoning).toBe('r0.8 | swapped: r0.4');
    expect(result.neutralCause).toBeUndefined();
    expect(result.cost?.promptTokens).toBe(200);
    expect(result.cost?.completionTokens).toBe(20);
    expect(result.cost?.costUSD).toBeGreaterThan(0);
  });

  it('keeps the answered side when only the forward call is unparseable', async () => {
    stubSequence([() => reply(0.8), () => unparseable()]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      bidirectional: true,
    });
    expect(results[0]!.llmScore).toBeCloseTo(0.8);
    expect(results[0]!.reasoning).toBe('r0.8');
    expect(results[0]!.neutralCause).toBeUndefined();
    expect(results[0]!.swappedScore).toBe(0.5);
  });

  it('keeps the answered side when only the swapped call is unparseable', async () => {
    stubSequence([() => unparseable(), () => reply(0.7)]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      bidirectional: true,
    });
    expect(results[0]!.llmScore).toBeCloseTo(0.7);
    expect(results[0]!.reasoning).toBe('r0.7');
    expect(results[0]!.neutralCause).toBeUndefined();
    expect(results[0]!.forwardScore).toBe(0.5);
  });

  it('is neutral only when both orders are neutral', async () => {
    stubSequence([() => unparseable(), () => unparseable()]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      bidirectional: true,
    });
    expect(results[0]!.llmScore).toBe(0.5);
    expect(results[0]!.neutralCause).toBe('unparseable');
    expect(results[0]!.reasoning).toBe('failed to parse LLM response');
  });

  it('rejects a batched prompt because a per-pair swap is not defined there', async () => {
    await expect(
      scoreWithLLM(pair, records, {
        apiKey: 'k',
        bidirectional: true,
        pairsPerPrompt: 2,
      }),
    ).rejects.toThrow(/bidirectional requires pairsPerPrompt 1/);
  });

  it('omits the cost when neither direction reports usage', async () => {
    stubSequence([() => reply(0.8, false), () => reply(0.4, false)]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      bidirectional: true,
    });
    expect(results[0]!.llmScore).toBeCloseTo(0.6);
    expect(results[0]!.cost).toBeUndefined();
  });

  it('reports the usage of the single direction that billed', async () => {
    stubSequence([() => reply(0.8, true), () => reply(0.4, false)]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      bidirectional: true,
    });
    expect(results[0]!.cost?.promptTokens).toBe(100);
    expect(results[0]!.cost?.completionTokens).toBe(10);
  });

  it('reports the usage of the swapped direction when only it billed', async () => {
    stubSequence([() => reply(0.8, false), () => reply(0.4, true)]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      bidirectional: true,
    });
    expect(results[0]!.cost?.promptTokens).toBe(100);
    expect(results[0]!.cost?.completionTokens).toBe(10);
  });

  it('pins thinking off for a DeepSeek Flash model when the caller does not ask for it', async () => {
    const bodies = stubSequence([() => reply(0.9)]);
    await scoreWithLLM(pair, records, {
      apiKey: 'k',
      provider: 'deepseek',
      model: 'deepseek-flash',
    });
    const sent = JSON.parse(bodies[0]!) as { thinking?: { type: string } };
    expect(sent.thinking).toEqual({ type: 'disabled' });
  });

  it('sends the thinking switch to a DeepSeek reasoning model when asked', async () => {
    const bodies = stubSequence([() => reply(0.9)]);
    const results = await scoreWithLLM(pair, records, {
      apiKey: 'k',
      provider: 'deepseek',
      model: 'deepseek-flash',
      thinking: 'enabled',
      maxTokens: 4000,
    });
    expect(results[0]!.llmScore).toBeCloseTo(0.9);
    const sent = JSON.parse(bodies[0]!) as {
      thinking?: { type: string };
      max_tokens?: number;
      model?: string;
    };
    expect(sent.thinking).toEqual({ type: 'enabled' });
    expect(sent.max_tokens).toBe(4000);
    expect(sent.model).toBe('deepseek-flash');
  });
});
