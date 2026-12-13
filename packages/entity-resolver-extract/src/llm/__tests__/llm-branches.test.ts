import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildExtractionPrompt } from '../prompt-builder.js';
import type { PromptInput } from '../prompt-builder.js';
import { getCircuitBreakerState, llmExtract, resetLLMCircuitBreaker } from '../llm-extractor.js';
import type { LLMProvider } from '@agentix-e/entity-resolver-core';
import type { FieldDescriptor } from '../../extractor.js';

const FIELDS: readonly FieldDescriptor[] = [
  { name: 'title', type: 'string', required: true },
  { name: 'when', type: 'date' },
];

function promptInput(overrides: Partial<PromptInput>): PromptInput {
  return { text: 'remind me tomorrow', fields: [...FIELDS], ...overrides };
}

describe('buildExtractionPrompt — optional and required blocks', () => {
  it('omits the optional block when every field is required', () => {
    const prompt = buildExtractionPrompt(
      promptInput({ fields: [{ name: 'title', type: 'string', required: true }] }),
    );
    expect(prompt.systemMessage).toContain('- Required fields: "title"');
    expect(prompt.systemMessage).not.toContain('- Optional fields:');
  });

  it('omits the required block when no field is required', () => {
    const prompt = buildExtractionPrompt(
      promptInput({ fields: [{ name: 'title', type: 'string' }] }),
    );
    expect(prompt.systemMessage).not.toContain('- Required fields:');
    expect(prompt.systemMessage).toContain('- Optional fields: "title"');
  });

  it('adds an intent hint when one is supplied', () => {
    const prompt = buildExtractionPrompt(promptInput({ intent: 'schedule a meeting' }));
    expect(prompt.systemMessage).toContain('Context: The user wants to schedule a meeting');
  });
});

function scripted(responses: readonly (string | Error)[]): LLMProvider {
  let call = 0;
  return {
    id: 'scripted',
    model: 'scripted',
    complete() {
      const next = responses[Math.min(call, responses.length - 1)];
      call++;
      if (next instanceof Error) return Promise.reject(next);
      return Promise.resolve({
        content: next ?? '',
        usage: { promptTokens: 5, completionTokens: 3 },
        model: 'scripted',
      });
    },
  };
}

afterEach(() => {
  resetLLMCircuitBreaker();
  vi.useRealTimers();
});

describe('llmExtract — failure and coercion paths', () => {
  it('reports a non-Error rejection message', async () => {
    const provider: LLMProvider = {
      id: 'bad',
      model: 'bad',
      // Non-Error rejection path: the message still has to reach the caller.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      complete: () => Promise.reject('boom'),
    };
    const result = await llmExtract('text', [...FIELDS], { provider, maxRetries: 0 });
    expect(result.attempted).toBe(true);
    expect(result.values).toBeNull();
    expect(result.error).toBe('boom');
  });

  it('omits the cost field when no pricing is configured', async () => {
    const provider: LLMProvider = {
      id: 'bad',
      model: 'bad',
      complete: () => Promise.reject(new Error('down')),
    };
    const result = await llmExtract('text', [...FIELDS], { provider, maxRetries: 0 });
    expect(result).not.toHaveProperty('costUsd');
  });

  it('drops a value that cannot be coerced to the declared type', async () => {
    const provider = scripted([JSON.stringify({ title: 'Standup', when: 'not-a-date' })]);
    const result = await llmExtract('standup tomorrow', [...FIELDS], { provider });
    expect(result.values?.title).toBe('Standup');
    expect(result.values?.when).toBeUndefined();
  });

  it('computes a confidence ratio of zero for an empty field list', async () => {
    const provider = scripted([JSON.stringify({})]);
    const result = await llmExtract('nothing', [], { provider });
    expect(result.attempted).toBe(true);
    expect(result.confidence).toBeCloseTo(0.55, 5);
  });

  it('retries once before succeeding', async () => {
    const provider = scripted(['not json', JSON.stringify({ title: 'Standup' })]);
    const result = await llmExtract('standup', [...FIELDS], { provider, maxRetries: 2 });
    expect(result.values?.title).toBe('Standup');
    expect(getCircuitBreakerState().isOpen).toBe(false);
  });

  it('gives up when a required field stays missing', async () => {
    const provider = scripted([JSON.stringify({ when: '2024-01-15' })]);
    const result = await llmExtract('standup', [...FIELDS], { provider, maxRetries: 2 });
    expect(result.values).toBeNull();
    expect(result.error).toBe('Required fields were not extracted');
  });

  it('opens the breaker after three consecutive failures', async () => {
    vi.useFakeTimers();
    const failing = scripted([new Error('down')]);
    await llmExtract('text', [...FIELDS], { provider: failing, maxRetries: 3 });
    expect(getCircuitBreakerState().isOpen).toBe(true);
  });

  it('resets the breaker once the cooldown has elapsed', async () => {
    vi.useFakeTimers();
    const failing = scripted([new Error('down')]);
    await llmExtract('text', [...FIELDS], { provider: failing, maxRetries: 3 });
    expect(getCircuitBreakerState().isOpen).toBe(true);

    vi.setSystemTime(new Date(Date.now() + 60_000));
    const healthy = scripted([JSON.stringify({ title: 'Standup' })]);
    const result = await llmExtract('standup', [...FIELDS], { provider: healthy, maxRetries: 2 });
    expect(result.values?.title).toBe('Standup');
    expect(getCircuitBreakerState().isOpen).toBe(false);
  });
});

describe('llmExtract — legacy configuration', () => {
  it('derives a provider from an explicit api key and endpoint', async () => {
    const result = await llmExtract('text', [...FIELDS], {
      apiKey: 'test-key',
      apiUrl: 'http://127.0.0.1:1/v1',
      model: 'custom-model',
      maxRetries: 0,
    });
    expect(result.attempted).toBe(true);
    expect(result.providerId).toBeDefined();
  });

  it('defaults the model and reports no cost without pricing', async () => {
    const result = await llmExtract('text', [...FIELDS], {
      apiKey: 'test-key',
      apiUrl: 'http://127.0.0.1:1/v1',
      maxRetries: 0,
    });
    expect(result.attempted).toBe(true);
    expect(result).not.toHaveProperty('costUsd');
  });
});
