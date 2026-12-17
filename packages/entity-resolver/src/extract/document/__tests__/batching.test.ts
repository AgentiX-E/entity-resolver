import { describe, expect, it } from 'vitest';
import type { LLMProvider, LLMRequest, LLMResponse } from '../providers.js';
import { createBatchingProvider } from '../batching.js';

interface RecordedCall {
  readonly system: string;
  readonly user: string;
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly jsonSchema?: unknown;
}

/**
 * A provider that answers from a script and records what it was asked.
 *
 * The script is consumed in order, so a test can say "the first call returns a
 * batched object, the next four return single documents" and check that the
 * adapter took the fallback path it claims to.
 */
function scripted(
  replies: readonly (string | Error)[],
  usage: {
    promptTokens: number;
    completionTokens: number;
    cacheHitTokens?: number;
    cacheMissTokens?: number;
  } = {
    promptTokens: 100,
    completionTokens: 40,
  },
) {
  const calls: RecordedCall[] = [];
  const provider: LLMProvider = {
    id: 'scripted',
    model: 'scripted-1',
    async complete(request: LLMRequest): Promise<LLMResponse> {
      calls.push({
        system: request.system,
        user: request.user,
        ...(request.maxTokens === undefined ? {} : { maxTokens: request.maxTokens }),
        ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
        ...(request.jsonSchema === undefined ? {} : { jsonSchema: request.jsonSchema }),
      });
      const next = replies[Math.min(calls.length - 1, replies.length - 1)]!;
      if (next instanceof Error) throw next;
      return { content: next, usage, model: 'scripted-1', finishReason: 'stop' };
    },
  };
  return { provider, calls };
}

const CONTRACT = 'Rules.\nFields:\n- name (one)';
const SCHEMA = { type: 'object', properties: {} };

function request(user: string, overrides: Partial<LLMRequest> = {}): LLMRequest {
  return { system: CONTRACT, user: `TEXT:\n"""\n${user}\n"""`, jsonSchema: SCHEMA, ...overrides };
}

const batched = (payload: unknown): string => JSON.stringify(payload);

