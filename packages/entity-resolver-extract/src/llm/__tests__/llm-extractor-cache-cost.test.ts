/**
 * Cache-aware cost accounting in llmExtract().
 *
 * DeepSeek bills a cached prompt token at a fraction of the full input rate
 * (0.028 vs 0.28 USD per million). A provider that reports the hit/miss split
 * must have that split survive into the aggregate usage and the USD estimate;
 * collapsing it into a single prompt total would bill the cached prefix at the
 * full rate and overstate cost.
 */
import { describe, expect, it } from 'vitest';
import { llmExtract, resetLLMCircuitBreaker } from '../llm-extractor.js';
import type {
  LLMProvider,
  LLMRequest,
  LLMResponse,
  LLMUsage,
  Pricing,
} from '../../document/providers.js';
import type { FieldDescriptor } from '../../extractor.js';

const FIELDS: FieldDescriptor[] = [{ name: 'name', type: 'string', required: true }];

const PRICING: Pricing = {
  inputPerMillionUsd: 0.28,
  outputPerMillionUsd: 0.42,
  cacheInputPerMillionUsd: 0.028,
};

function providerWithUsage(usage: LLMUsage): LLMProvider {
  return {
    id: 'cache-provider',
    model: 'cache-model',
    complete: async (_request: LLMRequest): Promise<LLMResponse> => ({
      content: JSON.stringify({ name: 'Alice' }),
      usage,
      model: 'cache-model',
    }),
  };
}

describe('llmExtract — cache-aware cost', () => {
  it('exposes the reported cache split in aggregate usage', async () => {
    resetLLMCircuitBreaker();
    const usage: LLMUsage = {
      promptTokens: 1000,
      completionTokens: 50,
      cacheHitTokens: 900,
      cacheMissTokens: 100,
    };
    const result = await llmExtract('Alice', FIELDS, {
      provider: providerWithUsage(usage),
      pricing: PRICING,
    });

    expect(result.usage).toMatchObject({
      promptTokens: 1000,
      completionTokens: 50,
      cacheHitTokens: 900,
      cacheMissTokens: 100,
    });
  });

  it('bills cached tokens at the cache rate, not the full input rate', async () => {
    resetLLMCircuitBreaker();
    const usage: LLMUsage = {
      promptTokens: 1000,
      completionTokens: 50,
      cacheHitTokens: 900,
      cacheMissTokens: 100,
    };
    const result = await llmExtract('Alice', FIELDS, {
      provider: providerWithUsage(usage),
      pricing: PRICING,
    });

    const expected = (100 / 1_000_000) * 0.28 + (900 / 1_000_000) * 0.028 + (50 / 1_000_000) * 0.42;
    expect(result.costUsd).toBeCloseTo(expected, 10);
    // A full-rate bill would be much higher; guard against regression.
    const fullRate = ((1000 + 50) / 1_000_000) * 0.28;
    expect(result.costUsd!).toBeLessThan(fullRate);
  });

  it('omits a zero cache-miss half (fully cached prefix)', async () => {
    resetLLMCircuitBreaker();
    const result = await llmExtract('Alice', FIELDS, {
      provider: providerWithUsage({
        promptTokens: 1000,
        completionTokens: 50,
        cacheHitTokens: 1000,
        cacheMissTokens: 0,
      }),
      pricing: PRICING,
    });
    expect(result.usage).toMatchObject({ cacheHitTokens: 1000 });
    expect(result.usage).not.toHaveProperty('cacheMissTokens');
    const expected = (1000 / 1_000_000) * 0.028 + (50 / 1_000_000) * 0.42;
    expect(result.costUsd).toBeCloseTo(expected, 10);
  });

  it('omits a zero cache-hit half (cold prefix)', async () => {
    resetLLMCircuitBreaker();
    const result = await llmExtract('Alice', FIELDS, {
      provider: providerWithUsage({
        promptTokens: 1000,
        completionTokens: 50,
        cacheHitTokens: 0,
        cacheMissTokens: 1000,
      }),
      pricing: PRICING,
    });
    expect(result.usage).toMatchObject({ cacheMissTokens: 1000 });
    expect(result.usage).not.toHaveProperty('cacheHitTokens');
    const expected = (1000 / 1_000_000) * 0.28 + (50 / 1_000_000) * 0.42;
    expect(result.costUsd).toBeCloseTo(expected, 10);
  });

  it('reports neither half when the provider sends no cache split', async () => {
    resetLLMCircuitBreaker();
    const result = await llmExtract('Alice', FIELDS, {
      provider: providerWithUsage({ promptTokens: 1000, completionTokens: 50 }),
      pricing: PRICING,
    });
    expect(result.usage).not.toHaveProperty('cacheHitTokens');
    expect(result.usage).not.toHaveProperty('cacheMissTokens');
    // No cache info → whole prompt billed at the full input rate.
    const expected = (1000 / 1_000_000) * 0.28 + (50 / 1_000_000) * 0.42;
    expect(result.costUsd).toBeCloseTo(expected, 10);
  });
});
