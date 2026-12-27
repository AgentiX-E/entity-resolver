/**
 * Embedding providers — exercised against a real `node:http` server on
 * 127.0.0.1 and a real pipeline double injected into the transformers provider.
 *
 * No fetch/HTTP mocking: the provider performs its own socket-level requests, so
 * batching, headers, malformed payloads and timeouts are verified end to end.
 */
import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import { createServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import type { Server, IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ApiEmbeddingProvider } from '../../embedding/api-provider.js';
import { TransformersEmbeddingProvider } from '../../embedding/transformers-provider.js';

interface Recorded {
  readonly headers: IncomingMessage['headers'];
  readonly body: string;
}

interface TestServer {
  readonly url: string;
  readonly requests: Recorded[];
  close(): Promise<void>;
}

async function startServer(
  handler: (req: IncomingMessage, res: ServerResponse, body: string) => void,
): Promise<TestServer> {
  const requests: Recorded[] = [];
  const server: Server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
    });
    req.on('end', () => {
      requests.push({ headers: req.headers, body });
      handler(req, res, body);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}/v1/embeddings`,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      }),
  };
}

// Throwaway self-signed certificate for 127.0.0.1 (valid for ~10 years) so the
// HTTPS code path is exercised without any network or system tooling.
const TEST_KEY = `-----BEGIN PRIVATE KEY-----
MIIEuwIBADANBgkqhkiG9w0BAQEFAASCBKUwggShAgEAAoIBAQDD6XZYLDAMRNac
aRQWA6ALvPnBwDMHYy4pxGsB+GM87KZ2ey3D4uUoOxWSOfnGcJ53LvixnJp2CU+q
zePG08e6KOHAjY7v+DVSA9OiTWwb0JUKy1zvmh/1g9jM0jfQh04ZQuwqhI9doEn/
VEyVJM5DpdC98C41Tumhynprkmafrgj2MOULSQLR3ETfdlkkgFCRWNBSkpdYiNWq
tVSs3gh1LY23S/qoWQgSR4awRvYmv0mlNu+obcksLQqJrCiWHvfMWI4l8ERBhMWd
o2t4/4XyxVJ5bWkitC075T4JCPQxfnyyTpn5Vc0voLoq0vgR5nuqOo7+Chdzacy7
8C0TFcKXAgMBAAECgf8sLlN/BgD5maphNmMYq6bCh9iJxFpMjrUY69CPUNEEihJx
XlYOmHL3nK7SibedylDsWkM+cW7y4jKVMaPETdSiI92D5WKtFK7Z0w8B52f5+5vo
axf4ecyFsm638cJXKcEuneAPwoHrqj01cmUsN1NG4kq23kDDDE0+qWfyObWXq/5U
sada0BvEentZESCRCstI5CwbgdACWLMRDFOYAiv0p8WA/wx1oKu4cHlEMfC8OWfD
ib78CAAmjIiHlmCsR/rHU80pbv70k/v6pWzxnODR1bZ20Cz4M6vTNXIJqH8qHaBa
N6+g+X5RmmGcUkZiyZHMeT6Ms+NvYui0byqSwq0CgYEA4ve6RuyNYeVOj/rwx3De
QMZOF9EwqwTdAsEcgj4BQw2oEQSMjf+XEVwD24De2ILMAVumRfOSrTbpZOCuj20N
+0RSldG8W/m/FusHBV0qeZipL17Y7M3/xYOftsf1AV9Nx7RVzCW3Li4Z+pfOdq9K
Tvvse0zz0KSBQ+K391yEJMUCgYEA3PjJFJjs7eipeaVMV/r207gE07wxCYqZrWaQ
vJy1slS/J/KhVm0lGtwIwAgXOlwDxvlUWDES9tpWAycJjyMnkFlkR+9xIeb5QMYx
UTA8Imj+moizyDZc5qWSVzBtnWW5FbT7x1dQ1z9H78OrPscIPNmhkcIhe3Ws5kj6
FUytl6sCgYEAxl14wo/wKUU+WnwZgFXXCYnHqu07udxwRP3+Kp6Cf9Yps2Xkah6e
K5/eBzQkj9oQ7obpVW3CHf1GEtKD/fp0I8zc2PALzd8C8cbLxhZdDxUrmKkushiA
mGGnbxpnuaFP22BzNA8qgAPu1KNk4Tnmmg1363OgDBQanfhCjMChBXkCgYB8lbAZ
ctcyk5jpwu62NALx/7CJCHPFY2WdxFQaY2h18R4Nkdiw97yR1jkAvA8MklB24KBT
UOfWUedow5u6HiHyWtQVUsTATo99m8C2e7GL3RKfYi+q1Cuwxu0pR16l/XJK8M17
6JjlowIWBoYIUQMt+64Clid2ijQ/ainF1IOTHQKBgCJvrafmxlUnKfZfHZEuvTPE
DzN5UNx3xvkRqrahyH36Ltx/zXSRjmG4Vgvmz885fPZoCro+GvQyRRaaon9Z/4Y4
ARTaBoQg0ZhABjAdHSwAd09LNfkoR6KXgHqIO8aqSaZseUMDrKtJLXDXq/ELVaVN
AJZAUMAi8+qADup3K5yt
-----END PRIVATE KEY-----`;
const TEST_CERT = `-----BEGIN CERTIFICATE-----
MIIDCTCCAfGgAwIBAgIUbl4PqipkGQCxAVhzwjEZA0oJElowDQYJKoZIhvcNAQEL
BQAwFDESMBAGA1UEAwwJMTI3LjAuMC4xMB4XDTI2MTIxMzAxMzU0N1oXDTM2MTIx
MDAxMzU0N1owFDESMBAGA1UEAwwJMTI3LjAuMC4xMIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEAw+l2WCwwDETWnGkUFgOgC7z5wcAzB2MuKcRrAfhjPOym
dnstw+LlKDsVkjn5xnCedy74sZyadglPqs3jxtPHuijhwI2O7/g1UgPTok1sG9CV
Cstc75of9YPYzNI30IdOGULsKoSPXaBJ/1RMlSTOQ6XQvfAuNU7pocp6a5Jmn64I
9jDlC0kC0dxE33ZZJIBQkVjQUpKXWIjVqrVUrN4IdS2Nt0v6qFkIEkeGsEb2Jr9J
pTbvqG3JLC0Kiawolh73zFiOJfBEQYTFnaNreP+F8sVSeW1pIrQtO+U+CQj0MX58
sk6Z+VXNL6C6KtL4EeZ7qjqO/goXc2nMu/AtExXClwIDAQABo1MwUTAdBgNVHQ4E
FgQUgo8soNp7eD42VKoUXbN7G8PmZ7EwHwYDVR0jBBgwFoAUgo8soNp7eD42VKoU
XbN7G8PmZ7EwDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEANrQo
+/t7AZkU8PHB2BU1DxwM5Q7Ae0ydzr2d0l+C+S8bKQ5Py2i1KUpxLAqM8cSJy8vL
UZpcjqWjFU6Sqr7VeVxdZ7ad62QEWKZbB/zwCNm8hkXgNa0mLPG5YUtT6nWWG2w+
lTk8j73JpzFtd3XiOCz7lOoU8XdAV8E7Wb/yEe+YfNXOdKbFwnGMupC1K9q85PTe
aB4JD6lJcK7I0kqcv3uQhQElfQWtBcwzO7MY2KRYupaHGsW15L0LtshAs2s4rZmO
XnooK8Px3UXSKW1cFGu7/odQXqCjYS2JNbBjuWA/bgIpaLyfvjV1GFSHhHrUuW/P
h3MnB9n9FXUshIXM/A==
-----END CERTIFICATE-----`;

async function startHttpsServer(): Promise<{ url: string; close(): Promise<void> }> {
  const server = createHttpsServer({ key: TEST_KEY, cert: TEST_CERT }, (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ embedding: [1] }] }));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `https://127.0.0.1:${String(port)}/v1/embeddings`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      }),
  };
}

