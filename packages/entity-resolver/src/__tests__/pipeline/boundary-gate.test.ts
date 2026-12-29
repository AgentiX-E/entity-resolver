/**
 * The boundary gate's contract.
 *
 * Three of these tests are the measured mistakes written down as assertions: a
 * fixed band selects nothing on a bimodal posterior, asking about the most
 * confident pairs is not asking about errors, and substituting the model's score
 * throws the calibration away. If any of them starts passing for the wrong
 * reason, the feature has drifted back to a design the numbers rejected.
 *
 * `fetch` is the only process boundary; it is replaced per test, and the circuit
 * breaker is reset because it is module-level state keyed by provider:model.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  applyGate,
  pairScore,
  runBoundaryGate,
  selectBelowBoundaryPairs,
  selectBeyondBoundaryPairs,
  selectBoundaryPairs,
  DEFAULT_PROMOTION_THRESHOLD,
  GATE_THRESHOLD,
  PROMOTED_PROBABILITY,
  PROMOTED_WEIGHT_BITS,
} from '../../pipeline/boundary-gate.js';
import type { BoundaryGateConfig } from '../../pipeline/boundary-gate.js';
import { resetCircuitBreaker } from '../../llm/scorer.js';
import { calibrateGatePolicy } from '../../pipeline/gate-policy.js';
import type { ScoredPair } from '../../types/core.js';

/** A pair with both scores set, which is what the pipeline produces. */
function pair(leftId: number, rightId: number, score: number): ScoredPair {
  return { leftId, rightId, score, probability: score };
}

const RECORDS = [
  { name: 'Acme Widget', price: '12.99' },
  { name: 'Acme Widget with stand', price: '19.99' },
];

/** A provider answer carrying one verdict. */
function answer(score: number, reasoning = 'stub'): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ score, reasoning }) } }],
      usage: { prompt_tokens: 11, completion_tokens: 3 },
    }),
    { status: 200 },
  );
}

function baseConfig(overrides: Partial<BoundaryGateConfig> = {}): BoundaryGateConfig {
  return {
    apiKey: 'test-key',
    provider: 'deepseek',
    model: 'stub-model',
    apiBaseUrl: 'https://gate.invalid/v1',
    maxRetries: 0,
    retryBaseMs: 0,
    ...overrides,
  };
}

beforeEach(() => {
  resetCircuitBreaker();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('selectBoundaryPairs', () => {
  it('selects by distance to the threshold, where a fixed band selects nothing', () => {
    // The Abt-Buy posterior: a mass of unrelated pairs near zero and the useful
    // ones near one. A band of [0.4, 0.8] contains none of either.
    const pairs = [
      pair(0, 1, 0.0004),
      pair(2, 3, 0.0038),
      pair(4, 5, 0.012),
      pair(6, 7, 0.9437),
      pair(8, 9, 0.9681),
    ];
    const inBand = pairs.filter((p) => pScore(p) >= 0.4 && pScore(p) <= 0.8);
    expect(inBand).toHaveLength(0);

    // Around a 0.7 threshold the nearest pair is the 0.9437 one, then 0.9681.
    const selected = selectBoundaryPairs(pairs, 0.7, 2);
    expect(selected.map((p) => p.rightId)).toStrictEqual([7, 9]);
  });

  it('never selects the head of the ranking when the threshold is elsewhere', () => {
    const pairs = [pair(0, 1, 0.99), pair(2, 3, 0.98), pair(4, 5, 0.52)];
    const selected = selectBoundaryPairs(pairs, 0.5, 1);
    // The most confident pair is the one the matcher is already right about.
    expect(selected[0]?.rightId).toBe(5);
  });

  it('breaks ties by pair key so a rerun reads the same pairs', () => {
    const pairs = [pair(9, 9, 0.6), pair(1, 1, 0.6), pair(5, 5, 0.6), pair(7, 7, 0.7)];
    const first = selectBoundaryPairs(pairs, 0.5, 2).map((p) => `${p.leftId}:${p.rightId}`);
    const second = selectBoundaryPairs([...pairs].reverse(), 0.5, 2).map(
      (p) => `${p.leftId}:${p.rightId}`,
    );
    expect(first).toStrictEqual(second);
    expect(first).toStrictEqual(['1:1', '5:5']);
  });

  it('never spends the budget on pairs the cut already rejected', () => {
    // The gate can only remove, so a verdict about a below-threshold pair is a
    // no-op. Two-sided selection spent half of every run there; on
    // Amazon-Google that was 455 verdicts and a byte-identical result.
    const pairs = [
      pair(0, 1, 0.49),
      pair(2, 3, 0.4),
      pair(4, 5, 0.1),
      pair(6, 7, 0.51),
      pair(8, 9, 0.9),
    ];
    const selected = selectBoundaryPairs(pairs, 0.5, 5).map((p) => `${p.leftId}:${p.rightId}`);
    expect(selected).toStrictEqual(['6:7', '8:9']);
  });

  it('ranks by the probability when a pair carries both scores', () => {
    const pairs: ScoredPair[] = [
      { leftId: 0, rightId: 1, score: 0.99, probability: 0.02 },
      { leftId: 2, rightId: 3, score: 0.02, probability: 0.99 },
    ];
    expect(pairScore(pairs[0]!)).toBe(0.02);
    // Pairs from the SQL path always carry both, but a bare pair still scores.
    expect(pairScore({ leftId: 0, rightId: 1, score: 0.4 })).toBe(0.4);
    // The calibrated probability decides membership, not the raw score.
    expect(selectBoundaryPairs(pairs, 0.5, 1)[0]?.rightId).toBe(3);
  });

  it('returns nothing for a zero budget and everything for a generous one', () => {
    const pairs = [pair(0, 1, 0.5), pair(2, 3, 0.6)];
    expect(selectBoundaryPairs(pairs, 0.5, 0)).toStrictEqual([]);
    expect(selectBoundaryPairs(pairs, 0.5, 10)).toHaveLength(2);
    expect(selectBoundaryPairs([], 0.5, 10)).toStrictEqual([]);
  });
});

/** Local band helper, so the test states its own predicate. */
function pScore(p: ScoredPair): number {
  return p.probability ?? p.score;
}

describe('applyGate', () => {
  const pairs = [pair(0, 1, 0.9), pair(2, 3, 0.6), pair(4, 5, 0.2)];

  it('drops rejected pairs and keeps survivors at their own score', () => {
    const gated = applyGate(pairs, [
      { key: '0:1', score: 0.95 },
      { key: '2:3', score: 0.9 },
      { key: '4:5', score: 0.1 },
    ]);
    expect(gated.map((p) => p.rightId)).toStrictEqual([1, 3]);
    // The survivor's 0.6 is the calibrated score, not the model's 0.9.
    expect(gated[1]?.probability).toBe(0.6);
  });

  it('keeps pairs no verdict was given for', () => {
    const gated = applyGate(pairs, [{ key: '4:5', score: 0.1 }]);
    expect(gated.map((p) => p.rightId)).toStrictEqual([1, 3]);
  });

  it('keeps a neutral verdict even when the gate asks for more confidence', () => {
    const gated = applyGate(pairs, [{ key: '2:3', score: GATE_THRESHOLD }], 'gate', 0.95);
    // A non-answer is not a rejection: dropping it would spend recall on a
    // failure the model never expressed an opinion about.
    expect(gated.map((p) => p.rightId)).toContain(3);
  });

  it('writes the model score into the pair in replace mode', () => {
    const gated = applyGate(pairs, [{ key: '2:3', score: 0.9 }], 'replace');
    expect(gated.map((p) => p.rightId)).toStrictEqual([1, 3, 5]);
    const replaced = gated.find((p) => p.rightId === 3);
    expect(replaced?.score).toBe(0.9);
    expect(replaced?.probability).toBe(0.9);
  });
});

describe('runBoundaryGate', () => {
  it('requires a key rather than treating "no key" as "no gate"', async () => {
    await expect(
      runBoundaryGate([pair(0, 1, 0.5)], { left: RECORDS }, baseConfig({ apiKey: '' }), 0.5),
    ).rejects.toThrow(/apiKey/);
  });

  it('has nothing to select when there are no pairs', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const outcome = await runBoundaryGate([], { left: RECORDS }, baseConfig(), 0.5);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(outcome.pairs).toStrictEqual([]);
    expect(outcome.report.evaluated).toBe(0);
  });

  it('does nothing, and calls no provider, when the budget is zero', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.5)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 0 }),
      0.5,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(outcome.pairs).toHaveLength(1);
    expect(outcome.report.evaluated).toBe(0);
  });

  it('reports the cost the provider billed', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.9)));

    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.6)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 5 }),
      0.5,
    );
    expect(outcome.report.evaluated).toBe(1);
    expect(outcome.report.accepted).toBe(1);
    expect(outcome.report.promptTokens).toBe(11);
    expect(outcome.report.completionTokens).toBe(3);
    expect(outcome.report.costUSD).toBeGreaterThan(0);
  });

  it('stops at the token budget and leaves the unread pairs alone', async () => {
    // Six pairs, five per window. One window bills 5 × (11 + 3) = 70 tokens, so
    // a 70-token budget stops before the sixth pair is read.
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.9)));
    const pairs = Array.from({ length: 6 }, (_, i) => pair(i, i + 1, 0.5));

    const outcome = await runBoundaryGate(
      pairs,
      { left: Array.from({ length: 8 }, (_, i) => ({ name: `r${i}` })) },
      baseConfig({ pairsPerRun: 6, tokenBudget: 70 }),
      0.5,
    );

    expect(outcome.report.stoppedForBudget).toBe(true);
    expect(outcome.report.evaluated).toBe(5);
    // The sixth pair was never read, so it keeps its lexical score and survives.
    expect(outcome.pairs).toHaveLength(6);
  });

  it('fails open when the provider errors, keeping every pair', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('boom', { status: 500 })));
    const pairs = [pair(0, 1, 0.5), pair(1, 2, 0.55)];

    const outcome = await runBoundaryGate(
      pairs,
      { left: RECORDS },
      baseConfig({ pairsPerRun: 2, circuitBreakerThreshold: 1 }),
      0.5,
    );

    expect(outcome.pairs).toHaveLength(2);
    expect(outcome.report.requestFailed).toBe(2);
    expect(outcome.report.rejected).toBe(0);
  });

  it('counts a truncated reply as unparseable, not as a rejection', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"score":0.9,"reason' } }],
            usage: { prompt_tokens: 11, completion_tokens: 3 },
          }),
          { status: 200 },
        ),
      ),
    );

    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.5)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );

    expect(outcome.report.unparseable).toBe(1);
    expect(outcome.report.neutral).toBe(1);
    expect(outcome.report.rejected).toBe(0);
    expect(outcome.pairs).toHaveLength(1);
  });

  it('counts a model that declines to commit as declined', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.5, 'the records are ambiguous')));

    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.5)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );
    expect(outcome.report.declined).toBe(1);
    expect(outcome.pairs).toHaveLength(1);
  });

  it('reads the right-hand pool and maps its ids back', async () => {
    // Two pools of one record each: the left id is 0, the right id is 0. The
    // appended pool shifts the right id to 1, so a rebase that is forgotten
    // would prompt the left record against itself and answer "same".
    const left = [{ name: 'Acme Widget', price: '12.99' }];
    const right = [{ name: 'Zenith Bracket', price: '4.50' }];
    const prompts: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as {
        messages: { content: string }[];
      };
      prompts.push(body.messages.map((m) => m.content).join('\n'));
      return Promise.resolve(answer(0.1));
    });

    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.5)],
      { left, right },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );

    expect(prompts[0]).toContain('Zenith Bracket');
    expect(outcome.report.rejected).toBe(1);
    // The verdict landed on the caller's id space, so the pair is gone.
    expect(outcome.pairs).toStrictEqual([]);
  });

  it('names a documented model when the caller names none', async () => {
    const bodies: Record<string, unknown>[] = [];
    // `deepseek-v4-pro` was the default here and is not a model the API
    // accepts, so every caller that omitted `model` got a 400.
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return Promise.resolve(answer(0.9));
    });

    await runBoundaryGate([pair(0, 1, 0.6)], { left: RECORDS }, { apiKey: 'k' }, 0.5);
    expect(bodies[0]?.model).toBe('deepseek-chat');
  });

  it('logs a provider failure when a logger is attached', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('boom', { status: 500 })));
    const warnings: string[] = [];
    const logger = {
      debug: () => undefined,
      info: () => undefined,
      warn: (message: string) => warnings.push(message),
      error: () => undefined,
    };

    // An unknown provider resolves no defaults, so the failure happens before
    // any request — the case a URL override cannot paper over.
    await runBoundaryGate(
      [pair(0, 1, 0.5)],
      { left: RECORDS },
      { apiKey: 'k', provider: 'nope' as unknown as 'custom', pairsPerRun: 1 },
      0.5,
      logger,
    );
    expect(warnings).toContain('Boundary gate stopped on a provider error');
  });

  it('attributes a later window to the breaker once it trips', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('boom', { status: 500 })));
    const pairs = Array.from({ length: 6 }, (_, i) => pair(i, i + 1, 0.5));

    const outcome = await runBoundaryGate(
      pairs,
      { left: Array.from({ length: 8 }, (_, i) => ({ name: `r${i}` })) },
      baseConfig({ pairsPerRun: 6, circuitBreakerThreshold: 1 }),
      0.5,
    );

    // The first window's failures open the breaker; the sixth pair is then
    // answered without a request, and that verdict is a broken run — not an
    // abstention and not a rejection.
    expect(outcome.report.requestFailed).toBe(5);
    expect(outcome.report.circuitOpen).toBe(1);
    expect(outcome.report.rejected).toBe(0);
    expect(outcome.pairs).toHaveLength(6);
  });

  it('sends the configured model and token ceiling to the provider', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return Promise.resolve(answer(0.9));
    });

    await runBoundaryGate(
      [pair(0, 1, 0.6)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, model: 'deepseek-reasoner', maxTokensPerPair: 900 }),
      0.5,
    );

    // A reasoning model needs room to think before its JSON; 200 tokens was
    // measured truncating 56% of replies.
    expect(bodies[0]?.model).toBe('deepseek-reasoner');
    expect(bodies[0]?.max_tokens).toBe(900);
  });
});

