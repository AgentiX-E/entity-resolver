// @vitest-environment jsdom
/**
 * BrowserApiEmbeddingProvider — batching, headers, error surfacing and the
 * abort timer that keeps a stalled endpoint from hanging the tab.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { BrowserApiEmbeddingProvider, openAICompatibleAdapter } from '../embedding/api-provider.js';
import type { ApiEmbeddingConfig } from '../embedding/api-provider.js';

const adapter = openAICompatibleAdapter('test-embed');

function config(overrides: Partial<ApiEmbeddingConfig> = {}): ApiEmbeddingConfig {
  return {
    name: 'test',
    endpoint: 'https://embed.invalid/v1/embeddings',
    dimensions: 2,
    headers: { Authorization: 'Bearer k' },
    buildRequest: adapter.buildRequest,
    parseResponse: adapter.parseResponse,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function echoEmbeddings(texts: string[]): Response {
  return jsonResponse({ data: texts.map((t) => ({ embedding: [t.length, 1] })) });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('BrowserApiEmbeddingProvider', () => {
  it('exposes the configured name and dimensions', () => {
    const provider = new BrowserApiEmbeddingProvider(config());
    expect(provider.name).toBe('test');
    expect(provider.dimensions).toBe(2);
  });

  it('initializes lazily on the first embed call', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const body = JSON.parse(String(init.body)) as { input: string[] };
      return Promise.resolve(echoEmbeddings(body.input));
    });

    const provider = new BrowserApiEmbeddingProvider(config());
    const vectors = await provider.embed(['ab', 'cde']);

    expect(vectors).toHaveLength(2);
    expect(Array.from(vectors[0]!)).toStrictEqual([2, 1]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://embed.invalid/v1/embeddings');
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer k');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('splits the input into maxBatchSize requests', async () => {
    const batches: string[][] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { input: string[] };
      batches.push(body.input);
      return Promise.resolve(echoEmbeddings(body.input));
    });

    const provider = new BrowserApiEmbeddingProvider(config({ maxBatchSize: 2 }));
    const vectors = await provider.embed(['a', 'bb', 'ccc', 'dddd', 'eeeee']);
    expect(batches).toStrictEqual([['a', 'bb'], ['ccc', 'dddd'], ['eeeee']]);
    expect(vectors.map((v) => v[0])).toStrictEqual([1, 2, 3, 4, 5]);
  });

  it('reports usage per request and tolerates a response without a usage block', async () => {
    let call = 0;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { input: string[] };
      call++;
      const payload =
        call === 1
          ? {
              data: body.input.map((t) => ({ embedding: [t.length, 1] })),
              usage: { total_tokens: 11 },
            }
          : { data: body.input.map((t) => ({ embedding: [t.length, 1] })) };
      return Promise.resolve(jsonResponse(payload));
    });

    const reported: number[] = [];
    const provider = new BrowserApiEmbeddingProvider(
      config({ maxBatchSize: 1, onUsage: (usage) => reported.push(usage.promptTokens) }),
    );
    await provider.embed(['a', 'bb']);
    expect(reported).toStrictEqual([11]);
  });

  it('defaults the batch size to 100 texts', async () => {
    const batches: number[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { input: string[] };
      batches.push(body.input.length);
      return Promise.resolve(echoEmbeddings(body.input));
    });
    const provider = new BrowserApiEmbeddingProvider(config());
    await provider.embed(Array.from({ length: 150 }, (_, i) => `t${i}`));
    expect(batches).toStrictEqual([100, 50]);
  });

  it('truncates an over-long input to the configured character ceiling', async () => {
    const bodies: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      bodies.push(String(init.body));
      return Promise.resolve(echoEmbeddings(['x']));
    });
    const provider = new BrowserApiEmbeddingProvider(config({ maxInputChars: 3 }));
    await provider.embed(['abcdef']);
    expect(JSON.parse(bodies[0]!)).toStrictEqual({ model: 'test-embed', input: ['abc'] });
  });

  it('surfaces the status and body of a failed request', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('quota exhausted', { status: 429 })));
    const provider = new BrowserApiEmbeddingProvider(config());
    await expect(provider.embed(['x'])).rejects.toThrow(/HTTP 429: quota exhausted/);
  });

  it('keeps the status when the error body cannot be read', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve({
        ok: false,
        status: 503,
        text: () => Promise.reject(new Error('stream closed')),
      } as unknown as Response),
    );
    const provider = new BrowserApiEmbeddingProvider(config());
    await expect(provider.embed(['x'])).rejects.toThrow(/HTTP 503: $/);
  });

  it('aborts the request once the timeout elapses', async () => {
    let aborted = false;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const signal = init.signal!;
      return new Promise<Response>((resolve) => {
        signal.addEventListener('abort', () => {
          aborted = true;
        });
        setTimeout(() => {
          resolve(echoEmbeddings(['x']));
        }, 40);
      });
    });

    const provider = new BrowserApiEmbeddingProvider(config({ timeoutMs: 5 }));
    await provider.embed(['x']);
    expect(aborted).toBe(true);
  });

  it('re-initializes after dispose', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      calls++;
      const body = JSON.parse(String(init.body)) as { input: string[] };
      return Promise.resolve(echoEmbeddings(body.input));
    });

    const provider = new BrowserApiEmbeddingProvider(config());
    await provider.embed(['a']);
    await provider.dispose();
    await provider.embed(['b']);
    expect(calls).toBe(2);
  });
});
