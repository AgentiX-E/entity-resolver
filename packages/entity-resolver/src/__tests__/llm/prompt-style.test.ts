/**
 * The conflict-framed prompt: same numeric contract, different question.
 *
 * The first pass asks "are these the same entity?". The second-opinion
 * reviewer asks the contradiction-detection question the OpenSanctions Pairs
 * default prompt fixes (Appendix C.1: "The DEFAULT is POSITIVE unless you find
 * proof of difference"). These tests pin the framing and the unchanged JSON
 * score contract, because a second opinion that returned a different scale
 * would not be comparable with the first verdict.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { scoreWithLLM, resetCircuitBreaker } from '../../llm/scorer.js';
import type { ScoredPair } from '../../types/core.js';

const RECORDS = [
  { name: 'Acme Widget', city: 'Paris', domain: 'acme.example' },
  { name: 'Acme Widgets SARL', city: 'Paris', domain: 'acme.example' },
  { name: 'Zenith Bracket', city: 'Lyon', domain: 'zenith.example' },
];

const PAIRS: ScoredPair[] = [
  { leftId: 0, rightId: 1, score: 0.9, probability: 0.9 },
  { leftId: 0, rightId: 2, score: 0.9, probability: 0.9 },
];

beforeEach(() => {
  resetCircuitBreaker();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Record every request prompt and answer with one score. */
function stubPrompts(score = 0.8): string[] {
  const prompts: string[] = [];
  vi.stubGlobal('fetch', async (_url: unknown, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
    prompts.push(body.messages.map((m) => m.content).join('\n'));
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ score, reasoning: 'stub' }) } }],
        usage: { prompt_tokens: 20, completion_tokens: 4 },
      }),
      { status: 200 },
    );
  });
  return prompts;
}

describe('the conflict prompt style', () => {
  it('keeps the similarity question as the default framing', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, { apiKey: 'k', maxRetries: 0, retryBaseMs: 0 });
    expect(prompts[0]).toContain('Are these the same entity?');
    expect(prompts[0]).not.toContain('CONFLICTS');
  });

  it('frames the conflict style as contradiction detection with a same-entity default', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'conflict',
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain('CONFLICTS, not similarities');
    expect(prompt).toContain('Missing fields are normal');
    expect(prompt).toContain('The DEFAULT is the same entity unless you find proof of difference.');
    expect(prompt).toContain('Score: 1 = no conflict (same entity), 0 = explicit conflict');
    expect(prompt).not.toContain('Are these the same entity?');
    // The records are still rendered field by field.
    expect(prompt).toContain('name: Acme Widget');
    expect(prompt).toContain('name: Acme Widgets SARL');
  });

  it('carries the conflict rule into the batched prompt', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS, RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      pairsPerPrompt: 2,
      promptStyle: 'conflict',
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain('For each pair look for CONFLICTS, not similarities.');
    expect(prompt).toContain('The DEFAULT is the same entity unless you find proof of difference.');
    expect(prompt).toContain('Pair 1:');
    expect(prompt).toContain('Pair 2:');
    expect(prompt).toContain('"pair": 1');
  });

  it('parses the conflict verdict on the same numeric axis', async () => {
    stubPrompts(0.9);
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'conflict',
    });
    expect(results[0]?.llmScore).toBe(0.9);
    expect(results[0]?.neutralCause).toBeUndefined();
  });
});

describe('the anchored prompt style', () => {
  const CARD = 'Two records are the same company when the domain and the registered name agree.';

  it('anchors a single-pair decision on the identity card', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'anchored',
      identityCard: CARD,
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain(CARD);
    expect(prompt).toContain('identity card');
    expect(prompt).toContain('Score: 1 = same entity under the identity card');
    expect(prompt).toContain('name: Acme Widget');
    expect(prompt).not.toContain('Are these the same entity?');
  });

  it('carries the identity card into the batched anchored prompt', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS, RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      pairsPerPrompt: 2,
      promptStyle: 'anchored',
      identityCard: CARD,
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain(CARD);
    expect(prompt).toContain('Apply this identity card');
    expect(prompt).toContain('"pair": 1');
  });

  it('requires a non-empty identity card for the anchored style', async () => {
    const prompts = stubPrompts();
    await expect(
      scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
        apiKey: 'k',
        maxRetries: 0,
        retryBaseMs: 0,
        promptStyle: 'anchored',
      }),
    ).rejects.toThrow(/identityCard is required/);
    await expect(
      scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
        apiKey: 'k',
        maxRetries: 0,
        retryBaseMs: 0,
        promptStyle: 'anchored',
        identityCard: '   ',
      }),
    ).rejects.toThrow(/identityCard is required/);
    expect(prompts).toHaveLength(0);
  });

  it('defaults to the anchored style when a card is supplied without a style', async () => {
    // A card only comes from the design call; ignoring it silently would ship
    // the uncalibrated similarity prompt after paying for the card.
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      identityCard: CARD,
    });
    expect(prompts[0]).toContain(CARD);
    expect(prompts[0]).toContain('identity card');
    expect(prompts[0]).not.toContain('Are these the same entity?');
  });

  it('treats a blank card as no card and keeps similarity', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      identityCard: '   ',
    });
    expect(prompts[0]).toContain('Are these the same entity?');
  });

  it('keeps the card out of an explicitly named style', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'similarity',
      identityCard: CARD,
    });
    expect(prompts[0]).not.toContain(CARD);
  });
});