describe('selectBelowBoundaryPairs', () => {
  it('selects the pairs closest to the cut from below and never one above it', () => {
    const pairs = [
      pair(0, 1, 0.2),
      pair(2, 3, 0.45),
      pair(4, 5, 0.4),
      pair(6, 7, 0.5),
      pair(8, 9, 0.6),
    ];
    expect(selectBelowBoundaryPairs(pairs, 0.5, 2).map((p) => p.rightId)).toStrictEqual([3, 5]);
  });

  it('breaks ties by pair key so a rerun reads the same pairs', () => {
    const pairs = [pair(4, 5, 0.3), pair(0, 1, 0.3), pair(2, 3, 0.3)];
    const first = selectBelowBoundaryPairs(pairs, 0.5, 2).map((p) => p.leftId);
    const second = selectBelowBoundaryPairs([...pairs].reverse(), 0.5, 2).map((p) => p.leftId);
    expect(first).toStrictEqual([0, 2]);
    expect(second).toStrictEqual(first);
  });

  it('returns nothing for a zero budget or when no pair sits below the cut', () => {
    const pairs = [pair(0, 1, 0.6)];
    expect(selectBelowBoundaryPairs(pairs, 0.5, 0)).toStrictEqual([]);
    expect(selectBelowBoundaryPairs(pairs, 0.5, 5)).toStrictEqual([]);
    expect(selectBelowBoundaryPairs([], 0.5, 5)).toStrictEqual([]);
  });
});

describe('applyGate — the below half of the boundary', () => {
  const pairs = [
    { leftId: 0, rightId: 1, score: 0.9, probability: 0.9, weight: 3 },
    { leftId: 2, rightId: 3, score: 0.3, probability: 0.3, weight: -1.2 },
    { leftId: 4, rightId: 5, score: 0.45, probability: 0.45 },
  ];

  it('promotes a confirmed below-cut pair over the boundary', () => {
    const gated = applyGate(pairs, [{ key: '2:3', score: 0.9, side: 'below' }]);
    const promoted = gated.find((p) => p.rightId === 3);
    expect(promoted?.probability).toBeCloseTo(PROMOTED_PROBABILITY, 10);
    expect(promoted?.score).toBeCloseTo(PROMOTED_PROBABILITY, 10);
    expect(promoted?.weight).toBe(PROMOTED_WEIGHT_BITS);
  });

  it('promotes a below-cut pair without inventing a weight it never had', () => {
    const gated = applyGate(pairs, [{ key: '4:5', score: 0.9, side: 'below' }]);
    const promoted = gated.find((p) => p.rightId === 5);
    expect(promoted?.probability).toBeCloseTo(PROMOTED_PROBABILITY, 10);
    expect(promoted?.weight).toBeUndefined();
  });

  it('leaves a rejected or neutral below-cut pair where the cut left it', () => {
    const rejected = applyGate(pairs, [{ key: '2:3', score: 0.1, side: 'below' }]);
    expect(rejected).toHaveLength(3);
    expect(rejected.find((p) => p.rightId === 3)?.probability).toBe(0.3);
    const neutral = applyGate(pairs, [{ key: '2:3', score: GATE_THRESHOLD, side: 'below' }]);
    expect(neutral.find((p) => p.rightId === 3)?.probability).toBe(0.3);
  });

  it('honours a stricter gate threshold on the promotion floor', () => {
    const refused = applyGate(pairs, [{ key: '2:3', score: 0.6, side: 'below' }], 'gate', 0.8);
    expect(refused.find((p) => p.rightId === 3)?.probability).toBeCloseTo(0.3, 10);
    const lifted = applyGate(pairs, [{ key: '2:3', score: 0.9, side: 'below' }], 'gate', 0.8);
    expect(lifted.find((p) => p.rightId === 3)?.probability).toBeCloseTo(0.8, 10);
    expect(lifted.find((p) => p.rightId === 3)?.weight).toBeCloseTo(2, 10);
  });

  it('promotes a perfect verdict at a threshold of one without a zero-width odds tail', () => {
    const lifted = applyGate(pairs, [{ key: '2:3', score: 1, side: 'below' }], 'gate', 1);
    const promoted = lifted.find((p) => p.rightId === 3);
    expect(promoted?.probability).toBe(1);
    expect(promoted?.weight).toBe(PROMOTED_WEIGHT_BITS);
  });
});

