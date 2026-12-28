// Tests for the rule-distillation arm: flag parsing, near-duplicate
// selection, the design call (at the fetch boundary) and local execution.

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  applyRuleDistillation,
  ruleDistillOptionsFromFlags,
  selectNearDuplicatePairs,
} from '../lib/rule-distill-arm.js';
import {
  renderTgtmMarkdown,
  TGTM_EDITION,
  TGTM_PAIRS_URL,
  TGTM_PUBLISHED_METHODS,
  bestTgtmCut,
  summariseTgtmScoring,
  type TgtmBoardReport,
  type TgtmScoredPair,
} from '../suites/tgtm-company.js';
import { renderPairwiseMarkdown } from '../suites/pairwise-board.js';

const POLICY = {
  identityCard: 'Same company when the domain and the name agree.',
  rules: [
    {
      when: [{ field: 'domain', comparator: 'exact', operator: '>=', threshold: 1 }],
      verdict: 'match',
      confidence: 0.97,
    },
    {
      when: [{ field: '@base', comparator: 'score', operator: '>=', threshold: 0.8 }],
      verdict: 'no_match',
      confidence: 0.9,
    },
  ],
  defaultVerdict: 'pass',
  defaultConfidence: 0.5,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function logOddsBlend(base: number, ruleProbability: number): number {
  const baseLogit = Math.log(base / (1 - base));
  const ruleLogit = Math.log(ruleProbability / (1 - ruleProbability));
  return 1 / (1 + Math.exp(-(baseLogit + ruleLogit)));
}

function blendMetrics(f1: number) {
  return {
    bestF1: f1,
    bestPrecision: f1,
    bestRecall: f1,
    f1AtHalf: f1,
    precisionAtHalf: f1,
    recallAtHalf: f1,
  };
}

function reader(flags: Record<string, string>): (name: string) => string | undefined {
  return (name) => flags[name];
}

describe('ruleDistillOptionsFromFlags', () => {
  it('returns undefined when absent or explicitly disabled', () => {
    expect(ruleDistillOptionsFromFlags(reader({}), {})).toBeUndefined();
    expect(ruleDistillOptionsFromFlags(reader({ 'rule-distill': 'false' }), {})).toBeUndefined();
    expect(ruleDistillOptionsFromFlags(reader({ 'rule-distill': '0' }), {})).toBeUndefined();
    expect(ruleDistillOptionsFromFlags(reader({ 'rule-distill': 'no' }), {})).toBeUndefined();
  });

  it('rejects unknown switches, providers and missing keys', () => {
    expect(() => ruleDistillOptionsFromFlags(reader({ 'rule-distill': 'maybe' }), {})).toThrow(
      /true\/false/,
    );
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-provider': 'openai' }),
        {},
      ),
    ).toThrow(/deepseek or zhipu/);
    expect(() => ruleDistillOptionsFromFlags(reader({ 'rule-distill': '1' }), {})).toThrow(
      /DEEPSEEK_API_KEY is required/,
    );
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-provider': 'zhipu' }),
        { DEEPSEEK_API_KEY: 'ds' },
      ),
    ).toThrow(/ZHIPU_API_KEY is required/);
  });

  it('reads defaults and overrides', () => {
    expect(
      ruleDistillOptionsFromFlags(reader({ 'rule-distill': '1' }), { DEEPSEEK_API_KEY: 'ds' }),
    ).toEqual({
      apiKey: 'ds',
      provider: 'deepseek',
      model: 'deepseek-chat',
    });
    expect(
      ruleDistillOptionsFromFlags(
        reader({
          'rule-distill': 'yes',
          'rule-distill-provider': 'zhipu',
          'rule-distill-model': 'glm-4.7',
          'rule-distill-base-url': 'https://example.invalid/v1',
          'rule-distill-records': '50',
          'rule-distill-pairs': '10',
          'rule-distill-seed': '0',
          'rule-distill-max-tokens': '500',
        }),
        { ZHIPU_API_KEY: 'zp' },
      ),
    ).toEqual({
      apiKey: 'zp',
      provider: 'zhipu',
      model: 'glm-4.7',
      baseUrl: 'https://example.invalid/v1',
      maxRecords: 50,
      maxPairs: 10,
      seed: 0,
      maxTokens: 500,
    });
  });

  it('reads the rule blend flag and rejects unknown blends', () => {
    expect(
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-blend': 'monotone' }),
        { DEEPSEEK_API_KEY: 'ds' },
      )?.blend,
    ).toBe('monotone');
    expect(
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-blend': ' override ' }),
        { DEEPSEEK_API_KEY: 'ds' },
      )?.blend,
    ).toBe('override');
    expect(
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-blend': 'logodds' }),
        { DEEPSEEK_API_KEY: 'ds' },
      )?.blend,
    ).toBe('logodds');
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-blend': 'softmax' }),
        { DEEPSEEK_API_KEY: 'ds' },
      ),
    ).toThrow(/override, monotone or logodds/);
  });

  it('reads projection flags and rejects an empty field allowlist', () => {
    expect(
      ruleDistillOptionsFromFlags(
        reader({
          'rule-distill': '1',
          'rule-distill-fields': ' name, domain ',
          'rule-distill-max-value-chars': '40',
          'rule-distill-max-payload-chars': '5000',
        }),
        { DEEPSEEK_API_KEY: 'ds' },
      ),
    ).toEqual({
      apiKey: 'ds',
      provider: 'deepseek',
      model: 'deepseek-chat',
      fields: ['name', 'domain'],
      maxValueChars: 40,
      maxPayloadChars: 5000,
    });
    expect(() =>
      ruleDistillOptionsFromFlags(reader({ 'rule-distill': '1', 'rule-distill-fields': '' }), {
        DEEPSEEK_API_KEY: 'ds',
      }),
    ).toThrow(/at least one field/);
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-fields': 'name,,' }),
        { DEEPSEEK_API_KEY: 'ds' },
      ),
    ).toThrow(/at least one field/);
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-max-value-chars': '0' }),
        { DEEPSEEK_API_KEY: 'ds' },
      ),
    ).toThrow(/positive integer/);
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-max-payload-chars': '1.5' }),
        { DEEPSEEK_API_KEY: 'ds' },
      ),
    ).toThrow(/positive integer/);
  });

  it('validates numeric overrides', () => {
    const env = { DEEPSEEK_API_KEY: 'ds' };
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-records': '0' }),
        env,
      ),
    ).toThrow(/positive integer/);
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-pairs': '1.5' }),
        env,
      ),
    ).toThrow(/positive integer/);
    expect(() =>
      ruleDistillOptionsFromFlags(
        reader({ 'rule-distill': '1', 'rule-distill-max-tokens': '-1' }),
        env,
      ),
    ).toThrow(/positive integer/);
    expect(() =>
      ruleDistillOptionsFromFlags(reader({ 'rule-distill': '1', 'rule-distill-seed': '-3' }), env),
    ).toThrow(/non-negative integer/);
    expect(() =>
      ruleDistillOptionsFromFlags(reader({ 'rule-distill': '1', 'rule-distill-seed': 'x' }), env),
    ).toThrow(/non-negative integer/);
  });
});