/** OpenAI-compatible request builder: `{ input: [...] }` → `{ data: [{embedding}] }` */
function openAiStyle(): {
  buildRequest: (texts: readonly string[]) => Record<string, unknown>;
  parseResponse: (json: Record<string, unknown>) => Float32Array[];
} {
  return {
    buildRequest: (texts) => ({ input: texts }),
    parseResponse: (json) => {
      const data = json.data;
      if (!Array.isArray(data)) throw new Error('missing data');
      return data.map((entry: { embedding?: number[] }) =>
        Float32Array.from(entry.embedding ?? []),
      );
    },
  };
}

const servers: TestServer[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) await server.close();
});

describe('ApiEmbeddingProvider', () => {
  it('embeds a batch and forwards headers', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ embedding: [0.1, 0.2] }, { embedding: [0.3, 0.4] }] }));
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 2,
      endpoint: server.url,
      headers: { Authorization: 'Bearer unit-test' },
      ...openAiStyle(),
    });

    const vectors = await provider.embed(['ann', 'bob']);

    expect(vectors).toHaveLength(2);
    expect(Array.from(vectors[0]!)).toStrictEqual([0.1, 0.2].map(Math.fround));
    expect(server.requests[0]?.headers.authorization).toBe('Bearer unit-test');
    expect(server.requests[0]?.headers['content-type']).toBe('application/json');
    expect(JSON.parse(server.requests[0]!.body)).toStrictEqual({ input: ['ann', 'bob'] });
  });

  it('reports provider-reported usage once per request and ignores a missing block', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          data: [{ embedding: [1] }, { embedding: [2] }],
          usage: { prompt_tokens: 7, total_tokens: 7 },
        }),
      );
    });
    servers.push(server);

    const reported: number[] = [];
    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      maxBatchSize: 2,
      onUsage: (usage) => reported.push(usage.promptTokens),
      ...openAiStyle(),
    });

    await provider.embed(['a', 'b', 'c']);
    expect(reported).toStrictEqual([7, 7]);
    expect(server.requests).toHaveLength(2);
  });

  it('does not invent usage when the response omits it', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ embedding: [1] }] }));
    });
    servers.push(server);

    const reported: number[] = [];
    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      onUsage: (usage) => reported.push(usage.promptTokens),
      ...openAiStyle(),
    });

    await provider.embed(['a']);
    expect(reported).toStrictEqual([]);
  });

  it('splits requests according to maxBatchSize', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ embedding: [1] }, { embedding: [2] }] }));
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      maxBatchSize: 2,
      ...openAiStyle(),
    });

    const vectors = await provider.embed(['a', 'b', 'c', 'd', 'e']);

    expect(server.requests).toHaveLength(3);
    // The last batch carries the single leftover text; its vectors come from the
    // stub response, which always returns two.
    expect(JSON.parse(server.requests[2]!.body)).toStrictEqual({ input: ['e'] });
    expect(vectors).toHaveLength(6);
  });

  it('defaults to batches of 100', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [] }));
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await provider.embed(Array.from({ length: 250 }, (_, i) => `t${String(i)}`));
    expect(server.requests).toHaveLength(3);
    expect((JSON.parse(server.requests[0]!.body) as { input: string[] }).input).toHaveLength(100);
  });

  it('uses the HTTPS transport for an https endpoint', async () => {
    const server = await startHttpsServer();
    try {
      const provider = new ApiEmbeddingProvider({
        name: 'test-embed',
        dimensions: 1,
        endpoint: server.url,
        headers: {},
        timeoutMs: 2000,
        ...openAiStyle(),
      });
      // The self-signed certificate is not trusted, which proves the request went
      // through the TLS client rather than the plain-HTTP one.
      await expect(provider.embed(['a'])).rejects.toThrow(/self-signed|certificate|UNABLE/i);
    } finally {
      await server.close();
    }
  });

  it('rejects when the body is not a JSON object', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('"just a string"');
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await expect(provider.embed(['a'])).rejects.toThrow(/non-object/);
  });

  it('rejects on malformed JSON', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{not json');
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await expect(provider.embed(['a'])).rejects.toThrow(/JSON/);
  });

  it('sends a sized request body instead of a chunked one', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ embedding: [1] }] }));
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await provider.embed(['你好']);

    const recorded = server.requests[0]!;
    expect(recorded.body).toBe('{"input":["你好"]}');
    expect(recorded.headers['transfer-encoding']).toBeUndefined();
    expect(recorded.headers['content-length']).toBe(
      String(Buffer.byteLength(recorded.body, 'utf8')),
    );
  });

  it('truncates an over-long input to the configured character ceiling', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ embedding: [1] }] }));
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      maxInputChars: 4,
      ...openAiStyle(),
    });

    await provider.embed(['abcdefgh']);

    expect(JSON.parse(server.requests[0]!.body)).toStrictEqual({ input: ['abcd'] });
  });

  it('rejects a non-positive input ceiling at construction', () => {
    expect(
      () =>
        new ApiEmbeddingProvider({
          name: 'test-embed',
          dimensions: 1,
          endpoint: 'http://127.0.0.1:1/v1/embeddings',
          headers: {},
          maxInputChars: 0,
          ...openAiStyle(),
        }),
    ).toThrow(/maxInputChars/);
  });

  it('rejects a non-2xx response with its status and body before parsing', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: '1302', message: 'rate limit reached' } }));
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await expect(provider.embed(['a'])).rejects.toThrow(/HTTP 429.*rate limit reached/);
    expect(server.requests).toHaveLength(1);
  });

  it('bounds a long error body in the rejection message', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(502, { 'Content-Type': 'text/html' });
      res.end(`<html>${'x'.repeat(500)}</html>`);
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await expect(provider.embed(['a'])).rejects.toThrow(/^Embedding API HTTP 502: <html>x+…$/);
  });

  it('rejects on a timeout', async () => {
    const server = await startServer(() => {
      // Never respond; the client-side timeout must fire.
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      timeoutMs: 50,
      ...openAiStyle(),
    });

    await expect(provider.embed(['a'])).rejects.toThrow(/timeout/i);
  });

  it('rejects when the endpoint refuses the connection', async () => {
    const server = await startServer(() => {
      /* placeholder */
    });
    const url = server.url;
    await server.close();

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: url,
      headers: {},
      ...openAiStyle(),
    });

    await expect(provider.embed(['a'])).rejects.toThrow(/ECONNREFUSED/);
  });

  it('re-initialises after dispose', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ embedding: [1] }] }));
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await provider.embed(['a']);
    await provider.dispose();
    await expect(provider.embed(['b'])).resolves.toHaveLength(1);
    expect(server.requests).toHaveLength(2);
  });

  it('returns no vectors for no inputs without contacting the endpoint', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200);
      res.end('{}');
    });
    servers.push(server);

    const provider = new ApiEmbeddingProvider({
      name: 'test-embed',
      dimensions: 1,
      endpoint: server.url,
      headers: {},
      ...openAiStyle(),
    });

    await expect(provider.embed([])).resolves.toStrictEqual([]);
    expect(server.requests).toHaveLength(0);
  });

  it('exposes name and dimensions from config', () => {
    const provider = new ApiEmbeddingProvider({
      name: 'zhipu',
      dimensions: 1024,
      endpoint: 'http://127.0.0.1:1/unused',
      headers: {},
      ...openAiStyle(),
    });
    expect(provider.name).toBe('zhipu');
    expect(provider.dimensions).toBe(1024);
  });
});

