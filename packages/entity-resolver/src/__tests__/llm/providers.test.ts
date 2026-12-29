/**
 * Tests for the provider abstraction.
 *
 * `fetch` is stubbed at the global level: that is the process boundary the
 * module talks to, so the tests assert the exact request the provider builds
 * and how it interprets every response shape — success, protocol violation,
 * retryable and fatal transport errors.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  createLLMProvider,
  createEmbeddingProvider,
  createHashingEmbeddingProvider,
  cosineSimilarity,
  estimateTokens,
  estimateCostUsd,
  LLMProviderError,
  parseRetryAfterMs,
  providerRetryPolicy,
  PROVIDER_PRESETS,
} from '../../llm/providers.js';

interface Captured {
  url: string;
  init: RequestInit;
  body: Record<string, unknown>;
  headers: Record<string, string>;
}

function stubFetch(handler: (call: Captured) => Response | Promise<Response>): Captured[] {
  const calls: Captured[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
    const headers = (init.headers ?? {}) as Record<string, string>;
    const captured: Captured = { url, init, body, headers };
    calls.push(captured);
    return Promise.resolve(handler(captured));
  });
  return calls;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('token and cost estimation', () => {
  it('counts CJK characters more densely than latin text', () => {
    expect(estimateTokens('中文')).toBe(2);
    expect(estimateTokens('hello world')).toBe(3);
    expect(estimateTokens('')).toBe(0);
  });

  it('prices prompt and completion tokens per million', () => {
    const cost = estimateCostUsd(
      { promptTokens: 1_000_000, completionTokens: 500_000 },
      { inputPerMillionUsd: 0.28, outputPerMillionUsd: 0.42 },
    );
    expect(cost).toBeCloseTo(0.49, 6);
  });

  it('rounds to eight decimal places so reports stay stable', () => {
    const cost = estimateCostUsd(
      { promptTokens: 3, completionTokens: 7 },
      { inputPerMillionUsd: 1, outputPerMillionUsd: 1 },
    );
    expect(cost).toBe(0.00001);
  });

  /**
   * A cached prefix is billed at a different rate, and a report that prices
   * every prompt token at the input rate overstates the bill by up to 10x on the
   * workload this product actually runs: an identical contract in front of every
   * document. The arithmetic is therefore part of the contract, not a display
   * detail.
   */
  it('prices cached prompt tokens at the cache rate', () => {
    const cost = estimateCostUsd(
      { promptTokens: 1_000_000, completionTokens: 0, cacheHitTokens: 900_000 },
      { inputPerMillionUsd: 0.28, outputPerMillionUsd: 0.42, cacheInputPerMillionUsd: 0.028 },
    );
    // 900K at 0.028 + 100K at 0.28 = 0.0252 + 0.028
    expect(cost).toBeCloseTo(0.0532, 6);
  });

  it('charges the input rate for a cache hit when no cache rate is configured', () => {
    const priced = estimateCostUsd(
      { promptTokens: 1_000_000, completionTokens: 0, cacheHitTokens: 1_000_000 },
      { inputPerMillionUsd: 0.28, outputPerMillionUsd: 0.42 },
    );
    const unpriced = estimateCostUsd(
      { promptTokens: 1_000_000, completionTokens: 0 },
      { inputPerMillionUsd: 0.28, outputPerMillionUsd: 0.42 },
    );
    expect(priced).toBe(unpriced);
  });

  it('never charges more input than the prompt contained', () => {
    // A provider that reports more cached tokens than prompt tokens is
    // reporting a bug; pricing it literally would pay the bug.
    const cost = estimateCostUsd(
      { promptTokens: 1_000, completionTokens: 0, cacheHitTokens: 5_000 },
      { inputPerMillionUsd: 1, outputPerMillionUsd: 0, cacheInputPerMillionUsd: 1 },
    );
    expect(cost).toBeCloseTo(0.001, 8);
  });

  it('prices the miss count the provider reported, not the remainder', () => {
    // DeepSeek reports both halves. When they disagree with the total, the
    // provider's own split is the bill.
    const cost = estimateCostUsd(
      { promptTokens: 1_000_000, completionTokens: 0, cacheHitTokens: 0, cacheMissTokens: 400_000 },
      { inputPerMillionUsd: 1, outputPerMillionUsd: 0, cacheInputPerMillionUsd: 0 },
    );
    expect(cost).toBeCloseTo(0.4, 6);
  });
});

