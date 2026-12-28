// Tests for the Blueprint blocking design arm: deterministic sampling,
// key-width validation, blocking execution and the single design call.

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  evaluateBlockingKeys,
  renderBlueprintBlockingMarkdown,
  runBlueprintBlockingArm,
  strideSample,
} from '../lib/blueprint-blocking-arm.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LEFT = [
  { id: '1', title: 'Samsung Galaxy S21 5G', brand: 'Samsung', cluster_id: '900' },
  { id: '2', title: 'Jabra Evolve 75 Headset', brand: 'Jabra' },
  { id: '3', title: 'Sony WH1000XM3 Black', brand: 'Sony' },
];

const RIGHT = [
  { id: '10', title: 'Samsung Galaxy S21 5G', brand: 'Samsung', cluster_id: '900' },
  { id: '11', title: 'Samsung Galaxy S20', brand: 'Samsung' },
  { id: '12', title: 'Jabra Evolve 65', brand: 'Jabra' },
  { id: '13', title: 'Sony WH-1000XM3', brand: 'Sony' },
];

const POSITIVES = [
  { leftId: '1', rightId: '10' },
  { leftId: '2', rightId: '12' },
];

function stubModel(policy: unknown): { requests: { model: string; user: string }[] } {
  const requests: { model: string; user: string }[] = [];
  vi.stubGlobal('fetch', (_url: unknown, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}') as {
      model?: string;
      messages: { content: string }[];
    };
    requests.push({
      model: body.model ?? '',
      user: body.messages.map((message) => message.content).join('\n'),
    });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(policy) } }],
          usage: { prompt_tokens: 90, completion_tokens: 30 },
        }),
        { status: 200 },
      ),
    );
  });
  return { requests };
}

const DESIGN = {
  identityCard: 'Two records match when the title prefix and the digits agree.',
  rules: [],
  defaultVerdict: 'pass',
  defaultConfidence: 0.5,
  blockingKeys: [{ field: 'title', mode: 'prefix', width: 6 }],
  entityTypes: [{ name: 'product', patterns: ['^\\p{L}+\\s\\p{L}+\\s\\p{N}'] }],
};

describe('strideSample', () => {
  it('returns every record when the table fits and an even spread otherwise', () => {
    expect(strideSample([1, 2, 3], 5)).toEqual([1, 2, 3]);
    expect(strideSample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 5)).toEqual([0, 2, 4, 6, 8]);
    expect(strideSample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 3)).toEqual([0, 3, 6]);
  });

  it('rejects a non-positive limit', () => {
    expect(() => strideSample([1], 0)).toThrow(/positive integer/);
  });
});

describe('evaluateBlockingKeys', () => {
  it('derives candidates from shared keys and scores pair completeness', async () => {
    const reading = await evaluateBlockingKeys(LEFT, RIGHT, POSITIVES, [
      { field: 'title', mode: 'prefix', width: 6 },
    ]);
    // "samsung galaxy..." (left 1 -> right 10, 11), "jabra ..." (left 2 -> right 12),
    // "sony w" matches no right prefix "sony w" differs at position 6 ("sony w" vs "sony w")?
    // Left 3 starts "sony w", right 13 starts "sony w": both share the 6-char prefix.
    expect(reading.candidates).toBe(4);
    expect(reading.positiveHits).toBe(2);
    expect(reading.pairCompleteness).toBe(1);
    expect(reading.reductionRatio).toBeCloseTo(1 - 4 / 12, 10);
  });

  it('counts a pair once when two keys both match it', async () => {
    const reading = await evaluateBlockingKeys(LEFT, RIGHT, POSITIVES, [
      { field: 'title', mode: 'prefix', width: 6 },
      { field: 'brand', mode: 'value' },
    ]);
    expect(reading.candidates).toBe(4);
    expect(reading.positiveHits).toBe(2);
  });

  it('yields an empty candidate set with no keys or no positives', async () => {
    const empty = await evaluateBlockingKeys(LEFT, RIGHT, POSITIVES, []);
    expect(empty).toMatchObject({
      candidates: 0,
      reductionRatio: 1,
      positiveHits: 0,
      pairCompleteness: 0,
    });
    const noTruth = await evaluateBlockingKeys(
      LEFT,
      RIGHT,
      [],
      [{ field: 'title', mode: 'value' }],
    );
    expect(noTruth.positiveHits).toBe(0);
    expect(noTruth.pairCompleteness).toBe(0);
    expect(noTruth.candidates).toBeGreaterThan(0);
  });

  it('falls back to row positions when records carry no id', async () => {
    const reading = await evaluateBlockingKeys(
      [{ title: 'Alpha One' }],
      [{ title: 'Alpha Two' }],
      [],
      [{ field: 'title', mode: 'token' }],
    );
    expect(reading.candidates).toBe(1);
  });
});

