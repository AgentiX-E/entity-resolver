/**
 * Batched prompts: several pairs per request.
 *
 * A batched reply is a JSON array numbered by pair. The contract under test is
 * the fail-open one the single-pair path already has: a missing or malformed
 * element is an unparseable neutral (the pair is kept by the gate), never a
 * rejection; one failed request answers every pair it carried neutrally and
 * counts as one provider failure.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { scoreWithLLM, resetCircuitBreaker } from '../../llm/scorer.js';
import type { ScoredPair } from '../../types/core.js';

const RECORDS = [
  { name: 'Ann Lee', city: 'Paris' },
  { name: 'Ann Li', city: 'Paris' },
  { name: 'Bob Ray', city: 'Lyon' },
  { name: 'B. Ray', city: 'Lyon' },
];

const PAIRS: ScoredPair[] = [
  { leftId: 0, rightId: 1, score: 0.5, probability: 0.5 },
  { leftId: 2, rightId: 3, score: 0.5, probability: 0.5 },
  { leftId: 0, rightId: 2, score: 0.5, probability: 0.5 },
  { leftId: 1, rightId: 3, score: 0.5, probability: 0.5 },
];

const CONFIG = {
  apiKey: 'k',
  pairsPerPrompt: 3,
  batchSize: 5,
  maxRetries: 0,
  retryBaseMs: 0,
};

interface Stub {
  readonly bodies: string[];
  readonly calls: () => number;
}

/** Replace fetch with a content stub that records every request body. */
function stubFetch(content: string, usage = { prompt_tokens: 31, completion_tokens: 5 }): Stub {
  const bodies: string[] = [];
  vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
    bodies.push(init?.body ?? '');
    return new Response(
      JSON.stringify({
        choices: [{ message: { content } }],
        usage,
      }),
      { status: 200 },
    );
  });
  return { bodies, calls: () => bodies.length };
}