describe('the rule-guided card prompt style', () => {
  const CARD = 'Two records are the same product when the brand and model number agree.';

  it('applies the identity card and the identity rules to a single pair', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'rule-guided-card',
      identityCard: CARD,
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain(CARD);
    expect(prompt).toContain('Identity card:');
    expect(prompt).toContain('Identity rules:');
    expect(prompt).toContain('Product variants are NOT matches');
    expect(prompt).toContain('Score: 1 = the same product under both');
    expect(prompt).not.toContain('Are these the same entity?');
    expect(prompt).toContain('name: Acme Widget');
  });

  it('carries the card and the rules into the batched prompt', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS, RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      pairsPerPrompt: 2,
      promptStyle: 'rule-guided-card',
      identityCard: CARD,
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain(CARD);
    expect(prompt).toContain('Apply this identity card and these identity rules');
    expect(prompt).toContain('Product variants are NOT matches');
    expect(prompt).toContain('"pair": 1');
    expect(prompt).not.toContain('For each pair look for CONFLICTS');
  });

  it('requires a non-empty identity card for the rule-guided card style', async () => {
    const prompts = stubPrompts();
    await expect(
      scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
        apiKey: 'k',
        maxRetries: 0,
        retryBaseMs: 0,
        promptStyle: 'rule-guided-card',
      }),
    ).rejects.toThrow(/identityCard is required/);
    await expect(
      scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
        apiKey: 'k',
        maxRetries: 0,
        retryBaseMs: 0,
        promptStyle: 'rule-guided-card',
        identityCard: '   ',
      }),
    ).rejects.toThrow(/identityCard is required/);
    expect(prompts).toHaveLength(0);
  });

  it('parses the rule-guided card verdict on the same numeric axis', async () => {
    stubPrompts(0.7);
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'rule-guided-card',
      identityCard: CARD,
    });
    expect(results[0]?.llmScore).toBe(0.7);
    expect(results[0]?.neutralCause).toBeUndefined();
  });

  it('keeps the card out of the plain rule-guided style', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'rule-guided',
      identityCard: CARD,
    });
    expect(prompts[0]).not.toContain(CARD);
  });
});

describe('the rule-guided prompt style', () => {
  it('applies the product identity rules to a single pair', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'rule-guided',
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain('Apply the identity rules: Score: 1 = the same product');
    expect(prompt).toContain('Product variants are NOT matches');
    expect(prompt).toContain('A match requires positive evidence of equivalence.');
    expect(prompt).toContain('Missing attributes alone are NOT a conflict.');
    expect(prompt).not.toContain('Are these the same entity?');
    expect(prompt).toContain('name: Acme Widget');
  });

  it('carries the identity rules into the batched prompt', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS, RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      pairsPerPrompt: 2,
      promptStyle: 'rule-guided',
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain('Apply these identity rules');
    expect(prompt).toContain('Product variants are NOT matches');
    expect(prompt).toContain('"pair": 1');
    expect(prompt).not.toContain('For each pair look for CONFLICTS');
  });

  it('parses the rule-guided verdict on the same numeric axis', async () => {
    stubPrompts(0.1);
    const results = await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'rule-guided',
    });
    expect(results[0]?.llmScore).toBe(0.1);
    expect(results[0]?.neutralCause).toBeUndefined();
  });
});

describe('the cross-lingual note', () => {
  const NOTE = 'may be written in different languages';

  it('is absent by default in every framing', async () => {
    const prompts = stubPrompts();
    for (const style of ['similarity', 'conflict', 'rule-guided'] as const) {
      await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
        apiKey: 'k',
        maxRetries: 0,
        retryBaseMs: 0,
        promptStyle: style,
      });
    }
    expect(prompts).toHaveLength(3);
    for (const prompt of prompts) expect(prompt).not.toContain(NOTE);
  });

  it('appends one framing-neutral sentence when enabled', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'rule-guided',
      crossLingual: true,
    });
    const prompt = prompts[0]!;
    expect(prompt).toContain(NOTE);
    expect(prompt).toContain('neither a conflict nor evidence of a match');
    // The note sits after the rules and before the records.
    expect(prompt.indexOf('A match requires positive evidence')).toBeLessThan(prompt.indexOf(NOTE));
    expect(prompt.indexOf(NOTE)).toBeLessThan(prompt.indexOf('Record A:'));
  });

  it('carries into the batched and anchored prompts', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS, RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      pairsPerPrompt: 2,
      promptStyle: 'rule-guided',
      crossLingual: true,
    });
    expect(prompts[0]).toContain(NOTE);
    const anchored = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'anchored',
      identityCard: 'same GTIN',
      crossLingual: true,
    });
    expect(anchored[0]).toContain(NOTE);
    expect(anchored[0]).toContain('same GTIN');
  });

  it('rides in both directions of a bidirectional run', async () => {
    const prompts = stubPrompts();
    await scoreWithLLM(PAIRS.slice(0, 1), RECORDS, {
      apiKey: 'k',
      maxRetries: 0,
      retryBaseMs: 0,
      promptStyle: 'rule-guided',
      crossLingual: true,
      bidirectional: true,
    });
    expect(prompts).toHaveLength(2);
    for (const prompt of prompts) expect(prompt).toContain(NOTE);
  });
});