describe('selectNearDuplicatePairs', () => {
  it('picks the closest pairs first and respects the limit', () => {
    const left = [
      { name: 'alpha beta' },
      { name: 'gamma delta' },
      { name: 'alpha beta gamma' },
      {},
    ];
    const right = [
      { name: 'alpha beta' },
      { name: 'omega sigma' },
      { name: 'alpha beta gamma' },
      { name: 'anything' },
    ];
    const picked = selectNearDuplicatePairs(left, right, 2, 7);
    expect(picked).toHaveLength(2);
    expect(picked[0]).toEqual({ left: left[0], right: right[0] });
    expect(picked[1]).toEqual({ left: left[2], right: right[2] });
  });

  it('samples a bounded pool on large boards', () => {
    const left = Array.from({ length: 2001 }, (_, index) => ({ name: `record ${index}` }));
    const right = Array.from({ length: 2001 }, (_, index) => ({ name: `record ${index}` }));
    const picked = selectNearDuplicatePairs(left, right, 5, 11);
    expect(picked).toHaveLength(5);
    for (const pair of picked) {
      expect(pair.left).toEqual(pair.right);
    }
  });
});

describe('applyRuleDistillation', () => {
  it('runs one design call and evaluates the policy locally', async () => {
    const calls: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
      calls.push({ url, body });
      return Promise.resolve(
        new Response(
          JSON.stringify({
            model: 'deepseek-chat',
            choices: [{ message: { content: JSON.stringify(POLICY) }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 1000, completion_tokens: 120 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    const left = [
      { name: 'Alpha Corp', domain: 'alpha.example' },
      { name: 'Beta Ltd', domain: 'beta.example' },
      { name: 'Gamma Inc', domain: 'gamma.example' },
    ];
    const right = [
      { name: 'Alpha Corp', domain: 'alpha.example' },
      { name: 'Beta Limited', domain: 'other.example' },
      { name: 'Unrelated', domain: 'nothing.example' },
    ];
    const outcome = await applyRuleDistillation(left, right, [0.2, 0.85, 0.5], {
      apiKey: 'test-key',
      seed: 3,
      maxRecords: 6,
      maxPairs: 3,
    });
    expect(calls).toHaveLength(1);
    const request = calls[0]!.body as { messages: { content: string }[] };
    expect(request.messages[0]!.content).not.toContain('Alpha');
    expect(outcome.reading.blend).toBe('logodds');
    expect(outcome.probabilities[0]).toBeCloseTo(logOddsBlend(0.2, 0.97), 12);
    expect(outcome.probabilities[1]).toBeCloseTo(logOddsBlend(0.85, 0.1), 12);
    expect(outcome.probabilities[2]).toBe(0.5);
    expect(outcome.evaluations.map((entry) => entry.verdict)).toEqual([
      'match',
      'no_match',
      'pass',
    ]);
    expect(outcome.blends.override.probabilities).toEqual([0.97, 0.09999999999999998, 0.5]);
    expect(outcome.blends.monotone.probabilities).toEqual([0.97, 0.09999999999999998, 0.5]);
    expect(outcome.reading.provider).toBe('deepseek');
    expect(outcome.reading.model).toBe('deepseek-chat');
    expect(outcome.reading.rules).toBe(2);
    expect(outcome.reading.conditions).toBe(2);
    expect(outcome.reading.firedPairs).toBe(2);
    expect(outcome.reading.firedMatch).toBe(1);
    expect(outcome.reading.firedNoMatch).toBe(1);
    expect(outcome.reading.passedPairs).toBe(1);
    expect(outcome.reading.ruleHits).toEqual([1, 1]);
    expect(outcome.reading.ruleLines).toHaveLength(2);
    expect(outcome.reading.designRecords).toBe(5);
    expect(outcome.reading.designPairs).toBe(3);
    expect(outcome.reading.promptTokens).toBe(1000);
    expect(outcome.reading.completionTokens).toBe(120);
    expect(outcome.reading.costUSD).toBeGreaterThan(0);
    expect(outcome.reading.policy).toEqual(outcome.policy);
  });

  it('applies a default non-pass verdict when no rule fires', async () => {
    vi.stubGlobal('fetch', () => {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            model: 'glm-4.7-flash',
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    identityCard: 'card',
                    rules: [
                      {
                        when: [
                          { field: 'never', comparator: 'exact', operator: '>=', threshold: 1 },
                        ],
                        verdict: 'match',
                        confidence: 0.9,
                      },
                    ],
                    defaultVerdict: 'no_match',
                    defaultConfidence: 0.8,
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    const outcome = await applyRuleDistillation(
      [{ a: 'x' }, { a: 'y' }],
      [{ a: 'x' }, { a: 'y' }],
      [0.6, 0.6],
      { apiKey: 'zp', provider: 'zhipu', model: 'glm-4.7-flash' },
    );
    expect(outcome.probabilities[0]).toBeCloseTo(logOddsBlend(0.6, 0.2), 12);
    expect(outcome.probabilities[1]).toBeCloseTo(logOddsBlend(0.6, 0.2), 12);
    expect(outcome.blends.override.probabilities[0]).toBeCloseTo(0.2, 12);
    expect(outcome.blends.monotone.probabilities[0]).toBeCloseTo(0.2, 12);
    expect(outcome.reading.firedPairs).toBe(2);
    expect(outcome.reading.firedNoMatch).toBe(2);
    expect(outcome.reading.passedPairs).toBe(0);
    expect(outcome.reading.ruleHits).toEqual([0]);
  });

  it('keeps a stronger base score under monotone blending and reports override alongside', async () => {
    vi.stubGlobal('fetch', () => {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            model: 'deepseek-chat',
            choices: [{ message: { content: JSON.stringify(POLICY) } }],
            usage: { prompt_tokens: 20, completion_tokens: 10 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    const left = [
      { name: 'Alpha Corp', domain: 'alpha.example' },
      { name: 'Alpha Corp', domain: 'alpha.example' },
    ];
    const right = [
      { name: 'Alpha Corp', domain: 'alpha.example' },
      { name: 'Alpha Corp', domain: 'beta.example' },
    ];
    // base 0.999 already exceeds the match rule's 0.97 confidence; base 0.7
    // sits below the no_match rule's 0.9 confidence on @base >= 0.8? 0.7 < 0.8
    // passes to the base. A base of 0.85 hits the no_match rule and drops.
    const outcome = await applyRuleDistillation(left, right, [0.999, 0.85], {
      apiKey: 'test-key',
      maxRecords: 4,
      maxPairs: 2,
      seed: 1,
    });
    expect(outcome.probabilities[0]).toBeCloseTo(logOddsBlend(0.999, 0.97), 12);
    expect(outcome.probabilities[1]).toBeCloseTo(logOddsBlend(0.85, 0.1), 12);
    expect(outcome.blends.monotone.probabilities).toEqual([0.999, 0.09999999999999998]);
    expect(outcome.blends.override.probabilities).toEqual([0.97, 0.09999999999999998]);
    expect(outcome.blends.override.evaluations[0]!.firedRule).toBe(0);
  });

  it('honours an explicit override blend as the reported reading', async () => {
    vi.stubGlobal('fetch', () => {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            model: 'deepseek-chat',
            choices: [{ message: { content: JSON.stringify(POLICY) } }],
            usage: { prompt_tokens: 20, completion_tokens: 10 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    const outcome = await applyRuleDistillation(
      [{ name: 'Alpha Corp', domain: 'alpha.example' }],
      [{ name: 'Alpha Corp', domain: 'alpha.example' }],
      [0.999],
      { apiKey: 'test-key', maxRecords: 2, maxPairs: 1, seed: 1, blend: 'override' },
    );
    expect(outcome.probabilities).toEqual([0.97]);
    expect(outcome.reading.blend).toBe('override');
    expect(outcome.blends.override.probabilities).toEqual([0.97]);
  });
});

describe('rule-distillation rendering', () => {
  it('renders the pairwise arm section with policy, hits and cost', () => {
    const markdown = renderPairwiseMarkdown(
      'Board',
      {
        pairs: 2,
        positives: 1,
        bestF1: 1,
        bestPrecision: 1,
        bestRecall: 1,
        bestThresholdBits: 3,
        f1AtHalf: 0.5,
        precisionAtHalf: 0.5,
        recallAtHalf: 0.5,
        lambda: 0.5,
        comparisons: ['name:exact'],
        wallMs: 1,
        sample: '2 pairs',
        ruleDistill: {
          provider: 'deepseek',
          model: 'deepseek-chat',
          designRecords: 2,
          designPairs: 2,
          replacedValues: 4,
          leakFree: true,
          rules: 1,
          conditions: 1,
          ruleLines: ['domain exact >= 1 -> match (0.97)'],
          identityCard: 'card',
          firedPairs: 1,
          firedMatch: 1,
          firedNoMatch: 0,
          passedPairs: 1,
          ruleHits: [1],
          promptTokens: 100,
          completionTokens: 20,
          costUSD: 0.0001,
          blend: 'monotone',
          blends: {
            override: blendMetrics(0.8),
            monotone: blendMetrics(0.9),
            logodds: blendMetrics(0.85),
          },
          bestF1: 0.9,
          bestPrecision: 1,
          bestRecall: 0.9,
          f1AtHalf: 0.8,
          precisionAtHalf: 0.8,
          recallAtHalf: 0.8,
        },
      },
      [],
    );
    expect(markdown).toContain('### Rule distillation (one design call, zero-token execution)');
    expect(markdown).toContain('Identity card: card');
    expect(markdown).toContain('domain exact >= 1 -> match (0.97) — 1 pair(s)');
    expect(markdown).toContain('inference tokens: 0');
  });

  it('renders the TGTM arm section with accuracy and rank', () => {
    const scored: TgtmScoredPair[] = [
      { weight: 9, probability: 0.998, positive: true, group: 'brand vs legal name' },
      { weight: -3, probability: 0.1, positive: false, group: 'look-alike name' },
    ];
    const cut = bestTgtmCut(scored);
    const summary = summariseTgtmScoring(scored, cut);
    const report: TgtmBoardReport = {
      datasetUrl: TGTM_PAIRS_URL,
      edition: TGTM_EDITION,
      pairs: 1700,
      testPairs: 2,
      recentRenamePairs: 0,
      positives: 1,
      summary,
      comparisons: ['name:org_ensemble'],
      lambda: 0.7,
      wallMs: 12,
      methods: TGTM_PUBLISHED_METHODS,
      ruleDistill: {
        provider: 'deepseek',
        model: 'deepseek-chat',
        designRecords: 2,
        designPairs: 2,
        replacedValues: 4,
        leakFree: true,
        rules: 1,
        conditions: 1,
        ruleLines: ['domain exact >= 1 -> match (0.97)'],
        identityCard: 'card',
        firedPairs: 2,
        firedMatch: 1,
        firedNoMatch: 1,
        passedPairs: 0,
        ruleHits: [1],
        promptTokens: 100,
        completionTokens: 20,
        costUSD: 0.0001,
        blend: 'monotone',
        bestAccuracy: summary.bestAccuracy,
        bestPrecision: summary.bestPrecision,
        bestRecall: summary.bestRecall,
        bestF1: summary.bestF1,
        atHalf: summary.atHalf,
        recentRenameRecall: summary.recentRenameRecall,
        withoutAliasAccuracy: summary.withoutAliasAccuracy,
        rank: 4,
      },
    };
    const markdown = renderTgtmMarkdown(report);
    expect(markdown).toContain('## Rule distillation (one design call, zero-token execution)');
    expect(markdown).toContain('rank 4 of');
    expect(markdown).toContain('domain exact >= 1 -> match (0.97) — 1 pair(s)');
  });

  it('renders the blueprint semantic execution section', () => {
    const scored: TgtmScoredPair[] = [
      { weight: 9, probability: 0.998, positive: true, group: 'brand vs legal name' },
      { weight: -3, probability: 0.1, positive: false, group: 'look-alike name' },
    ];
    const summary = summariseTgtmScoring(scored, bestTgtmCut(scored));
    const report: TgtmBoardReport = {
      datasetUrl: TGTM_PAIRS_URL,
      edition: TGTM_EDITION,
      pairs: 1700,
      testPairs: 2,
      recentRenamePairs: 0,
      positives: 1,
      summary,
      comparisons: ['name:org_ensemble'],
      lambda: 0.7,
      wallMs: 12,
      methods: TGTM_PUBLISHED_METHODS,
      blueprintSemantic: {
        identityCard: 'Same company when the domain and the name agree.',
        promptStyle: 'anchored',
        provider: 'deepseek',
        model: 'deepseek-chat',
        candidates: 120,
        evaluated: 120,
        promptTokens: 9000,
        completionTokens: 1200,
        costUSD: 0.0021,
        stoppedForBudget: false,
        bestAccuracy: summary.bestAccuracy,
        bestPrecision: summary.bestPrecision,
        bestRecall: summary.bestRecall,
        bestF1: summary.bestF1,
        atHalf: summary.atHalf,
        recentRenameRecall: summary.recentRenameRecall,
        withoutAliasAccuracy: summary.withoutAliasAccuracy,
        rank: 2,
      },
    };
    const markdown = renderTgtmMarkdown(report);
    expect(markdown).toContain('## Blueprint semantic execution (identity-card anchored boundary)');
    expect(markdown).toContain('120 of 120 boundary candidates evaluated');
    expect(markdown).toContain('deepseek/deepseek-chat');
    expect(markdown).toContain('rank 2 of');
    expect(markdown).toContain('stopped for budget: no');
  });
});
