/**
 * Embedding comparator provider contract: local default, opt-in Zhipu arm,
 * usage accounting through the shipped API provider and the report totals.
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import {
  EMBEDDING_MODEL,
  ZHIPU_EMBEDDING_CNY_PER_MILLION_TOKENS,
  ZHIPU_EMBEDDING_DIMENSIONS,
  ZHIPU_EMBEDDING_ENDPOINT,
  ZHIPU_EMBEDDING_MODEL,
  createEmbeddingStudyProvider,
  embeddingStudyTotals,
  renderEmbeddingMarkdown,
  resolveEmbeddingStudyProvider,
  type EmbeddingRow,
} from '../suites/embedding.js';

describe('resolveEmbeddingStudyProvider', () => {
  it('defaults to the offline local model without needing a key', () => {
    expect(resolveEmbeddingStudyProvider({}, {})).toStrictEqual({
      provider: 'local',
      model: EMBEDDING_MODEL,
      dimensions: 384,
    });
  });

  it('resolves the Zhipu arm with its defaults from the environment', () => {
    expect(
      resolveEmbeddingStudyProvider({ provider: 'zhipu' }, { ZHIPU_API_KEY: 'zk' }),
    ).toStrictEqual({
      provider: 'zhipu',
      model: ZHIPU_EMBEDDING_MODEL,
      dimensions: ZHIPU_EMBEDDING_DIMENSIONS,
      apiKey: 'zk',
      baseUrl: ZHIPU_EMBEDDING_ENDPOINT,
    });
  });

  it('honours model, width and trimmed base URL overrides', () => {
    expect(
      resolveEmbeddingStudyProvider(
        {
          provider: 'zhipu',
          model: ' embedding-2 ',
          dimensions: 512,
          baseUrl: 'https://gateway.example/v1///',
          apiKey: 'explicit',
        },
        {},
      ),
    ).toStrictEqual({
      provider: 'zhipu',
      model: 'embedding-2',
      dimensions: 512,
      apiKey: 'explicit',
      baseUrl: 'https://gateway.example/v1',
    });
  });

  it('rejects missing keys, unknown providers, bad models, widths and URLs', () => {
    expect(() => resolveEmbeddingStudyProvider({ provider: 'zhipu' }, {})).toThrow(/ZHIPU_API_KEY/);
    expect(() =>
      resolveEmbeddingStudyProvider(
        { provider: 'openai' as unknown as 'zhipu' },
        { ZHIPU_API_KEY: 'zk' },
      ),
    ).toThrow(/unsupported embedding provider/);
    expect(() =>
      resolveEmbeddingStudyProvider(
        { provider: 'zhipu', model: 'bad model' },
        { ZHIPU_API_KEY: 'zk' },
      ),
    ).toThrow(/model id/);
    for (const dimensions of [0, -1, 1.5]) {
      expect(() =>
        resolveEmbeddingStudyProvider({ provider: 'zhipu', dimensions }, { ZHIPU_API_KEY: 'zk' }),
      ).toThrow(/dimensions/);
    }
    expect(() =>
      resolveEmbeddingStudyProvider(
        { provider: 'zhipu', baseUrl: 'not a url' },
        { ZHIPU_API_KEY: 'zk' },
      ),
    ).toThrow(/base URL/);
    expect(() =>
      resolveEmbeddingStudyProvider(
        { provider: 'zhipu', baseUrl: 'ftp://example.test/v1' },
        { ZHIPU_API_KEY: 'zk' },
      ),
    ).toThrow(/http or https/);
  });
});

describe('createEmbeddingStudyProvider', () => {
  it('runs the Zhipu arm through the shipped API provider with batching and usage accounting', async () => {
    const requests: { body: { model: string; input: string[] }; auth: string | undefined }[] = [];
    const server = createServer((request, response) => {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk: string) => {
        body += chunk;
      });
      request.on('end', () => {
        const parsed = JSON.parse(body) as { model: string; input: string[] };
        requests.push({ body: parsed, auth: request.headers.authorization });
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            data: parsed.input.map((text) => ({ embedding: [text.length, 1] })),
            usage: { prompt_tokens: parsed.input.length, total_tokens: parsed.input.length },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      const handle = await createEmbeddingStudyProvider(
        {
          provider: 'zhipu',
          apiKey: 'zk',
          model: 'embedding-3',
          dimensions: 2,
          baseUrl: `http://127.0.0.1:${port}/v1`,
        },
        {},
      );
      expect(handle.providerKind).toBe('api');
      expect(handle.model).toBe('embedding-3');
      expect(handle.dimensions).toBe(2);
      expect(handle.provider.name).toBe('zhipu:embedding-3');
      await handle.provider.initialize();
      const texts = Array.from({ length: 65 }, (_, index) => `t${index}`);
      const vectors = await handle.provider.embed(texts);
      expect(vectors).toHaveLength(65);
      expect(Array.from(vectors[0]!)).toStrictEqual([2, 1]);
      expect(requests).toHaveLength(2);
      expect(requests[0]!.body.input).toHaveLength(64);
      expect(requests[1]!.body.input).toHaveLength(1);
      expect(requests[0]!.body.model).toBe('embedding-3');
      expect(requests[0]!.auth).toBe('Bearer zk');
      expect(handle.tokens()).toBe(65);
      expect(handle.provider.texts).toBe(65);
      expect(handle.provider.calls).toBe(1);
      await handle.provider.dispose();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('refuses the Zhipu arm without a key', async () => {
    await expect(createEmbeddingStudyProvider({ provider: 'zhipu' }, {})).rejects.toThrow(
      /ZHIPU_API_KEY/,
    );
  });
});

describe('embeddingStudyTotals and report summary', () => {
  const row = (overrides: Partial<EmbeddingRow> = {}): EmbeddingRow => ({
    dataset: 'WDC-Products',
    mode: 'pairwise',
    baselineF1: 0.4347,
    baselinePrecision: 0.3,
    baselineRecall: 0.8,
    embeddingF1: 0.4356,
    embeddingPrecision: 0.3,
    embeddingRecall: 0.8,
    deltaF1: 0.0009,
    compositeF1: 0.4475,
    compositePrecision: 0.3,
    compositeRecall: 0.8,
    deltaCompositeF1: 0.0128,
    embeddedTexts: 100,
    compositeTexts: 50,
    providerCalls: 4,
    cacheSize: 150,
    baselineMs: 10,
    embeddingMs: 20,
    compositeMs: 30,
    ...overrides,
  });

  it('falls back to the local model totals for an empty or legacy row set', () => {
    expect(embeddingStudyTotals([])).toStrictEqual({
      provider: 'local',
      model: EMBEDDING_MODEL,
      dimensions: 384,
      tokens: 0,
      costCny: 0,
    });
  });

  it('sums token usage and prices the API arm in CNY', () => {
    const rows = [
      row({
        provider: 'api',
        model: 'embedding-3',
        dimensions: 2048,
        embeddingTokens: 600_000,
        compositeTokens: 400_000,
      }),
      row({ provider: 'api', model: 'embedding-3', dimensions: 2048, embeddingTokens: 1 }),
    ];
    const totals = embeddingStudyTotals(rows);
    expect(totals.provider).toBe('api');
    expect(totals.model).toBe('embedding-3');
    expect(totals.dimensions).toBe(2048);
    expect(totals.tokens).toBe(1_000_001);
    expect(totals.costCny).toBeCloseTo(
      (1_000_001 * ZHIPU_EMBEDDING_CNY_PER_MILLION_TOKENS) / 1_000_000,
      6,
    );
    const markdown = renderEmbeddingMarkdown(rows);
    expect(markdown).toContain('embedding-3 (2048-d, Zhipu API, texts capped at 5000 chars)');
    expect(markdown).toContain('measured provider input tokens 1000001');
    expect(markdown).toContain('CNY 0.5000');
  });

  it('reports zero provider tokens for the local ONNX arm', () => {
    const markdown = renderEmbeddingMarkdown([row()]);
    expect(markdown).toContain(`${EMBEDDING_MODEL} (384-d, quantized, local ONNX)`);
    expect(markdown).toContain('zero provider tokens');
  });
});
