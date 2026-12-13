/**
 * Branch coverage for the LLM scorer's operational paths: circuit-breaker
 * cooldown, explicit resets, logger plumbing, pairs that carry no
 * `probability`, token-cost reporting and the two-stage hybrid filter.
 *
 * `fetch` is replaced per test — it is the only process boundary involved.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  calibrateThreshold,
  estimateLLMCost,
  scoreWithLLM,
  scoreWithLLMHybrid,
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

describe('hybrid scoring', () => {
  const hybrid = { ...CONFIG, topK: 1, minCandidateScore: 0.4 };
  const pairs: ScoredPair[] = [
    { leftId: 0, rightId: 1, score: 0.6, probability: 0.6 },
    { leftId: 1, rightId: 0, score: 0.45, probability: 0.45 },
    { leftId: 0, rightId: 0, score: 0.1, probability: 0.1 },
  ];

  it('sends only the top-K qualifying pairs to the model', async () => {
    alwaysSucceed();
    const scored = await scoreWithLLMHybrid(pairs, RECORDS, hybrid);
    // Every input pair is returned; only the reranked one carries an LLM score.
    expect(scored).toHaveLength(pairs.length);
    expect(scored.filter((s) => s.llmScore === 0.9)).toHaveLength(1);
  });

  it('keeps pairs below the candidate floor untouched', async () => {
    alwaysSucceed();
    const scored = await scoreWithLLMHybrid(pairs, RECORDS, { ...hybrid, topK: 10 });
    const untouched = scored.find((s) => s.leftId === 0 && s.rightId === 0);
    if (untouched) expect(untouched.llmScore).toBe(untouched.originalScore);
  });

  it('returns neutral verdicts when the breaker is open', async () => {
    alwaysFail();
    const logger = collector();
    await scoreWithLLMHybrid(pairs, RECORDS, hybrid, logger);
    const scored = await scoreWithLLMHybrid(pairs, RECORDS, hybrid, logger);
    // The rerank candidate degrades to a neutral verdict instead of a score.
    expect(scored.some((s) => s.llmScore === 0.5)).toBe(true);
    expect(logger.warnings.length).toBeGreaterThan(0);
  });

  it('rejects a missing api key', async () => {
    await expect(scoreWithLLMHybrid(pairs, RECORDS, { ...hybrid, apiKey: '' })).rejects.toThrow(
      /apiKey/,
    );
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

describe('hybrid defaults', () => {
  it('applies the default top-K and floor, returning originals when nothing qualifies', async () => {
    alwaysSucceed();
    const weak: ScoredPair[] = [
      { leftId: 0, rightId: 1, score: 0.05 },
      { leftId: 1, rightId: 0, score: 0.1, probability: 0.1 },
    ];
    const scored = await scoreWithLLMHybrid(weak, RECORDS, CONFIG);
    expect(scored).toHaveLength(2);
    expect(scored.every((s) => s.reasoning.includes('no candidates qualified'))).toBe(true);
    expect(scored[0]!.originalScore).toBe(0.05);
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

  it('keeps the raw score for hybrid pairs left below the floor', async () => {
    alwaysSucceed();
    const mixed: ScoredPair[] = [
      { leftId: 0, rightId: 1, score: 0.6, probability: 0.6 },
      { leftId: 1, rightId: 0, score: 0.05 },
    ];
    const scored = await scoreWithLLMHybrid(mixed, RECORDS, { ...CONFIG, topK: 1 });
    const below = scored.find((s) => s.rightId === 0);
    expect(below?.originalScore).toBe(0.05);
    expect(below?.llmScore).toBe(0.05);
  });
});
