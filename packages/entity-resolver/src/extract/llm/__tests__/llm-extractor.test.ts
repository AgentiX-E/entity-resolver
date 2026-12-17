import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { getCircuitBreakerState, llmExtract, resetLLMCircuitBreaker } from '../llm-extractor.js';
import { createLLMProvider, type LLMProvider } from '../../document/providers.js';
import type { FieldDescriptor } from '../../extractor.js';

const FIELDS: FieldDescriptor[] = [
  { name: 'name', type: 'string', description: 'Full name', required: true },
  { name: 'age', type: 'number', description: 'Age' },
];

interface Fake {
  readonly server: Server;
  readonly url: string;
  readonly calls: () => number;
}

function startFake(replies: string[], status = 200): Promise<Fake> {
  let count = 0;
  const server = createServer((request, response: ServerResponse) => {
    request.resume();
    request.on('end', () => {
      const content = replies[Math.min(count, replies.length - 1)] ?? '';
      count++;
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(
        JSON.stringify({
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 12, completion_tokens: 8 },
        }),
      );
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      resolve({
        server,
        url: `http://127.0.0.1:${address.port}/v1`,
        calls: () => count,
      });
    });
  });
}

function providerFor(url: string): LLMProvider {
  return createLLMProvider({ kind: 'custom', model: 'fake-model', baseUrl: url, maxRetries: 0 });
}

const servers: Server[] = [];

afterAll(() => {
  for (const server of servers) server.close();
});

beforeEach(() => {
  resetLLMCircuitBreaker();
});

describe('llmExtract — configuration', () => {
  it('returns not-attempted when no provider or key is configured', async () => {
    const saved = process.env.DEEPSEEK_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
    try {
      const result = await llmExtract('John is 25', FIELDS);
      expect(result.attempted).toBe(false);
      expect(result.values).toBeNull();
      expect(result.confidence).toBe(0);
    } finally {
      if (saved !== undefined) process.env.DEEPSEEK_API_KEY = saved;
    }
  });

  it('starts with a closed circuit breaker', () => {
    expect(getCircuitBreakerState()).toEqual({ failures: 0, lastFailureTime: 0, isOpen: false });
  });
});

describe('llmExtract — successful extraction', () => {
  it('coerces values to their declared types', async () => {
    const fake = await startFake([JSON.stringify({ name: 'John Smith', age: '25' })]);
    servers.push(fake.server);
    const result = await llmExtract('John Smith is 25', FIELDS, {
      provider: providerFor(fake.url),
    });
    expect(result.attempted).toBe(true);
    expect(result.values).toEqual({ name: 'John Smith', age: 25 });
    expect(result.providerId).toBe('custom:fake-model');
    expect(result.usage).toEqual({ promptTokens: 12, completionTokens: 8 });
  });

  it('reports usage even without pricing', async () => {
    const fake = await startFake([JSON.stringify({ name: 'A B' })]);
    servers.push(fake.server);
    const result = await llmExtract('A B', [{ name: 'name', type: 'string' }], {
      provider: providerFor(fake.url),
    });
    expect(result.costUsd).toBeUndefined();
    expect(result.usage?.promptTokens).toBe(12);
  });

  it('estimates cost when pricing is supplied', async () => {
    const fake = await startFake([JSON.stringify({ name: 'A B' })]);
    servers.push(fake.server);
    const result = await llmExtract('A B', [{ name: 'name', type: 'string' }], {
      provider: providerFor(fake.url),
      pricing: { inputPerMillionUsd: 10, outputPerMillionUsd: 10 },
    });
    expect(result.costUsd).toBeCloseTo(((12 + 8) / 1_000_000) * 10, 10);
  });

  it('accepts the legacy endpoint configuration', async () => {
    const fake = await startFake([JSON.stringify({ name: 'A B' })]);
    servers.push(fake.server);
    const result = await llmExtract('A B', [{ name: 'name', type: 'string' }], {
      apiKey: 'test-key',
      apiUrl: fake.url,
      model: 'fake-model',
    });
    expect(result.attempted).toBe(true);
    expect(result.values).toEqual({ name: 'A B' });
  });

  it('scales confidence with the filled ratio', async () => {
    const full = await startFake([JSON.stringify({ name: 'A B', age: 30 })]);
    servers.push(full.server);
    const all = await llmExtract('A B 30', FIELDS, {
      provider: providerFor(full.url),
      maxRetries: 1,
    });
    const partialFake = await startFake([JSON.stringify({ name: 'A B' })]);
    servers.push(partialFake.server);
    const partial = await llmExtract('A B', FIELDS, {
      provider: providerFor(partialFake.url),
      maxRetries: 1,
    });
    expect(all.confidence).toBeGreaterThan(partial.confidence);
  });
});

describe('llmExtract — failure handling', () => {
  it('retries unusable JSON and reports a typed failure', async () => {
    const fake = await startFake(['not json', 'still not json']);
    servers.push(fake.server);
    const result = await llmExtract('A B', FIELDS, {
      provider: providerFor(fake.url),
      maxRetries: 2,
    });
    expect(result.values).toBeNull();
    expect(result.error).toContain('JSON');
    expect(result.usage?.promptTokens).toBe(24);
    expect(fake.calls()).toBe(2);
  });

  it('retries when required fields are missing, then succeeds', async () => {
    const fake = await startFake(['{"age": 30}', '{"name": "A B", "age": 30}']);
    servers.push(fake.server);
    const result = await llmExtract('A B 30', FIELDS, {
      provider: providerFor(fake.url),
      maxRetries: 2,
    });
    expect(result.values).toEqual({ name: 'A B', age: 30 });
    expect(fake.calls()).toBe(2);
  });

  it('records repeated transport failures in the circuit breaker', async () => {
    const fake = await startFake(['boom'], 500);
    servers.push(fake.server);
    const provider = providerFor(fake.url);
    for (let i = 0; i < 3; i++) {
      await llmExtract('A B', FIELDS, { provider, maxRetries: 1 });
    }
    expect(getCircuitBreakerState().isOpen).toBe(true);
    const blocked = await llmExtract('A B', FIELDS, { provider });
    expect(blocked.error).toContain('Circuit breaker');
    expect(blocked.values).toBeNull();
  });

  it('returns a typed error when the provider rejects', async () => {
    const fake = await startFake(['bad'], 500);
    servers.push(fake.server);
    const result = await llmExtract('A B', FIELDS, {
      provider: providerFor(fake.url),
      maxRetries: 1,
    });
    expect(result.attempted).toBe(true);
    expect(result.error).toContain('500');
  });
});