beforeEach(() => {
  resetCircuitBreaker();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('scoreWithLLM batched prompts', () => {
  it('sends the batch in one prompt and maps the array back by pair number', async () => {
    // Out of order on purpose: the pair number, not the position, is the contract.
    const stub = stubFetch(
      JSON.stringify([
        { pair: 2, score: 0.1, reasoning: 'different' },
        { pair: 1, score: 0.9, reasoning: 'same' },
        { pair: 3, score: 0.4 },
      ]),
    );

    const results = await scoreWithLLM(PAIRS.slice(0, 3), RECORDS, CONFIG);

    expect(stub.calls()).toBe(1);
    expect(stub.bodies[0]).toContain('Pair 3:');
    const prompt = JSON.parse(stub.bodies[0]!).messages[1].content as string;
    expect(prompt).toContain('"pair": 1');
    expect(results.map((r) => r.llmScore)).toStrictEqual([0.9, 0.1, 0.4]);
    // The provider's usage is split across the pairs; the remainder rides on
    // the first so the shares still sum to the bill (31 + 5).
    expect(results.map((r) => r.cost?.promptTokens)).toStrictEqual([11, 10, 10]);
    expect(results.map((r) => r.cost?.completionTokens)).toStrictEqual([3, 1, 1]);
  });

  it('keeps an unmentioned pair as an unparseable neutral, never a rejection', async () => {
    stubFetch(JSON.stringify([{ pair: 1, score: 0.9, reasoning: 'same' }]));

    const results = await scoreWithLLM(PAIRS.slice(0, 2), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
    });

    expect(results).toHaveLength(2);
    expect(results[0]?.llmScore).toBe(0.9);
    expect(results[1]?.llmScore).toBe(0.5);
    expect(results[1]?.neutralCause).toBe('unparseable');
  });

  it('ignores junk entries and out-of-range pair numbers, and keeps a valid answer', async () => {
    stubFetch(
      JSON.stringify([
        { pair: 1, score: 'high', reasoning: 'not a number' },
        { pair: 9, score: 0.8 },
        'junk',
        { pair: 1, score: 0.7, reasoning: 'second answer' },
      ]),
    );

    const results = await scoreWithLLM(PAIRS.slice(0, 2), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
    });

    expect(results[0]?.llmScore).toBe(0.7);
    expect(results[0]?.reasoning).toBe('second answer');
    expect(results[1]?.neutralCause).toBe('unparseable');
  });

  it('fills by position when the reply omits the pair numbers', async () => {
    stubFetch(JSON.stringify([{ score: 0.8 }, { score: 0.2 }]));

    const results = await scoreWithLLM(PAIRS.slice(0, 2), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
    });

    expect(results.map((r) => r.llmScore)).toStrictEqual([0.8, 0.2]);
  });

  it('strips fences from a batched array', async () => {
    stubFetch('```json\n[{"pair":1,"score":0.8}]\n```');

    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
    });

    expect(results[0]?.llmScore).toBe(0.8);
  });

  it('answers every pair of a prompt as requestFailed when the request fails', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response('down', { status: 500 })));
    vi.stubGlobal('fetch', fetchSpy);

    const results = await scoreWithLLM(PAIRS.slice(0, 4), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
      batchSize: 2,
      circuitBreakerThreshold: 2,
    });

    // One failed prompt counts as one provider failure: with a threshold of 2 a
    // per-pair count would have opened the breaker before the second window.
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(results).toHaveLength(4);
    expect(results.every((r) => r.neutralCause === 'requestFailed')).toBe(true);
    expect(results.every((r) => r.llmScore === 0.5)).toBe(true);
  });

  it('chunks each window into prompts of pairsPerPrompt', async () => {
    // Four pairs, two per window: [2, 2] → one prompt per window (2 prompts) at
    // pairsPerPrompt 2; at pairsPerPrompt 1 the same windows issue 4 prompts.
    const batched = stubFetch(JSON.stringify([{ pair: 1, score: 0.9 }]));
    let results = await scoreWithLLM(PAIRS, RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
      batchSize: 2,
    });
    expect(batched.calls()).toBe(2);
    expect(results).toHaveLength(4);

    vi.unstubAllGlobals();
    const single = stubFetch(JSON.stringify({ score: 0.9 }));
    results = await scoreWithLLM(PAIRS, RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 1,
      batchSize: 2,
    });
    expect(single.calls()).toBe(4);
    expect(results).toHaveLength(4);
  });

  it('degrades a malformed batched body to neutral and keeps the cost report', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'not json at all' } }],
            usage: { prompt_tokens: 10, completion_tokens: 4 },
          }),
          { status: 200 },
        ),
      ),
    );

    const results = await scoreWithLLM(PAIRS.slice(0, 2), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
    });

    expect(results.every((r) => r.neutralCause === 'unparseable')).toBe(true);
    expect(results.every((r) => r.cost?.promptTokens === 5)).toBe(true);
    expect(results.every((r) => r.cost?.completionTokens === 2)).toBe(true);
  });

  it('rejects a non-array batched body without a throw', async () => {
    stubFetch(JSON.stringify({ score: 0.9, reasoning: 'one object, not an array' }));

    const results = await scoreWithLLM(PAIRS.slice(0, 2), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 2,
    });

    expect(results.every((r) => r.neutralCause === 'unparseable')).toBe(true);
  });

  it('refuses a non-positive or fractional pairsPerPrompt', async () => {
    await expect(scoreWithLLM(PAIRS, RECORDS, { ...CONFIG, pairsPerPrompt: 0 })).rejects.toThrow(
      'pairsPerPrompt must be a positive integer',
    );
    await expect(scoreWithLLM(PAIRS, RECORDS, { ...CONFIG, pairsPerPrompt: 1.5 })).rejects.toThrow(
      'pairsPerPrompt must be a positive integer',
    );
  });

  it('renders a pair whose record id has no row as empty records', async () => {
    const stub = stubFetch(JSON.stringify([{ pair: 1, score: 0.6, reasoning: 'ok' }]));

    const results = await scoreWithLLM(
      [{ leftId: 7, rightId: 8, score: 0.5, probability: 0.5 }],
      RECORDS,
      { ...CONFIG, pairsPerPrompt: 2 },
    );

    expect(results[0]?.llmScore).toBe(0.6);
    const prompt = JSON.parse(stub.bodies[0]!).messages[1].content as string;
    expect(prompt).toContain('Pair 1:');
    expect(prompt).toContain('Record A:');
    expect(prompt).toContain('Record B:');
  });

  it('reports the provider status when the error body cannot be read', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve({
        ok: false,
        status: 503,
        text: () => Promise.reject(new Error('stream closed')),
      }),
    );

    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      ...CONFIG,
      pairsPerPrompt: 1,
    });

    expect(results[0]?.llmScore).toBe(0.5);
    expect(results[0]?.neutralCause).toBe('requestFailed');
    expect(results[0]?.reasoning).toContain('LLM API error 503: ');
  });
});
