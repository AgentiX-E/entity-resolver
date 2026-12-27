/**
 * The Zhipu (GLM) provider as the independent reviewer's transport.
 *
 * The gate's first pass runs on DeepSeek; an independent reviewer must come
 * from another vendor, and GLM-4.7-Flash is the free 30B-class chat model on
 * the BigModel API. Two behaviours are pinned here because getting either
 * wrong turns review requests into silent failures:
 *
 * - GLM-4.7 enables thinking by default, and a thinking turn spends the
 *   completion cap before it writes the JSON verdict. The scorer sends
 *   `thinking: { type: 'disabled' }` to Zhipu unless asked otherwise and
 *   never sends the field to any other provider (OpenAI rejects unknown
 *   request arguments).
 * - Zhipu prices per model, not per vendor: flash is free while a paid model
 *   id must be reported at its real price rather than as $0.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { scoreWithLLM, resetCircuitBreaker, estimateLLMCost } from '../../llm/scorer.js';
import type { ScoredPair } from '../../types/core.js';

const RECORDS = [
  { name: 'Acme Widget', city: 'Paris' },
  { name: 'Acme Widgets SARL', city: 'Paris' },
];

const PAIR: ScoredPair[] = [{ leftId: 0, rightId: 1, score: 0.9, probability: 0.9 }];

interface Captured {
  readonly url: string;
  readonly body: Record<string, unknown>;
  readonly headers: Record<string, string>;
}

function stubFetch(usage = { prompt_tokens: 10, completion_tokens: 4 }): Captured[] {
  const calls: Captured[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: { body?: string; headers?: object }) => {
    calls.push({
      url,
      body: JSON.parse(init?.body ?? '{}') as Record<string, unknown>,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '{"score":0.9,"reasoning":"stub"}' } }],
        usage,
      }),
      { status: 200 },
    );
  });
  return calls;
}

beforeEach(() => {
  resetCircuitBreaker();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Zhipu chat provider', () => {
  it('targets the BigModel chat endpoint with the free flash model and thinking off', async () => {
    const calls = stubFetch();
    const results = await scoreWithLLM(PAIR, RECORDS, {
      apiKey: 'zhipu-key',
      provider: 'zhipu',
      maxRetries: 0,
      retryBaseMs: 0,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://open.bigmodel.cn/api/paas/v4/chat/completions');
    expect(calls[0]!.headers.Authorization).toBe('Bearer zhipu-key');
    expect(calls[0]!.body.model).toBe('glm-4.7-flash');
    expect(calls[0]!.body.thinking).toStrictEqual({ type: 'disabled' });
    expect(calls[0]!.body.temperature).toBe(0);
    expect(results[0]?.llmScore).toBe(0.9);
  });

  it('sends the thinking switch the caller asked for', async () => {
    const calls = stubFetch();
    await scoreWithLLM(PAIR, RECORDS, {
      apiKey: 'zhipu-key',
      provider: 'zhipu',
      model: 'glm-4.7',
      thinking: 'enabled',
      maxRetries: 0,
      retryBaseMs: 0,
    });
    expect(calls[0]!.body.thinking).toStrictEqual({ type: 'enabled' });
    expect(calls[0]!.body.model).toBe('glm-4.7');
  });

  it('never sends a thinking field to providers that do not define one', async () => {
    const calls = stubFetch();
    await scoreWithLLM(PAIR, RECORDS, { apiKey: 'k', maxRetries: 0, retryBaseMs: 0 });
    expect(calls[0]!.url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(calls[0]!.body).not.toHaveProperty('thinking');
  });

  it('accepts an explicit base URL for an OpenAI-compatible gateway in front of GLM', async () => {
    const calls = stubFetch();
    await scoreWithLLM(PAIR, RECORDS, {
      apiKey: 'k',
      provider: 'zhipu',
      apiBaseUrl: 'https://gateway.example/v4',
      maxRetries: 0,
      retryBaseMs: 0,
    });
    expect(calls[0]!.url).toBe('https://gateway.example/v4/chat/completions');
  });

  it('reports the free flash model at zero cost and a paid model at its price', async () => {
    const usage = { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 };
    stubFetch(usage);
    const free = await scoreWithLLM(PAIR, RECORDS, {
      apiKey: 'k',
      provider: 'zhipu',
      maxRetries: 0,
      retryBaseMs: 0,
    });
    expect(free[0]?.cost?.costUSD).toBe(0);

    stubFetch(usage);
    const paid = await scoreWithLLM(PAIR, RECORDS, {
      apiKey: 'k',
      provider: 'zhipu',
      model: 'glm-4.7',
      maxRetries: 0,
      retryBaseMs: 0,
    });
    expect(paid[0]?.cost?.costUSD).toBeCloseTo(0.6 + 2.2, 6);

    stubFetch(usage);
    const flashx = await scoreWithLLM(PAIR, RECORDS, {
      apiKey: 'k',
      provider: 'zhipu',
      model: 'glm-4.7-flashx',
      maxRetries: 0,
      retryBaseMs: 0,
    });
    expect(flashx[0]?.cost?.costUSD).toBeCloseTo(0.07 + 0.4, 6);
  });

  it('prices a known model id in the offline estimate and leaves unknown ones at the provider default', () => {
    const flash = estimateLLMCost(1000, 8, 'zhipu', 'glm-4.7-flash');
    const paid = estimateLLMCost(1000, 8, 'zhipu', 'glm-4.7');
    expect(flash.estimatedCostUSD).toBe(0);
    expect(paid.estimatedCostUSD).toBeGreaterThan(0);
    expect(estimateLLMCost(1000, 8, 'zhipu', 'glm-unknown').estimatedCostUSD).toBe(0);
    // A provider-level estimate keeps its old meaning when no model is named.
    expect(estimateLLMCost(1000, 8, 'zhipu').estimatedCostUSD).toBe(0);
  });
});
