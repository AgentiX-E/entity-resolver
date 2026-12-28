// Tests for the Blueprint-style identity-card anchored semantic execution arm:
// flag parsing, label-free boundary selection, anchored prompts and rewriting.

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  applyBlueprintSemantic,
  blueprintSemanticOptionsFromFlags,
} from '../lib/blueprint-semantic-arm.js';

function reader(flags: Record<string, string>): (name: string) => string | undefined {
  return (name) => flags[name];
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LEFT = [
  { name: 'Alpha Corp' },
  { name: 'Beta Ltd' },
  { name: 'Gamma Inc' },
  { name: 'Delta' },
];
const RIGHT = [
  { name: 'Alpha Corp' },
  { name: 'Beta Limited' },
  { name: 'Gamma' },
  { name: 'Delta Co' },
];

function stubModel(score = 0.92): { prompts: string[]; models: string[] } {
  const prompts: string[] = [];
  const models: string[] = [];
  vi.stubGlobal('fetch', (_url: unknown, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}') as {
      model?: string;
      messages: { content: string }[];
    };
    models.push(body.model ?? '');
    const joined = body.messages.map((message) => message.content).join('\n');
    prompts.push(joined);
    const reply = joined.includes('"pair": 1')
      ? [
          { pair: 1, score, reasoning: 'stub' },
          { pair: 2, score, reasoning: 'stub' },
        ]
      : { score, reasoning: 'stub' };
    return Promise.resolve(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(reply) } }],
          usage: { prompt_tokens: 50, completion_tokens: 10 },
        }),
        { status: 200 },
      ),
    );
  });
  return { prompts, models };
}

describe('blueprintSemanticOptionsFromFlags', () => {
  it('returns undefined when absent or explicitly disabled', () => {
    expect(blueprintSemanticOptionsFromFlags(reader({}), {})).toBeUndefined();
    expect(
      blueprintSemanticOptionsFromFlags(reader({ 'blueprint-semantic': '0' }), {}),
    ).toBeUndefined();
    expect(
      blueprintSemanticOptionsFromFlags(reader({ 'blueprint-semantic': 'false' }), {}),
    ).toBeUndefined();
  });

  it('rejects unknown switches, providers and missing keys', () => {
    expect(() =>
      blueprintSemanticOptionsFromFlags(reader({ 'blueprint-semantic': 'maybe' }), {}),
    ).toThrow(/true\/false/);
    expect(() =>
      blueprintSemanticOptionsFromFlags(
        reader({ 'blueprint-semantic': '1', 'blueprint-semantic-provider': 'openai' }),
        {},
      ),
    ).toThrow(/deepseek or zhipu/);
    expect(() =>
      blueprintSemanticOptionsFromFlags(reader({ 'blueprint-semantic': '1' }), {}),
    ).toThrow(/DEEPSEEK_API_KEY is required/);
    expect(() =>
      blueprintSemanticOptionsFromFlags(
        reader({ 'blueprint-semantic': '1', 'blueprint-semantic-provider': 'zhipu' }),
        { DEEPSEEK_API_KEY: 'ds' },
      ),
    ).toThrow(/ZHIPU_API_KEY is required/);
  });

  it('reads defaults and overrides', () => {
    expect(
      blueprintSemanticOptionsFromFlags(reader({ 'blueprint-semantic': '1' }), {
        DEEPSEEK_API_KEY: 'ds',
      }),
    ).toEqual({ apiKey: 'ds', provider: 'deepseek', model: 'deepseek-chat' });
    expect(
      blueprintSemanticOptionsFromFlags(
        reader({
          'blueprint-semantic': 'yes',
          'blueprint-semantic-provider': 'zhipu',
          'blueprint-semantic-model': 'glm-4.7',
          'blueprint-semantic-base-url': 'https://example.invalid/v1',
          'blueprint-semantic-candidates': '40',
          'blueprint-semantic-token-budget': '5000',
          'blueprint-semantic-max-tokens-per-pair': '300',
        }),
        { ZHIPU_API_KEY: 'zp' },
      ),
    ).toEqual({
      apiKey: 'zp',
      provider: 'zhipu',
      model: 'glm-4.7',
      baseUrl: 'https://example.invalid/v1',
      candidates: 40,
      tokenBudget: 5000,
      maxTokensPerPair: 300,
    });
  });

  it('validates numeric overrides', () => {
    const env = { DEEPSEEK_API_KEY: 'ds' };
    for (const flag of [
      'blueprint-semantic-candidates',
      'blueprint-semantic-token-budget',
      'blueprint-semantic-max-tokens-per-pair',
    ]) {
      expect(() =>
        blueprintSemanticOptionsFromFlags(reader({ 'blueprint-semantic': '1', [flag]: '0' }), env),
      ).toThrow(/positive integer/);
    }
  });
});

