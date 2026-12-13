/**
 * Tests for the teacher/student learning loop and schema auto-discovery.
 *
 * Both modules talk to LLMs only through {@link LLMProvider}, so the tests
 * inject scripted providers. That keeps the suite offline and makes the
 * contract explicit: what prompt is sent, and how every response shape is
 * interpreted.
 */
import { describe, it, expect } from 'vitest';
import { createStudentMatcher, teacherLabel, improveStudent } from '../../pipeline/learn.js';
import { autoDiscover } from '../../pipeline/discover.js';
import type { MatchingSOP } from '../../pipeline/unified.js';
import type { LLMProvider, LLMRequest } from '../../llm/providers.js';

const SOP: MatchingSOP = {
  version: '1.0',
  domain: 'person',
  fieldHierarchy: { critical: ['email'], high: ['name'], medium: ['age'], low: ['notes'] },
  tolerances: {},
  decisionRules: { match: 'same person', review: 'unclear', nonMatch: 'different person' },
  estimatedDensity: 0.05,
};

/** Provider that records requests and replays scripted contents in order. */
function scriptedProvider(contents: string[]): LLMProvider & { requests: LLMRequest[] } {
  const requests: LLMRequest[] = [];
  let index = 0;
  return {
    id: 'scripted:test',
    model: 'scripted',
    requests,
    complete(request: LLMRequest) {
      requests.push(request);
      const content = contents[Math.min(index, contents.length - 1)] ?? '';
      index++;
      return Promise.resolve({
        content,
        usage: { promptTokens: 1, completionTokens: 1 },
        model: 'scripted',
      });
    },
  };
}

describe('createStudentMatcher', () => {
  const matcher = createStudentMatcher(SOP);

  it('is exposed as a trained, cheap matcher', () => {
    expect(matcher.name).toBe('sop_student');
    expect(matcher.trained).toBe(true);
    expect(matcher.costPerMillion).toBe(12);
  });

  it('rewards a critical field hit above a high field hit', async () => {
    const scores = await matcher.predictability([
      {
        leftId: 0,
        rightId: 1,
        score: 0,
        probability: 0,
        fieldScores: { email: 1, name: 1, age: 1 },
      },
      { leftId: 2, rightId: 3, score: 0, probability: 0, fieldScores: { age: 1 } },
    ]);
    // 3 + 2 + 1 out of 6, versus 1 out of 6.
    expect(scores[0]).toBeCloseTo(1, 6);
    expect(scores[1]).toBeCloseTo(1 / 6, 6);
  });

  it('gives partial credit for a moderate match', async () => {
    const [value] = await matcher.predictability([
      { leftId: 0, rightId: 1, score: 0, probability: 0, fieldScores: { email: 0.6 } },
    ]);
    expect(value).toBeCloseTo(1 / 6, 6);
  });

  it('returns zero when the SOP declares no weighted fields', async () => {
    const empty = createStudentMatcher({
      ...SOP,
      fieldHierarchy: { critical: [], high: [], medium: [], low: [] },
    });
    const [value] = await empty.predictability([
      { leftId: 0, rightId: 1, score: 0, probability: 0, fieldScores: { email: 1 } },
    ]);
    expect(value).toBe(0);
  });
});

describe('teacherLabel', () => {
  const pairs = [
    {
      leftId: 10,
      rightId: 20,
      leftRecord: { email: 'a@x.com', name: 'Ann' },
      rightRecord: { email: 'a@x.com', name: 'Ann' },
    },
    {
      leftId: 11,
      rightId: 21,
      leftRecord: { email: 'b@x.com', name: 'Bob' },
      rightRecord: { email: 'c@x.com', name: 'Bob' },
    },
  ];

  it('maps model verdicts back to the real pair ids', async () => {
    const provider = scriptedProvider([
      '[{"pair":1,"verdict":"match","confidence":0.94,"evidence":"same email"},' +
        '{"pair":2,"verdict":"non_match","confidence":0.8}]',
    ]);
    const { labels, cost } = await teacherLabel(pairs, SOP, { provider });

    expect(labels.pairVerdicts).toStrictEqual([
      {
        leftId: 10,
        rightId: 20,
        verdict: 'match',
        confidence: 0.94,
        evidence: 'same email',
        fieldScores: {},
      },
      {
        leftId: 11,
        rightId: 21,
        verdict: 'non_match',
        confidence: 0.8,
        evidence: '',
        fieldScores: {},
      },
    ]);
    expect(labels.labeledCount).toBe(2);
    expect(cost).toBeCloseTo(0.01, 8);
  });

  it('sends the decision rules and the hierarchical fields', async () => {
    const provider = scriptedProvider(['[]']);
    await teacherLabel(pairs, SOP, { provider });
    const prompt = provider.requests[0]!.user;
    expect(prompt).toContain('same person');
    expect(prompt).toContain('Critical: email');
    expect(prompt).toContain('a@x.com vs a@x.com');
  });

  it('drops malformed objects and unknown verdicts', async () => {
    const provider = scriptedProvider([
      'not json {"pair":1,"verdict":"maybe"} {"pair":2,"verdict":"review",} {"pair":2,"verdict":"review"}',
    ]);
    const { labels } = await teacherLabel(pairs, SOP, { provider });
    expect(labels.pairVerdicts).toHaveLength(1);
    expect(labels.pairVerdicts[0]!.rightId).toBe(21);
  });

  it('ignores an out-of-range pair index', async () => {
    const provider = scriptedProvider(['[{"pair":9,"verdict":"match"}]']);
    const { labels } = await teacherLabel(pairs, SOP, { provider });
    expect(labels.pairVerdicts).toHaveLength(0);
  });

  it('defaults the confidence and keeps numeric field scores only', async () => {
    const provider = scriptedProvider([
      '[{"pair":1,"verdict":"match","field_scores":{"name":0.9,"email":"high"}}]',
    ]);
    const { labels } = await teacherLabel(pairs, SOP, { provider });
    expect(labels.pairVerdicts[0]!.confidence).toBe(0.7);
    expect(labels.pairVerdicts[0]!.fieldScores).toStrictEqual({ name: 0.9 });
  });

  it('labels nothing when no provider or key is configured', async () => {
    const { labels, cost } = await teacherLabel(pairs, SOP, {});
    expect(labels.pairVerdicts).toStrictEqual([]);
    expect(cost).toBe(0);
  });
});

