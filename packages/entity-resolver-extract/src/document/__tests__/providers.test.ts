import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  LLMProviderError,
  cosineSimilarity,
  createEmbeddingProvider,
  createHashingEmbeddingProvider,
  createLLMProvider,
  estimateCostUsd,
  estimateTokens,
} from '../providers.js';

interface Recorded {
  readonly url: string;
  readonly headers: IncomingMessage['headers'];
  readonly body: Record<string, unknown>;
}

type Handler = (request: Recorded, response: ServerResponse) => void;

function startServer(
  handler: Handler,
): Promise<{ server: Server; port: number; requests: Recorded[] }> {
  const requests: Recorded[] = [];
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
      const recorded: Recorded = { url: request.url ?? '', headers: request.headers, body };
      requests.push(recorded);
      handler(recorded, response);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({ server, port: address.port, requests });
    });
  });
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

describe('estimateTokens', () => {
  it('estimates Latin text at roughly four characters per token', () => {
    expect(estimateTokens('abcdefgh')).toBe(2);
  });

  it('estimates CJK text more densely', () => {
    expect(estimateTokens('中文字符')).toBe(3);
  });

  it('counts mixed text', () => {
    expect(estimateTokens('中文abcd')).toBeGreaterThan(0);
  });

  it('returns zero for empty input', () => {
    expect(estimateTokens('')).toBe(0);
  });
});

describe('estimateCostUsd', () => {
  it('applies input and output rates', () => {
    const cost = estimateCostUsd(
      { promptTokens: 1_000_000, completionTokens: 1_000_000 },
      { inputPerMillionUsd: 0.28, outputPerMillionUsd: 0.42 },
    );
    expect(cost).toBeCloseTo(0.7, 6);
  });

  it('returns zero for zero usage', () => {
    expect(
      estimateCostUsd(
        { promptTokens: 0, completionTokens: 0 },
        { inputPerMillionUsd: 1, outputPerMillionUsd: 1 },
      ),
    ).toBe(0);
  });
});

