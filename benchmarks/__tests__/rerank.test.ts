/**
 * The reranking decision, separated from the call that produces it.
 *
 * A benchmark that needs an API key to exercise its own arithmetic cannot be
 * reviewed, and a broken merge looks exactly like a model that did not help.
 * These tests pin the merge: what a verdict does to a ranked pair, what happens
 * to pairs nobody asked about, and how the token bill is added up.
 */
import { describe, it, expect } from 'vitest';
import { applyRerank, summariseUsage } from '../lib/rerank.js';

const BASE = [
  { key: 'a|1', score: 0.9 },
  { key: 'b|2', score: 0.7 },
  { key: 'c|3', score: 0.5 },
];

describe('applyRerank', () => {
  it('drops a rejected pair and keeps an accepted one at its own score', () => {
    const out = applyRerank(
      BASE,
      [
        { key: 'a|1', score: 0.1 },
        { key: 'b|2', score: 0.95 },
      ],
      'gate',
    );

    expect(out.map((p) => p.key)).toEqual(['b|2', 'c|3']);
    // The gate decides membership, not rank: an accepted pair keeps the score
    // that put it near the top, or the result would be a different matcher.
    expect(out.find((p) => p.key === 'b|2')?.score).toBe(0.7);
  });

  it('leaves a pair with no verdict alone', () => {
    const out = applyRerank(BASE, [{ key: 'a|1', score: 0.9 }], 'gate');
    expect(out.map((p) => p.key)).toContain('c|3');
    expect(out.find((p) => p.key === 'c|3')?.score).toBe(0.5);
  });

  it('honours the gate threshold', () => {
    const verdicts = [{ key: 'a|1', score: 0.45 }];
    expect(applyRerank(BASE, verdicts, 'gate', 0.4).map((p) => p.key)).toContain('a|1');
    expect(applyRerank(BASE, verdicts, 'gate', 0.5).map((p) => p.key)).not.toContain('a|1');
  });

  it('replaces the score when asked to', () => {
    const out = applyRerank(BASE, [{ key: 'a|1', score: 0.2 }], 'replace');
    expect(out.find((p) => p.key === 'a|1')?.score).toBe(0.2);
    expect(out).toHaveLength(3);
  });

  it('ignores a verdict for a pair that is not in the ranking', () => {
    const out = applyRerank(BASE, [{ key: 'zz|99', score: 1 }], 'gate');
    expect(out).toHaveLength(3);
  });
});

describe('summariseUsage', () => {
  it('adds up tokens, cost and rejections', () => {
    const summary = summariseUsage([
      { llmScore: 0.1, cost: { promptTokens: 100, completionTokens: 10, costUSD: 0.001 } },
      { llmScore: 0.9, cost: { promptTokens: 200, completionTokens: 20, costUSD: 0.002 } },
      { llmScore: 0.3 },
    ]);

    expect(summary.pairs).toBe(3);
    expect(summary.promptTokens).toBe(300);
    expect(summary.completionTokens).toBe(30);
    expect(summary.costUSD).toBeCloseTo(0.003, 10);
    expect(summary.rejected).toBe(2);
  });

  it('reports a neutral verdict as neither accepted nor rejected', () => {
    // 0.5 is what the scorer returns when the model answered something
    // unparseable or the circuit breaker opened. Counting it as a rejection
    // would credit the model with a decision it never made.
    const summary = summariseUsage([{ llmScore: 0.5 }, { llmScore: 0.51 }]);
    expect(summary.rejected).toBe(0);
    expect(summary.accepted).toBe(1);
    expect(summary.neutral).toBe(1);
  });

  it('says why a verdict was neutral', () => {
    // A run where the model could not answer and a run where the model
    // declined both report 0.5. Without this breakdown the first looks like the
    // second, and "the model found nothing" is exactly the conclusion that
    // hides a truncated reply.
    const summary = summariseUsage([
      { llmScore: 0.5, reasoning: 'failed to parse LLM response' },
      { llmScore: 0.5, reasoning: 'circuit breaker open — LLM unavailable' },
      { llmScore: 0.5, reasoning: 'LLM error: 429 rate limited' },
      { llmScore: 0.5, reasoning: 'genuinely unsure' },
    ]);
    expect(summary.neutral).toBe(4);
    expect(summary.unparseable).toBe(1);
    expect(summary.circuitOpen).toBe(1);
    expect(summary.requestFailed).toBe(1);
    expect(summary.declined).toBe(1);
  });

  it('treats a missing usage block as zero cost, not as a crash', () => {
    const summary = summariseUsage([{ llmScore: 0.9 }, { llmScore: 0.2 }]);
    expect(summary.costUSD).toBe(0);
    expect(summary.promptTokens).toBe(0);
  });
});