describe('applyGate — the promotion confidence threshold', () => {
  const below = [{ leftId: 0, rightId: 1, score: 0.3, probability: 0.3, weight: -1.2 }];

  it('leaves a below-cut pair cut when its confirmation is under the promotion threshold', () => {
    const gated = applyGate(
      below,
      [{ key: '0:1', score: 0.7, side: 'below' }],
      'gate',
      0.5,
      0.5,
      0.9,
    );
    expect(gated[0]?.probability).toBe(0.3);
    expect(gated[0]?.weight).toBe(-1.2);
  });

  it('lifts a below-cut pair confirmed at the promotion threshold or above', () => {
    const gated = applyGate(
      below,
      [{ key: '0:1', score: 0.9, side: 'below' }],
      'gate',
      0.5,
      0.5,
      0.9,
    );
    expect(gated[0]?.probability).toBeCloseTo(PROMOTED_PROBABILITY, 10);
  });

  it('never promotes a neutral below-cut verdict, whatever the threshold', () => {
    const gated = applyGate(
      below,
      [{ key: '0:1', score: GATE_THRESHOLD, side: 'below' }],
      'gate',
      0.5,
      0.5,
      0.5,
    );
    expect(gated[0]?.probability).toBe(0.3);
  });
});

describe('runBoundaryGate — the two-sided boundary', () => {
  it('reads the below cut after the above cut and promotes a confirmed pair', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.9)));
    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.7), pair(2, 3, 0.3)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1 }),
      0.5,
    );
    expect(outcome.report.evaluated).toBe(2);
    expect(outcome.report.belowPairs).toBe(1);
    expect(outcome.report.belowEvaluated).toBe(1);
    expect(outcome.report.promoted).toBe(1);
    expect(outcome.report.accepted).toBe(2);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([1, 3]);
    expect(outcome.pairs.find((p) => p.rightId === 3)?.probability).toBeCloseTo(
      PROMOTED_PROBABILITY,
      10,
    );
  });

  it('keeps an unconfirmed below-cut pair as it was and still drops a rejected above-cut pair', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.1)));
    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.7), pair(2, 3, 0.3)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1 }),
      0.5,
    );
    expect(outcome.report.belowEvaluated).toBe(1);
    expect(outcome.report.promoted).toBe(0);
    expect(outcome.report.rejected).toBe(2);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([3]);
    expect(outcome.pairs[0]?.probability).toBe(0.3);
  });

  it('spends the budget on the above cut before the below cut', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.9)));
    const pairs = [
      ...Array.from({ length: 6 }, (_, i) => pair(i, i, 0.6 + i * 0.01)),
      pair(7, 7, 0.3),
    ];
    const outcome = await runBoundaryGate(
      pairs,
      { left: Array.from({ length: 8 }, (_, i) => ({ name: `r${i}` })) },
      baseConfig({ pairsPerRun: 6, belowPairs: 1, tokenBudget: 70 }),
      0.5,
    );
    expect(outcome.report.evaluated).toBe(5);
    expect(outcome.report.belowEvaluated).toBe(0);
    expect(outcome.report.promoted).toBe(0);
  });
});

describe('runBoundaryGate — the promotion confidence threshold', () => {
  it('counts a confirmation under the threshold as accepted but does not promote it', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.7)));
    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.7), pair(2, 3, 0.3)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1, promotionThreshold: 0.9 }),
      0.5,
    );
    expect(outcome.report.accepted).toBe(2);
    expect(outcome.report.promoted).toBe(0);
    expect(outcome.report.promotionThreshold).toBe(0.9);
    expect(outcome.pairs.find((p) => p.rightId === 3)?.probability).toBe(0.3);
    expect(outcome.verdicts.find((v) => v.key === '2:3')?.score).toBe(0.7);
  });

  it('promotes a below-cut pair confirmed at or above the threshold', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.95)));
    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.7), pair(2, 3, 0.3)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1, promotionThreshold: 0.9 }),
      0.5,
    );
    expect(outcome.report.promoted).toBe(1);
    expect(outcome.pairs.find((p) => p.rightId === 3)?.probability).toBeCloseTo(
      PROMOTED_PROBABILITY,
      10,
    );
  });

  it('defaults the promotion threshold to the measured 0.9 and reports it', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.9)));
    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.7)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );
    expect(DEFAULT_PROMOTION_THRESHOLD).toBe(0.9);
    expect(outcome.report.promotionThreshold).toBe(DEFAULT_PROMOTION_THRESHOLD);
  });

  it('lifts the promotion floor to a stricter gate threshold when that is higher', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.9)));
    const outcome = await runBoundaryGate(
      [pair(0, 3, 0.3)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1, gateThreshold: 0.95 }),
      0.5,
    );
    expect(outcome.report.promotionThreshold).toBe(0.95);
    expect(outcome.report.promoted).toBe(0);
  });

  it('does not promote a below-cut confirmation under the default 0.9 threshold', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.7)));
    const outcome = await runBoundaryGate(
      [pair(0, 3, 0.3)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1 }),
      0.5,
    );
    expect(outcome.report.accepted).toBe(1);
    expect(outcome.report.promoted).toBe(0);
    expect(outcome.pairs[0]?.probability).toBe(0.3);
  });

  it('refuses a promotion threshold outside [gateThreshold, 1]', async () => {
    await expect(
      runBoundaryGate(
        [pair(0, 0, 0.6)],
        { left: RECORDS },
        baseConfig({ belowPairs: 1, promotionThreshold: 0.4 }),
        0.5,
      ),
    ).rejects.toThrow(/promotionThreshold/);
    await expect(
      runBoundaryGate(
        [pair(0, 0, 0.6)],
        { left: RECORDS },
        baseConfig({ belowPairs: 1, promotionThreshold: 1.2 }),
        0.5,
      ),
    ).rejects.toThrow(/promotionThreshold/);
    await expect(
      runBoundaryGate(
        [pair(0, 0, 0.6)],
        { left: RECORDS },
        baseConfig({ belowPairs: 1, promotionThreshold: Number.NaN }),
        0.5,
      ),
    ).rejects.toThrow(/promotionThreshold/);
  });
});

describe('selectBeyondBoundaryPairs', () => {
  it('reads the band right after the margin, weakest first', () => {
    const pairs = [
      pair(0, 0, 0.51),
      pair(1, 1, 0.52),
      pair(2, 2, 0.6),
      pair(3, 3, 0.7),
      pair(4, 4, 0.8),
      pair(5, 5, 0.2),
    ];
    // The margin takes 0.51 and 0.52; the beyond band continues at 0.6 and 0.7.
    expect(selectBeyondBoundaryPairs(pairs, 0.5, 2, 2).map((p) => p.rightId)).toStrictEqual([2, 3]);
  });

  it('breaks ties by pair key so a rerun reads the same band', () => {
    const pairs = [pair(9, 9, 0.8), pair(1, 1, 0.8), pair(5, 5, 0.8), pair(2, 2, 0.8)];
    const first = selectBeyondBoundaryPairs(pairs, 0.5, 2, 2).map(
      (p) => `${p.leftId}:${p.rightId}`,
    );
    const second = selectBeyondBoundaryPairs([...pairs].reverse(), 0.5, 2, 2).map(
      (p) => `${p.leftId}:${p.rightId}`,
    );
    expect(first).toStrictEqual(second);
    expect(first).toStrictEqual(['5:5', '9:9']);
  });

  it('returns nothing for a zero band and everything left for a wide one', () => {
    const pairs = [pair(0, 0, 0.6), pair(1, 1, 0.7), pair(2, 2, 0.8), pair(3, 3, 0.1)];
    expect(selectBeyondBoundaryPairs(pairs, 0.5, 1, 0)).toStrictEqual([]);
    expect(selectBeyondBoundaryPairs(pairs, 0.5, 1, 10).map((p) => p.rightId)).toStrictEqual([
      1, 2,
    ]);
  });
});