describe('createLLMProvider', () => {
  it('rejects an empty model id', () => {
    expect(() => createLLMProvider({ kind: 'custom', model: '  ' })).toThrow(LLMProviderError);
  });

  it('derives the endpoint and identifier from the preset', () => {
    const provider = createLLMProvider({ kind: 'deepseek', model: 'deepseek-chat', apiKey: 'k' });
    expect(provider.id).toBe('deepseek:deepseek-chat');
    expect(provider.model).toBe('deepseek-chat');
  });

  it('posts an OpenAI-compatible chat body with auth and JSON mode', async () => {
    const calls = stubFetch(() =>
      jsonResponse({
        choices: [{ message: { content: '{"a":1}' } }],
        usage: { prompt_tokens: 11, completion_tokens: 4 },
      }),
    );
    const provider = createLLMProvider({
      kind: 'deepseek',
      model: 'deepseek-chat',
      apiKey: 'secret',
      extraHeaders: { 'X-Trace': 'abc' },
    });
    const response = await provider.complete({ system: 'sys', user: 'usr' });

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(calls[0]!.headers.Authorization).toBe('Bearer secret');
    expect(calls[0]!.headers['X-Trace']).toBe('abc');
    expect(calls[0]!.body.response_format).toStrictEqual({ type: 'json_object' });
    expect(calls[0]!.body.stream).toBe(false);
    expect(response.content).toBe('{"a":1}');
    expect(response.usage).toStrictEqual({ promptTokens: 11, completionTokens: 4 });
  });

  /**
   * DeepSeek splits prompt tokens into the part it served from its prefix
   * cache and the part it billed at the input rate. Ignoring the split is not
   * neutral: the product sends the same contract in front of every document, so
   * the cache is where most of the prompt goes, and a report that cannot see it
   * cannot state a bill.
   */
  it('reads the cache split the provider reported', async () => {
    stubFetch(() =>
      jsonResponse({
        choices: [{ message: { content: '{"a":1}' } }],
        usage: {
          prompt_tokens: 1000,
          completion_tokens: 40,
          prompt_cache_hit_tokens: 960,
          prompt_cache_miss_tokens: 40,
        },
      }),
    );
    const provider = createLLMProvider({ kind: 'deepseek', model: 'deepseek-chat', apiKey: 'k' });
    const response = await provider.complete({ system: 's', user: 'u' });
    expect(response.usage).toStrictEqual({
      promptTokens: 1000,
      completionTokens: 40,
      cacheHitTokens: 960,
      cacheMissTokens: 40,
    });
  });

  it('derives the missing half of the split rather than dropping it', async () => {
    stubFetch(() =>
      jsonResponse({
        choices: [{ message: { content: 'x' } }],
        usage: { prompt_tokens: 500, completion_tokens: 5, prompt_cache_hit_tokens: 400 },
      }),
    );
    const provider = createLLMProvider({ kind: 'deepseek', model: 'deepseek-chat', apiKey: 'k' });
    const response = await provider.complete({ system: 's', user: 'u' });
    expect(response.usage.cacheHitTokens).toBe(400);
    expect(response.usage.cacheMissTokens).toBe(100);
  });

  it('omits the auth header when no key is configured', async () => {
    const calls = stubFetch(() => jsonResponse({ choices: [{ message: { content: 'x' } }] }));
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'local',
      baseUrl: 'http://host/v1/',
    });
    await provider.complete({ system: 's', user: 'u' });
    expect(calls[0]!.url).toBe('http://host/v1/chat/completions');
    expect(calls[0]!.headers.Authorization).toBeUndefined();
  });

  it('passes a JSON schema and per-call overrides through', async () => {
    const calls = stubFetch(() => jsonResponse({ choices: [{ message: { content: '{}' } }] }));
    const provider = createLLMProvider({ kind: 'custom', model: 'm', jsonMode: false });
    await provider.complete({
      system: 's',
      user: 'u',
      jsonSchema: { type: 'object' },
      temperature: 0.7,
      maxTokens: 12,
    });
    expect(calls[0]!.body.json_schema).toStrictEqual({ type: 'object' });
    expect(calls[0]!.body.temperature).toBe(0.7);
    expect(calls[0]!.body.max_tokens).toBe(12);
    expect(calls[0]!.body.response_format).toBeUndefined();
  });

  it('estimates usage when the provider omits it', async () => {
    stubFetch(() => jsonResponse({ choices: [{ message: { content: 'abcd' } }] }));
    const provider = createLLMProvider({ kind: 'custom', model: 'm' });
    const response = await provider.complete({ system: 'sys', user: 'user' });
    expect(response.usage.completionTokens).toBe(1);
    expect(response.usage.promptTokens).toBeGreaterThan(0);
  });

  it('falls back to the configured model name when the response omits one', async () => {
    stubFetch(() => jsonResponse({ choices: [{ message: { content: 'x' } }], model: 'other' }));
    const provider = createLLMProvider({ kind: 'custom', model: 'm' });
    const response = await provider.complete({ system: 's', user: 'u' });
    expect(response.model).toBe('m');
  });

  it('retries a retryable failure and then succeeds', async () => {
    let attempt = 0;
    const calls = stubFetch(() => {
      attempt++;
      return attempt === 1
        ? new Response('busy', { status: 429 })
        : jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    });
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 1 });
    const response = await provider.complete({ system: 's', user: 'u' });
    expect(response.content).toBe('ok');
    expect(calls).toHaveLength(2);
  });

  it('surfaces the status of an exhausted retry budget', async () => {
    stubFetch(() => new Response('down', { status: 503 }));
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toMatchObject({
      status: 503,
      retryable: true,
    });
  });

  it('does not retry a client error', async () => {
    const calls = stubFetch(() => new Response('bad request', { status: 400 }));
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 3 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toMatchObject({
      status: 400,
      retryable: false,
    });
    expect(calls).toHaveLength(1);
  });

  it('rejects a response with no message content', async () => {
    stubFetch(() => jsonResponse({ choices: [] }));
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toThrow(/no content/);
  });

  it('reports a reply cut at the token cap instead of discarding it', async () => {
    // A reasoning model that spends the whole budget thinking returns no
    // content and says why. The caller can raise the cap; throwing here would
    // turn a recoverable truncation into a lost document.
    stubFetch(() =>
      jsonResponse({
        choices: [{ message: { content: '' }, finish_reason: 'length' }],
        usage: { prompt_tokens: 100, completion_tokens: 1700 },
      }),
    );
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    const reply = await provider.complete({ system: 's', user: 'u' });
    expect(reply.content).toBe('');
    expect(reply.finishReason).toBe('length');
    expect(reply.usage.completionTokens).toBe(1700);
  });

  it('still rejects an empty reply that was not truncated', async () => {
    stubFetch(() =>
      jsonResponse({ choices: [{ message: { content: '' }, finish_reason: 'stop' }] }),
    );
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toThrow(/no content/);
  });

  it('rejects a non-object payload', async () => {
    stubFetch(() => jsonResponse(null));
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toThrow(/not an object/);
  });

  it('wraps a thrown transport error as retryable', async () => {
    vi.stubGlobal('fetch', () => {
      throw new Error('socket hang up');
    });
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toMatchObject({
      message: 'socket hang up',
      retryable: true,
    });
  });

  it('paces request starts by the configured interval', async () => {
    // A 429 is a rate-limit signal, not a billing failure: the provider spaces
    // request starts so concurrent workers do not re-enter the window at once.
    stubFetch(() => jsonResponse({ choices: [{ message: { content: 'ok' } }] }));
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'm',
      maxRetries: 0,
      minIntervalMs: 40,
    });
    const started = performance.now();
    await Promise.all([
      provider.complete({ system: 's', user: 'u' }),
      provider.complete({ system: 's', user: 'u' }),
    ]);
    expect(performance.now() - started).toBeGreaterThanOrEqual(35);
  });

  it('retries more often and waits longer on the zhipu preset', async () => {
    // Zhipu answers bursts with HTTP 429 code 1305. The preset keeps retrying
    // with a longer base wait instead of giving up after two attempts.
    const policy = providerRetryPolicy('zhipu');
    const generic = providerRetryPolicy('deepseek');
    expect(policy.maxRetries).toBeGreaterThanOrEqual(8);
    expect(policy.maxRetries).toBeGreaterThan(generic.maxRetries);
    expect(policy.retryBaseMs).toBeGreaterThan(generic.retryBaseMs);
    expect(policy.minIntervalMs).toBeGreaterThan(0);
    expect(generic.minIntervalMs).toBe(0);

    let attempt = 0;
    const calls = stubFetch(() => {
      attempt++;
      return attempt <= 4
        ? new Response('{"error":{"code":"1305"}}', { status: 429 })
        : jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    });
    const provider = createLLMProvider({
      kind: 'zhipu',
      model: 'glm-4.7-flash',
      retryBaseMs: 1,
      minIntervalMs: 0,
    });
    const response = await provider.complete({ system: 's', user: 'u' });
    expect(response.content).toBe('ok');
    expect(calls).toHaveLength(5);
  });

  it('waits for the Retry-After hint of a throttled response', async () => {
    let attempt = 0;
    const calls = stubFetch(() => {
      attempt++;
      return attempt === 1
        ? new Response('busy', { status: 429, headers: { 'Retry-After': '0.05' } })
        : jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    });
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'm',
      maxRetries: 1,
      retryBaseMs: 1,
    });
    const started = performance.now();
    const response = await provider.complete({ system: 's', user: 'u' });
    expect(response.content).toBe('ok');
    expect(calls).toHaveLength(2);
    expect(performance.now() - started).toBeGreaterThanOrEqual(40);
  });

  it('turns thinking off by default on zhipu so the cap pays for the answer', async () => {
    // GLM-4.7 thinks by default and reasoning tokens count against max_tokens,
    // so a structured request with a small cap returns an empty completion.
    const calls = stubFetch(() => jsonResponse({ choices: [{ message: { content: '{}' } }] }));
    const zhipu = createLLMProvider({ kind: 'zhipu', model: 'glm-4.7-flash', minIntervalMs: 0 });
    await zhipu.complete({ system: 's', user: 'u' });
    expect(calls[0]!.body.thinking).toEqual({ type: 'disabled' });

    const enabled = stubFetch(() => jsonResponse({ choices: [{ message: { content: '{}' } }] }));
    const thinking = createLLMProvider({
      kind: 'zhipu',
      model: 'glm-4.7-flash',
      thinking: 'enabled',
      minIntervalMs: 0,
    });
    await thinking.complete({ system: 's', user: 'u' });
    expect(enabled[0]!.body.thinking).toEqual({ type: 'enabled' });

    const deepseek = stubFetch(() => jsonResponse({ choices: [{ message: { content: '{}' } }] }));
    const other = createLLMProvider({ kind: 'deepseek', model: 'deepseek-chat' });
    await other.complete({ system: 's', user: 'u' });
    expect(deepseek[0]!.body.thinking).toBeUndefined();

    // DeepSeek's V4 Flash and Pro think unless told otherwise; the provider
    // pins them off for structured calls and forwards an explicit switch.
    const flash = stubFetch(() => jsonResponse({ choices: [{ message: { content: '{}' } }] }));
    const flashProvider = createLLMProvider({
      kind: 'deepseek',
      model: 'deepseek-flash',
      minIntervalMs: 0,
    });
    await flashProvider.complete({ system: 's', user: 'u' });
    expect(flash[0]!.body.thinking).toEqual({ type: 'disabled' });

    const enabledDeepseek = stubFetch(() =>
      jsonResponse({ choices: [{ message: { content: '{}' } }] }),
    );
    const enabledProvider = createLLMProvider({
      kind: 'deepseek',
      model: 'deepseek-flash',
      thinking: 'enabled',
      minIntervalMs: 0,
    });
    await enabledProvider.complete({ system: 's', user: 'u' });
    expect(enabledDeepseek[0]!.body.thinking).toEqual({ type: 'enabled' });
  });

  it('caps a Retry-After hint at maxRetryDelayMs', async () => {
    let attempt = 0;
    stubFetch(() => {
      attempt++;
      return attempt === 1
        ? new Response('busy', { status: 429, headers: { 'Retry-After': '3600' } })
        : jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    });
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'm',
      maxRetries: 1,
      maxRetryDelayMs: 5,
    });
    const started = performance.now();
    await provider.complete({ system: 's', user: 'u' });
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it('reports an error body that cannot be read without masking the status', async () => {
    // A throttled proxy can drop the connection while the error body is read;
    // the status must still surface, with an empty excerpt instead of a crash.
    vi.stubGlobal('fetch', () =>
      Promise.resolve({
        ok: false,
        status: 502,
        headers: new Headers(),
        text: () => Promise.reject(new Error('stream closed')),
      }),
    );
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toMatchObject({
      status: 502,
      retryable: true,
    });
  });

  it('aborts a call that exceeds its timeout', async () => {
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
        }),
    );
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'm',
      maxRetries: 0,
      timeoutMs: 5,
    });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toThrow(/aborted/);
  });
});

