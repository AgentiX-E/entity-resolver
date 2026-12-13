/**
 * U-Pipe stage 0 (`autoDiscover`) — provider injection, fallbacks and the
 * statistical path that has to work when no LLM answers.
 */
import { describe, it, expect } from 'vitest';
import { autoDiscover } from '../../pipeline/discover.js';
import type { LLMProvider, LLMRequest, LLMResponse } from '../../llm/providers.js';

/** Minimal provider: no HTTP, no retries, no environment. */
function providerReturning(content: string | (() => never)): LLMProvider {
  return {
    id: 'test:stub',
    model: 'stub',
    complete: (request: LLMRequest): Promise<LLMResponse> => {
      void request;
      if (typeof content === 'function') {
        // Deliberately not an `Error`: the pipeline must survive a provider
        // that rejects with a string, which is what several HTTP clients do.
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        return Promise.reject(content());
      }
      return Promise.resolve({
        content,
        usage: { promptTokens: 1, completionTokens: 1 },
        model: 'stub',
      });
    },
  };
}

const records = [
  { full_name: 'ann lee', email: 'ann@example.com', spent: '12.50' },
  { full_name: 'bob ray', email: 'bob@example.com', spent: '7.00' },
];

describe('autoDiscover', () => {
  it('returns an empty schema for no records', async () => {
    const result = await autoDiscover([], {});
    expect(result.fields).toEqual([]);
    expect(result.types).toEqual({});
    expect(result.sop).toBeDefined();
  });

  it('uses the classification an injected provider returns', async () => {
    const result = await autoDiscover(records, {
      llm: providerReturning('{"full_name":"name","email":"email","spent":"price"}'),
    });
    expect(result.types.email).toBe('email');
    expect(result.types.spent).toBe('price');
  });

  it('falls back to the statistical profile when the answer has no JSON', async () => {
    const result = await autoDiscover(records, {
      llm: providerReturning('I cannot help with that.'),
    });
    // The email column is still recognised from its values.
    expect(result.types.email).toBe('email');
  });

  it('falls back when the answer is JSON but not an object', async () => {
    const result = await autoDiscover(records, { llm: providerReturning('"just a string"') });
    expect(result.types.full_name).toBe('name');
  });

  it('contains a provider that throws', async () => {
    const result = await autoDiscover(records, {
      llm: providerReturning(() => {
        throw new Error('upstream is down');
      }),
    });
    expect(result.fields).toEqual(['full_name', 'email', 'spent']);
    expect(result.types.email).toBe('email');
  });

  it('builds a provider from the legacy key and endpoint and degrades when it fails', async () => {
    // Port 1 refuses instantly, so this exercises provider construction and the
    // error containment without touching the network.
    const result = await autoDiscover(records, {
      apiKey: 'test-key',
      apiBaseUrl: 'http://127.0.0.1:1/v1',
      model: 'deepseek-chat',
    });
    expect(result.types.email).toBe('email');
    expect(result.sop.fieldHierarchy.critical.length).toBeGreaterThan(0);
  }, 20_000);

  it('classifies identifier-like and numeric columns without an LLM', async () => {
    const result = await autoDiscover(
      [
        { user_id: 'a-1', score: '10' },
        { user_id: 'a-2', score: '20' },
        { user_id: 'a-3', score: '30' },
      ],
      {},
    );
    expect(result.types.user_id).toBe('identifier');
    expect(result.types.score).toBe('numeric');
  });
});