describe('improveStudent', () => {
  it('reports no improvement while there is no feedback signal', async () => {
    await expect(improveStudent([], SOP, { apiKey: 'k' })).resolves.toStrictEqual({
      improved: false,
      newLabels: 0,
    });
  });
});

describe('autoDiscover', () => {
  const records = [
    { email: 'a@x.com', full_name: 'Ann Lee', age: '34', city: 'Paris' },
    { email: 'b@x.com', full_name: 'Bob Ray', age: '41', city: 'Lyon' },
    { email: 'c@x.com', full_name: 'Cid Fox', age: '29', city: 'Nice' },
  ];

  it('classifies fields statistically when no LLM is configured', async () => {
    const { fields, types, sop } = await autoDiscover(records, {});
    expect(fields).toStrictEqual(['email', 'full_name', 'age', 'city']);
    expect(types.email).toBe('email');
    expect(types.full_name).toBe('name');
    expect(types.city).toBe('address');
    expect(sop.fieldHierarchy.critical).toStrictEqual(['email']);
  });

  it('prefers the injected provider over heuristics', async () => {
    const provider = scriptedProvider(['{"full_name":"name","city":"name"}']);
    const { types } = await autoDiscover(records, { llm: provider });
    expect(types.full_name).toBe('name');
    expect(types.city).toBe('name');
    expect(provider.requests).toHaveLength(1);
  });

  it('ignores non-string values in the LLM answer', async () => {
    const provider = scriptedProvider(['{"email":"email","age":34}']);
    const { types } = await autoDiscover(records, { llm: provider });
    expect(types.email).toBe('email');
    // Falls back to the statistical guess for the dropped key.
    expect(types.age).toBe('numeric');
  });

  it('falls back to heuristics when the model answers without JSON', async () => {
    const provider = scriptedProvider(['no json here']);
    const { types } = await autoDiscover(records, { llm: provider });
    expect(types.email).toBe('email');
  });

  it('falls back to heuristics when the provider throws', async () => {
    const failing: LLMProvider = {
      id: 'boom',
      model: 'boom',
      complete: () => Promise.reject(new Error('down')),
    };
    const { types } = await autoDiscover(records, { llm: failing });
    expect(types.full_name).toBe('name');
  });

  it('derives tolerance rules from the classified types', async () => {
    const { sop } = await autoDiscover(records, {});
    expect(sop.tolerances.full_name).toContain('typo');
    expect(sop.tolerances.email).toStrictEqual([]);
  });

  it('keeps the estimated density inside its documented bounds', async () => {
    const { sop } = await autoDiscover(records, {});
    expect(sop.estimatedDensity).toBeGreaterThanOrEqual(0.001);
    expect(sop.estimatedDensity).toBeLessThanOrEqual(0.5);
  });

  it('labels a dataset without identity fields as general', async () => {
    const { sop } = await autoDiscover([{ full_name: 'Ann', city: 'Paris' }], {});
    expect(sop.fieldHierarchy.critical).toStrictEqual([]);
    expect(sop.domain).toBe('general');
  });

  it('labels a name-heavy dataset as product matching', async () => {
    const { sop } = await autoDiscover(
      [{ product_name: 'Phone', item_title: 'Phone', description: 'x', city: 'y' }],
      {},
    );
    expect(sop.domain).toBe('product_matching');
  });
});