describe('applyGate — the beyond band', () => {
  const pairs = [pair(0, 1, 0.95), pair(2, 3, 0.92), pair(4, 5, 0.9)];

  it('keeps a confirmed beyond pair and drops a confident rejection', () => {
    const gated = applyGate(
      pairs,
      [
        { key: '0:1', score: 0.9, side: 'beyond' },
        { key: '2:3', score: 0.1, side: 'beyond' },
      ],
      'gate',
      0.5,
      0.25,
    );
    expect(gated.map((p) => p.rightId)).toStrictEqual([1, 5]);
    expect(gated[0]?.probability).toBe(0.95);
  });

  it('keeps an unsure rejection as scored, at the boundary of the confidence rule', () => {
    const verdict = (score: number) =>
      applyGate(pairs, [{ key: '2:3', score, side: 'beyond' }], 'gate', 0.5, 0.25).map(
        (p) => p.rightId,
      );
    // Equal to the floor is not below it: the pair is kept.
    expect(verdict(0.25)).toStrictEqual([1, 3, 5]);
    expect(verdict(0.49)).toStrictEqual([1, 3, 5]);
    expect(verdict(0.2499)).toStrictEqual([1, 5]);
  });

  it('uses the margin rule when no stricter rejection is configured', () => {
    const gated = applyGate(pairs, [{ key: '2:3', score: 0.4, side: 'beyond' }]);
    expect(gated.map((p) => p.rightId)).toStrictEqual([1, 5]);
  });

  it('leaves the margin and the below cut on their own rules', () => {
    const gated = applyGate(
      [
        { leftId: 0, rightId: 1, score: 0.6, probability: 0.6 },
        { leftId: 2, rightId: 3, score: 0.3, probability: 0.3 },
      ],
      [
        { key: '0:1', score: 0.4, side: 'above' },
        { key: '2:3', score: 0.9, side: 'below' },
      ],
      'gate',
      0.5,
      0.25,
    );
    // The margin still drops on a plain rejection; the below pair is promoted.
    expect(gated.map((p) => p.rightId)).toStrictEqual([3]);
    expect(gated[0]?.probability).toBeCloseTo(PROMOTED_PROBABILITY, 10);
  });
});

describe('runBoundaryGate — the beyond band', () => {
  it('refuses a rejection confidence outside [0, gateThreshold]', async () => {
    await expect(
      runBoundaryGate(
        [pair(0, 0, 0.6)],
        { left: RECORDS },
        baseConfig({ beyondPairs: 1, beyondRejectBelow: 0.9 }),
        0.5,
      ),
    ).rejects.toThrow(/beyondRejectBelow/);
    await expect(
      runBoundaryGate(
        [pair(0, 0, 0.6)],
        { left: RECORDS },
        baseConfig({ beyondPairs: 1, beyondRejectBelow: -0.1 }),
        0.5,
      ),
    ).rejects.toThrow(/beyondRejectBelow/);
    await expect(
      runBoundaryGate(
        [pair(0, 0, 0.6)],
        { left: RECORDS },
        baseConfig({ beyondPairs: 1, beyondRejectBelow: Number.NaN }),
        0.5,
      ),
    ).rejects.toThrow(/beyondRejectBelow/);
  });

  it('reads the margin, then the below cut, then the beyond band', async () => {
    const answers = [0.9, 0.9, 0.1];
    let call = 0;
    vi.stubGlobal('fetch', () => Promise.resolve(answer(answers[call++] ?? 0.5)));

    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6), pair(1, 1, 0.4), pair(2, 2, 0.9)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1, beyondPairs: 1 }),
      0.5,
    );

    // Margin (0.6) accepted, below (0.4) promoted, beyond (0.9) rejected.
    expect(outcome.report.evaluated).toBe(3);
    expect(outcome.report.accepted).toBe(2);
    expect(outcome.report.promoted).toBe(1);
    expect(outcome.report.beyondPairs).toBe(1);
    expect(outcome.report.beyondEvaluated).toBe(1);
    expect(outcome.report.uncertain).toBe(0);
    expect(outcome.report.rejected).toBe(1);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0, 1]);
    expect(outcome.pairs[1]?.probability).toBeCloseTo(PROMOTED_PROBABILITY, 10);
  });

  it('keeps a beyond pair on an unsure rejection and counts it as uncertain', async () => {
    const answers = [0.9, 0.3];
    let call = 0;
    vi.stubGlobal('fetch', () => Promise.resolve(answer(answers[call++] ?? 0.5)));

    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6), pair(1, 1, 0.9)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, beyondPairs: 1, beyondRejectBelow: 0.2 }),
      0.5,
    );

    expect(outcome.report.beyondEvaluated).toBe(1);
    expect(outcome.report.uncertain).toBe(1);
    expect(outcome.report.rejected).toBe(0);
    expect(outcome.report.accepted).toBe(1);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0, 1]);
    expect(outcome.pairs[1]?.probability).toBe(0.9);
  });

  it('stops before the beyond band when the budget is spent on the margin and the below cut', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.9)));
    const records = Array.from({ length: 12 }, (_, i) => ({ name: `r${i}` }));
    const pairs = [
      ...Array.from({ length: 4 }, (_, i) => pair(i, i, 0.6 + i * 0.001)),
      pair(10, 10, 0.3),
      pair(11, 11, 0.95),
    ];

    const outcome = await runBoundaryGate(
      pairs,
      { left: records },
      baseConfig({ pairsPerRun: 4, belowPairs: 1, beyondPairs: 1, tokenBudget: 70 }),
      0.5,
    );

    expect(outcome.report.evaluated).toBe(5);
    expect(outcome.report.belowEvaluated).toBe(1);
    expect(outcome.report.beyondEvaluated).toBe(0);
    expect(outcome.report.stoppedForBudget).toBe(true);
  });

  it('batches the gate prompts when pairsPerPrompt is set', async () => {
    let calls = 0;
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      calls++;
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify([
                    { pair: 1, score: 0.9, reasoning: 'same' },
                    { pair: 2, score: 0.1, reasoning: 'different' },
                  ]),
                },
              },
            ],
            usage: { prompt_tokens: 30, completion_tokens: 6 },
          }),
        ),
      );
    });

    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6), pair(1, 1, 0.62)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 2, pairsPerPrompt: 2, maxTokensPerPair: 400 }),
      0.5,
    );

    expect(calls).toBe(1);
    expect(outcome.report.evaluated).toBe(2);
    expect(outcome.report.accepted).toBe(1);
    expect(outcome.report.rejected).toBe(1);
    expect(outcome.report.promptTokens).toBe(30);
    expect(outcome.report.completionTokens).toBe(6);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0]);
    // The completion cap is per pair: a two-pair prompt may write two entries.
    expect(bodies[0]?.max_tokens).toBe(800);
  });

  it('refuses a non-positive or fractional pairsPerPrompt before calling the provider', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', () => {
      calls++;
      return Promise.resolve(answer(0.9));
    });

    for (const pairsPerPrompt of [0, -1, 1.5]) {
      await expect(
        runBoundaryGate(
          [pair(0, 0, 0.6)],
          { left: RECORDS },
          baseConfig({ pairsPerRun: 1, pairsPerPrompt }),
          0.5,
        ),
      ).rejects.toThrow('pairsPerPrompt must be a positive integer');
    }
    expect(calls).toBe(0);
  });
});

describe('runBoundaryGate — the verdict trail', () => {
  it('exposes each verdict with its side and neutral cause for the run audit', async () => {
    const scores = [0.9, 0.5];
    let call = 0;
    vi.stubGlobal('fetch', () => Promise.resolve(answer(scores[call++] ?? 0.5)));

    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6), pair(1, 1, 0.4)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, belowPairs: 1 }),
      0.5,
    );

    expect(outcome.verdicts).toStrictEqual([
      { key: '0:0', score: 0.9, side: 'above' },
      { key: '1:1', score: 0.5, side: 'below', cause: 'declined' },
    ]);
  });

  it('records why an unparseable reply went neutral', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'not json' } }],
            usage: { prompt_tokens: 4, completion_tokens: 2 },
          }),
        ),
      ),
    );

    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );

    expect(outcome.verdicts).toStrictEqual([
      { key: '0:0', score: 0.5, side: 'above', cause: 'unparseable' },
    ]);
  });

  it('reports an empty trail when no pair is selected', async () => {
    const empty = await runBoundaryGate([], { left: RECORDS }, baseConfig(), 0.5);
    expect(empty.verdicts).toStrictEqual([]);

    const disabled = await runBoundaryGate(
      [pair(0, 0, 0.6)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 0 }),
      0.5,
    );
    expect(disabled.verdicts).toStrictEqual([]);
  });
});

/** Records with distinct names so a prompt stub can answer per pair. */
const NAMED = [{ name: 'Alpha' }, { name: 'Beta' }, { name: 'Gamma' }];

/** Answer by prompt content: conflict questions get `onConflict`. */
function stubByPrompt(onConflict: number, onSimilarity: (prompt: string) => number): string[] {
  const prompts: string[] = [];
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { messages: { content: string }[] };
    const prompt = body.messages.map((m) => m.content).join('\n');
    prompts.push(prompt);
    const score = prompt.includes('CONFLICTS, not similarities')
      ? onConflict
      : onSimilarity(prompt);
    return Promise.resolve(answer(score));
  });
  return prompts;
}

describe('applyGate — the second opinion', () => {
  it('keeps an above-cut pair whose rejection a second opinion overruled, at its base score', () => {
    const pairs = [pair(0, 0, 0.8), pair(1, 1, 0.7)];
    const verdicts = [
      { key: '0:0', score: 0.1, side: 'above' as const },
      { key: '1:1', score: 0.1, side: 'above' as const },
    ];
    const kept = applyGate(pairs, verdicts, 'gate', 0.5, 0.5, 0.9, [
      { key: '0:0', score: 0.9, recovered: true },
      { key: '1:1', score: 0.3, recovered: false },
    ]);
    expect(kept).toStrictEqual([pairs[0]]);
  });

  it('never lets a recovery lift a below-cut pair or save a beyond-margin rejection', () => {
    const pairs = [pair(0, 0, 0.3), pair(1, 1, 0.95)];
    const verdicts = [
      { key: '0:0', score: 0.1, side: 'below' as const },
      { key: '1:1', score: 0.1, side: 'beyond' as const },
    ];
    const kept = applyGate(pairs, verdicts, 'gate', 0.5, 0.5, 0.9, [
      { key: '0:0', score: 0.95, recovered: true },
      { key: '1:1', score: 0.95, recovered: true },
    ]);
    expect(kept).toStrictEqual([pairs[0]]);
  });
});