describe('retry hints', () => {
  it('reads a numeric Retry-After as seconds', () => {
    expect(parseRetryAfterMs('2')).toBe(2_000);
    expect(parseRetryAfterMs('0.5')).toBe(500);
    expect(parseRetryAfterMs('0')).toBe(0);
  });

  it('reads an HTTP-date Retry-After as a wait from now', () => {
    const now = Date.parse('2026-12-29T04:00:00Z');
    expect(parseRetryAfterMs('Tue, 29 Dec 2026 04:00:05 GMT', now)).toBe(5_000);
    expect(parseRetryAfterMs('Tue, 29 Dec 2026 03:59:59 GMT', now)).toBe(0);
  });

  it('ignores a missing or malformed hint', () => {
    expect(parseRetryAfterMs(null)).toBeUndefined();
    expect(parseRetryAfterMs('   ')).toBeUndefined();
    expect(parseRetryAfterMs('soon')).toBeUndefined();
  });
});

describe('createEmbeddingProvider', () => {
  it('returns an empty list without calling the network', async () => {
    const calls = stubFetch(() => jsonResponse({ data: [] }));
    const provider = createEmbeddingProvider({ kind: 'custom', model: 'e' });
    await expect(provider.embed([])).resolves.toStrictEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('posts to the /embeddings endpoint and parses vectors', async () => {
    const calls = stubFetch(() =>
      jsonResponse({ data: [{ embedding: [1, 2] }, { embedding: [3, 4] }] }),
    );
    const provider = createEmbeddingProvider({
      kind: 'zhipu',
      model: 'embedding-3',
      apiKey: 'k',
      dimensions: 2,
    });
    const vectors = await provider.embed(['a', 'b']);
    expect(vectors).toStrictEqual([
      [1, 2],
      [3, 4],
    ]);
    expect(calls[0]!.url).toBe('https://open.bigmodel.cn/api/paas/v4/embeddings');
    expect(provider.dimensions).toBe(2);
  });

  it('rejects a count mismatch', async () => {
    stubFetch(() => jsonResponse({ data: [{ embedding: [1] }] }));
    const provider = createEmbeddingProvider({ kind: 'custom', model: 'e' });
    await expect(provider.embed(['a', 'b'])).rejects.toThrow(/expected 2 embeddings/);
  });

  it('rejects a non-array embedding entry', async () => {
    stubFetch(() => jsonResponse({ data: [{ embedding: 'nope' }] }));
    const provider = createEmbeddingProvider({ kind: 'custom', model: 'e' });
    await expect(provider.embed(['a'])).rejects.toThrow(/not an array/);
  });

  it('maps an HTTP failure to a provider error', async () => {
    stubFetch(() => new Response('nope', { status: 401 }));
    const provider = createEmbeddingProvider({ kind: 'custom', model: 'e' });
    await expect(provider.embed(['a'])).rejects.toMatchObject({ status: 401, retryable: false });
  });

  it('retries a throttled embedding request and then succeeds', async () => {
    let attempt = 0;
    const calls = stubFetch(() => {
      attempt++;
      return attempt === 1
        ? new Response('busy', { status: 429, headers: { 'Retry-After': '0' } })
        : jsonResponse({ data: [{ embedding: [1, 2] }] });
    });
    const provider = createEmbeddingProvider({
      kind: 'custom',
      model: 'e',
      retryBaseMs: 1,
    });
    const vectors = await provider.embed(['a']);
    expect(vectors).toStrictEqual([[1, 2]]);
    expect(calls).toHaveLength(2);
  });

  it('reports an embedding error body that cannot be read without masking the status', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve({
        ok: false,
        status: 503,
        headers: new Headers(),
        text: () => Promise.reject(new Error('stream closed')),
      }),
    );
    const provider = createEmbeddingProvider({ kind: 'custom', model: 'e', maxRetries: 0 });
    await expect(provider.embed(['a'])).rejects.toMatchObject({ status: 503, retryable: true });
  });

  it('aborts an embedding call that exceeds its timeout', async () => {
    vi.stubGlobal(
      'fetch',
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
        }),
    );
    const provider = createEmbeddingProvider({
      kind: 'custom',
      model: 'e',
      timeoutMs: 5,
      maxRetries: 0,
    });
    await expect(provider.embed(['a'])).rejects.toThrow(/aborted/);
  });
});

