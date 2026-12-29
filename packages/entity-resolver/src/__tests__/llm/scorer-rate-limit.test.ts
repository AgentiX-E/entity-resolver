// The per-pair LLM path shares the provider retry policy: 429 and 5xx retry
// with backoff, a Retry-After hint is honoured and clamped, other 4xx fail
// fast, and request starts are paced per endpoint so concurrent workers do not
// reopen the window they are waiting on.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { scoreWithLLM, resetCircuitBreaker } from '../../llm/scorer.js';
import type { ScoredPair } from '../../types/core.js';

const RECORDS = [
  { name: 'Acme Widget', city: 'Paris' },
  { name: 'Acme Widgets SARL', city: 'Paris' },
  { name: 'Zenith Bracket', city: 'Lyon' },
];

const PAIRS: ScoredPair[] = [
  { leftId: 0, rightId: 1, score: 0.9, probability: 0.9 },
  { leftId: 0, rightId: 2, score: 0.9, probability: 0.9 },
  { leftId: 1, rightId: 2, score: 0.9, probability: 0.9 },
];

const OK = JSON.stringify({
  choices: [{ message: { content: JSON.stringify({ score: 0.9, reasoning: 'stub' }) } }],
  usage: { prompt_tokens: 20, completion_tokens: 4 },
});

beforeEach(() => {
  resetCircuitBreaker();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Stub fetch with a scripted list of responses; records each call's start. */
function scriptedFetch(responses: (() => Response)[]): { calls: number[] } {
  const calls: number[] = [];
  vi.stubGlobal('fetch', async () => {
    calls.push(Date.now());
    const next = responses[Math.min(calls.length - 1, responses.length - 1)]!;
    return next();
  });
  return { calls };
}

function tooManyRequests(retryAfter?: string): () => Response {
  return () =>
    new Response('{"error":{"code":"1305"}}', {
      status: 429,
      headers: retryAfter === undefined ? {} : { 'retry-after': retryAfter },
    });
}

function ok(): () => Response {
  return () => new Response(OK, { status: 200 });
}

describe('the per-pair retry policy', () => {
  it('honours a Retry-After hint in seconds before the next attempt', async () => {
    const { calls } = scriptedFetch([tooManyRequests('0.08'), ok()]);
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 2,
      retryBaseMs: 1,
      minIntervalMs: 0,
    });
    expect(results[0]!.llmScore).toBe(0.9);
    expect(calls).toHaveLength(2);
    expect(calls[1]! - calls[0]!).toBeGreaterThanOrEqual(60);
  });

  it('clamps a long Retry-After hint to maxRetryDelayMs', async () => {
    const { calls } = scriptedFetch([tooManyRequests('3600'), ok()]);
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 1,
      retryBaseMs: 1,
      maxRetryDelayMs: 40,
      minIntervalMs: 0,
    });
    expect(calls).toHaveLength(2);
    expect(calls[1]! - calls[0]!).toBeLessThan(1000);
    expect(calls[1]! - calls[0]!).toBeGreaterThanOrEqual(25);
  });

  it('does not retry a 400 rejection', async () => {
    const { calls } = scriptedFetch([() => new Response('bad model', { status: 400 })]);
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 3,
      retryBaseMs: 1,
      minIntervalMs: 0,
    });
    expect(calls).toHaveLength(1);
    expect(results[0]!.llmScore).toBe(0.5);
    expect(results[0]!.neutralCause).toBe('requestFailed');
  });

  it('retries a network failure like a transient status', async () => {
    let first = true;
    const calls: number[] = [];
    vi.stubGlobal('fetch', async () => {
      calls.push(Date.now());
      if (first) {
        first = false;
        throw new Error('ECONNRESET');
      }
      return new Response(OK, { status: 200 });
    });
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 1,
      retryBaseMs: 1,
      minIntervalMs: 0,
    });
    expect(calls).toHaveLength(2);
    expect(results[0]!.llmScore).toBe(0.9);
  });

  it('paces concurrent request starts by minIntervalMs', async () => {
    const { calls } = scriptedFetch([ok()]);
    const results = await scoreWithLLM(PAIRS, RECORDS, {
      apiKey: 'k',
      batchSize: 3,
      maxRetries: 0,
      minIntervalMs: 60,
    });
    expect(results).toHaveLength(3);
    expect(calls).toHaveLength(3);
    const sorted = [...calls].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(45);
    }
  });

  it('uses the Zhipu preset: ten retries when the caller sets none', async () => {
    const { calls } = scriptedFetch([
      tooManyRequests(),
      tooManyRequests(),
      tooManyRequests(),
      tooManyRequests(),
      ok(),
    ]);
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      provider: 'zhipu',
      retryBaseMs: 0,
      minIntervalMs: 0,
    });
    expect(calls).toHaveLength(5);
    expect(results[0]!.llmScore).toBe(0.9);
  });

  it('uses the default preset: two retries when the caller sets none', async () => {
    const { calls } = scriptedFetch([tooManyRequests()]);
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      retryBaseMs: 0,
      minIntervalMs: 0,
    });
    expect(calls).toHaveLength(3);
    expect(results[0]!.neutralCause).toBe('requestFailed');
  });
});
