/**
 * Branch coverage for the LLM scorer's operational paths: circuit-breaker
 * cooldown, explicit resets, logger plumbing, pairs that carry no
 * `probability` and token-cost reporting.
 *
 * `fetch` is replaced per test — it is the only process boundary involved.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  calibrateThreshold,
  estimateLLMCost,
  scoreWithLLM,
  resetCircuitBreaker,
} from '../../llm/scorer.js';
import type { ScoredPair } from '../../types/core.js';
import type { ILogger } from '../../interfaces/ILogger.js';

const RECORDS = [
  { name: 'Ann Lee', city: 'Paris' },
  { name: 'Ann Li', city: 'Paris' },
];

const CONFIG = {
  candidateLo: 0.3,
  candidateHi: 0.7,
  apiKey: 'k',
  circuitBreakerThreshold: 2,
  circuitBreakerCooldownMs: 60_000,
  maxRetries: 0,
};

function alwaysFail(): void {
  vi.stubGlobal('fetch', () => new Response('down', { status: 500 }));
}

function alwaysSucceed(content = '{"score":0.9,"reasoning":"same person"}'): void {
  vi.stubGlobal(
    'fetch',
    () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
        { status: 200 },
      ),
  );
}

function collector(): ILogger & { warnings: string[] } {
  const warnings: string[] = [];
  return {
    warnings,
    debug: () => undefined,
    info: () => undefined,
    warn: (message: string) => {
      warnings.push(message);
    },
    error: () => undefined,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetCircuitBreaker();
});

const boundary: ScoredPair[] = [{ leftId: 0, rightId: 1, score: 0.5, probability: 0.5 }];

describe('circuit breaker lifecycle', () => {
  it('returns neutral scores once tripped, and logs the decision', async () => {
    alwaysFail();
    const logger = collector();
    await scoreWithLLM(boundary, RECORDS, CONFIG, logger);
    await scoreWithLLM(boundary, RECORDS, CONFIG, logger);

    const neutral = await scoreWithLLM(boundary, RECORDS, CONFIG, logger);
    expect(neutral[0]!.llmScore).toBe(0.5);
    expect(neutral[0]!.reasoning).toMatch(/circuit breaker open/);
    expect(logger.warnings.some((w) => w.includes('circuit breaker'))).toBe(true);
  });

  it('half-opens again after the cooldown elapses', async () => {
    alwaysFail();
    await scoreWithLLM(boundary, RECORDS, CONFIG);
    await scoreWithLLM(boundary, RECORDS, CONFIG);

    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.now() + 120_000));
    alwaysSucceed();
    const results = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(results[0]!.llmScore).toBe(0.9);
    vi.useRealTimers();
  });

  it('resets a single provider key without clearing the others', async () => {
    const scoped = { ...CONFIG, apiBaseUrl: 'http://scoped.test/v1', model: 'scoped-model' };
    alwaysFail();
    await scoreWithLLM(boundary, RECORDS, scoped);
    await scoreWithLLM(boundary, RECORDS, scoped);
    expect((await scoreWithLLM(boundary, RECORDS, scoped))[0]!.llmScore).toBe(0.5);

    resetCircuitBreaker('http://scoped.test/v1:scoped-model');

    alwaysSucceed();
    const results = await scoreWithLLM(boundary, RECORDS, scoped);
    expect(results[0]!.llmScore).toBe(0.9);
  });
});

describe('pair scoring details', () => {
  it('falls back to the raw score when probability is absent', async () => {
    alwaysSucceed();
    const scored = await scoreWithLLM([{ leftId: 0, rightId: 1, score: 0.5 }], RECORDS, CONFIG);
    expect(scored[0]!.originalScore).toBe(0.5);
  });

  it('reports per-pair token cost when the provider returns usage', async () => {
    alwaysSucceed();
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(scored[0]!.cost?.promptTokens).toBe(10);
    expect(scored[0]!.cost?.completionTokens).toBe(5);
    expect(scored[0]!.cost?.costUSD).toBeGreaterThanOrEqual(0);
  });

  it('surfaces a provider error as an explanatory neutral verdict', async () => {
    alwaysFail();
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(scored[0]!.llmScore).toBe(0.5);
    expect(scored[0]!.reasoning).toMatch(/LLM error/);
  });

  it('returns an empty list when no pair falls in the review window', async () => {
    alwaysSucceed();
    const scored = await scoreWithLLM(
      [{ leftId: 0, rightId: 1, score: 0.99, probability: 0.99 }],
      RECORDS,
      CONFIG,
    );
    expect(scored).toStrictEqual([]);
  });
});

describe('provider response handling', () => {
  function stubBody(body: unknown, status = 200): void {
    vi.stubGlobal('fetch', () => new Response(JSON.stringify(body), { status }));
  }

  it('falls back to a neutral verdict when the provider omits choices', async () => {
    stubBody({});
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(scored[0]!.llmScore).toBe(0.5);
    expect(scored[0]!.reasoning).toBe('no response');
  });

  it('treats a reply with no numeric score as unparseable, not as a rejection', async () => {
    stubBody({ choices: [{ message: { content: '{"reasoning":"looks similar"}' } }] });
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    // Coercing a missing score yields NaN; every `>= threshold` test is false
    // for NaN, so the pair would be dropped by a model that never answered.
    expect(scored[0]!.llmScore).toBe(0.5);
    expect(scored[0]!.reasoning).toContain('failed to parse');
  });

  it('treats a string score as unparseable rather than coercing it', async () => {
    stubBody({ choices: [{ message: { content: '{"score":"0.9","reasoning":"same"}' } }] });
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(scored[0]!.llmScore).toBe(0.5);
    expect(scored[0]!.reasoning).toContain('failed to parse');
  });

  it('reads no more pairs at once than the configured batch size', async () => {
    const peakConcurrency = async (batchSize: number): Promise<number> => {
      let inFlight = 0;
      let peak = 0;
      vi.stubGlobal('fetch', async () => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await Promise.resolve();
        inFlight--;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"score":0.9,"reasoning":"same"}' } }],
          }),
          { status: 200 },
        );
      });
      const many: ScoredPair[] = Array.from({ length: 6 }, (_, i) => ({
        leftId: i,
        rightId: i + 1,
        score: 0.5,
        probability: 0.5,
      }));
      await scoreWithLLM(many, RECORDS, { ...CONFIG, batchSize, maxRetries: 0 });
      return peak;
    };

    // The setting is the concurrency window: a documented knob that nothing
    // reads is worse than no knob, because it looks like back-pressure.
    expect(await peakConcurrency(2)).toBe(2);
    expect(await peakConcurrency(4)).toBe(4);
  });

  it('states why a verdict is neutral instead of leaving it to the prose', async () => {
    // The cause travels as a field: a caller that gates on verdicts has to tell
    // a truncated reply from an open circuit from a failed request, and matching
    // on message text makes a reworded message a behaviour change.
    // Its own breaker key, so the failures below cannot be decided by another
    // test's state — the breaker is keyed by base URL and model.
    const scoped = { ...CONFIG, apiBaseUrl: 'https://neutral-cause.invalid/v1' };

    stubBody({ choices: [{ message: { content: 'not json' } }] });
    const unparseable = await scoreWithLLM(boundary, RECORDS, scoped);
    expect(unparseable[0]!.neutralCause).toBe('unparseable');

    stubBody({ choices: [{ message: { content: '{"reasoning":"no score"}' } }] });
    const noScore = await scoreWithLLM(boundary, RECORDS, scoped);
    expect(noScore[0]!.neutralCause).toBe('unparseable');

    alwaysFail();
    const failed = await scoreWithLLM(boundary, RECORDS, scoped);
    expect(failed[0]!.neutralCause).toBe('requestFailed');
    // The second failure reaches the threshold, so the third call finds the
    // breaker open before it ever builds a request.
    await scoreWithLLM(boundary, RECORDS, scoped);
    const opened = await scoreWithLLM(boundary, RECORDS, scoped);
    expect(opened[0]!.neutralCause).toBe('circuitOpen');

    alwaysSucceed('{"score":0.5,"reasoning":"genuinely unsure"}');
    resetCircuitBreaker();
    const declined = await scoreWithLLM(boundary, RECORDS, scoped);
    // A model that answers 0.5 has not failed; it declined, and the field says
    // nothing, which is how the gate reads "the model's own neutral".
    expect(declined[0]!.neutralCause).toBeUndefined();
    expect(declined[0]!.llmScore).toBe(0.5);
  });

  it('accepts a JSON body without a reasoning field', async () => {
    stubBody({ choices: [{ message: { content: '{"score":0.8}' } }] });
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(scored[0]!.llmScore).toBe(0.8);
    expect(scored[0]!.reasoning).toBe('no reasoning provided');
  });

  it('strips markdown fences before parsing', async () => {
    stubBody({
      choices: [{ message: { content: '```json\n{"score":0.7,"reasoning":"ok"}\n```' } }],
    });
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(scored[0]!.llmScore).toBe(0.7);
  });

  it('degrades gracefully on an unparsable body and keeps the cost report', async () => {
    const logger = collector();
    stubBody({
      choices: [{ message: { content: 'not json at all' } }],
      usage: { prompt_tokens: 7, completion_tokens: 3 },
    });
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG, logger);
    expect(scored[0]!.llmScore).toBe(0.5);
    expect(scored[0]!.reasoning).toMatch(/failed to parse/);
    expect(scored[0]!.cost?.promptTokens).toBe(7);
    expect(logger.warnings.some((w) => w.includes('parse failed'))).toBe(true);
  });

  it('does not retry an authentication failure', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', () => {
      calls++;
      return new Response('forbidden', { status: 403 });
    });
    const scored = await scoreWithLLM(boundary, RECORDS, { ...CONFIG, maxRetries: 3 });
    expect(calls).toBe(1);
    expect(scored[0]!.reasoning).toMatch(/LLM error/);
  });

  it('retries a transient failure and logs the backoff', async () => {
    const logger = collector();
    let calls = 0;
    vi.stubGlobal('fetch', () => {
      calls++;
      return calls === 1
        ? new Response('busy', { status: 503 })
        : new Response(
            JSON.stringify({
              choices: [{ message: { content: '{"score":0.6,"reasoning":"second try"}' } }],
            }),
            { status: 200 },
          );
    });
    const scored = await scoreWithLLM(
      boundary,
      RECORDS,
      {
        ...CONFIG,
        maxRetries: 2,
        retryBaseMs: 0,
      },
      logger,
    );
    expect(scored[0]!.llmScore).toBe(0.6);
    expect(calls).toBe(2);
    expect(logger.warnings.some((w) => w.includes('retrying'))).toBe(true);
  });

  it('wraps a non-Error rejection into an explanatory verdict', async () => {
    // Libraries may reject with a bare string; the verdict must stay readable.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    vi.stubGlobal('fetch', () => Promise.reject('socket hang up'));
    const scored = await scoreWithLLM(boundary, RECORDS, CONFIG);
    expect(scored[0]!.llmScore).toBe(0.5);
    expect(scored[0]!.reasoning).toContain('socket hang up');
  });
});

describe('batching across the circuit breaker', () => {
  it('degrades the remaining batches once the breaker trips mid-run', async () => {
    alwaysFail();
    // Six boundary pairs split into two batches; the first batch alone trips
    // the breaker (threshold 2), so the second never reaches the provider.
    const many: ScoredPair[] = Array.from({ length: 6 }, (_, i) => ({
      leftId: i,
      rightId: i + 1,
      score: 0.5,
    }));
    const scored = await scoreWithLLM(many, RECORDS, CONFIG);
    expect(scored).toHaveLength(6);
    // Pair ids past the record list still get a prompt (empty record side).
    expect(scored.some((s) => s.reasoning.includes('circuit breaker'))).toBe(true);
  });
});

describe('calibrateThreshold', () => {
  const scores = [
    { leftId: 0, rightId: 1, originalScore: 0.9, llmScore: 0.9, reasoning: 'x' },
    { leftId: 1, rightId: 2, originalScore: 0.2, llmScore: 0.2, reasoning: 'y' },
  ];

  it('maps ids through the provided lists and falls back to the raw id', () => {
    // left id resolves through the list ('a'), right id through the fallback ('1').
    const curve = calibrateThreshold(scores, new Set(['a|1']), ['a'], []);
    expect(curve.curve).toHaveLength(17);
    expect(curve.optimalThreshold).toBeGreaterThan(0);
    // 0.9 qualifies under every threshold; the ground-truth key resolves
    // through the id list, so the curve finds a true positive.
    expect(curve.curve.some((p) => p.truePositives === 1)).toBe(true);
  });

  it('reports zero recall when there is no ground truth', () => {
    const curve = calibrateThreshold(scores, new Set<string>(), [], []);
    expect(curve.optimalF1).toBe(0);
    expect(curve.curve.every((p) => p.recall === 0)).toBe(true);
  });
});

describe('cost estimation', () => {
  it('scales with pair count and field width, and prices per provider', () => {
    const estimate = estimateLLMCost(1000, 8);
    expect(estimate.estimatedPromptTokens).toBe(1000 * (50 + 2 * 8 * 8));
    expect(estimate.estimatedCompletionTokens).toBe(20_000);
    // Ollama is local: no per-token price.
    expect(estimateLLMCost(1000, 8, 'ollama').estimatedCostUSD).toBe(0);
    expect(estimate.estimatedCostUSD).toBeGreaterThan(0);
  });

  it('prices a DeepSeek model id off the current rate card, not the vendor fallback', () => {
    // deepseek-v4-pro is 4.4x input / 3.3x output of the Flash family; a
    // provider-level table would price both as Flash and understate a Pro run.
    const flash = estimateLLMCost(1000, 8, 'deepseek', 'deepseek-flash');
    const pro = estimateLLMCost(1000, 8, 'deepseek', 'deepseek-v4-pro');
    const legacy = estimateLLMCost(1000, 8, 'deepseek', 'deepseek-chat');
    expect(legacy.estimatedCostUSD).toBe(flash.estimatedCostUSD);
    expect(pro.estimatedCostUSD).toBeGreaterThan(flash.estimatedCostUSD * 3);
  });
});

describe('pairs without a probability', () => {
  it('carries the raw score through the circuit-open verdict', async () => {
    alwaysFail();
    const noProb: ScoredPair[] = [{ leftId: 0, rightId: 1, score: 0.5 }];
    await scoreWithLLM(noProb, RECORDS, CONFIG);
    await scoreWithLLM(noProb, RECORDS, CONFIG);
    const verdict = await scoreWithLLM(noProb, RECORDS, CONFIG);
    expect(verdict[0]!.originalScore).toBe(0.5);
    expect(verdict[0]!.reasoning).toMatch(/circuit breaker/);
  });
});