describe('a provider that answers several documents in one call', () => {
  it('merges concurrent requests under one contract into one call', async () => {
    const { provider, calls } = scripted([
      batched({
        documents: [
          { document: 1, fields: { name: { value: 'Zhang Wei', evidence: 'Zhang Wei' } } },
          { document: 2, fields: { name: { value: 'Li Na', evidence: 'Li Na' } } },
        ],
      }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const [first, second] = await Promise.all([
      batched4.complete(request('Zhang Wei, engineer')),
      batched4.complete(request('Li Na, buyer')),
    ]);

    expect(calls).toHaveLength(1);
    expect(JSON.parse(first.content).fields.name.value).toBe('Zhang Wei');
    expect(JSON.parse(second.content).fields.name.value).toBe('Li Na');
  });

  it('sends each document under its own marker, in the order it arrived', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    await Promise.all([
      batched4.complete(request('first body')),
      batched4.complete(request('second body')),
    ]);

    const prompt = calls[0]!.user;
    const first = prompt.indexOf('first body');
    const second = prompt.indexOf('second body');
    expect(first).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(first);
    expect(prompt).toMatch(/DOCUMENT 1/);
    expect(prompt).toMatch(/DOCUMENT 2/);
  });

  it('tells the model, in the shared prefix, that the reply is per document', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    await Promise.all([batched4.complete(request('a')), batched4.complete(request('b'))]);

    expect(calls[0]!.system.startsWith(CONTRACT)).toBe(true);
    expect(calls[0]!.system).toMatch(/documents/);
  });

  /**
   * The degradation rule that keeps the decorator safe to wrap around anything:
   * one request is the request it was given, byte for byte. A batch that ends up
   * alone therefore costs and produces exactly what it would have without the
   * decorator.
   */
  it('passes a lone request through unchanged', async () => {
    const { provider, calls } = scripted([
      batched({ fields: { name: { value: 'Solo', evidence: 'Solo' } } }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const reply = await batched4.complete(request('Solo body'));

    expect(calls).toHaveLength(1);
    expect(calls[0]!.system).toBe(CONTRACT);
    expect(calls[0]!.user).toBe('TEXT:\n"""\nSolo body\n"""');
    expect(reply.content).toBe(batched({ fields: { name: { value: 'Solo', evidence: 'Solo' } } }));
  });

  it('never merges requests whose contract differs', async () => {
    const { provider, calls } = scripted([batched({ fields: {} }), batched({ fields: {} })]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    await Promise.all([
      batched4.complete(request('a')),
      batched4.complete({ ...request('b'), system: 'Other rules.' }),
    ]);

    expect(calls).toHaveLength(2);
  });

  it('never merges past the batch ceiling', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 2 });

    await Promise.all([
      batched4.complete(request('a')),
      batched4.complete(request('b')),
      batched4.complete(request('c')),
    ]);

    // Two in the first call, and the third waits alone rather than joining a
    // batch that has already been sent.
    expect(calls.length).toBeGreaterThanOrEqual(2);
  });

  it('sends a partial batch when no more requests arrive', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 8, flushMs: 5 });

    const replies = await Promise.all([
      batched4.complete(request('a')),
      batched4.complete(request('b')),
    ]);

    expect(calls).toHaveLength(1);
    expect(replies).toHaveLength(2);
  });

  /**
   * A batch whose reply cannot be mapped back is a batch that lost documents.
   * The adapter buys them back one at a time: one wasted call against N lost
   * documents, which is the only ratio that makes the decorator safe by default.
   */
  it('falls back to one call per document when the batched reply cannot be split', async () => {
    const { provider, calls } = scripted([
      'not json at all',
      batched({ fields: { name: { value: 'A', evidence: 'A' } } }),
      batched({ fields: { name: { value: 'B', evidence: 'B' } } }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const [first, second] = await Promise.all([
      batched4.complete(request('A body')),
      batched4.complete(request('B body')),
    ]);

    expect(calls).toHaveLength(3);
    expect(JSON.parse(first.content).fields.name.value).toBe('A');
    expect(JSON.parse(second.content).fields.name.value).toBe('B');
  });

  it('falls back when the batched reply holds too few documents', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: { name: { value: 'A' } } }] }),
      batched({ fields: { name: { value: 'A' } } }),
      batched({ fields: { name: { value: 'B' } } }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('A body')),
      batched4.complete(request('B body')),
    ]);

    expect(calls).toHaveLength(3);
    expect(replies.map((reply) => JSON.parse(reply.content).fields.name.value)).toEqual(['A', 'B']);
  });

  it('splits the call it paid for across the documents it answered', async () => {
    const { provider } = scripted(
      [batched({ documents: [{ fields: {} }, { fields: {} }, { fields: {} }] })],
      { promptTokens: 901, completionTokens: 301, cacheHitTokens: 500 },
    );
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('a')),
      batched4.complete(request('b')),
      batched4.complete(request('c')),
    ]);

    const prompt = replies.reduce((sum, reply) => sum + reply.usage.promptTokens, 0);
    const completion = replies.reduce((sum, reply) => sum + reply.usage.completionTokens, 0);
    const cache = replies.reduce((sum, reply) => sum + (reply.usage.cacheHitTokens ?? 0), 0);
    expect(prompt).toBe(901);
    expect(completion).toBe(301);
    expect(cache).toBe(500);
  });

  it('carries the stop reason to every document in the batch', async () => {
    const { provider } = scripted([batched({ documents: [{ fields: {} }, { fields: {} }] })]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('a')),
      batched4.complete(request('b')),
    ]);

    for (const reply of replies) expect(reply.finishReason).toBe('stop');
  });

  it('fails every document in the batch when the call itself fails', async () => {
    const { provider } = scripted([new Error('upstream 500')]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.allSettled([
      batched4.complete(request('a')),
      batched4.complete(request('b')),
    ]);

    for (const reply of replies) {
      expect(reply.status).toBe('rejected');
      if (reply.status === 'rejected') expect(String(reply.reason)).toMatch(/upstream 500/);
    }
  });

  it('reports how many requests are waiting', async () => {
    const { provider } = scripted([batched({ documents: [{ fields: {} }, { fields: {} }] })]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 2, flushMs: 2 });

    expect(batched4.pending).toBe(0);
    const first = batched4.complete(request('a'));
    expect(batched4.pending).toBe(1);
    const second = batched4.complete(request('b'));
    // Reaching the ceiling sends at once rather than waiting for the timer, so
    // the queue is empty before either reply exists.
    expect(batched4.pending).toBe(0);
    await Promise.all([first, second]);
    expect(batched4.pending).toBe(0);
  });

  it('keeps the identifier and model of the provider it wraps', () => {
    const { provider } = scripted(['{}']);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    expect(batched4.id).toBe('scripted+batch4');
    expect(batched4.model).toBe('scripted-1');
  });
});