describe('createLLMProvider', () => {
  let server: Server;
  let port: number;
  let requests: Recorded[];
  let status = 200;

  beforeAll(async () => {
    const started = await startServer((request, response) => {
      if (status !== 200) {
        response.writeHead(status, JSON_HEADERS);
        response.end('{"error":"boom"}');
        return;
      }
      if (request.url.endsWith('/chat/completions')) {
        response.writeHead(200, JSON_HEADERS);
        response.end(
          JSON.stringify({
            choices: [{ message: { content: '{"fields":{}}' } }],
            usage: { prompt_tokens: 11, completion_tokens: 7 },
            model: 'test-model',
          }),
        );
        return;
      }
      response.writeHead(404, JSON_HEADERS);
      response.end('{}');
    });
    server = started.server;
    port = started.port;
    requests = started.requests;
  });

  afterAll(() => {
    server.close();
  });

  it('rejects an empty model id', () => {
    expect(() => createLLMProvider({ kind: 'custom', model: '  ' })).toThrow(LLMProviderError);
  });

  it('sends the expected request and parses the response', async () => {
    status = 200;
    requests.length = 0;
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'test-model',
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: 'secret-token',
      jsonMode: true,
      temperature: 0,
    });
    const response = await provider.complete({ system: 'sys', user: 'usr' });
    expect(provider.id).toBe('custom:test-model');
    expect(response.content).toBe('{"fields":{}}');
    expect(response.usage).toEqual({ promptTokens: 11, completionTokens: 7 });
    const recorded = requests[0]!;
    expect(recorded.headers.authorization).toBe('Bearer secret-token');
    expect(recorded.body.model).toBe('test-model');
    expect(recorded.body.response_format).toEqual({ type: 'json_object' });
    expect(recorded.body.temperature).toBe(0);
  });

  it('passes the JSON schema through', async () => {
    requests.length = 0;
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'test-model',
      baseUrl: `http://127.0.0.1:${port}/v1`,
    });
    await provider.complete({ system: 's', user: 'u', jsonSchema: { type: 'object' } });
    expect(requests[0]?.body.json_schema).toEqual({ type: 'object' });
    expect(requests[0]?.body.response_format).toBeUndefined();
  });

  it('uses configuration presets when no base URL is supplied', () => {
    const provider = createLLMProvider({ kind: 'deepseek', model: 'deepseek-chat', apiKey: 'k' });
    expect(provider.id).toBe('deepseek:deepseek-chat');
    expect(provider.model).toBe('deepseek-chat');
  });

  it('retries a server error and then succeeds', async () => {
    requests.length = 0;
    let attempts = 0;
    const failing = await startServer((_request, response) => {
      attempts++;
      if (attempts === 1) {
        response.writeHead(500, JSON_HEADERS);
        response.end('{"error":"transient"}');
        return;
      }
      response.writeHead(200, JSON_HEADERS);
      response.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
    });
    try {
      const provider = createLLMProvider({
        kind: 'custom',
        model: 'm',
        baseUrl: `http://127.0.0.1:${failing.port}/v1`,
        maxRetries: 2,
      });
      const response = await provider.complete({ system: 's', user: 'u' });
      expect(response.content).toBe('ok');
      expect(failing.requests).toHaveLength(2);
      // Usage estimated when the provider omits it.
      expect(response.usage.promptTokens).toBeGreaterThan(0);
    } finally {
      failing.server.close();
    }
  });

  it('retries rate limiting', async () => {
    let attempts = 0;
    const limited = await startServer((_request, response) => {
      attempts++;
      if (attempts === 1) {
        response.writeHead(429, JSON_HEADERS);
        response.end('{"error":"rate"}');
        return;
      }
      response.writeHead(200, JSON_HEADERS);
      response.end(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }));
    });
    try {
      const provider = createLLMProvider({
        kind: 'custom',
        model: 'm',
        baseUrl: `http://127.0.0.1:${limited.port}/v1`,
        maxRetries: 1,
      });
      await expect(provider.complete({ system: 's', user: 'u' })).resolves.toBeTruthy();
      expect(limited.requests).toHaveLength(2);
    } finally {
      limited.server.close();
    }
  });

  it('does not retry a client error', async () => {
    status = 400;
    requests.length = 0;
    const provider = createLLMProvider({
      kind: 'custom',
      model: 'm',
      baseUrl: `http://127.0.0.1:${port}/v1`,
      maxRetries: 3,
    });
    try {
      await provider.complete({ system: 's', user: 'u' });
      throw new Error('expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(LLMProviderError);
      expect((error as LLMProviderError).status).toBe(400);
      expect((error as LLMProviderError).retryable).toBe(false);
    }
    expect(requests).toHaveLength(1);
    status = 200;
  });

  it('rejects an empty completion', async () => {
    const empty = await startServer((_request, response) => {
      response.writeHead(200, JSON_HEADERS);
      response.end(JSON.stringify({ choices: [{ message: { content: '' } }] }));
    });
    try {
      const provider = createLLMProvider({
        kind: 'custom',
        model: 'm',
        baseUrl: `http://127.0.0.1:${empty.port}/v1`,
        maxRetries: 0,
      });
      await expect(provider.complete({ system: 's', user: 'u' })).rejects.toThrow(/no content/);
    } finally {
      empty.server.close();
    }
  });

  it('aborts on timeout', async () => {
    const slow = await startServer((_request, response) => {
      setTimeout(() => {
        response.writeHead(200, JSON_HEADERS);
        response.end(JSON.stringify({ choices: [{ message: { content: 'late' } }] }));
      }, 300);
    });
    try {
      const provider = createLLMProvider({
        kind: 'custom',
        model: 'm',
        baseUrl: `http://127.0.0.1:${slow.port}/v1`,
        timeoutMs: 50,
        maxRetries: 0,
      });
      await expect(provider.complete({ system: 's', user: 'u' })).rejects.toThrow();
    } finally {
      slow.server.close();
    }
  });
});

