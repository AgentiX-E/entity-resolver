import { describe, it, expect } from 'vitest';
import { createStudentMatcher } from '../../pipeline/learn.js';
import type { MatchingSOP } from '../../pipeline/unified.js';
import type { LLMProvider, LLMResponse } from '../../llm/providers.js';

const sop: MatchingSOP = {
  version: '1.0',
  domain: 'test',
  fieldHierarchy: {
    critical: ['email'],
    high: ['name'],
    medium: ['city'],
    low: ['zip'],
  },
  tolerances: { email: [], name: ['typo'], city: [], zip: [] },
  decisionRules: {
    match: '>=1 critical agree',
    review: '1 conflict',
    nonMatch: '>=1 critical conflict',
  },
  estimatedDensity: 0.01,
};

describe('createStudentMatcher', () => {
  it('returns trained student with correct name and cost', () => {
    const s = createStudentMatcher(sop);
    expect(s.name).toBe('sop_student');
    expect(s.trained).toBe(true);
    expect(s.costPerMillion).toBe(12);
  });

  it('scores perfect match as 1.0', async () => {
    const s = createStudentMatcher(sop);
    const scores = await s.predictability([
      {
        leftId: 0,
        rightId: 1,
        score: 1,
        probability: 1,
        fieldScores: { email: 1.0, name: 1.0, city: 1.0 },
      },
    ]);
    expect(scores[0]).toBe(1);
  });

  it('scores complete non-match as 0', async () => {
    const s = createStudentMatcher(sop);
    const scores = await s.predictability([
      {
        leftId: 0,
        rightId: 1,
        score: 0,
        probability: 0,
        fieldScores: { email: 0, name: 0, city: 0 },
      },
    ]);
    expect(scores[0]).toBe(0);
  });

  it('weights critical field higher than high field', async () => {
    const s = createStudentMatcher(sop);
    const cr = await s.predictability([
      {
        leftId: 0,
        rightId: 1,
        score: 0.5,
        probability: 0.5,
        fieldScores: { email: 1.0, name: 0, city: 0 },
      },
    ]);
    const hi = await s.predictability([
      {
        leftId: 0,
        rightId: 1,
        score: 0.5,
        probability: 0.5,
        fieldScores: { email: 0, name: 1.0, city: 0 },
      },
    ]);
    expect(cr[0]).toBeGreaterThan(hi[0]!);
  });

  it('handles moderate field scores correctly', async () => {
    const s = createStudentMatcher(sop);
    const scores = await s.predictability([
      {
        leftId: 0,
        rightId: 1,
        score: 0.5,
        probability: 0.5,
        fieldScores: { email: 0.6, name: 0.9 },
      },
    ]);
    expect(scores[0]).toBeGreaterThan(0);
    expect(scores[0]).toBeLessThan(1);
  });
});

describe('createStudentMatcher — partial agreement', () => {
  it('awards the middle band for a field between the thresholds', async () => {
    const s = createStudentMatcher(sop);
    const [score] = await s.predictability([
      {
        leftId: 0,
        rightId: 1,
        score: 0.5,
        probability: 0.5,
        // 0.6 is above the floor but below the strong band for every weight.
        fieldScores: { email: 0.6, name: 0.6, city: 0.9 },
      },
    ]);
    // (1 + 1 + 1) / (3 + 2 + 1)
    expect(score).toBeCloseTo(0.5, 5);
  });
});

describe('teacherLabel', () => {
  const pairs = [
    {
      leftId: 0,
      rightId: 1,
      leftRecord: { name: 'ann lee' },
      rightRecord: { name: 'ann lee' },
    },
    {
      leftId: 2,
      rightId: 3,
      leftRecord: { name: 'bob ray' },
      rightRecord: { name: 'ann lee' },
    },
  ];

  const providerSaying = (content: string): LLMProvider => ({
    id: 'test:teacher',
    model: 'stub',
    complete: (): Promise<LLMResponse> =>
      Promise.resolve({ content, usage: { promptTokens: 1, completionTokens: 1 }, model: 'stub' }),
  });

  it('keeps only verdicts it recognises and ignores a non-string verdict', async () => {
    const { teacherLabel } = await import('../../pipeline/learn.js');
    const output = await teacherLabel(pairs, sop, {
      provider: providerSaying(
        JSON.stringify([
          { pair: 1, verdict: 'match', confidence: 0.9, field_scores: { email: 0.7 } },
          { pair: 2, verdict: 42 },
          { pair: 2, verdict: 'nonsense' },
        ]),
      ),
    });
    expect(output.labels.pairVerdicts).toHaveLength(1);
    expect(output.labels.pairVerdicts[0]!.leftId).toBe(0);
    expect(output.labels.pairVerdicts[0]!.fieldScores.email).toBe(0.7);
  });

  it('builds a provider from the legacy key and endpoint', async () => {
    const { teacherLabel } = await import('../../pipeline/learn.js');
    // Port 1 refuses immediately, so the call fails without leaving the box.
    await expect(
      teacherLabel(pairs, sop, {
        apiKey: 'test-key',
        apiBaseUrl: 'http://127.0.0.1:1/v1',
        model: 'deepseek-chat',
      }),
    ).rejects.toThrow();
  }, 20_000);

  it('returns no verdicts when no provider and no key are configured', async () => {
    const { teacherLabel } = await import('../../pipeline/learn.js');
    const output = await teacherLabel(pairs, sop, {});
    expect(output.labels.pairVerdicts).toHaveLength(0);
    expect(output.cost).toBe(0);
  });
});