describe('the edges of a batch', () => {
  it('defaults to four, which is what the identifier advertises', () => {
    const { provider } = scripted(['{}']);
    const batched4 = createBatchingProvider({ provider });

    expect(batched4.id).toBe('scripted+batch4');
  });

  it('is inert at a ceiling of one', async () => {
    const { provider, calls } = scripted([batched({ fields: { name: { value: 'Solo' } } })]);
    const passthrough = createBatchingProvider({ provider, maxBatch: 1 });

    const reply = await passthrough.complete(request('solo body'));

    expect(passthrough.id).toBe('scripted');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.system).toBe(CONTRACT);
    expect(JSON.parse(reply.content).fields.name.value).toBe('Solo');
  });

  it('leaves the cache split absent when the provider reports none', async () => {
    const provider: LLMProvider = {
      id: 'plain',
      model: 'plain-1',
      async complete(): Promise<LLMResponse> {
        return {
          content: batched({ documents: [{ fields: {} }, { fields: {} }] }),
          usage: { promptTokens: 10, completionTokens: 4 },
          model: 'plain-1',
        };
      },
    };
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('a')),
      batched4.complete(request('b')),
    ]);

    for (const reply of replies) {
      expect(reply.usage.cacheHitTokens).toBeUndefined();
      expect(reply.usage.cacheMissTokens).toBeUndefined();
    }
  });

  it('reads a bare array of entries in the order they arrive', async () => {
    const { provider } = scripted([
      batched([{ fields: { name: { value: 'A' } } }, { fields: { name: { value: 'B' } } }]),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('A body')),
      batched4.complete(request('B body')),
    ]);

    expect(replies.map((reply) => JSON.parse(reply.content).fields.name.value)).toEqual(['A', 'B']);
  });

  it('accepts an entry that already is the field map', async () => {
    const { provider } = scripted([batched([{ name: { value: 'A' } }, { name: { value: 'B' } }])]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const [first] = await Promise.all([
      batched4.complete(request('A body')),
      batched4.complete(request('B body')),
    ]);

    expect(JSON.parse(first.content)).toEqual({ fields: { name: { value: 'A' } } });
  });

  it('falls back when a document number points outside the batch', async () => {
    const { provider, calls } = scripted([
      batched([
        { document: 9, fields: { name: { value: 'X' } } },
        { document: 1, fields: {} },
      ]),
      batched({ fields: { name: { value: 'A' } } }),
      batched({ fields: { name: { value: 'B' } } }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('A body')),
      batched4.complete(request('B body')),
    ]);

    expect(calls).toHaveLength(3);
    expect(replies.map((reply) => JSON.parse(reply.content).fields.name.value)).toEqual(['A', 'B']);
  });

  it('merges the widest token cap and the first temperature', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    await Promise.all([
      batched4.complete(request('a', { maxTokens: 100, temperature: 0 })),
      batched4.complete(request('b', { maxTokens: 900, temperature: 0.7 })),
    ]);

    expect(calls[0]!.maxTokens).toBe(900);
    expect(calls[0]!.temperature).toBe(0);
  });

  it('sends a schema that describes the batched object, not the single one', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    await Promise.all([batched4.complete(request('a')), batched4.complete(request('b'))]);

    const schema = calls[0]!.jsonSchema as {
      properties: { documents: { items: { properties: Record<string, unknown> } } };
    };
    expect(Object.keys(schema.properties.documents.items.properties)).toContain('fields');
  });

  it('describes fields even when the contract declares no properties', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    await Promise.all([
      batched4.complete({ ...request('a'), jsonSchema: { type: 'object' } }),
      batched4.complete({ ...request('b'), jsonSchema: { type: 'object' } }),
    ]);

    const schema = calls[0]!.jsonSchema as {
      properties: { documents: { items: { properties: Record<string, unknown> } } };
    };
    expect(schema.properties.documents.items.properties.fields).toEqual({
      type: 'object',
      properties: {},
    });
  });

  it('merges requests that carry no schema at all', async () => {
    const { provider, calls } = scripted([
      batched({ documents: [{ fields: {} }, { fields: {} }] }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const bare = (body: string) => ({ system: CONTRACT, user: `TEXT:\n"""\n${body}\n"""` });
    await Promise.all([batched4.complete(bare('a')), batched4.complete(bare('b'))]);

    expect(calls).toHaveLength(1);
    expect(calls[0]!.jsonSchema).toBeUndefined();
  });
});

describe('a batch that cannot be trusted', () => {
  it('splits the miss count too, so the bill reconciles either way', async () => {
    const { provider } = scripted([batched({ documents: [{ fields: {} }, { fields: {} }] })], {
      promptTokens: 500,
      completionTokens: 100,
      cacheHitTokens: 300,
      cacheMissTokens: 200,
    });
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('a')),
      batched4.complete(request('b')),
    ]);

    expect(replies.reduce((sum, reply) => sum + (reply.usage.cacheMissTokens ?? 0), 0)).toBe(200);
  });

  it('treats document zero as a numbering the model got wrong', async () => {
    const { provider, calls } = scripted([
      batched([
        { document: 0, fields: {} },
        { document: 1, fields: {} },
      ]),
      batched({ fields: { name: { value: 'A' } } }),
      batched({ fields: { name: { value: 'B' } } }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.all([
      batched4.complete(request('A body')),
      batched4.complete(request('B body')),
    ]);

    expect(calls).toHaveLength(3);
    expect(replies.map((reply) => JSON.parse(reply.content).fields.name.value)).toEqual(['A', 'B']);
  });

  it('rejects only the document whose fallback call failed', async () => {
    const { provider } = scripted([
      'nonsense',
      new Error('quota'),
      batched({ fields: { name: { value: 'B' } } }),
    ]);
    const batched4 = createBatchingProvider({ provider, maxBatch: 4 });

    const replies = await Promise.allSettled([
      batched4.complete(request('A body')),
      batched4.complete(request('B body')),
    ]);

    expect(replies[0].status).toBe('rejected');
    expect(replies[1].status).toBe('fulfilled');
  });
});
