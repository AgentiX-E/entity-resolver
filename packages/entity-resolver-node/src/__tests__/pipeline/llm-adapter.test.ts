/**
 * LLMAdapter — real HTTP round trips against a local `node:http` server.
 *
 * The adapter never throws: transport, status and parse failures all degrade to
 * an empty message so that a review step can fall back to deterministic scoring.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { LLMModelConfig, LMPair } from '@agentix-e/entity-resolver-core';
import { LLMAdapter } from '../../pipeline/llm-adapter.js';

interface TestServer {
  readonly url: string;
  readonly requests: { headers: IncomingMessage['headers']; body: string }[];
  close(): Promise<void>;
}

async function startServer(
  handler: (res: ServerResponse, body: string) => void,
): Promise<TestServer> {
  const requests: { headers: IncomingMessage['headers']; body: string }[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
    });
    req.on('end', () => {
      requests.push({ headers: req.headers, body });
      handler(res, body);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}/chat/completions`,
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

const servers: TestServer[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) await server.close();
});

function config(
  url: string,
  overrides: Partial<LLMModelConfig> = {},
): LLMModelConfig & { prompts: string[]; raws: string[] } {
  const prompts: string[] = [];
  const raws: string[] = [];
  return {
    endpoint: url,
    model: 'deepseek-chat',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test' },
    maxTokens: 64,
    temperature: 0,
    timeoutMs: 2000,
    batchSize: 2,
    buildPrompt: (batch: readonly LMPair[]) => {
      const prompt = batch.map((p) => `${p.leftId}=${p.rightId}`).join(',');
      prompts.push(prompt);
      return prompt;
    },
    parseResponse: (raw: string, batch: readonly LMPair[]) => {
      raws.push(raw);
      return batch.map((p) => ({
        leftId: p.leftId,
        rightId: p.rightId,
        verdict: raw.includes('match') ? ('match' as const) : ('deny' as const),
      }));
    },
    prompts,
    raws,
    ...overrides,
  } as LLMModelConfig & { prompts: string[]; raws: string[] };
}

const pairs: LMPair[] = [
  { leftId: 0, rightId: 1, leftText: 'ann', rightText: 'ann' },
  { leftId: 2, rightId: 3, leftText: 'bob', rightText: 'bobby' },
  { leftId: 4, rightId: 5, leftText: 'cy', rightText: 'cy' },
];

describe('LLMAdapter', () => {
  it('sends an OpenAI-compatible request and returns parsed verdicts', async () => {
    const server = await startServer((res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '{"is_match": true} match' } }] }));
    });
    servers.push(server);

    const cfg = config(server.url);
    const adapter = new LLMAdapter(cfg);
    const verdicts = await adapter.review(pairs);

    expect(verdicts).toHaveLength(3);
    expect(verdicts.every((v) => v.verdict === 'match')).toBe(true);

    const body = JSON.parse(server.requests[0]!.body) as {
      model: string;
      messages: { role: string; content: string }[];
      max_tokens: number;
      temperature: number;
    };
    expect(body.model).toBe('deepseek-chat');
    expect(body.messages).toStrictEqual([{ role: 'user', content: '0=1,2=3' }]);
    expect(body.max_tokens).toBe(64);
    expect(body.temperature).toBe(0);
    expect(server.requests[0]!.headers.authorization).toBe('Bearer test');
  });

  it('batches pairs according to batchSize', async () => {
    const server = await startServer((res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'no' } }] }));
    });
    servers.push(server);

    const cfg = config(server.url);
    await new LLMAdapter(cfg).review(pairs);

    expect(server.requests).toHaveLength(2);
    expect(cfg.prompts).toStrictEqual(['0=1,2=3', '4=5']);
  });

  it('degrades to an empty message on a non-2xx status', async () => {
    const server = await startServer((res) => {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'rate limited' }));
    });
    servers.push(server);

    const cfg = config(server.url, { batchSize: 10 });
    const verdicts = await new LLMAdapter(cfg).review(pairs);

    // The parser still runs, but with an empty payload.
    expect(cfg.raws[0]).toBe('');
    expect(verdicts.every((v) => v.verdict === 'deny')).toBe(true);
  });

  it('degrades to an empty message on malformed JSON', async () => {
    const server = await startServer((res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{ oops');
    });
    servers.push(server);

    const cfg = config(server.url, { batchSize: 10 });
    await new LLMAdapter(cfg).review(pairs);
    expect(cfg.raws[0]).toBe('');
  });

  it('returns an empty message when the payload has no content field', async () => {
    const server = await startServer((res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: {} }] }));
    });
    servers.push(server);

    const cfg = config(server.url, { batchSize: 10 });
    await new LLMAdapter(cfg).review(pairs);
    expect(cfg.raws[0]).toBe('');
  });

  it('returns an empty message when content is not a string', async () => {
    const server = await startServer((res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 42 } }] }));
    });
    servers.push(server);

    const cfg = config(server.url, { batchSize: 10 });
    await new LLMAdapter(cfg).review(pairs);
    expect(cfg.raws[0]).toBe('');
  });

  it('returns an empty message when the body is not an object', async () => {
    const server = await startServer((res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('null');
    });
    servers.push(server);

    const cfg = config(server.url, { batchSize: 10 });
    await new LLMAdapter(cfg).review(pairs);
    expect(cfg.raws[0]).toBe('');
  });

  it('degrades to an empty message when the endpoint is unreachable', async () => {
    const server = await startServer(() => {
      /* placeholder */
    });
    const url = server.url;
    await server.close();

    const cfg = config(url, { batchSize: 10 });
    const verdicts = await new LLMAdapter(cfg).review(pairs);

    expect(cfg.raws[0]).toBe('');
    expect(verdicts).toHaveLength(3);
  });

  it('disposes without error', async () => {
    const cfg = config('http://127.0.0.1:1/unused');
    await expect(new LLMAdapter(cfg).dispose()).resolves.toBeUndefined();
  });
});