describe('applyBlueprintSemantic', () => {
  it('anchors the boundary candidates on the identity card and leaves others unchanged', async () => {
    const stub = stubModel(0.92);
    const outcome = await applyBlueprintSemantic(
      LEFT,
      RIGHT,
      [0.9, 0.6, 0.4, 0.1],
      'Same company when the domain and the name agree.',
      { apiKey: 'k', candidates: 2, maxRetries: 0, retryBaseMs: 0 },
    );
    expect(stub.prompts).toHaveLength(2);
    for (const prompt of stub.prompts) {
      expect(prompt).toContain('Same company when the domain and the name agree.');
      expect(prompt).toContain('Score: 1 = same entity under the identity card');
    }
    expect(stub.models.every((model) => model === 'deepseek-chat')).toBe(true);
    expect(outcome.probabilities).toEqual([0.9, 0.92, 0.92, 0.1]);
    expect(outcome.reading.promptStyle).toBe('anchored');
    expect(outcome.reading.candidates).toBe(2);
    expect(outcome.reading.evaluated).toBe(2);
    expect(outcome.reading.promptTokens).toBe(100);
    expect(outcome.reading.completionTokens).toBe(20);
    expect(outcome.reading.costUSD).toBeGreaterThan(0);
    expect(outcome.reading.stoppedForBudget).toBe(false);
    expect(outcome.reading.identityCard).toBe('Same company when the domain and the name agree.');
  });

  it('honours the provider, model and pairs-per-prompt overrides', async () => {
    const stub = stubModel(0.7);
    const outcome = await applyBlueprintSemantic(LEFT, RIGHT, [0.9, 0.8, 0.2, 0.1], 'card', {
      apiKey: 'k',
      provider: 'zhipu',
      model: 'glm-4.7',
      candidates: 4,
      pairsPerPrompt: 2,
      maxRetries: 0,
      retryBaseMs: 0,
    });
    expect(stub.prompts).toHaveLength(2);
    expect(stub.models.every((model) => model === 'glm-4.7')).toBe(true);
    for (const prompt of stub.prompts) {
      expect(prompt).toContain('Apply this identity card as the definition of a match');
      expect(prompt).toContain('card');
    }
    expect(outcome.reading.provider).toBe('zhipu');
    expect(outcome.reading.model).toBe('glm-4.7');
    expect(outcome.reading.evaluated).toBe(4);
    expect(outcome.probabilities).toEqual([0.7, 0.7, 0.7, 0.7]);
  });

  it('stops at the token budget and leaves unread pairs at their base probability', async () => {
    const stub = stubModel(0.9);
    const left = Array.from({ length: 8 }, (_, index) => ({ name: `Company ${index}` }));
    const right = Array.from({ length: 8 }, (_, index) => ({ name: `Company ${index} Ltd` }));
    const base = [0.9, 0.8, 0.7, 0.6, 0.4, 0.3, 0.2, 0.1];
    const outcome = await applyBlueprintSemantic(left, right, base, 'card', {
      apiKey: 'k',
      candidates: 8,
      tokenBudget: 1,
      maxRetries: 0,
      retryBaseMs: 0,
    });
    // One concurrent batch of five requests is the most a tiny budget can buy.
    expect(stub.prompts).toHaveLength(5);
    expect(outcome.reading.evaluated).toBe(5);
    expect(outcome.reading.stoppedForBudget).toBe(true);
    expect(outcome.probabilities.slice(0, 5)).toEqual([0.9, 0.9, 0.9, 0.9, 0.9]);
    expect(outcome.probabilities.slice(5)).toEqual([0.3, 0.2, 0.1]);
  });

  it('validates inputs and options before any request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(
      applyBlueprintSemantic(LEFT, RIGHT, [0.5, 0.5, 0.5, 0.5], '   ', { apiKey: 'k' }),
    ).rejects.toThrow(/identity card is required/);
    await expect(
      applyBlueprintSemantic(LEFT, RIGHT, [0.5, 0.5, 0.5, 0.5], 'card', { apiKey: '' }),
    ).rejects.toThrow(/apiKey is required/);
    await expect(
      applyBlueprintSemantic(LEFT, LEFT.slice(0, 2), [0.5, 0.5, 0.5, 0.5], 'card', { apiKey: 'k' }),
    ).rejects.toThrow(/must align/);
    await expect(
      applyBlueprintSemantic(LEFT, RIGHT, [0.5, 0.5, 0.5, 0.5], 'card', {
        apiKey: 'k',
        candidates: 0,
      }),
    ).rejects.toThrow(/candidates must be a positive integer/);
    await expect(
      applyBlueprintSemantic(LEFT, RIGHT, [0.5, 0.5, 0.5, 0.5], 'card', {
        apiKey: 'k',
        tokenBudget: 0,
      }),
    ).rejects.toThrow(/tokenBudget must be a positive integer/);
    await expect(
      applyBlueprintSemantic(LEFT, RIGHT, [0.5, 0.5, 0.5, 0.5], 'card', {
        apiKey: 'k',
        maxTokensPerPair: 0,
      }),
    ).rejects.toThrow(/maxTokensPerPair must be a positive integer/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