describe('createHashingEmbeddingProvider', () => {
  it('produces L2-normalised, deterministic vectors', async () => {
    const provider = createHashingEmbeddingProvider(64);
    const [first] = await provider.embed(['Ann Lee']);
    const [second] = await provider.embed(['Ann Lee']);
    expect(first).toStrictEqual(second);
    const norm = Math.sqrt((first ?? []).reduce((sum, value) => sum + value * value, 0));
    expect(norm).toBeCloseTo(1, 6);
  });

  it('clamps the minimum dimensionality', () => {
    expect(createHashingEmbeddingProvider(4).dimensions).toBe(16);
  });

  it('embeds CJK bigrams so Chinese text is not empty', async () => {
    const provider = createHashingEmbeddingProvider(32);
    const [vector] = await provider.embed(['张三丰']);
    expect((vector ?? []).some((value) => value !== 0)).toBe(true);
  });

  it('returns a zero vector for text with no tokens', async () => {
    const provider = createHashingEmbeddingProvider(16);
    const [vector] = await provider.embed(['   ']);
    expect(vector).toStrictEqual(new Array<number>(16).fill(0));
  });

  it('is exposed under a stable identity', () => {
    const provider = createHashingEmbeddingProvider();
    expect(provider.id).toBe('hashing:lexical');
    expect(provider.model).toBe('hashing-ngram');
  });
});