describe('runBoundaryGate — the calibrated policy', () => {
  /** A policy whose rejection table overrules the saturated bin and nothing else. */
  const rejectionPolicy = () =>
    calibrateGatePolicy([
      ...Array.from({ length: 40 }, (_, i) => ({
        base: 0.9995,
        verdict: 0.05,
        positive: i < 34,
      })),
    ]);
  /** A policy whose acceptance table refuses a low-verdict acceptance. */
  const acceptancePolicy = () =>
    calibrateGatePolicy([
      ...Array.from({ length: 20 }, (_, i) => ({ base: 0.8, verdict: 0.75, positive: i < 2 })),
    ]);

  it('keeps a rejection the policy overrules, at its base score, and counts it', async () => {
    stubByPrompt(0.05, () => 0.05);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.9995), pair(1, 1, 0.6)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 2, policy: rejectionPolicy() }),
      0.5,
    );
    // The saturated rejection is kept; the unsupported one still stands.
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0]);
    expect(outcome.pairs[0]?.probability).toBe(0.9995);
    expect(outcome.report.policyOverruledRejections).toBe(1);
    expect(outcome.report.policyOverruledAcceptances).toBe(0);
  });

  it('does not spend the second opinion on a rejection the policy already overruled', async () => {
    const prompts = stubByPrompt(0.9, () => 0.05);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.9995)],
      { left: NAMED },
      baseConfig({
        pairsPerRun: 1,
        secondOpinion: true,
        secondOpinionBaseFloor: 0.999,
        policy: rejectionPolicy(),
      }),
      0.5,
    );
    expect(prompts).toHaveLength(1);
    expect(outcome.secondOpinions).toStrictEqual([]);
    expect(outcome.report.secondOpinionEvaluated).toBe(0);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0]);
  });

  it('still re-asks a rejection the policy trusts', async () => {
    const prompts = stubByPrompt(0.9, () => 0.05);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6)],
      { left: NAMED },
      baseConfig({
        pairsPerRun: 1,
        secondOpinion: true,
        secondOpinionBaseFloor: 0,
        policy: rejectionPolicy(),
      }),
      0.5,
    );
    expect(prompts).toHaveLength(2);
    expect(outcome.report.secondOpinionRecovered).toBe(1);
    expect(outcome.report.policyOverruledRejections).toBe(0);
  });

  it('drops an acceptance the policy overrules and counts it', async () => {
    stubByPrompt(0.75, () => 0.75);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.8)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 1, policy: acceptancePolicy() }),
      0.5,
    );
    expect(outcome.pairs).toStrictEqual([]);
    expect(outcome.report.accepted).toBe(1);
    expect(outcome.report.policyOverruledAcceptances).toBe(1);
    expect(outcome.report.policyOverruledRejections).toBe(0);
  });

  it('keeps an acceptance the policy does not overrule', async () => {
    stubByPrompt(0.75, () => 0.75);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.8)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 1, policy: rejectionPolicy() }),
      0.5,
    );
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0]);
    expect(outcome.report.policyOverruledAcceptances).toBe(0);
  });

  it('counts only margin decisions: below-side and neutral verdicts are never overruled', async () => {
    stubByPrompt(0.05, () => 0.05);
    const belowOutcome = await runBoundaryGate(
      [pair(0, 0, 0.9995), pair(1, 1, 0.3)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 1, belowPairs: 1, policy: rejectionPolicy() }),
      0.5,
    );
    expect(belowOutcome.report.policyOverruledRejections).toBe(1);
    expect(belowOutcome.report.policyOverruledAcceptances).toBe(0);
    expect(belowOutcome.report.belowEvaluated).toBe(1);
    expect(belowOutcome.report.promoted).toBe(0);
    expect(belowOutcome.pairs.map((p) => p.rightId)).toStrictEqual([0, 1]);

    stubByPrompt(0.5, () => 0.5);
    const neutralOutcome = await runBoundaryGate(
      [pair(0, 0, 0.9995)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 1, policy: rejectionPolicy() }),
      0.5,
    );
    expect(neutralOutcome.report.neutral).toBe(1);
    expect(neutralOutcome.report.policyOverruledRejections).toBe(0);
    expect(neutralOutcome.pairs.map((p) => p.rightId)).toStrictEqual([0]);
  });

  it('does not count an unread pair when the budget stops the run', async () => {
    stubByPrompt(0.05, () => 0.05);
    const pairs = Array.from({ length: 6 }, (_, i) => pair(i, i, 0.9995));
    const outcome = await runBoundaryGate(
      pairs,
      { left: NAMED },
      baseConfig({ pairsPerRun: 6, tokenBudget: 30, policy: rejectionPolicy() }),
      0.5,
    );
    expect(outcome.report.stoppedForBudget).toBe(true);
    expect(outcome.report.evaluated).toBe(5);
    expect(outcome.report.policyOverruledRejections).toBe(5);
    // The unread pair is kept untouched, and every overruled rejection too.
    expect(outcome.pairs).toHaveLength(6);
  });

  it('counts an overruled rejection across a separate right-hand pool', async () => {
    // With a separate right pool the prompt right id is shifted by the left
    // pool size; the tally must undo that shift like the verdict keys do.
    stubByPrompt(0.1, () => 0.1);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.9995)],
      { left: [{ name: 'Acme Widget' }], right: [{ name: 'Zenith Bracket' }] },
      baseConfig({ pairsPerRun: 1, policy: rejectionPolicy() }),
      0.5,
    );
    expect(outcome.report.policyOverruledRejections).toBe(1);
    expect(outcome.pairs.map((p) => `${p.leftId}:${p.rightId}`)).toStrictEqual(['0:0']);
  });

  it('leaves the decision untouched when no policy is configured', async () => {
    stubByPrompt(0.05, () => 0.05);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.9995)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );
    expect(outcome.pairs).toStrictEqual([]);
    expect(outcome.report.policyOverruledRejections).toBe(0);
    expect(outcome.report.policyOverruledAcceptances).toBe(0);
  });
});

describe('applyGate — the calibrated policy', () => {
  const policy = calibrateGatePolicy([
    ...Array.from({ length: 40 }, (_, i) => ({ base: 0.9995, verdict: 0.05, positive: i < 34 })),
  ]);

  it('keeps an overruled rejection at its base score', () => {
    const pairs = [pair(0, 0, 0.9995)];
    const kept = applyGate(
      pairs,
      [{ key: '0:0', score: 0.05, side: 'above' }],
      'gate',
      0.5,
      0.5,
      0.9,
      [],
      policy,
    );
    expect(kept).toStrictEqual(pairs);
  });

  it('never overrules a beyond-band rejection', () => {
    const pairs = [pair(0, 0, 0.9995)];
    const kept = applyGate(
      pairs,
      [{ key: '0:0', score: 0.05, side: 'beyond' }],
      'gate',
      0.5,
      0.25,
      0.9,
      [],
      policy,
    );
    expect(kept).toStrictEqual([]);
  });

  it('leaves a below-cut pair to the promotion rule', () => {
    const below = pair(0, 0, 0.4);
    const kept = applyGate(
      [below],
      [{ key: '0:0', score: 0.05, side: 'below' }],
      'gate',
      0.5,
      0.5,
      0.9,
      [],
      policy,
    );
    // A below-side rejection stays cut: the rejection table only answers the
    // margin, and the pair is not lifted.
    expect(kept).toStrictEqual([below]);
  });

  it('drops an acceptance the policy overrules and keeps a neutral verdict', () => {
    const refuse = calibrateGatePolicy([
      ...Array.from({ length: 20 }, (_, i) => ({ base: 0.8, verdict: 0.75, positive: i < 2 })),
    ]);
    const pairs = [pair(0, 0, 0.8), pair(1, 1, 0.8)];
    const kept = applyGate(
      pairs,
      [
        { key: '0:0', score: 0.75, side: 'above' },
        { key: '1:1', score: 0.5, side: 'above' },
      ],
      'gate',
      0.5,
      0.5,
      0.9,
      [],
      refuse,
    );
    expect(kept.map((p) => p.rightId)).toStrictEqual([1]);
  });
});