describe('TransformersEmbeddingProvider', () => {
  /** Deterministic stand-in for the ONNX pipeline. */
  const fakePipeline = (text: string): Promise<{ data: Float32Array }> =>
    Promise.resolve({ data: Float32Array.from([text.length, 1]) });

  it('defaults to MiniLM and exposes its width', () => {
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => Promise.resolve(fakePipeline),
    });
    expect(provider.name).toBe('all-MiniLM-L6-v2');
    expect(provider.dimensions).toBe(384);
  });

  it('reports the width of a known 768-dimension model', () => {
    const provider = new TransformersEmbeddingProvider({
      modelId: 'Xenova/all-mpnet-base-v2',
      loadPipeline: () => Promise.resolve(fakePipeline),
    });
    expect(provider.dimensions).toBe(768);
  });

  it('falls back to 384 dimensions for an unknown model', () => {
    const provider = new TransformersEmbeddingProvider({
      modelId: 'acme/unknown-model',
      loadPipeline: () => Promise.resolve(fakePipeline),
    });
    expect(provider.dimensions).toBe(384);
    expect(provider.name).toBe('unknown-model');
  });

  it('loads the pipeline once and reuses it', async () => {
    let loads = 0;
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => {
        loads++;
        return Promise.resolve(fakePipeline);
      },
    });

    const first = await provider.embed(['ann']);
    const second = await provider.embed(['bobby']);

    expect(loads).toBe(1);
    expect(Array.from(first[0]!)).toStrictEqual([3, 1]);
    expect(Array.from(second[0]!)).toStrictEqual([5, 1]);
  });

  it('initialises idempotently', async () => {
    let loads = 0;
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => {
        loads++;
        return Promise.resolve(fakePipeline);
      },
    });
    await provider.initialize();
    await provider.initialize();
    expect(loads).toBe(1);
  });

  it('batches texts into one pipeline call and slices the tensor by row', async () => {
    const width = 384;
    const seen: (string | readonly string[])[] = [];
    const batchPipeline = (
      input: string | readonly string[],
      _options: { pooling: string },
    ): Promise<{ data: Float32Array }> => {
      seen.push(input);
      const texts = typeof input === 'string' ? [input] : input;
      const data = new Float32Array(texts.length * width);
      texts.forEach((text, i) => {
        data[i * width] = text.length;
      });
      return Promise.resolve({ data });
    };
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => Promise.resolve(batchPipeline),
      batchSize: 2,
    });

    const out = await provider.embed(['a', 'bb', 'ccc']);

    expect(seen).toEqual([['a', 'bb'], 'ccc']);
    expect(out).toHaveLength(3);
    expect(out[0]![0]).toBe(1);
    expect(out[1]![0]).toBe(2);
    expect(out[2]![0]).toBe(3);
  });

  it('refuses a batch whose tensor does not divide into rows of the declared width', async () => {
    const shortPipeline = (input: string | readonly string[]): Promise<{ data: Float32Array }> => {
      const texts = typeof input === 'string' ? [input] : input;
      return Promise.resolve({ data: Float32Array.from({ length: texts.length * 2 }, () => 1) });
    };
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => Promise.resolve(shortPipeline),
      batchSize: 2,
    });
    await expect(provider.embed(['a', 'bb'])).rejects.toThrow(
      /returned 4 values for 2 texts; expected 768/,
    );
  });

  it('clamps a non-positive batch size to one text per call', async () => {
    const seen: (string | readonly string[])[] = [];
    const pipeline = (input: string | readonly string[]): Promise<{ data: Float32Array }> => {
      seen.push(input);
      const text = typeof input === 'string' ? input : input[0]!;
      const data = new Float32Array(384);
      data[0] = text.length;
      return Promise.resolve({ data });
    };
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => Promise.resolve(pipeline),
      batchSize: 0,
    });
    await provider.embed(['a', 'bb']);
    expect(seen).toEqual(['a', 'bb']);
  });

  it('embeds an empty input list as an empty result', async () => {
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => Promise.resolve(fakePipeline),
    });
    await expect(provider.embed([])).resolves.toStrictEqual([]);
  });

  it('throws when the loader yields no pipeline', async () => {
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => Promise.resolve(undefined as unknown as typeof fakePipeline),
    });
    await expect(provider.embed(['ann'])).rejects.toThrow(/failed to initialize/);
  });

  it('propagates loader failures', async () => {
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => Promise.reject(new Error('model download failed')),
    });
    await expect(provider.embed(['ann'])).rejects.toThrow('model download failed');
  });

  it('reloads the pipeline after dispose', async () => {
    let loads = 0;
    const provider = new TransformersEmbeddingProvider({
      loadPipeline: () => {
        loads++;
        return Promise.resolve(fakePipeline);
      },
    });

    await provider.embed(['ann']);
    await provider.dispose();
    await provider.embed(['bob']);

    expect(loads).toBe(2);
  });

  it('reports a missing optional dependency through the default loader', async () => {
    // `@xenova/transformers` is an optional peer; when it is not installed the
    // provider must fail loudly instead of silently returning empty vectors.
    const installed = await import('@xenova/transformers').then(
      () => true,
      () => false,
    );
    // Constructing without a loader wires the default loader in either case.
    const provider = new TransformersEmbeddingProvider();
    if (installed) return; // A real install would download model weights.

    await expect(provider.embed(['ann'])).rejects.toThrow();
  });
});

// Keep the HTTP helpers referenced even when a future edit removes a case.
beforeAll(() => {
  expect(typeof createServer).toBe('function');
});
afterAll(() => {
  expect(servers).toHaveLength(0);
});