describe('cosineSimilarity', () => {
  it('returns 1 for parallel vectors and 0 for orthogonal ones', () => {
    expect(cosineSimilarity([1, 0], [2, 0])).toBeCloseTo(1, 6);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });

  it('returns 0 when either vector is all zeros', () => {
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it('truncates to the shorter vector', () => {
    expect(cosineSimilarity([1], [1, 5, 9])).toBeCloseTo(1, 6);
  });
});

describe('PROVIDER_PRESETS', () => {
  it('documents a base URL and pricing for every hosted kind', () => {
    for (const kind of ['deepseek', 'zhipu', 'openai', 'openai-compatible'] as const) {
      const preset = PROVIDER_PRESETS[kind];
      expect(preset.baseUrl).toMatch(/^https?:\/\//);
      expect(preset.pricing.inputPerMillionUsd).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('protocol violations', () => {
  it('reports a response with no data array as a count mismatch', async () => {
    stubFetch(() => jsonResponse({}));
    const provider = createEmbeddingProvider({ kind: 'custom', model: 'e' });
    await expect(provider.embed(['a'])).rejects.toThrow(/expected 1 embeddings, received 0/);
  });

  it('wraps a rejection that is not an Error', async () => {
    // HTTP client libraries occasionally reject with a bare string; the
    // provider must still surface a message, so the non-Error path is
    // deliberately exercised here.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    vi.stubGlobal('fetch', () => Promise.reject('socket closed'));
    const provider = createLLMProvider({ kind: 'custom', model: 'm', maxRetries: 0 });
    await expect(provider.complete({ system: 's', user: 'u' })).rejects.toThrow(/socket closed/);
  });
});