describe('runBoundaryGate — the second opinion', () => {
  it('re-asks only rejected above-margin pairs with the conflict prompt', async () => {
    const prompts = stubByPrompt(0.9, (prompt) => (prompt.includes('Alpha') ? 0.1 : 0.9));
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.55), pair(1, 1, 0.6), pair(2, 2, 0.3)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 2, belowPairs: 1, secondOpinion: true, secondOpinionBaseFloor: 0 }),
      0.5,
    );
    const conflicts = prompts.filter((p) => p.includes('CONFLICTS, not similarities'));
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toContain('Alpha');
    expect(conflicts[0]).not.toContain('Beta');
    expect(conflicts[0]).not.toContain('Gamma');
    expect(outcome.secondOpinions).toStrictEqual([{ key: '0:0', score: 0.9, recovered: true }]);
    expect(outcome.report.secondOpinionEvaluated).toBe(1);
    expect(outcome.report.secondOpinionRecovered).toBe(1);
    expect(outcome.report.secondOpinionThreshold).toBe(0.5);
    // The recovered pair keeps its base score: a second opinion is not a promotion.
    expect(outcome.pairs.find((p) => p.rightId === 0)?.probability).toBe(0.55);
  });

  it('leaves the rejection standing on a neutral conflict verdict', async () => {
    const prompts = stubByPrompt(0.5, () => 0.1);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.55)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 1, secondOpinion: true, secondOpinionBaseFloor: 0 }),
      0.5,
    );
    expect(outcome.report.secondOpinionEvaluated).toBe(1);
    expect(outcome.report.secondOpinionRecovered).toBe(0);
    expect(outcome.report.secondOpinionDeclined).toBe(1);
    expect(outcome.report.secondOpinionUnparseable).toBe(0);
    expect(outcome.report.secondOpinionCircuitOpen).toBe(0);
    expect(outcome.report.secondOpinionRequestFailed).toBe(0);
    expect(outcome.secondOpinions).toStrictEqual([
      { key: '0:0', score: 0.5, recovered: false, cause: 'declined' },
    ]);
    expect(outcome.pairs).toStrictEqual([]);
    expect(prompts).toHaveLength(2);
  });

  it('honours the configured second-opinion threshold', async () => {
    stubByPrompt(0.6, () => 0.1);
    const strict = await runBoundaryGate(
      [pair(0, 0, 0.55)],
      { left: NAMED },
      baseConfig({
        pairsPerRun: 1,
        secondOpinion: true,
        secondOpinionThreshold: 0.7,
        secondOpinionBaseFloor: 0,
      }),
      0.5,
    );
    expect(strict.report.secondOpinionRecovered).toBe(0);
    expect(strict.report.secondOpinionThreshold).toBe(0.7);
    expect(strict.pairs).toStrictEqual([]);

    const loose = await runBoundaryGate(
      [pair(0, 0, 0.55)],
      { left: NAMED },
      baseConfig({
        pairsPerRun: 1,
        secondOpinion: true,
        secondOpinionThreshold: 0.6,
        secondOpinionBaseFloor: 0,
      }),
      0.5,
    );
    expect(loose.report.secondOpinionRecovered).toBe(1);
    expect(loose.pairs.map((p) => p.rightId)).toStrictEqual([0]);
  });

  it('does not re-ask when the first pass rejected nothing', async () => {
    const prompts = stubByPrompt(0.9, () => 0.9);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.55)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 1, secondOpinion: true }),
      0.5,
    );
    expect(outcome.report.secondOpinionEvaluated).toBe(0);
    expect(outcome.secondOpinions).toStrictEqual([]);
    expect(prompts).toHaveLength(1);
  });

  it('stops the second opinion at the token budget', async () => {
    const prompts = stubByPrompt(0.9, () => 0.1);
    const pairs = Array.from({ length: 5 }, (_, i) => pair(i, i, 0.6 + i * 0.01));
    const outcome = await runBoundaryGate(
      pairs,
      { left: NAMED },
      baseConfig({
        pairsPerRun: 5,
        secondOpinion: true,
        secondOpinionBaseFloor: 0,
        tokenBudget: 70,
      }),
      0.5,
    );
    // The first pass spent the whole 70-token budget on its five rejects.
    expect(outcome.report.evaluated).toBe(5);
    expect(outcome.report.rejected).toBe(5);
    expect(outcome.report.secondOpinionEvaluated).toBe(0);
    expect(outcome.report.stoppedForBudget).toBe(true);
    expect(prompts).toHaveLength(5);
  });

  it('refuses a second-opinion threshold outside [0, 1]', async () => {
    for (const bad of [-0.1, 1.1, Number.NaN]) {
      await expect(
        runBoundaryGate(
          [pair(0, 0, 0.6)],
          { left: RECORDS },
          baseConfig({ secondOpinion: true, secondOpinionThreshold: bad }),
          0.5,
        ),
      ).rejects.toThrow(/secondOpinionThreshold/);
    }
  });

  it('re-asks only rejections at or above the configured base floor', async () => {
    const prompts = stubByPrompt(0.9, () => 0.1);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6), pair(1, 1, 0.9995), pair(2, 2, 0.55)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 3, secondOpinion: true, secondOpinionBaseFloor: 0.999 }),
      0.5,
    );
    const conflicts = prompts.filter((p) => p.includes('CONFLICTS, not similarities'));
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toContain('Beta');
    expect(conflicts[0]).not.toContain('Alpha');
    expect(conflicts[0]).not.toContain('Gamma');
    // Only the floor-clearing rejection is recovered; the other two stay cut.
    expect(outcome.secondOpinions).toStrictEqual([{ key: '1:1', score: 0.9, recovered: true }]);
    expect(outcome.report.secondOpinionEvaluated).toBe(1);
    expect(outcome.report.secondOpinionRecovered).toBe(1);
    expect(outcome.report.secondOpinionBaseFloor).toBe(0.999);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([1]);
  });

  it('counts a second opinion without usage as costing no tokens', async () => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { messages: { content: string }[] };
      const prompt = body.messages.map((m) => m.content).join('\n');
      if (prompt.includes('CONFLICTS, not similarities')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify({ score: 0.9, reasoning: 'ok' }) } }],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(answer(0.1));
    });
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1, secondOpinion: true, secondOpinionBaseFloor: 0 }),
      0.5,
    );
    expect(outcome.report.secondOpinionRecovered).toBe(1);
    expect(outcome.report.promptTokens).toBe(11);
    expect(outcome.report.completionTokens).toBe(3);
  });

  it('refuses a second-opinion base floor outside [0, 1]', async () => {
    for (const bad of [-0.1, 1.1, Number.NaN]) {
      await expect(
        runBoundaryGate(
          [pair(0, 0, 0.6)],
          { left: RECORDS },
          baseConfig({ secondOpinion: true, secondOpinionBaseFloor: bad }),
          0.5,
        ),
      ).rejects.toThrow(/secondOpinionBaseFloor/);
    }
  });

  it('reports the second-opinion fields as off by default', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer(0.1)));
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );
    expect(outcome.secondOpinions).toStrictEqual([]);
    expect(outcome.report.secondOpinionEvaluated).toBe(0);
    expect(outcome.report.secondOpinionRecovered).toBe(0);
    expect(outcome.report.secondOpinionThreshold).toBe(0.5);
    expect(outcome.report.secondOpinionBaseFloor).toBe(0.999);
    expect(outcome.report.secondOpinionUnparseable).toBe(0);
    expect(outcome.report.secondOpinionCircuitOpen).toBe(0);
    expect(outcome.report.secondOpinionRequestFailed).toBe(0);
    expect(outcome.report.secondOpinionDeclined).toBe(0);
  });

  it('defaults the base floor to 0.999: a weaker rejection is not re-asked', async () => {
    const prompts = stubByPrompt(0.9, () => 0.1);
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6), pair(1, 1, 0.9995)],
      { left: NAMED },
      baseConfig({ pairsPerRun: 2, secondOpinion: true }),
      0.5,
    );
    const conflicts = prompts.filter((p) => p.includes('CONFLICTS, not similarities'));
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toContain('Beta');
    expect(outcome.report.secondOpinionBaseFloor).toBe(0.999);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([1]);
  });
});

/**
 * Answer by endpoint: the reviewer posts to the Zhipu gateway, the first pass
 * and the same-model second opinion to the configured DeepSeek base.
 */
function stubReviewer(
  onReview: (prompt: string) => number,
  onFirst: (prompt: string) => number,
  onSecond: (prompt: string) => number = onReview,
): { reviewer: { url: string; body: Record<string, unknown>; prompt: string }[] } {
  const reviewer: { url: string; body: Record<string, unknown>; prompt: string }[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown> & {
      messages: { content: string }[];
    };
    const prompt = body.messages.map((m) => m.content).join('\n');
    if (url.includes('bigmodel.cn')) {
      reviewer.push({ url: url, body, prompt });
      return Promise.resolve(answer(onReview(prompt)));
    }
    const score = prompt.includes('CONFLICTS, not similarities')
      ? onSecond(prompt)
      : onFirst(prompt);
    return Promise.resolve(answer(score));
  });
  return { reviewer };
}