describe('runBlueprintBlockingArm', () => {
  it('spends one pseudonymized design call and evaluates its blocking keys', async () => {
    const stub = stubModel(DESIGN);
    const outcome = await runBlueprintBlockingArm(LEFT, RIGHT, POSITIVES, {
      apiKey: 'test-key',
      provider: 'deepseek',
      model: 'deepseek-chat',
    });
    expect(stub.requests).toHaveLength(1);
    expect(stub.requests[0]!.model).toBe('deepseek-chat');
    expect(stub.requests[0]!.user).not.toContain('Samsung');
    expect(stub.requests[0]!.user).not.toContain('Sony');
    expect(stub.requests[0]!.user).not.toContain('cluster_id');
    expect(stub.requests[0]!.user).not.toContain('"id"');
    const reading = outcome.reading;
    expect(reading.designFields).toEqual(['brand', 'title']);
    expect(reading.ignoredBlockingKeys).toEqual([]);
    expect(reading.provider).toBe('deepseek');
    expect(reading.blockingKeys).toEqual([{ field: 'title', mode: 'prefix', width: 6 }]);
    expect(reading.entityTypes).toBe(1);
    expect(reading.rules).toBe(0);
    expect(reading.promptTokens).toBe(90);
    expect(reading.completionTokens).toBe(30);
    expect(reading.costUSD).toBeGreaterThan(0);
    expect(reading.leakFree).toBe(true);
    expect(reading.designRecords).toBe(7);
    expect(reading.designPairs).toBe(0);
    expect(reading.leftRecords).toBe(3);
    expect(reading.rightRecords).toBe(4);
    expect(reading.universePairs).toBe(12);
    expect(reading.candidates).toBe(4);
    expect(reading.positiveHits).toBe(2);
    expect(reading.pairCompleteness).toBe(1);
    expect(reading.reductionRatio).toBeCloseTo(1 - 4 / 12, 10);
    expect(reading.blockingMs).toBeGreaterThanOrEqual(0);
  });

  it('drops blocking keys on excluded annotation fields and records them', async () => {
    stubModel({
      ...DESIGN,
      blockingKeys: [
        { field: 'cluster_id', mode: 'value' },
        { field: 'title', mode: 'prefix', width: 6 },
      ],
    });
    const outcome = await runBlueprintBlockingArm(LEFT, RIGHT, POSITIVES, {
      apiKey: 'test-key',
      provider: 'deepseek',
      model: 'deepseek-chat',
    });
    expect(outcome.reading.ignoredBlockingKeys).toEqual([{ field: 'cluster_id', mode: 'value' }]);
    expect(outcome.reading.blockingKeys).toEqual([{ field: 'title', mode: 'prefix', width: 6 }]);
    // Only the title key runs: cluster_id would have matched all three pairs.
    expect(outcome.reading.candidates).toBe(4);
    expect(outcome.reading.positiveHits).toBe(2);
  });

  it('rejects a record set with no content fields after exclusion', async () => {
    await expect(
      runBlueprintBlockingArm([{ id: '1' }], [{ id: '2' }], [], {
        apiKey: 'test-key',
        provider: 'deepseek',
        model: 'deepseek-chat',
      }),
    ).rejects.toThrow(/no content fields/);
  });

  it('caps the design sample per side', async () => {
    stubModel(DESIGN);
    const outcome = await runBlueprintBlockingArm(LEFT, RIGHT, POSITIVES, {
      apiKey: 'test-key',
      provider: 'deepseek',
      model: 'deepseek-chat',
      designRecordsPerSide: 1,
      seed: 7,
    });
    expect(outcome.reading.designRecords).toBe(2);
  });

  it('requires an API key and a positive per-side sample', async () => {
    await expect(runBlueprintBlockingArm(LEFT, RIGHT, POSITIVES, { apiKey: '' })).rejects.toThrow(
      /apiKey is required/,
    );
    await expect(
      runBlueprintBlockingArm(LEFT, RIGHT, POSITIVES, { apiKey: 'k', designRecordsPerSide: 0 }),
    ).rejects.toThrow(/positive integer/);
  });
});

describe('renderBlueprintBlockingMarkdown', () => {
  const base = {
    provider: 'deepseek',
    model: 'deepseek-chat',
    identityCard: 'card',
    rules: 0,
    entityTypes: 1,
    designRecords: 2,
    designPairs: 0,
    designFields: ['brand', 'title'],
    ignoredBlockingKeys: [],
    replacedValues: 3,
    leakFree: true as const,
    promptTokens: 10,
    completionTokens: 5,
    costUSD: 0.0001,
    payloadCharacters: 100,
    droppedDesignRecords: 0,
    droppedDesignPairs: 0,
    leftRecords: 1,
    rightRecords: 1,
    universePairs: 1,
    candidates: 1,
    reductionRatio: 0,
    positivePairs: 1,
    positiveHits: 1,
    pairCompleteness: 1,
    blockingMs: 1,
  };

  it('renders the key table and the zero-token execution reading', () => {
    const markdown = renderBlueprintBlockingMarkdown({
      ...base,
      blockingKeys: [
        { field: 'title', mode: 'prefix', width: 6 },
        { field: 'brand', mode: 'value' },
      ],
    });
    expect(markdown).toContain('| 1 | `title` | prefix | 6 |');
    expect(markdown).toContain('| 2 | `brand` | value | — |');
    expect(markdown).toContain('**1** candidates');
    expect(markdown).toContain('BM25 (k=50) recall 0.9686 at 250,000 candidates');
  });

  it('states that no blocking keys produced an empty candidate set', () => {
    const markdown = renderBlueprintBlockingMarkdown({ ...base, blockingKeys: [] });
    expect(markdown).toContain('no blocking keys');
    expect(markdown).toContain('0 blocking key(s)');
  });

  it('names the excluded annotation keys it ignored', () => {
    const markdown = renderBlueprintBlockingMarkdown({
      ...base,
      blockingKeys: [{ field: 'title', mode: 'prefix', width: 6 }],
      ignoredBlockingKeys: [{ field: 'cluster_id', mode: 'value' }],
    });
    expect(markdown).toContain('Design fields: brand, title (annotation columns excluded).');
    expect(markdown).toContain(
      'Ignored keys on excluded annotation fields (never executed): cluster_id:value.',
    );
  });
});
