/**
 * `llmExtract` provider resolution and failure reporting.
 *
 * A caller-supplied provider is the preferred path and carries no pricing table;
 * the legacy API-key path builds its own provider and must survive an
 * unreachable endpoint instead of throwing.
 */
import { describe, it, expect } from 'vitest';
import type { LLMProvider, LLMRequest, LLMResponse } from '@agentix-e/entity-resolver-core';
import { llmExtract } from '../llm/llm-extractor.js';
import type { FieldDescriptor } from '../extractor.js';

const FIELDS: FieldDescriptor[] = [{ name: 'email', type: 'email' }];

function stubProvider(content: string): LLMProvider {
  return {
    id: 'test:stub',
    model: 'stub',
    complete: (_request: LLMRequest): Promise<LLMResponse> =>
      Promise.resolve({
        content,
        usage: { promptTokens: 3, completionTokens: 4 },
        model: 'stub',
      }),
  };
}

describe('llmExtract — explicit provider without pricing', () => {
  it('returns the parsed values and no cost estimate', async () => {
    const result = await llmExtract('contact ann@example.com', FIELDS, {
      provider: stubProvider('{"email": "ann@example.com"}'),
    });

    expect(result.attempted).toBe(true);
    expect(result.values).toStrictEqual({ email: 'ann@example.com' });
    expect(result.providerId).toBe('test:stub');
    // Without a pricing table there is nothing to multiply tokens by, and a
    // fabricated zero would read as "this call was free".
    expect(result.costUsd).toBeUndefined();
  });

  it('reports a transport failure without a cost estimate', async () => {
    const failing: LLMProvider = {
      id: 'test:failing',
      model: 'stub',
      complete: () => Promise.reject(new Error('connection refused')),
    };

    const result = await llmExtract('contact ann@example.com', FIELDS, { provider: failing });

    expect(result.attempted).toBe(true);
    expect(result.values).toBeNull();
    expect(result.costUsd).toBeUndefined();
    expect(result.error).toBeDefined();
  });
});

describe('llmExtract — legacy key with an explicit endpoint', () => {
  it('fails cleanly when the endpoint cannot be reached', async () => {
    const result = await llmExtract('contact ann@example.com', FIELDS, {
      apiKey: 'test-key',
      apiUrl: 'http://127.0.0.1:1/v1',
      maxRetries: 0,
    });

    // The endpoint is used verbatim; the failure is reported, not thrown.
    expect(result.attempted).toBe(true);
    expect(result.values).toBeNull();
    expect(result.error).toBeDefined();
  });
});
