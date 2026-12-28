// Tests for the identity-card anchored semantic arm wired into the shared
// pairwise board: the base ranking, the rewritten ranking and its report section.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { rewriteScores, scorePairwisePairs } from '../suites/pairwise-board.js';
import { renderOpenSanctionsMarkdown, type OsPairInput } from '../suites/opensanctions.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PAIRS: OsPairInput[] = [
  { left: { name: 'Alpha Corp' }, right: { name: 'Alpha Corp' }, positive: true },
  { left: { name: 'Beta Ltd' }, right: { name: 'Beta Limited' }, positive: true },
  { left: { name: 'Gamma Inc' }, right: { name: 'Delta Co' }, positive: false },
  { left: { name: 'Epsilon' }, right: { name: 'Zeta' }, positive: false },
];

function stubModel(score = 0.92): { prompts: string[] } {
  const prompts: string[] = [];
  vi.stubGlobal('fetch', (_url: unknown, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}') as { messages: { content: string }[] };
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
  return { prompts };
}

describe('pairwise board anchored semantic execution', () => {
  it('rewrites the boundary candidates and reports the anchored reading', async () => {
    const stub = stubModel(0.92);
    const reading = await scorePairwisePairs(PAIRS, {
      randomPairs: 20,
      blueprintSemantic: {
        identityCard: 'Same company when the name agrees.',
        options: {
          apiKey: 'test-key',
          provider: 'deepseek',
          model: 'deepseek-chat',
          candidates: 2,
          maxRetries: 0,
          retryBaseMs: 0,
        },
      },
    });
    expect(stub.prompts.length).toBeGreaterThan(0);
    for (const prompt of stub.prompts) {
      expect(prompt).toContain('Same company when the name agrees.');
    }
    const arm = reading.blueprintSemantic;
    expect(arm).toBeDefined();
    expect(arm!.identityCard).toBe('Same company when the name agrees.');
    expect(arm!.promptStyle).toBe('anchored');
    expect(arm!.evaluated).toBeGreaterThan(0);
    expect(arm!.costUSD).toBeGreaterThan(0);
    expect(arm!.bestF1).toBeGreaterThanOrEqual(0);
    expect(arm!.f1AtHalf).toBeGreaterThanOrEqual(0);
    // The best cut scans the arm's rewritten probabilities, so it can never be
    // worse than the fixed 0.5 cut on those same probabilities.
    expect(arm!.bestF1).toBeGreaterThanOrEqual(arm!.f1AtHalf - 1e-9);
    const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic' });
    expect(markdown).toContain('### Identity-card anchored semantic execution');
    expect(markdown).toContain('Same company when the name agrees.');
    expect(markdown).toContain('| Anchored reading | F1 | Precision | Recall |');
  });

  it('keeps the reading token-free when the arm is not requested', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const reading = await scorePairwisePairs(PAIRS, { randomPairs: 20 });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(reading.blueprintSemantic).toBeUndefined();
    const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic' });
    expect(markdown).not.toContain('Identity-card anchored semantic execution');
  });
});

describe('rewriteScores', () => {
  it('drops the base weight so a best-cut sweep ranks on the rewritten probability', () => {
    const rewritten = rewriteScores(
      [
        { weight: 9.5, score: 0.9, probability: 0.9, leftId: 0 },
        { weight: -3.2, score: 0.1, probability: 0.1, leftId: 1 },
      ],
      [0.2, 0.8],
    );
    expect(rewritten).toEqual([
      { score: 0.2, probability: 0.2, leftId: 0 },
      { score: 0.8, probability: 0.8, leftId: 1 },
    ]);
    expect('weight' in rewritten[0]!).toBe(false);
    expect(() => rewriteScores([{ score: 0.1 }], [])).toThrow(/align/);
  });
});