describe('createEmbeddingProvider', () => {
  it('returns vectors in input order', async () => {
    const server = await startServer((request, response) => {
      const input = request.body.input;
      const count = Array.isArray(input) ? input.length : 1;
      response.writeHead(200, JSON_HEADERS);
      response.end(
        JSON.stringify({
          data: Array.from({ length: count }, (_, index) => ({ embedding: [index, 1] })),
        }),
      );
    });
    try {
      const provider = createEmbeddingProvider({
        kind: 'custom',
        model: 'embed',
        baseUrl: `http://127.0.0.1:${server.port}/v1`,
        dimensions: 2,
      });
      const vectors = await provider.embed(['a', 'b']);
      expect(vectors).toEqual([
        [0, 1],
        [1, 1],
      ]);
    } finally {
      server.server.close();
    }
  });

  it('returns an empty list for no input', async () => {
    const provider = createEmbeddingProvider({ kind: 'custom', model: 'embed' });
    await expect(provider.embed([])).resolves.toEqual([]);
  });

  it('rejects a count mismatch', async () => {
    const server = await startServer((_request, response) => {
      response.writeHead(200, JSON_HEADERS);
      response.end(JSON.stringify({ data: [{ embedding: [1] }] }));
    });
    try {
      const provider = createEmbeddingProvider({
        kind: 'custom',
        model: 'embed',
        baseUrl: `http://127.0.0.1:${server.port}/v1`,
      });
      await expect(provider.embed(['a', 'b'])).rejects.toThrow(/expected 2 embeddings/);
    } finally {
      server.server.close();
    }
  });

  it('rejects malformed embeddings', async () => {
    const server = await startServer((_request, response) => {
      response.writeHead(200, JSON_HEADERS);
      response.end(JSON.stringify({ data: [{ embedding: 'nope' }] }));
    });
    try {
      const provider = createEmbeddingProvider({
        kind: 'custom',
        model: 'embed',
        baseUrl: `http://127.0.0.1:${server.port}/v1`,
      });
      await expect(provider.embed(['a'])).rejects.toThrow(/not an array/);
    } finally {
      server.server.close();
    }
  });

  it('surfaces HTTP errors', async () => {
    const server = await startServer((_request, response) => {
      response.writeHead(503, JSON_HEADERS);
      response.end('unavailable');
    });
    try {
      const provider = createEmbeddingProvider({
        kind: 'custom',
        model: 'embed',
        baseUrl: `http://127.0.0.1:${server.port}/v1`,
      });
      await expect(provider.embed(['a'])).rejects.toThrow(/503/);
    } finally {
      server.server.close();
    }
  });
});

describe('createHashingEmbeddingProvider', () => {
  it('produces unit-length vectors', async () => {
    const provider = createHashingEmbeddingProvider(64);
    const [vector] = await provider.embed(['Acme Robotics GmbH, Berlin']);
    const norm = Math.sqrt(vector!.reduce((sum: number, value: number) => sum + value * value, 0));
    expect(norm).toBeCloseTo(1, 6);
    expect(vector).toHaveLength(64);
  });

  it('is deterministic and case-insensitive', async () => {
    const provider = createHashingEmbeddingProvider(32);
    const [a, b] = await provider.embed(['Zhang San', 'zhang san']);
    expect(a).toEqual(b);
  });

  it('separates unrelated documents', async () => {
    const provider = createHashingEmbeddingProvider(128);
    const [a, b] = await provider.embed(['invoice payment terms', '张三 电话 13800138000']);
    expect(cosineSimilarity(a!, b!)).toBeLessThan(0.6);
  });

  it('handles empty text without NaN', async () => {
    const provider = createHashingEmbeddingProvider(16);
    const [vector] = await provider.embed(['']);
    expect(vector!.every((value: number) => value === 0)).toBe(true);
  });

  it('clamps an invalid dimension', async () => {
    const provider = createHashingEmbeddingProvider(1);
    expect(provider.dimensions).toBe(16);
  });
});

describe('cosineSimilarity', () => {
  it('returns 1 for identical vectors', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1);
  });

  it('returns 0 for orthogonal vectors', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });

  it('returns 0 for a zero vector', () => {
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it('handles vectors of different length', () => {
    expect(cosineSimilarity([1, 0, 1], [1, 0])).toBeGreaterThan(0);
  });
});