describe('applyGate — the independent reviewer', () => {
  it('keeps an above-cut pair whose rejection the reviewer overruled, at its base score', () => {
    const pairs = [pair(0, 0, 0.8), pair(1, 1, 0.7), pair(2, 2, 0.65)];
    const verdicts = [
      { key: '0:0', score: 0.1, side: 'above' as const },
      { key: '1:1', score: 0.1, side: 'above' as const },
      { key: '2:2', score: 0.1, side: 'above' as const },
    ];
    const kept = applyGate(pairs, verdicts, 'gate', 0.5, 0.5, 0.9, [], undefined, [
      { key: '0:0', score: 0.9, recovered: true },
      { key: '1:1', score: 0.3, recovered: false },
    ]);
    expect(kept).toStrictEqual([pairs[0]]);
  });

  it('never lets a reviewer recovery lift a below-cut pair or save a beyond rejection', () => {
    const pairs = [pair(0, 0, 0.3), pair(1, 1, 0.95)];
    const verdicts = [
      { key: '0:0', score: 0.1, side: 'below' as const },
      { key: '1:1', score: 0.1, side: 'beyond' as const },
    ];
    const kept = applyGate(pairs, verdicts, 'gate', 0.5, 0.5, 0.9, [], undefined, [
      { key: '0:0', score: 0.95, recovered: true },
      { key: '1:1', score: 0.95, recovered: true },
    ]);
    expect(kept).toStrictEqual([pairs[0]]);
  });
});

describe('runBoundaryGate — the independent reviewer', () => {
  const reviewerConfig = (overrides: Partial<BoundaryGateConfig> = {}): BoundaryGateConfig =>
    baseConfig({ reviewer: true, reviewerApiKey: 'reviewer-key', ...overrides });

  it('asks another vendor only about rejected above-margin pairs, in the conflict framing', async () => {
    const { reviewer } = stubReviewer(
      () => 0.9,
      (prompt) => (prompt.includes('Alpha') ? 0.1 : 0.95),
    );
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.95), pair(1, 1, 0.95), pair(2, 2, 0.3)],
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 2, belowPairs: 1, reviewerBaseFloor: 0 }),
      0.5,
    );
    // One review: Alpha was rejected; Beta was accepted and Gamma is below cut.
    expect(reviewer).toHaveLength(1);
    expect(reviewer[0]!.url).toBe('https://open.bigmodel.cn/api/paas/v4/chat/completions');
    expect(reviewer[0]!.body.model).toBe('glm-4.7-flash');
    expect(reviewer[0]!.body.thinking).toStrictEqual({ type: 'disabled' });
    expect(reviewer[0]!.prompt).toContain('CONFLICTS, not similarities');
    expect(reviewer[0]!.prompt).toContain('name: Alpha');
    expect(reviewer[0]!.prompt).not.toContain('Gamma');
    expect(outcome.reviewerOpinions).toStrictEqual([{ key: '0:0', score: 0.9, recovered: true }]);
    expect(outcome.report.reviewerEvaluated).toBe(1);
    expect(outcome.report.reviewerRecovered).toBe(1);
    expect(outcome.report.reviewerThreshold).toBe(0.5);
    expect(outcome.report.reviewerBaseFloor).toBe(0);
    // The recovered pair keeps its base score and the accepted pair survives;
    // the below-cut pair stays in the list, cut by the threshold as before.
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0, 1, 2]);
    expect(outcome.pairs[0]?.probability).toBe(0.95);
  });

  it('leaves the rejection standing on a neutral review verdict', async () => {
    const { reviewer } = stubReviewer(
      () => 0.5,
      () => 0.1,
    );
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.95)],
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 1 }),
      0.5,
    );
    expect(reviewer).toHaveLength(1);
    expect(outcome.report.reviewerEvaluated).toBe(1);
    expect(outcome.report.reviewerRecovered).toBe(0);
    expect(outcome.report.reviewerDeclined).toBe(1);
    expect(outcome.report.reviewerUnparseable).toBe(0);
    expect(outcome.report.reviewerCircuitOpen).toBe(0);
    expect(outcome.report.reviewerRequestFailed).toBe(0);
    expect(outcome.reviewerOpinions).toStrictEqual([
      { key: '0:0', score: 0.5, recovered: false, cause: 'declined' },
    ]);
    expect(outcome.pairs).toStrictEqual([]);
  });

  it('honours the configured reviewer threshold', async () => {
    stubReviewer(
      () => 0.6,
      () => 0.1,
    );
    const strict = await runBoundaryGate(
      [pair(0, 0, 0.95)],
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 1, reviewerThreshold: 0.7 }),
      0.5,
    );
    expect(strict.report.reviewerRecovered).toBe(0);
    expect(strict.report.reviewerThreshold).toBe(0.7);
    expect(strict.pairs).toStrictEqual([]);

    const loose = await runBoundaryGate(
      [pair(0, 0, 0.95)],
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 1, reviewerThreshold: 0.6 }),
      0.5,
    );
    expect(loose.report.reviewerRecovered).toBe(1);
    expect(loose.pairs.map((p) => p.rightId)).toStrictEqual([0]);
  });

  it('defaults the base floor to 0.9 and reads no weaker rejection', async () => {
    const { reviewer } = stubReviewer(
      () => 0.9,
      () => 0.1,
    );
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.6), pair(1, 1, 0.95)],
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 2 }),
      0.5,
    );
    expect(reviewer).toHaveLength(1);
    expect(reviewer[0]!.prompt.toLowerCase()).toContain('beta');
    expect(outcome.report.reviewerBaseFloor).toBe(0.9);
    expect(outcome.reviewerOpinions).toStrictEqual([{ key: '1:1', score: 0.9, recovered: true }]);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([1]);
  });

  it('does not review a rejection the calibrated policy already overruled', async () => {
    const policy = calibrateGatePolicy([
      ...Array.from({ length: 40 }, (_, i) => ({ base: 0.9995, verdict: 0.05, positive: i < 34 })),
    ]);
    const { reviewer } = stubReviewer(
      () => 0.9,
      () => 0.05,
    );
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.9995)],
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 1, policy }),
      0.5,
    );
    expect(reviewer).toHaveLength(0);
    expect(outcome.report.reviewerEvaluated).toBe(0);
    expect(outcome.report.policyOverruledRejections).toBe(1);
    // The policy kept the pair; that keep is not a reviewer recovery.
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0]);
  });

  it('spares the same-model second opinion a rejection the reviewer recovered', async () => {
    const { reviewer } = stubReviewer(
      (prompt) => (prompt.toLowerCase().includes('alpha') ? 0.95 : 0.2),
      () => 0.1,
      () => 0.95,
    );
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.96), pair(1, 1, 0.96)],
      { left: NAMED },
      reviewerConfig({
        pairsPerRun: 2,
        reviewerBaseFloor: 0,
        secondOpinion: true,
        secondOpinionBaseFloor: 0,
      }),
      0.5,
    );
    expect(reviewer).toHaveLength(2);
    // Alpha recovered by the reviewer; Beta still rejected, so only Beta is re-asked.
    expect(outcome.reviewerOpinions).toStrictEqual([
      { key: '0:0', score: 0.95, recovered: true },
      { key: '1:1', score: 0.2, recovered: false },
    ]);
    expect(outcome.secondOpinions).toStrictEqual([{ key: '1:1', score: 0.95, recovered: true }]);
    expect(outcome.report.reviewerRecovered).toBe(1);
    expect(outcome.report.secondOpinionEvaluated).toBe(1);
    expect(outcome.pairs.map((p) => p.rightId)).toStrictEqual([0, 1]);
  });

  it('counts the reviewer tokens and keeps the free model at zero cost', async () => {
    const outcome = await (async () => {
      const { reviewer } = stubReviewer(
        () => 0.9,
        () => 0.1,
      );
      const result = await runBoundaryGate(
        [pair(0, 0, 0.95)],
        { left: NAMED },
        reviewerConfig({ pairsPerRun: 1 }),
        0.5,
      );
      expect(reviewer).toHaveLength(1);
      return result;
    })();
    // 11 + 3 (first pass) + 11 + 3 (review) tokens. The only bill is the
    // first pass's DeepSeek call: 11 prompt + 3 completion at the 2026-12
    // off-peak Flash rate ($0.15 / $0.60 per 1M) = $0.000003; the free flash
    // review adds its tokens at zero cost.
    expect(outcome.report.promptTokens).toBe(22);
    expect(outcome.report.completionTokens).toBe(6);
    expect(outcome.report.costUSD).toBe(0.000003);
  });

  it('carries the reviewer model, gateway and batching into its own request', async () => {
    const calls: { url: string; body: Record<string, unknown>; prompt: string }[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown> & {
        messages: { content: string }[];
      };
      const prompt = body.messages.map((m) => m.content).join('\n');
      calls.push({ url: url, body, prompt });
      return Promise.resolve(answer(prompt.includes('CONFLICTS') ? 0.9 : 0.1));
    });
    await runBoundaryGate(
      [pair(0, 0, 0.95)],
      { left: NAMED },
      reviewerConfig({
        pairsPerRun: 1,
        reviewerProvider: 'zhipu',
        reviewerModel: 'glm-4.7-flashx',
        reviewerBaseUrl: 'https://review.invalid/v4',
        pairsPerPrompt: 1,
        circuitBreakerThreshold: 2,
      }),
      0.5,
    );
    const review = calls.find((call) => call.prompt.includes('CONFLICTS'));
    // The reviewer's base URL is its own: it never inherits the first pass's.
    expect(review?.url).toBe('https://review.invalid/v4/chat/completions');
    expect(review?.body.model).toBe('glm-4.7-flashx');
    expect(calls[0]!.url).toBe('https://gate.invalid/v1/chat/completions');
  });

  it('falls back to the scorer defaults when no provider or retry settings are given', async () => {
    const { reviewer } = stubReviewer(
      () => 0.9,
      () => 0.1,
    );
    const config: BoundaryGateConfig = {
      apiKey: 'test-key',
      apiBaseUrl: 'https://gate.invalid/v1',
      reviewer: true,
      reviewerApiKey: 'reviewer-key',
      pairsPerRun: 1,
    };
    const outcome = await runBoundaryGate([pair(0, 0, 0.95)], { left: NAMED }, config, 0.5);
    expect(outcome.report.reviewerRecovered).toBe(1);
    expect(reviewer).toHaveLength(1);
  });

  it('counts a reviewer reply without usage as costing no tokens', async () => {
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { messages: { content: string }[] };
      const prompt = body.messages.map((m) => m.content).join('\n');
      if (url.includes('bigmodel.cn')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify({ score: 0.9, reasoning: 'ok' }) } }],
            }),
            { status: 200 },
          ),
        );
      }
      expect(prompt.includes('CONFLICTS, not similarities')).toBe(false);
      return Promise.resolve(answer(0.1));
    });
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.95)],
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 1 }),
      0.5,
    );
    expect(outcome.report.reviewerRecovered).toBe(1);
    expect(outcome.report.promptTokens).toBe(11);
    expect(outcome.report.completionTokens).toBe(3);
  });

  it('stops the reviewer at the token budget', async () => {
    const { reviewer } = stubReviewer(
      () => 0.9,
      () => 0.1,
    );
    const pairs = Array.from({ length: 5 }, (_, i) => pair(i, i, 0.9 + i * 0.01));
    const outcome = await runBoundaryGate(
      pairs,
      { left: NAMED },
      reviewerConfig({ pairsPerRun: 5, tokenBudget: 70 }),
      0.5,
    );
    expect(outcome.report.evaluated).toBe(5);
    expect(outcome.report.reviewerEvaluated).toBe(0);
    expect(outcome.report.stoppedForBudget).toBe(true);
    expect(reviewer).toHaveLength(0);
  });

  it('requires its own API key when enabled', async () => {
    await expect(
      runBoundaryGate([pair(0, 0, 0.95)], { left: RECORDS }, baseConfig({ reviewer: true }), 0.5),
    ).rejects.toThrow(/reviewerApiKey/);
  });

  it('refuses a reviewer on the first pass’s own provider', async () => {
    await expect(
      runBoundaryGate(
        [pair(0, 0, 0.95)],
        { left: RECORDS },
        baseConfig({ reviewer: true, reviewerApiKey: 'k', reviewerProvider: 'deepseek' }),
        0.5,
      ),
    ).rejects.toThrow(/reviewerProvider must differ/);
  });

  it('refuses a reviewer threshold or base floor outside [0, 1]', async () => {
    for (const bad of [-0.1, 1.1, Number.NaN]) {
      await expect(
        runBoundaryGate(
          [pair(0, 0, 0.95)],
          { left: RECORDS },
          reviewerConfig({ reviewerThreshold: bad }),
          0.5,
        ),
      ).rejects.toThrow(/reviewerThreshold/);
      await expect(
        runBoundaryGate(
          [pair(0, 0, 0.95)],
          { left: RECORDS },
          reviewerConfig({ reviewerBaseFloor: bad }),
          0.5,
        ),
      ).rejects.toThrow(/reviewerBaseFloor/);
    }
  });

  it('reports the reviewer fields as off by default', async () => {
    stubReviewer(
      () => 0.9,
      () => 0.1,
    );
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.95)],
      { left: RECORDS },
      baseConfig({ pairsPerRun: 1 }),
      0.5,
    );
    expect(outcome.reviewerOpinions).toStrictEqual([]);
    expect(outcome.report.reviewerEvaluated).toBe(0);
    expect(outcome.report.reviewerRecovered).toBe(0);
    expect(outcome.report.reviewerThreshold).toBe(0.5);
    expect(outcome.report.reviewerBaseFloor).toBe(0.9);
    expect(outcome.report.reviewerUnparseable).toBe(0);
    expect(outcome.report.reviewerCircuitOpen).toBe(0);
    expect(outcome.report.reviewerRequestFailed).toBe(0);
    expect(outcome.report.reviewerDeclined).toBe(0);
  });

  it('records why a neutral re-ask or review did not answer', async () => {
    // A malformed 200 reply from the second opinion is unparseable, and a 500
    // from the reviewer is a failed request: both abstain and keep the first
    // rejection, but the report now tells them apart from a declined read.
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url.includes('bigmodel.cn')) {
        return Promise.resolve(new Response('boom', { status: 500 }));
      }
      const body = JSON.parse(String(init.body)) as { messages: { content: string }[] };
      const prompt = body.messages.map((m) => m.content).join('\n');
      if (prompt.includes('CONFLICTS, not similarities')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              choices: [{ message: { content: 'not json' } }],
              usage: { prompt_tokens: 11, completion_tokens: 3 },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(answer(0.1));
    });
    const outcome = await runBoundaryGate(
      [pair(0, 0, 0.95)],
      { left: RECORDS },
      reviewerConfig({ pairsPerRun: 1, secondOpinion: true, secondOpinionBaseFloor: 0 }),
      0.5,
    );
    expect(outcome.pairs).toStrictEqual([]);
    expect(outcome.secondOpinions).toStrictEqual([
      { key: '0:0', score: 0.5, recovered: false, cause: 'unparseable' },
    ]);
    expect(outcome.reviewerOpinions).toStrictEqual([
      { key: '0:0', score: 0.5, recovered: false, cause: 'requestFailed' },
    ]);
    expect(outcome.report.secondOpinionUnparseable).toBe(1);
    expect(outcome.report.reviewerRequestFailed).toBe(1);
    expect(outcome.report.reviewerDeclined).toBe(0);
  });

  it('records the circuit breaker as the cause of a neutral review', async () => {
    vi.stubGlobal('fetch', (url: string) => {
      if (url.includes('bigmodel.cn')) {
        return Promise.resolve(new Response('boom', { status: 500 }));
      }
      return Promise.resolve(answer(0.1));
    });
    const pairs = Array.from({ length: 6 }, (_, i) => pair(i, i, 0.95));
    const outcome = await runBoundaryGate(
      pairs,
      { left: NAMED },
      reviewerConfig({
        pairsPerRun: 6,
        circuitBreakerThreshold: 1,
        reviewerBaseFloor: 0,
      }),
      0.5,
    );
    expect(outcome.reviewerOpinions).toHaveLength(6);
    expect(outcome.reviewerOpinions.map((opinion) => opinion.cause)).toStrictEqual([
      'requestFailed',
      'requestFailed',
      'requestFailed',
      'requestFailed',
      'requestFailed',
      'circuitOpen',
    ]);
    expect(outcome.report.reviewerRequestFailed).toBe(5);
    expect(outcome.report.reviewerCircuitOpen).toBe(1);
    expect(outcome.report.reviewerRecovered).toBe(0);
  });
});

describe('anchored gate prompt', () => {
  const CARD = 'Same company when the domain and the registered name agree.';

  it('forwards the anchored style and the identity card to the scorer', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body ?? '{}')) as {
        messages: { content: string }[];
      };
      prompts.push(body.messages.map((message) => message.content).join('\n'));
      return Promise.resolve(answer(0.85));
    });
    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.9)],
      { left: RECORDS },
      baseConfig({ promptStyle: 'anchored', identityCard: CARD, pairsPerRun: 1 }),
      0.5,
    );
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(CARD);
    expect(prompts[0]).toContain('Score: 1 = same entity under the identity card');
    expect(outcome.verdicts).toHaveLength(1);
    expect(outcome.verdicts[0]?.score).toBe(0.85);
    expect(outcome.report.promptTokens).toBe(11);
  });

  it('applies the card without an explicit style: a card is a request for anchored', async () => {
    const prompts: string[] = [];
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body ?? '{}')) as {
        messages: { content: string }[];
      };
      prompts.push(body.messages.map((message) => message.content).join('\n'));
      return Promise.resolve(answer(0.85));
    });
    const outcome = await runBoundaryGate(
      [pair(0, 1, 0.9)],
      { left: RECORDS },
      baseConfig({ identityCard: CARD, pairsPerRun: 1 }),
      0.5,
    );
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(CARD);
    expect(prompts[0]).not.toContain('Are these the same entity?');
    expect(outcome.verdicts[0]?.score).toBe(0.85);
  });

  it('rejects an anchored gate without an identity card before any request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(
      runBoundaryGate(
        [pair(0, 1, 0.9)],
        { left: RECORDS },
        baseConfig({ promptStyle: 'anchored', pairsPerRun: 1 }),
        0.5,
      ),
    ).rejects.toThrow(/identityCard is required/);
    await expect(
      runBoundaryGate(
        [pair(0, 1, 0.9)],
        { left: RECORDS },
        baseConfig({ promptStyle: 'anchored', identityCard: '  ', pairsPerRun: 1 }),
        0.5,
      ),
    ).rejects.toThrow(/identityCard is required/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
