// Tests for the Blueprint two-round execution arm and its CLI flag reader:
// stub-model decisions over BM25 mutual-neighbour lists, DesignKeys evidence,
// selective-key entity round, token budget and labelled-pair evaluation.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  anchoredIndices,
  buildBlockingEvidence,
  contentRecord,
  dedupeCandidateLists,
  DisjointSet,
  entityMergeGateRules,
  evaluateEntityMergeGates,
  evaluateRecordMergeGates,
  partitionClusters,
  rankUnitCandidates,
  recordMergeGateRules,
  renderBlueprintRoundsMarkdown,
  runBlueprintRoundsArm,
  strideIndices,
  tokenJaccard,
  type BlueprintRoundsArmOptions,
  type EntityMergeEdge,
  type RecordMergeEdge,
} from '../lib/blueprint-rounds-arm.js';
import {
  BILLIGER_BOARDS,
  buildMultiClassBoard,
  blueprintRoundsOptionsFromFlags,
  MULTI_CLASS_BOARD_FILES,
  parseRoundsLabelledPairs,
  roundsDatasetDir,
  roundsDatasetLayout,
} from '../blueprint-rounds.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const LEFT = [
  { id: '0', title: 'Alpha Widget', brand: 'Acme', description: 'A widget', cluster_id: '1' },
  { id: '1', title: 'Beta Gadget', brand: 'Beta', description: 'A gadget', cluster_id: '2' },
  { id: '2', title: 'Alpha Gadget', brand: 'Acme', description: 'Another gadget', cluster_id: '3' },
];

const RIGHT = [
  { id: '0', title: 'Alpha Widget', brand: 'Acme', description: 'A widget', cluster_id: '1' },
  { id: '1', title: 'Beta Gadget Pro', brand: 'Beta', description: 'Pro gadget', cluster_id: '2' },
  { id: '2', title: 'Alpha Gadget', brand: 'Acme', description: 'Another gadget', cluster_id: '3' },
];

const LABELLED = [
  { leftId: '0', rightId: '0', positive: true },
  { leftId: '1', rightId: '1', positive: true },
  { leftId: '2', rightId: '1', positive: true },
  { leftId: '0', rightId: '1', positive: false },
  { leftId: '2', rightId: '2', positive: false },
];

interface StubRequest {
  readonly kind: 'rules' | 'keys' | 'decision';
  readonly system: string;
  readonly user: string;
}

function parseRendered(line: string): { title?: string } {
  const body = line.split(' | codes=')[0] ?? '';
  return JSON.parse(body) as { title?: string };
}

function anchorSelects(user: string): number[] {
  const lines = user.split('\n');
  const targetLine = lines.find((line) => line.startsWith('Target: ')) ?? '';
  const target = parseRendered(targetLine.slice('Target: '.length));
  const targetTitle = (target.title ?? '').toLowerCase();
  const selected: number[] = [];
  for (const line of lines) {
    const match = /^\[(\d+)\] (.*)$/.exec(line);
    if (match === null) continue;
    const candidate = parseRendered(match[2]!);
    const title = (candidate.title ?? '').toLowerCase();
    if (
      title.length > 0 &&
      targetTitle.length > 0 &&
      (title === targetTitle || title.startsWith(targetTitle) || targetTitle.startsWith(title))
    ) {
      selected.push(Number(match[1]));
    }
  }
  return selected;
}

function stubRounds(): { requests: StubRequest[] } {
  const requests: StubRequest[] = [];
  vi.stubGlobal('fetch', (_url: unknown, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}') as {
      messages: { role: string; content: string }[];
    };
    const system = body.messages[0]?.content ?? '';
    const user = body.messages[1]?.content ?? '';
    let content: string;
    let kind: StubRequest['kind'];
    if (system.includes('You design deterministic entity-resolution rules')) {
      kind = 'rules';
      content = JSON.stringify({
        identityCard: 'Two products match when their titles agree.',
        rules: [],
        defaultVerdict: 'pass',
        defaultConfidence: 0.5,
      });
    } else if (system.includes('You design deterministic blocking-key functions')) {
      kind = 'keys';
      content = JSON.stringify({
        blockingKeys: [
          { field: 'cluster_id', mode: 'value' },
          { field: 'title', mode: 'token' },
        ],
      });
    } else {
      kind = 'decision';
      content = JSON.stringify({ selected: anchorSelects(user) });
    }
    requests.push({ kind, system, user });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 50, completion_tokens: 10 },
        }),
        { status: 200 },
      ),
    );
  });
  return { requests };
}

interface VariantConfig {
  readonly keys?: unknown;
  readonly usage?: Record<string, number>;
  readonly unparsedDecision?: boolean;
  readonly decisionStatus?: number;
  readonly decisionRepresentative?: Record<string, string>;
}

/** Stub with configurable blocking keys, usage fields and decision failures. */
function stubRoundsVariant(config: VariantConfig = {}): { requests: StubRequest[] } {
  const requests: StubRequest[] = [];
  vi.stubGlobal('fetch', (_url: unknown, init?: { body?: string }) => {
    const body = JSON.parse(init?.body ?? '{}') as {
      messages: { role: string; content: string }[];
    };
    const system = body.messages[0]?.content ?? '';
    const user = body.messages[1]?.content ?? '';
    let content: string;
    let kind: StubRequest['kind'];
    if (system.includes('You design deterministic entity-resolution rules')) {
      kind = 'rules';
      content = JSON.stringify({
        identityCard: 'Two products match when their titles agree.',
        rules: [],
        defaultVerdict: 'pass',
        defaultConfidence: 0.5,
      });
    } else if (system.includes('You design deterministic blocking-key functions')) {
      kind = 'keys';
      content = JSON.stringify({
        blockingKeys: config.keys ?? [
          { field: 'title', mode: 'token' },
          { field: 'cluster_id', mode: 'value' },
        ],
      });
    } else {
      kind = 'decision';
      if (config.decisionStatus !== undefined) {
        requests.push({ kind, system, user });
        return Promise.resolve(
          new Response(JSON.stringify({ error: { message: 'rejected decision' } }), {
            status: config.decisionStatus,
          }),
        );
      }
      content = config.unparsedDecision
        ? 'no json here'
        : JSON.stringify({
            selected: anchorSelects(user),
            ...(config.decisionRepresentative === undefined
              ? {}
              : { rep: config.decisionRepresentative }),
          });
    }
    requests.push({ kind, system, user });
    return Promise.resolve(
      new Response(
        JSON.stringify({
          choices: [{ message: { content } }],
          usage: config.usage ?? { prompt_tokens: 50, completion_tokens: 10 },
        }),
        { status: 200 },
      ),
    );
  });
  return { requests };
}

const OPTIONS: BlueprintRoundsArmOptions = {
  apiKey: 'test-key',
  provider: 'deepseek',
  model: 'deepseek-chat',
  designRecords: 3,
  concurrency: 2,
};

describe('contentRecord and strideIndices', () => {
  it('drops annotation and id columns, truncates descriptions and keeps numbers', () => {
    const content = contentRecord({
      id: '7',
      cluster_id: '9',
      title: ' Alpha ',
      description: `${'x'.repeat(210)}`,
      price: 12,
      empty: '  ',
      list: ['a'],
    });
    expect(content).toEqual({
      description: 'x'.repeat(200),
      title: 'Alpha',
    });
    expect(contentRecord({ description: `${'é'.repeat(205)}` }).description).toHaveLength(200);
    expect(contentRecord({ price: 12, page_url: 'https://x' })).toEqual({});
  });

  it('samples evenly spaced positions and rejects a non-positive limit', () => {
    expect(strideIndices(4, 4)).toEqual([0, 1, 2, 3]);
    expect(strideIndices(10, 4)).toEqual([0, 2, 5, 7]);
    expect(() => strideIndices(4, 0)).toThrow(/positive integer/);
  });
});

describe('DisjointSet and partitionClusters', () => {
  it('returns false on a repeated union and always attaches the smaller set', () => {
    const set = new DisjointSet(4);
    expect(set.union(0, 1)).toBe(true);
    expect(set.union(0, 3)).toBe(true);
    expect(set.union(2, 0)).toBe(true);
    expect(set.union(1, 2)).toBe(false);
    expect(set.find(3)).toBe(0);
    expect(set.find(2)).toBe(0);
  });

  it('compresses a multi-level parent chain on find', () => {
    const set = new DisjointSet(8);
    for (const [left, right] of [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [4, 6],
      [0, 4],
    ] as const) {
      set.union(left, right);
    }
    expect(set.find(6)).toBe(0);
    expect(set.find(7)).toBe(0);
  });

  it('unions components and orders clusters by ascending root', () => {
    const set = new DisjointSet(4);
    expect(set.union(0, 1)).toBe(true);
    expect(set.union(1, 0)).toBe(false);
    set.union(2, 3);
    expect(set.find(3)).toBe(2);
    expect(
      partitionClusters(4, [
        [0, 1],
        [2, 3],
      ]),
    ).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(partitionClusters(2, [])).toEqual([[0], [1]]);
  });
});

describe('contentRecord value handling', () => {
  it('keeps finite numbers, drops blank strings and ignores other types', () => {
    expect(
      contentRecord({ brand: 2012, description: '   ', title: ' Alpha ', price: true, id: 'x' }),
    ).toEqual({ brand: '2012', title: 'Alpha' });
    expect(contentRecord({ brand: null, title: 42 })).toEqual({ title: '42' });
  });
});

describe('buildBlockingEvidence', () => {
  it('picks the most divergent pair per cluster, stratifies and splits kept-apart pairs', () => {
    const records = [
      { title: 'alpha widget', brand: 'acme' },
      { title: 'alpha widget pro', brand: 'acme' },
      { title: 'beta gadget', brand: 'beta' },
      { title: 'beta gadget', brand: 'other' },
      { title: 'gamma item', brand: 'gamma' },
    ];
    const clusters = [[0, 1], [2, 3], [4]];
    const pairs = new Map<string, number>([
      ['1:2', 5],
      ['0:4', 3],
    ]);
    const evidence = buildBlockingEvidence(records, clusters, pairs, {
      fields: ['title', 'brand'],
      designRecords: 2,
      mergedPairCap: 10,
    });
    expect(evidence.mergedClusters).toBe(2);
    expect(evidence.strata).toBe(2);
    expect(evidence.mergedPairs).toHaveLength(2);
    expect(evidence.mergedPairs[0]).toMatchObject({ differingFields: ['brand'] });
    expect(evidence.mergedPairs[1]).toMatchObject({ differingFields: ['title'] });
    expect(evidence.keptApartPairs).toHaveLength(2);
    expect(evidence.keptApartPairs[0]!.left).toEqual(records[1]);
    expect(evidence.randomRecords).toHaveLength(2);
  });

  it('samples strata above eight clusters, caps merged pairs and fills the kept-apart list', () => {
    const records: Record<string, string>[] = [];
    const clusters: number[][] = [];
    for (let cluster = 0; cluster < 9; cluster++) {
      const base = records.length;
      records.push({ title: 'Alpha' });
      records.push({ title: 'Alpha' });
      clusters.push([base, base + 1]);
    }
    const candidatePairs = new Map<string, number>();
    for (let cluster = 0; cluster < 9; cluster++) {
      for (let offset = 1; offset <= 3; offset++) {
        const left = cluster * 2;
        const right = ((cluster + offset) % 9) * 2 + 1;
        candidatePairs.set(`${left}:${right}`, 10 - (cluster * 3 + offset) * 0.1);
      }
    }
    const evidence = buildBlockingEvidence(records, clusters, candidatePairs, {
      fields: ['title', 'brand'],
      designRecords: 200,
      mergedPairCap: 3,
    });
    expect(evidence.strata).toBe(1);
    expect(evidence.mergedClusters).toBe(9);
    expect(evidence.mergedPairs).toHaveLength(3);
    expect(evidence.mergedPairs[0]!.differingFields).toEqual([]);
    expect(evidence.keptApartPairs).toHaveLength(27);
    expect(evidence.randomRecords).toHaveLength(18);
  });

  it('picks the most divergent pair of a cluster with three or more members', () => {
    const records = [
      { title: 'Alpha', brand: 'Acme' },
      { title: 'Alpha', brand: 'Acme' },
      { title: 'Beta', brand: 'Acme' },
    ];
    const evidence = buildBlockingEvidence(records, [[0, 1, 2]], new Map(), {
      fields: ['title', 'brand'],
      designRecords: 3,
      mergedPairCap: 10,
    });
    expect(evidence.mergedPairs).toHaveLength(1);
    expect(evidence.mergedPairs[0]!.differingFields).toEqual(['title']);
  });

  it('reads a missing field as empty when deciding the differing fields', () => {
    const records: Record<string, string>[] = [
      { title: 'Alpha' },
      { title: 'Alpha', brand: 'Acme' },
    ];
    const evidence = buildBlockingEvidence(records, [[0, 1]], new Map(), {
      fields: ['title', 'brand'],
      designRecords: 2,
      mergedPairCap: 10,
    });
    expect(evidence.mergedPairs[0]!.differingFields).toEqual([]);
  });

  it('caps merged pairs and treats identical pairs as one stratum', () => {
    const records = [
      { title: 'same', brand: 'same' },
      { title: 'same', brand: 'same' },
    ];
    const evidence = buildBlockingEvidence(records, [[0, 1]], new Map(), {
      fields: ['title', 'brand'],
      designRecords: 2,
      mergedPairCap: 1,
    });
    expect(evidence.mergedPairs).toHaveLength(1);
    expect(evidence.mergedPairs[0]!.differingFields).toEqual([]);
    expect(evidence.keptApartPairs).toEqual([]);
  });
});

describe('dedupeCandidateLists', () => {
  it('keeps the first claim of every unordered pair and preserves rank order', () => {
    const deduped = dedupeCandidateLists([[1, 2], [0, 2], [0, 1], []]);
    expect(deduped).toEqual([[1, 2], [2], [], []]);
  });

  it('returns empty lists for an empty input and does not mutate the input', () => {
    expect(dedupeCandidateLists([])).toEqual([]);
    const input = [[2, 1], [0]];
    const snapshot = JSON.stringify(input);
    expect(dedupeCandidateLists(input)).toEqual([[2, 1], []]);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe('runBlueprintRoundsArm', () => {
  it('runs both rounds with a stub model and scores the labelled pairs', async () => {
    const stub = stubRounds();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, OPTIONS);
    const reading = outcome.reading;
    expect(stub.requests[0]!.kind).toBe('rules');
    expect(stub.requests[0]!.user).not.toContain('Alpha');
    expect(stub.requests.some((request) => request.kind === 'keys')).toBe(true);
    expect(stub.requests.some((request) => request.kind === 'decision')).toBe(true);
    const keysRequest = stub.requests.find((request) => request.kind === 'keys')!;
    expect(keysRequest.user).toContain('mergedPairs');
    expect(keysRequest.user).toContain('keptApartPairs');
    expect(keysRequest.user).not.toContain('Alpha');
    expect(reading.identityCard).toBe('Two products match when their titles agree.');
    expect(reading.corpusRecords).toBe(6);
    expect(reading.design.blockingKeys).toEqual([{ field: 'title', mode: 'token' }]);
    expect(reading.design.ignoredBlockingKeys).toEqual([{ field: 'cluster_id', mode: 'value' }]);
    expect(reading.design.leakFree).toBe(true);
    expect(reading.clustersAfterRecordRound).toBe(3);
    expect(reading.clustersAfterEntityRound).toBe(3);
    expect(reading.entityRound.calls).toBe(2);
    expect(reading.entityRound.selectiveKeys).toBeGreaterThan(0);
    expect(reading.evaluation).toMatchObject({
      pairs: 5,
      skippedPairs: 0,
      positives: 3,
      tp: 2,
      fp: 1,
      fn: 1,
      tn: 1,
    });
    expect(reading.evaluation.precision).toBeCloseTo(2 / 3, 10);
    expect(reading.evaluation.recall).toBeCloseTo(2 / 3, 10);
    expect(reading.evaluation.f1).toBeCloseTo(2 / 3, 10);
    expect(reading.evaluation.accuracy).toBeCloseTo(3 / 5, 10);
    expect(reading.evaluation.reachHits).toBe(3);
    expect(reading.evaluation.reachRecordRoundHits).toBe(3);
    expect(reading.evaluation.reachEntityRoundHits).toBe(2);
    expect(reading.anchoredPrompt).toEqual({
      style: 'plain',
      codeHints: true,
      maxValueChars: 80,
      cardStyle: 'sentence',
    });
    expect(reading.evaluationAfterRecordRound).toMatchObject({
      tp: 2,
      fp: 1,
      fn: 1,
      tn: 1,
    });
    expect(reading.entityMergeGates[0]!.name).toBe('all accepted edges');
    expect(reading.entityMergeGates[0]!.f1).toBeCloseTo(reading.evaluation.f1, 12);
    expect(reading.entityMergeGates[0]!.precision).toBeCloseTo(reading.evaluation.precision, 12);
    expect(reading.recordMergeGates[0]!.name).toBe('all accepted edges');
    expect(reading.recordMergeGates[0]!.f1).toBeCloseTo(reading.evaluationAfterRecordRound.f1, 12);
    expect(reading.base.bestF1).toBeGreaterThan(0);
    expect(reading.base.comparisons.length).toBeGreaterThan(0);
    expect(reading.costUSD).toBeGreaterThan(0);
    expect(reading.promptTokens).toBeGreaterThan(0);
    expect(reading.completionTokens).toBeGreaterThan(0);
    expect(reading.stoppedForBudget).toBe(false);
    expect(outcome.clusterOf).toHaveLength(6);
  });

  it('decides each unordered pair once when pairDedupe is enabled', async () => {
    const left = [
      { id: '0', title: 'Amber Widget', brand: 'Amber', description: 'Amber widget' },
      { id: '1', title: 'Birch Widget', brand: 'Birch', description: 'Birch widget' },
    ];
    const right = [
      { id: '0', title: 'Cedar Widget', brand: 'Cedar', description: 'Cedar widget' },
      { id: '1', title: 'Dune Widget', brand: 'Dune', description: 'Dune widget' },
    ];
    const pair = [{ leftId: '0', rightId: '0', positive: true }];
    const baseStub = stubRounds();
    const base = await runBlueprintRoundsArm(left, right, pair, { ...OPTIONS, designRecords: 2 });
    const baseDecisions = baseStub.requests.filter((request) => request.kind === 'decision');
    const dedupeStub = stubRounds();
    const deduped = await runBlueprintRoundsArm(left, right, pair, {
      ...OPTIONS,
      designRecords: 2,
      pairDedupe: true,
    });
    const dedupeDecisions = dedupeStub.requests.filter((request) => request.kind === 'decision');
    expect(base.reading.pairDedupe).toBe(false);
    expect(deduped.reading.pairDedupe).toBe(true);
    expect(base.reading.recordRound.lists).toBe(4);
    expect(deduped.reading.recordRound.lists).toBe(3);
    expect(baseDecisions).toHaveLength(4);
    expect(dedupeDecisions).toHaveLength(3);
    const submittedPairs = dedupeDecisions.reduce((sum, request) => {
      return sum + request.user.split('\n').filter((line) => /^\[\d+\] /.test(line)).length;
    }, 0);
    expect(submittedPairs).toBe(6);
    expect(renderBlueprintRoundsMarkdown(deduped.reading)).toContain(
      'record-round pair dedupe on (each unordered pair decided once)',
    );
  });

  it('sends the codes prompt style and code signatures to the anchored decisions', async () => {
    const stub = stubRounds();
    const left = [{ id: '0', title: 'Alpha W100', brand: 'Acme', description: 'A widget' }];
    const right = [{ id: '0', title: 'Alpha W100', brand: 'Acme', description: 'A widget' }];
    const outcome = await runBlueprintRoundsArm(
      left,
      right,
      [{ leftId: '0', rightId: '0', positive: true }],
      { ...OPTIONS, promptStyle: 'codes', designRecords: 1 },
    );
    const decision = stub.requests.find((request) => request.kind === 'decision')!;
    expect(decision.system).toContain('Model-code rule:');
    expect(decision.user).toContain('| codes=w100');
    expect(outcome.reading.anchoredPrompt).toEqual({
      style: 'codes',
      codeHints: true,
      maxValueChars: 80,
      cardStyle: 'sentence',
    });
  });

  it('sends the full prompt style and requests the structured identity card', async () => {
    const stub = stubRounds();
    const left = [{ id: '0', title: 'Alpha W100', brand: 'Acme', description: 'A widget' }];
    const right = [{ id: '0', title: 'Alpha W100', brand: 'Acme', description: 'A widget' }];
    const outcome = await runBlueprintRoundsArm(
      left,
      right,
      [{ leftId: '0', rightId: '0', positive: true }],
      { ...OPTIONS, promptStyle: 'full', structuredCard: true, designRecords: 1 },
    );
    const rules = stub.requests.find((request) => request.kind === 'rules')!;
    const decision = stub.requests.find((request) => request.kind === 'decision')!;
    expect(rules.system).toContain('IDENTIFIES:');
    expect(rules.system).toContain('HARMLESS:');
    expect(rules.system).toContain('VARIANT:');
    expect(rules.system).toContain('SAME MEANS:');
    expect(decision.system).toContain('takes precedence');
    expect(decision.system).toContain('Identity card (apply it;');
    expect(decision.user).not.toContain('codes=');
    expect(outcome.reading.anchoredPrompt).toEqual({
      style: 'full',
      codeHints: true,
      maxValueChars: 80,
      cardStyle: 'structured',
    });
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain(
      'identity card structured style',
    );
  });

  it('uses model-written representatives in the entity round when requested', async () => {
    const stub = stubRoundsVariant({
      decisionRepresentative: { title: 'REP TITLE', brand: 'Acme', description: 'Rep text' },
    });
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      writeRepresentative: true,
    });
    const decisions = stub.requests.filter((request) => request.kind === 'decision');
    expect(decisions[0]!.system).toContain('also write one canonical representative record');
    expect(decisions.some((request) => request.user.includes('"title":"REP TITLE"'))).toBe(true);
    expect(outcome.reading.representative).toEqual({
      policy: 'model',
      modelWritten: outcome.reading.clustersAfterRecordRound,
      deterministicFallback: 0,
    });
    expect(outcome.reading.evaluation.pairs).toBe(5);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain(
      `entity-round representatives are model-written (${outcome.reading.clustersAfterRecordRound} model-written, 0 deterministic fallback)`,
    );
    expect(markdown).not.toContain('deterministic longest-value merge');
  });

  it('falls back to deterministic representatives when decisions carry no rep', async () => {
    const stub = stubRoundsVariant();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      writeRepresentative: true,
    });
    expect(outcome.reading.representative).toEqual({
      policy: 'model',
      modelWritten: 0,
      deterministicFallback: outcome.reading.clustersAfterRecordRound,
    });
    expect(stub.requests.some((request) => request.user.includes('REP TITLE'))).toBe(false);
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain(
      `entity-round representatives are model-written (0 model-written, ${outcome.reading.clustersAfterRecordRound} deterministic fallback)`,
    );
  });

  it('filters unknown and blank rep attributes and falls back when none survive', async () => {
    const left = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme', description: 'A widget' },
      { id: '1', title: 'Beta Gadget', brand: 'Beta', description: 'A gadget' },
    ];
    const right = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme', description: 'A widget' },
      { id: '1', title: 'Beta Gadget', brand: 'Beta', description: 'A gadget' },
    ];
    const pair = [{ leftId: '0', rightId: '0', positive: true }];
    const stub = stubRoundsVariant({
      decisionRepresentative: { title: 'Alpha Canonical', brand: '   ', plot: 'unknown' },
    });
    await runBlueprintRoundsArm(left, right, pair, {
      ...OPTIONS,
      writeRepresentative: true,
      designRecords: 2,
    });
    const entityTarget = stub.requests.find(
      (request) => request.kind === 'decision' && request.user.includes('Alpha Canonical'),
    );
    expect(entityTarget).toBeDefined();
    expect(entityTarget!.user).not.toContain('plot');
    const droppedStub = stubRoundsVariant({
      decisionRepresentative: { plot: 'unknown' },
    });
    const dropped = await runBlueprintRoundsArm(left, right, pair, {
      ...OPTIONS,
      writeRepresentative: true,
      designRecords: 2,
    });
    expect(droppedStub.requests.length).toBeGreaterThan(0);
    expect(dropped.reading.representative).toEqual({
      policy: 'model',
      modelWritten: 0,
      deterministicFallback: dropped.reading.clustersAfterRecordRound,
    });
  });

  it('keeps deterministic representatives when the model is not asked for a rep', async () => {
    const stub = stubRoundsVariant();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      writeRepresentative: false,
    });
    const decisions = stub.requests.filter((request) => request.kind === 'decision');
    expect(decisions[0]!.system).not.toContain('canonical representative record');
    expect(outcome.reading.representative).toEqual({
      policy: 'deterministic',
      modelWritten: 0,
      deterministicFallback: 0,
    });
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain(
      'representatives are the deterministic longest-value merge of each cluster',
    );
  });

  it('stops before the first decision when the cost ceiling is already spent', async () => {
    stubRounds();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      maxCostUSD: 0.0001,
    });
    expect(outcome.reading.recordRound.calls).toBe(0);
    expect(outcome.reading.entityRound.calls).toBe(0);
    expect(outcome.reading.stoppedForBudget).toBe(true);
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain('stopped early: yes');
  });

  it('stops launching decisions once the estimated spend reaches the cost ceiling', async () => {
    stubRounds();
    const full = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, { ...OPTIONS });
    expect(full.reading.recordRound.calls).toBeGreaterThan(1);
    stubRounds();
    const capped = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      maxCostUSD: 0.0003,
    });
    expect(capped.reading.recordRound.calls).toBe(1);
    expect(capped.reading.recordRound.calls).toBeLessThan(full.reading.recordRound.calls);
    expect(capped.reading.entityRound.calls).toBeLessThan(full.reading.entityRound.calls);
    expect(capped.reading.stoppedForBudget).toBe(true);
    expect(capped.reading.costUSD).toBeLessThan(full.reading.costUSD);
  });

  it('stops after a call whose reported usage overshoots the cost ceiling', async () => {
    stubRoundsVariant({ usage: { prompt_tokens: 50000, completion_tokens: 50000 } });
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      maxCostUSD: 0.06,
      concurrency: 1,
    });
    expect(outcome.reading.recordRound.calls).toBe(1);
    expect(outcome.reading.entityRound.calls).toBe(0);
    expect(outcome.reading.stoppedForBudget).toBe(true);
    expect(outcome.reading.costUSD).toBeGreaterThan(0.06);
  });

  it('titles a WDC Products run as WDC Products', async () => {
    stubRounds();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      dataset: 'wdc-products',
    });
    expect(outcome.reading.dataset).toBe('wdc-products');
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain('# Blueprint execution rounds — WDC Products');
    expect(markdown).not.toContain('WDC Block small');
  });

  it('stamps the run with a UTC start time and prints it in the report', async () => {
    stubRounds();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, { ...OPTIONS });
    expect(Number.isNaN(Date.parse(outcome.reading.generatedAt))).toBe(false);
    expect(outcome.reading.generatedAt.endsWith('Z')).toBe(true);
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain(
      `generated at ${outcome.reading.generatedAt}`,
    );
  });

  it('rejects a non-positive or non-finite cost ceiling', async () => {
    stubRounds();
    for (const maxCostUSD of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(
        runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, { ...OPTIONS, maxCostUSD }),
      ).rejects.toThrow(/maxCostUSD must be a positive number/);
    }
  });

  it('stops before the first call when the token budget cannot fit a prompt', async () => {
    stubRounds();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      tokenBudget: 10,
    });
    expect(outcome.reading.recordRound.calls).toBe(0);
    expect(outcome.reading.stoppedForBudget).toBe(true);
    expect(outcome.reading.evaluation.tp).toBe(0);
    expect(outcome.reading.evaluation.fn).toBe(3);
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain('stopped early: yes');
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain('with code signatures');
  });

  it('skips the DesignKeys call when the entity round is disabled', async () => {
    const fullStub = stubRounds();
    const full = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, OPTIONS);
    expect(fullStub.requests.filter((request) => request.kind === 'keys')).toHaveLength(1);
    expect(full.reading.design.skipped).toBe(false);

    const stub = stubRounds();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      entityRound: false,
    });
    expect(stub.requests.filter((request) => request.kind === 'keys')).toHaveLength(0);
    expect(outcome.reading.design.skipped).toBe(true);
    expect(outcome.reading.design.costUSD).toBe(0);
    expect(outcome.reading.design.promptTokens).toBe(0);
    expect(outcome.reading.design.blockingKeys).toEqual([]);
    expect(outcome.reading.costUSD).toBeLessThan(full.reading.costUSD);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain(
      'DesignKeys skipped: the entity round is disabled (no hosted call, zero tokens).',
    );
    expect(markdown).not.toContain('DesignKeys evidence');
    expect(markdown).not.toContain('DesignKeys returned no blocking keys');
  });

  it('gates the entity round off when the key candidates cover too few units', async () => {
    // Four units over six records: two matched pairs and two records that only
    // share the token `zeta` (coverage 2/4 = 0.5 < 0.85), while the partition
    // density (4/6 = 0.667) is high: the gate must read the coverage, not the
    // density.
    const lowLeft = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme', description: 'A widget' },
      { id: '1', title: 'Beta Gadget', brand: 'Beta', description: 'A gadget' },
      { id: '2', title: 'Zeta Quark', brand: 'Zeta', description: 'A quark' },
    ];
    const lowRight = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme', description: 'A widget' },
      { id: '1', title: 'Beta Gadget', brand: 'Beta', description: 'A gadget' },
      { id: '2', title: 'Zeta Gluon', brand: 'Zeta', description: 'A gluon' },
    ];
    const lowLabelled = [
      { leftId: '0', rightId: '0', positive: true },
      { leftId: '1', rightId: '1', positive: true },
      { leftId: '0', rightId: '1', positive: false },
    ];
    const stub = stubRounds();
    const outcome = await runBlueprintRoundsArm(lowLeft, lowRight, lowLabelled, {
      ...OPTIONS,
      entityRoundGate: 'auto',
    });
    expect(outcome.reading.entityRoundGate).toEqual({
      mode: 'auto',
      unitDensity: 4 / 6,
      candidateCoverage: 0.5,
      threshold: 0.85,
      wouldSkip: true,
      skipped: true,
    });
    expect(stub.requests.filter((request) => request.kind === 'keys')).toHaveLength(1);
    expect(outcome.reading.design.skipped).toBe(false);
    expect(outcome.reading.entityRound.calls).toBe(0);
    expect(outcome.reading.entityRound.units).toBe(4);
    expect(outcome.reading.clustersAfterEntityRound).toBe(4);
    expect(outcome.reading.entityMergeGates).toEqual([]);
    expect(outcome.reading.evaluation.f1).toBe(outcome.reading.evaluationAfterRecordRound.f1);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain(
      'Entity-round gate: auto — candidate coverage 0.5000 (threshold 0.8500), record-round unit density 0.6667; entity round skipped.',
    );
    expect(markdown).toContain('Entity round skipped by the gate: 4 units → 4 final clusters');
    expect(markdown).not.toContain('Entity round: 4 units');

    const alwaysStub = stubRounds();
    const always = await runBlueprintRoundsArm(lowLeft, lowRight, lowLabelled, {
      ...OPTIONS,
      entityRoundGate: 'always',
    });
    expect(alwaysStub.requests.filter((request) => request.kind === 'keys')).toHaveLength(1);
    expect(always.reading.entityRoundGate).toEqual({
      mode: 'always',
      unitDensity: 4 / 6,
      candidateCoverage: 0.5,
      threshold: 0.85,
      wouldSkip: true,
      skipped: false,
    });
    expect(always.reading.entityRound.calls).toBe(2);
    expect(renderBlueprintRoundsMarkdown(always.reading)).toContain(
      'auto would skip the entity round.',
    );
  });

  it('keeps the entity round when the key candidates cover the units', async () => {
    // Three matched units over six records whose titles all open with the same
    // token, so every unit has a shared-key candidate: coverage 1.0 >= 0.85.
    const sharedLeft = ['Alpha Widget', 'Alpha Gadget', 'Alpha Sprocket'].map((title, index) => ({
      id: String(index),
      title,
      brand: 'Acme',
      description: 'A thing',
    }));
    const sharedRight = ['Alpha Widget', 'Alpha Gadget', 'Alpha Sprocket'].map((title, index) => ({
      id: String(index),
      title,
      brand: 'Acme',
      description: 'A thing',
    }));
    const sharedLabelled = [
      { leftId: '0', rightId: '0', positive: true },
      { leftId: '1', rightId: '1', positive: true },
      { leftId: '2', rightId: '2', positive: true },
      { leftId: '0', rightId: '1', positive: false },
    ];
    const stub = stubRounds();
    const outcome = await runBlueprintRoundsArm(sharedLeft, sharedRight, sharedLabelled, {
      ...OPTIONS,
      entityRoundGate: 'auto',
    });
    expect(outcome.reading.entityRoundGate).toEqual({
      mode: 'auto',
      unitDensity: 0.5,
      candidateCoverage: 1,
      threshold: 0.85,
      wouldSkip: false,
      skipped: false,
    });
    expect(stub.requests.filter((request) => request.kind === 'keys')).toHaveLength(1);
    expect(outcome.reading.design.skipped).toBe(false);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain(
      'Entity-round gate: auto — candidate coverage 1.0000 (threshold 0.8500), record-round unit density 0.5000; entity round kept.',
    );
    expect(markdown).toContain('Entity round: 3 units');
  });

  it('rejects an unknown entity-round gate mode', async () => {
    await expect(
      runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
        ...OPTIONS,
        entityRoundGate: 'sometimes' as 'auto',
      }),
    ).rejects.toThrow(/entityRoundGate must be always or auto/);
  });

  it('skips labelled pairs outside a sampled corpus and handles an empty evaluation', async () => {
    stubRounds();
    const outcome = await runBlueprintRoundsArm(
      LEFT,
      RIGHT,
      [{ leftId: '2', rightId: '2', positive: false }],
      {
        ...OPTIONS,
        recordsPerSide: 1,
        entityRound: false,
        recordRound: false,
      },
    );
    expect(outcome.reading.corpusRecords).toBe(2);
    expect(outcome.reading.evaluation.pairs).toBe(0);
    expect(outcome.reading.evaluation.skippedPairs).toBe(1);
    expect(outcome.reading.base.bestF1).toBe(0);
    expect(outcome.reading.entityRound.calls).toBe(0);
    expect(outcome.reading.entityMergeGates).toEqual([]);
    expect(outcome.reading.recordMergeGates).toEqual([]);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).not.toContain('Record-merge gate sweep');
    expect(markdown).not.toContain('Entity-merge gate sweep');
  });

  it('defaults every option and forwards a base URL', async () => {
    stubRoundsVariant();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      apiKey: 'k',
      baseUrl: 'http://localhost:9',
    });
    expect(outcome.reading.provider).toBe('deepseek');
    expect(outcome.reading.model).toBe('deepseek-chat');
    expect(outcome.reading.design.blockingKeys).toEqual([{ field: 'title', mode: 'token' }]);
    expect(outcome.reading.anchoredPrompt).toEqual({
      style: 'plain',
      codeHints: true,
      maxValueChars: 80,
      cardStyle: 'sentence',
    });
    stubRoundsVariant();
    const zhipu = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      apiKey: 'z',
      provider: 'zhipu',
    });
    expect(zhipu.reading.provider).toBe('zhipu');
    expect(zhipu.reading.model).toBe('glm-4.7-flash');
  });

  it('falls back to the row position when a record has no id column', async () => {
    stubRoundsVariant();
    const outcome = await runBlueprintRoundsArm(
      [{ title: 'Alpha Widget', brand: 'Acme' }],
      [{ title: 'Alpha Widget', brand: 'Acme' }],
      [{ leftId: '0', rightId: '0', positive: true }],
      { ...OPTIONS, designRecords: 1 },
    );
    expect(outcome.reading.corpusRecords).toBe(2);
    expect(outcome.reading.evaluation).toMatchObject({ pairs: 1, positives: 1, tp: 1, fn: 0 });
  });

  it('merges two units in the entity round when their representatives share a title prefix', async () => {
    stubRoundsVariant({ keys: [{ field: 'title', mode: 'token' }] });
    const left = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme' },
      { id: '1', title: 'Alpha Widget Pro', brand: 'Acme' },
    ];
    const right = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme' },
      { id: '1', title: 'Alpha Widget Pro', brand: 'Acme' },
    ];
    const outcome = await runBlueprintRoundsArm(
      left,
      right,
      [
        { leftId: '0', rightId: '0', positive: true },
        { leftId: '1', rightId: '1', positive: true },
      ],
      { ...OPTIONS, neighbourK: 1, designRecords: 2 },
    );
    expect(outcome.reading.clustersAfterRecordRound).toBe(2);
    expect(outcome.reading.clustersAfterEntityRound).toBe(1);
    expect(outcome.reading.entityRound.mergedUnits).toBe(1);
    expect(outcome.reading.evaluation.f1).toBe(1);
  });

  it('renders the no-hint protocol note in the codes style', async () => {
    stubRoundsVariant();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
      ...OPTIONS,
      promptStyle: 'codes',
      codeHints: false,
    });
    expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain('with no code signatures');
  });

  it('accepts blocking keys with widths and records usage with and without cache hits', async () => {
    stubRoundsVariant({
      keys: [
        { field: 'title', mode: 'prefix', width: 8 },
        { field: 'brand', mode: 'token' },
      ],
      usage: { prompt_tokens: 50, completion_tokens: 10, prompt_cache_hit_tokens: 5 },
    });
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, OPTIONS);
    expect(outcome.reading.design.blockingKeys).toEqual([
      { field: 'title', mode: 'prefix', width: 8 },
      { field: 'brand', mode: 'token' },
    ]);
    expect(outcome.reading.design.ignoredBlockingKeys).toEqual([]);
    expect(outcome.reading.cacheHitTokens).toBeGreaterThan(0);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain('| 1 | `title` | prefix | 8 |');
    expect(markdown).toContain('| 2 | `brand` | token | — |');
    expect(markdown).not.toContain('Ignored keys on excluded annotation fields');
  });

  it('handles an empty blocking-key design and missing usage fields', async () => {
    stubRoundsVariant({ keys: [], usage: { prompt_tokens: 50 } });
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, OPTIONS);
    expect(outcome.reading.design.blockingKeys).toEqual([]);
    expect(outcome.reading.cacheHitTokens).toBe(0);
    expect(outcome.reading.entityRound.lists).toBe(0);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain('DesignKeys returned no blocking keys');
  });

  it('counts unparsed decisions as empty selections without failing', async () => {
    stubRoundsVariant({ unparsedDecision: true });
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, OPTIONS);
    expect(outcome.reading.recordRound.parsed).toBe(0);
    expect(outcome.reading.recordRound.failed).toBe(0);
    expect(outcome.reading.evaluation.tp).toBe(0);
  });

  it('drops selective keys held above the selectivity ceiling', async () => {
    stubRoundsVariant({ keys: [{ field: 'title', mode: 'token' }] });
    const left = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme' },
      { id: '1', title: 'Alpha Gadget', brand: 'Acme' },
    ];
    const right = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme' },
      { id: '1', title: 'Alpha Gadget', brand: 'Acme' },
    ];
    const outcome = await runBlueprintRoundsArm(
      left,
      right,
      [
        { leftId: '0', rightId: '0', positive: true },
        { leftId: '1', rightId: '1', positive: true },
      ],
      { ...OPTIONS, selectivity: 1 },
    );
    expect(outcome.reading.entityRound.droppedKeys).toBeGreaterThan(0);
    expect(outcome.reading.entityRound.selectiveKeys).toBe(0);
    expect(outcome.reading.entityRound.lists).toBe(0);
  });

  it('scores reach only when a candidate list or a unit merge reaches the positive', async () => {
    stubRoundsVariant();
    const left = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme' },
      { id: '1', title: 'Zebra', brand: 'Zeta' },
    ];
    const right = [
      { id: '0', title: 'Alpha Widget', brand: 'Acme' },
      { id: '1', title: 'Quokka', brand: 'Kappa' },
    ];
    const outcome = await runBlueprintRoundsArm(
      left,
      right,
      [
        { leftId: '0', rightId: '0', positive: true },
        { leftId: '1', rightId: '1', positive: true },
      ],
      { ...OPTIONS, designRecords: 2 },
    );
    expect(outcome.reading.evaluation.positives).toBe(2);
    expect(outcome.reading.evaluation.reachHits).toBeLessThan(2);
    expect(outcome.reading.evaluation.reach).toBeLessThan(1);
  });

  it('throws the fatal error after twenty unparsed-zero failures', async () => {
    stubRoundsVariant({ decisionStatus: 400 });
    const left = Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      title: 'Alpha Widget',
      brand: 'Acme',
    }));
    const right = Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      title: 'Alpha Widget',
      brand: 'Acme',
    }));
    await expect(
      runBlueprintRoundsArm(left, right, [], { ...OPTIONS, concurrency: 2, designRecords: 2 }),
    ).rejects.toThrow();
  });

  it('validates its inputs', async () => {
    await expect(runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, { apiKey: '' })).rejects.toThrow(
      /apiKey is required/,
    );
    await expect(
      runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, { ...OPTIONS, neighbourK: 0 }),
    ).rejects.toThrow(/neighbourK/);
    await expect(
      runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, { ...OPTIONS, concurrency: -1 }),
    ).rejects.toThrow(/concurrency/);
    await expect(
      runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, { ...OPTIONS, promptStyle: 'fancy' as never }),
    ).rejects.toThrow(/promptStyle must be plain, codes or full/);
  });
});

describe('entity merge gates', () => {
  const EDGES: EntityMergeEdge[] = [
    { left: 0, right: 1, sharedKeys: 3, blockerScore: 10, titleJaccard: 0.8 },
    { left: 1, right: 2, sharedKeys: 1, blockerScore: 4, titleJaccard: 0.2 },
    { left: 2, right: 3, sharedKeys: 2, blockerScore: 8, titleJaccard: 0.6 },
  ];
  const UNIT_OF = new Int32Array([0, 1, 2, 3]);
  const PAIRS = [
    { left: 0, right: 1, positive: true },
    { left: 2, right: 3, positive: false },
  ];

  it('computes case-folded token Jaccard and returns 0 without tokens', () => {
    expect(tokenJaccard('Alpha Widget', 'alpha widget')).toBe(1);
    expect(tokenJaccard('Alpha Widget', 'Beta Gadget')).toBe(0);
    expect(tokenJaccard('Alpha Widget Pro', 'Alpha Widget')).toBeCloseTo(2 / 3, 12);
    expect(tokenJaccard('', 'Alpha')).toBe(0);
    expect(tokenJaccard(undefined, 'Alpha')).toBe(0);
    expect(tokenJaccard('Alpha', undefined)).toBe(0);
    expect(tokenJaccard('!!!', '???')).toBe(0);
  });

  it('builds label-free gates with order-statistic thresholds', () => {
    const rules = entityMergeGateRules(EDGES);
    expect(rules.map((rule) => rule.name)).toEqual([
      'all accepted edges',
      'shared keys >= 2',
      'shared keys >= 3',
      'blocker score >= 8.00 (accepted median)',
      'blocker score >= 10.00 (accepted upper quartile)',
      'title Jaccard >= 0.5',
      'shared keys >= 2 or title Jaccard >= 0.5',
      'shared keys >= 2 and title Jaccard >= 0.5',
    ]);
    expect(rules[0]!.keep(EDGES[0]!)).toBe(true);
    expect(rules[1]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[2]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[3]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[4]!.keep(EDGES[2]!)).toBe(false);
    expect(rules[5]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[6]!.keep(EDGES[2]!)).toBe(true);
    expect(rules[7]!.keep(EDGES[1]!)).toBe(false);
  });

  it('handles gates with no accepted edges and an empty edge list', () => {
    const emptyRules = entityMergeGateRules([]);
    expect(emptyRules[3]!.name).toBe('blocker score >= Infinity (accepted median)');
    expect(emptyRules[4]!.name).toBe('blocker score >= Infinity (accepted upper quartile)');
    const readings = evaluateEntityMergeGates(4, UNIT_OF, [], PAIRS, emptyRules);
    expect(readings).toHaveLength(8);
    for (const reading of readings) {
      expect(reading.acceptedEdges).toBe(0);
      expect(reading.clusters).toBe(4);
      expect(reading.tp).toBe(0);
      expect(reading.fn).toBe(1);
      expect(reading.tn).toBe(1);
      expect(reading.f1).toBe(0);
    }
  });

  it('scores each gate through the unit map on the same pairs', () => {
    const unitOf = new Int32Array([0, 0, 1, 2]);
    const edges: EntityMergeEdge[] = [
      { left: 0, right: 1, sharedKeys: 2, blockerScore: 6, titleJaccard: 0.5 },
      { left: 1, right: 2, sharedKeys: 1, blockerScore: 2, titleJaccard: 0 },
    ];
    const pairs = [
      { left: 0, right: 2, positive: true },
      { left: 0, right: 3, positive: false },
    ];
    const rules = entityMergeGateRules(edges);
    const readings = evaluateEntityMergeGates(3, unitOf, edges, pairs, rules);
    expect(readings[0]).toMatchObject({
      name: 'all accepted edges',
      acceptedEdges: 2,
      clusters: 1,
      tp: 1,
      tn: 0,
      fp: 1,
      fn: 0,
    });
    expect(readings[0]!.precision).toBeCloseTo(0.5, 12);
    expect(readings[0]!.recall).toBe(1);
    expect(readings[0]!.f1).toBeCloseTo(2 / 3, 12);
    expect(readings[1]).toMatchObject({
      name: 'shared keys >= 2',
      acceptedEdges: 1,
      clusters: 2,
      tp: 1,
      tn: 1,
      fp: 0,
      fn: 0,
    });
    expect(readings[1]!.f1).toBe(1);
    expect(readings[1]!.accuracy).toBe(1);
  });
});

describe('record merge gates', () => {
  const EDGES: RecordMergeEdge[] = [
    { left: 0, right: 1, rank: 0, score: 30, titleJaccard: 1, mutual: true },
    { left: 1, right: 2, rank: 7, score: 12, titleJaccard: 0.4, mutual: false },
    { left: 2, right: 3, rank: 2, score: 20, titleJaccard: 0.6, mutual: true },
  ];
  const PAIRS = [
    { left: 0, right: 1, positive: true },
    { left: 2, right: 3, positive: false },
  ];

  it('builds label-free record gates with order-statistic thresholds', () => {
    const rules = recordMergeGateRules(EDGES);
    expect(rules.map((rule) => rule.name)).toEqual([
      'all accepted edges',
      'selected by both directions',
      'title Jaccard >= 0.3',
      'title Jaccard >= 0.5',
      'title Jaccard >= 0.7',
      'BM25 score >= 20.00 (accepted median)',
      'BM25 score >= 30.00 (accepted upper quartile)',
      'rank <= 5',
      'title Jaccard >= 0.5 or BM25 score >= upper quartile',
      'title Jaccard >= 0.5 and BM25 score >= median',
      'selected by both directions or title Jaccard >= 0.5',
    ]);
    expect(rules[0]!.keep(EDGES[0]!)).toBe(true);
    expect(rules[1]!.keep(EDGES[0]!)).toBe(true);
    expect(rules[1]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[2]!.keep(EDGES[1]!)).toBe(true);
    expect(rules[3]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[4]!.keep(EDGES[2]!)).toBe(false);
    expect(rules[5]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[6]!.keep(EDGES[2]!)).toBe(false);
    expect(rules[7]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[8]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[9]!.keep(EDGES[2]!)).toBe(true);
    expect(rules[10]!.keep(EDGES[1]!)).toBe(false);
    expect(rules[10]!.keep(EDGES[2]!)).toBe(true);
  });

  it('handles an empty edge list and scores each gate on the record partition', () => {
    const emptyRules = recordMergeGateRules([]);
    expect(emptyRules[5]!.name).toBe('BM25 score >= Infinity (accepted median)');
    const emptyReadings = evaluateRecordMergeGates(4, [], PAIRS, emptyRules);
    expect(emptyReadings).toHaveLength(11);
    for (const reading of emptyReadings) {
      expect(reading.acceptedEdges).toBe(0);
      expect(reading.clusters).toBe(4);
      expect(reading.tp).toBe(0);
      expect(reading.fn).toBe(1);
      expect(reading.tn).toBe(1);
      expect(reading.f1).toBe(0);
    }
    const readings = evaluateRecordMergeGates(4, EDGES, PAIRS, recordMergeGateRules(EDGES));
    expect(readings[0]).toMatchObject({
      name: 'all accepted edges',
      acceptedEdges: 3,
      clusters: 1,
      tp: 1,
      fp: 1,
      tn: 0,
      fn: 0,
    });
    expect(readings[1]).toMatchObject({
      name: 'selected by both directions',
      acceptedEdges: 2,
    });
    expect(readings[6]).toMatchObject({
      name: 'BM25 score >= 30.00 (accepted upper quartile)',
      acceptedEdges: 1,
      clusters: 3,
      tp: 1,
      tn: 1,
      fp: 0,
      fn: 0,
    });
    expect(readings[6]!.f1).toBe(1);
  });
});

describe('renderBlueprintRoundsMarkdown', () => {
  it('renders the protocol, cost table, keys and evaluation', async () => {
    stubRounds();
    const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, OPTIONS);
    const markdown = renderBlueprintRoundsMarkdown(outcome.reading);
    expect(markdown).toContain('# Blueprint execution rounds — WDC Block small');
    expect(markdown).toContain('Identity card (DesignRules');
    expect(markdown).toContain('| **Blueprint two-round execution** |');
    expect(markdown).toContain('| 1 | `title` | token | — |');
    expect(markdown).toContain('Ignored keys on excluded annotation fields');
    expect(markdown).toContain('cluster_id:value');
    expect(markdown).toContain('Reach: record round');
    expect(markdown).toContain('record-round pair dedupe off (each list decided independently)');
    expect(markdown).toContain(
      '**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**',
    );
    expect(markdown).toContain(
      '**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**',
    );
    expect(markdown).toContain('| all accepted edges |');
  });
});

describe('blueprintRoundsOptionsFromFlags', () => {
  it('parses every flag and defaults the provider key from the environment', () => {
    const values: Record<string, string> = {
      'blueprint-rounds': '1',
      'blueprint-rounds-provider': 'zhipu',
      'blueprint-rounds-model': 'glm-test',
      'blueprint-rounds-base-url': 'http://localhost:1',
      'blueprint-rounds-records-per-side': '5000',
      'blueprint-rounds-k': '20',
      'blueprint-rounds-cap': '59',
      'blueprint-rounds-selectivity': '50',
      'blueprint-rounds-token-budget': '1000',
      'blueprint-rounds-concurrency': '8',
      'blueprint-rounds-decision-max-tokens': '150',
      'blueprint-rounds-decision-max-value-chars': '48',
      'blueprint-rounds-prompt-style': 'codes',
      'blueprint-rounds-code-hints': '0',
      'blueprint-rounds-pair-dedupe': '1',
      'blueprint-rounds-design-records': '200',
      'blueprint-rounds-design-max-tokens': '900',
      'blueprint-rounds-seed': '7',
      'blueprint-rounds-record-round': '0',
      'blueprint-rounds-entity-round': 'no',
      'blueprint-rounds-entity-round-gate': 'auto',
    };
    const options = blueprintRoundsOptionsFromFlags((name) => values[name], {
      ZHIPU_API_KEY: 'z-key',
    });
    expect(options).toMatchObject({
      apiKey: 'z-key',
      provider: 'zhipu',
      model: 'glm-test',
      baseUrl: 'http://localhost:1',
      recordsPerSide: 5000,
      neighbourK: 20,
      candidateCap: 59,
      selectivity: 50,
      tokenBudget: 1000,
      concurrency: 8,
      decisionMaxTokens: 150,
      decisionMaxValueChars: 48,
      promptStyle: 'codes',
      codeHints: false,
      pairDedupe: true,
      designRecords: 200,
      designMaxTokens: 900,
      seed: 7,
      recordRound: false,
      entityRound: false,
      entityRoundGate: 'auto',
    });
  });

  it('parses the full prompt style and the structured card flag', () => {
    const options = blueprintRoundsOptionsFromFlags(
      (name) =>
        ({
          'blueprint-rounds': '1',
          'blueprint-rounds-prompt-style': 'full',
          'blueprint-rounds-structured-card': '1',
        })[name],
      { DEEPSEEK_API_KEY: 'k' },
    );
    expect(options).toMatchObject({ promptStyle: 'full', structuredCard: true });
  });

  it('parses the dataset flag and rejects unknown boards', () => {
    expect(
      blueprintRoundsOptionsFromFlags(
        (name) =>
          name === 'blueprint-rounds'
            ? '1'
            : name === 'blueprint-rounds-dataset'
              ? 'wdc-products'
              : undefined,
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toMatchObject({ dataset: 'wdc-products' });
    for (const variant of [
      'wdc-products-50cc',
      'wdc-products-20cc',
      'wdc-products-multi',
      'wdc-block-m',
    ]) {
      expect(
        blueprintRoundsOptionsFromFlags(
          (name) =>
            name === 'blueprint-rounds'
              ? '1'
              : name === 'blueprint-rounds-dataset'
                ? variant
                : undefined,
          { DEEPSEEK_API_KEY: 'k' },
        ),
      ).toMatchObject({ dataset: variant });
    }
    expect(
      blueprintRoundsOptionsFromFlags((name) => (name === 'blueprint-rounds' ? '1' : undefined), {
        DEEPSEEK_API_KEY: 'k',
      }),
    ).toMatchObject({ dataset: 'wdc-block-s' });
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (name) =>
          name === 'blueprint-rounds'
            ? '1'
            : name === 'blueprint-rounds-dataset'
              ? 'wdc-block-l'
              : undefined,
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toThrow(
      /must be one of wdc-block-s, wdc-block-m, wdc-products, wdc-products-50cc, wdc-products-20cc, wdc-products-multi/,
    );
  });

  it('parses the entity-round gate flag and defaults it to always', () => {
    expect(
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-entity-round-gate': 'auto',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toMatchObject({ entityRoundGate: 'auto' });
    expect(
      blueprintRoundsOptionsFromFlags((name) => (name === 'blueprint-rounds' ? '1' : undefined), {
        DEEPSEEK_API_KEY: 'k',
      }),
    ).toMatchObject({ entityRoundGate: 'always' });
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-entity-round-gate': 'sometimes',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toThrow(/entity-round-gate must be always or auto/);
  });

  it('maps each board to its files and pair columns', () => {
    for (const block of ['wdc-block-s', 'wdc-block-m'] as const) {
      expect(roundsDatasetLayout(block)).toEqual({
        leftFile: 'tableA.csv',
        rightFile: 'tableB.csv',
        pairsFile: 'test.csv',
        leftIdField: 'ltable_id',
        rightIdField: 'rtable_id',
      });
    }
    for (const variant of ['wdc-products', 'wdc-products-50cc', 'wdc-products-20cc'] as const) {
      expect(roundsDatasetLayout(variant)).toEqual({
        leftFile: 'left.csv',
        rightFile: 'right.csv',
        pairsFile: 'labeled_pairs.csv',
        leftIdField: 'id_left',
        rightIdField: 'id_right',
      });
    }
  });

  it('maps the Billiger boards to their pinned splits and one data directory', () => {
    expect(BILLIGER_BOARDS['billiger-de']).toEqual({
      split: '80cc050un',
      file: 'products80cc20rnd050un_gs.json.gz',
    });
    expect(BILLIGER_BOARDS['billiger-de-20cc']).toEqual({
      split: '20cc050un',
      file: 'products20cc80rnd050un_gs.json.gz',
    });
    expect(BILLIGER_BOARDS['billiger-de-unseen']).toEqual({
      split: '80cc100un',
      file: 'products80cc20rnd100un_gs.json.gz',
    });
    expect(BILLIGER_BOARDS['billiger-de-50cc']).toEqual({
      split: '50cc050un',
      file: 'products50cc50rnd050un_gs.json.gz',
    });
    expect(BILLIGER_BOARDS['billiger-de-en-unseen']).toEqual({
      split: 'en-80cc100un',
      file: 'products_en_80cc20rnd100un_gs.json.gz',
    });
    expect(BILLIGER_BOARDS['billiger-de-valid']).toEqual({
      split: 'valid-80cc000un',
      file: 'products80cc20rnd000un_valid_small.json.gz',
    });
    for (const [board, split, file] of [
      ['billiger-de-cross-deen', 'cross-de-en', 'products80cc20rnd050un_gs_de_en.json.gz'],
      ['billiger-de-cross-ende', 'cross-en-de', 'products80cc20rnd050un_gs_en_de.json.gz'],
      ['billiger-de-cross-enen', 'cross-en-en', 'products80cc20rnd050un_gs_en_en.json.gz'],
      ['billiger-de-cross-random', 'cross-random', 'products80cc20rnd050un_gs_random.json.gz'],
    ] as const) {
      expect(BILLIGER_BOARDS[board]).toEqual({ split, file });
    }
    for (const board of [
      'billiger-de',
      'billiger-de-20cc',
      'billiger-de-50cc',
      'billiger-de-unseen',
      'billiger-de-en-unseen',
      'billiger-de-valid',
      'billiger-de-cross-deen',
      'billiger-de-cross-ende',
      'billiger-de-cross-enen',
      'billiger-de-cross-random',
    ] as const) {
      expect(roundsDatasetDir(board)).toBe('billiger-de');
    }
    expect(roundsDatasetDir('wdc-products-80cc-unseen')).toBe('wdc-products-80cc-unseen');
    expect(roundsDatasetDir('wdc-products-50cc-unseen')).toBe('wdc-products-50cc-unseen');
  });

  it('pins every Billiger board split in the download script', () => {
    const script = readFileSync(
      fileURLToPath(new URL('../datasets/billiger-de/prepare.py', import.meta.url)),
      'utf8',
    );
    const block = /^SPLITS = \{\n([\s\S]*?)^\}/m.exec(script);
    expect(block).not.toBeNull();
    const keys = new Set(
      Array.from(block![1]!.matchAll(/^ {4}"([^"]+)": \{/gm), (entry) => entry[1]!),
    );
    for (const board of Object.values(BILLIGER_BOARDS)) {
      expect(keys.has(board.split), `prepare.py pins ${board.split}`).toBe(true);
    }
    // The cross-language split lives in a Git LFS zip; the script must fetch it
    // through the media host and pin both the archive and each member.
    expect(script).toContain('https://media.githubusercontent.com/media/');
    expect(script).toContain(
      '"sha256": "dbda2f2fc245c52386a72727bbabef36edbdfa0aec52539cd3003226a5fb35a6"',
    );
    expect(script).toContain('"bytes": 13332103,');
    for (const board of [
      'billiger-de-cross-deen',
      'billiger-de-cross-ende',
      'billiger-de-cross-enen',
      'billiger-de-cross-random',
    ] as const) {
      expect(script).toContain(`"member": "solute_cross_language/${BILLIGER_BOARDS[board].file}"`);
    }
  });

  it('maps each Billiger board to the split the workflow downloads', () => {
    const workflow = readFileSync(
      fileURLToPath(new URL('../../.github/workflows/rule-distill-arm.yml', import.meta.url)),
      'utf8',
    );
    for (const [board, spec] of Object.entries(BILLIGER_BOARDS)) {
      expect(workflow, board).toContain(`${board}) SPLIT=${spec.split} ;;`);
      expect(workflow, board).toContain(`${board}) DATASET=${board} ;;`);
    }
  });

  it('labels every board in the report title', async () => {
    for (const [dataset, label] of [
      ['wdc-block-s', 'WDC Block small'],
      ['wdc-products', 'WDC Products'],
      ['wdc-products-50cc', 'WDC Products 50cc'],
      ['wdc-products-20cc', 'WDC Products 20cc'],
      ['wdc-products-multi', 'WDC Products multi-class'],
      ['wdc-products-80cc-unseen', 'WDC Products 80cc/unseen'],
      ['wdc-products-80cc-halfseen', 'WDC Products 80cc/half-seen'],
      ['wdc-products-50cc-halfseen', 'WDC Products 50cc/half-seen'],
      ['wdc-products-20cc-halfseen', 'WDC Products 20cc/half-seen'],
      ['wdc-products-50cc-unseen', 'WDC Products 50cc/unseen'],
      ['wdc-products-20cc-unseen', 'WDC Products 20cc/unseen'],
      ['wdc-block-m', 'WDC Block medium'],
      ['billiger-de', 'Billiger.de Products (de, 80cc/050un)'],
      ['billiger-de-20cc', 'Billiger.de Products (de, 20cc/050un)'],
      ['billiger-de-50cc', 'Billiger.de Products (de, 50cc/050un)'],
      ['billiger-de-unseen', 'Billiger.de Products (de, 80cc/100un)'],
      ['billiger-de-en-unseen', 'Billiger.de Products (en, 80cc/100un)'],
      ['billiger-de-valid', 'Billiger.de Products (de, validation 80cc/000un)'],
      ['billiger-de-cross-deen', 'Billiger.de Products (cross de-en, 80cc/050un)'],
      ['billiger-de-cross-ende', 'Billiger.de Products (cross en-de, 80cc/050un)'],
      ['billiger-de-cross-enen', 'Billiger.de Products (cross en-en, 80cc/050un)'],
      ['billiger-de-cross-random', 'Billiger.de Products (cross random, 80cc/050un)'],
    ] as const) {
      stubRoundsVariant();
      const outcome = await runBlueprintRoundsArm(LEFT, RIGHT, LABELLED, {
        ...OPTIONS,
        dataset,
      });
      expect(outcome.reading.dataset).toBe(dataset);
      expect(renderBlueprintRoundsMarkdown(outcome.reading)).toContain(
        `# Blueprint execution rounds — ${label}`,
      );
    }
  });

  it('reads labelled pairs for both boards and drops unlabelled rows', () => {
    expect(
      parseRoundsLabelledPairs('wdc-block-s', [
        { ltable_id: '7', rtable_id: '9', label: '1' },
        { ltable_id: '7', rtable_id: '8', label: '0' },
        { ltable_id: '7', rtable_id: '10', label: '' },
      ]),
    ).toEqual([
      { leftId: '7', rightId: '9', positive: true },
      { leftId: '7', rightId: '8', positive: false },
    ]);
    expect(
      parseRoundsLabelledPairs('wdc-products', [
        { id_left: 'L1', id_right: 'R2', label: '0' },
        { id_left: 'L1', id_right: 'R3', label: '1' },
        { id_left: 'L1', id_right: 'R4', label: 'unknown' },
      ]),
    ).toEqual([
      { leftId: 'L1', rightId: 'R2', positive: false },
      { leftId: 'L1', rightId: 'R3', positive: true },
    ]);
  });

  it('splits a multi-class split into the pair-wise form with a seeded negative draw', () => {
    // Two clusters of two offers: the mapping names one left and one right
    // offer per cluster, and the negatives fill the pair-wise 1:8 ratio from
    // the remaining grid without touching a positive.
    const offers = [
      { id: '1', title: 'Alpha', brand: 'A' },
      { id: '2', title: 'Alpha', brand: 'A' },
      { id: '3', title: 'Beta', brand: 'B' },
      { id: '4', title: 'Beta', brand: 'B' },
    ];
    const positives = [
      { id_left: '1', id_right: '2' },
      { id_left: '3', id_right: '4' },
    ];
    const board = buildMultiClassBoard(offers, positives, { negatives: 6, seed: 7 });
    expect(board.left.map((row) => row.id)).toEqual(['1', '3']);
    expect(board.right.map((row) => row.id)).toEqual(['2', '4']);
    expect(board.pairs.filter((pair) => pair.positive)).toHaveLength(2);
    const negatives = board.pairs.filter((pair) => !pair.positive);
    expect(negatives).toHaveLength(2);
    for (const pair of negatives) {
      expect(pair).not.toEqual({ leftId: '1', rightId: '2', positive: false });
      expect(pair).not.toEqual({ leftId: '3', rightId: '4', positive: false });
    }
    const again = buildMultiClassBoard(offers, positives, { negatives: 6, seed: 7 });
    expect(again.pairs).toEqual(board.pairs);
  });

  it('anchors a slice on the records the labelled pairs name', () => {
    const rows = Array.from({ length: 10 }, (_, index) => ({ id: String(index) }));
    const positions = anchoredIndices(rows, 4, new Set(['7', '9']));
    expect(positions).toHaveLength(4);
    const ids = positions.map((position) => rows[position]!.id);
    expect(ids).toContain('7');
    expect(ids).toContain('9');
    expect(ids).toEqual([...new Set(ids)].sort((a, b) => Number(a) - Number(b)));
    expect(() => anchoredIndices(rows, 0, new Set())).toThrow(/positive integer/);
  });

  it('keeps every record when the table fits in the slice', () => {
    const rows = [{ id: 'a' }, { id: 'b' }];
    expect(anchoredIndices(rows, 5, new Set(['b']))).toEqual([0, 1]);
  });

  it('parses the labelled-record anchor flag and defaults it off', () => {
    expect(
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-include-labelled-records': '1',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toMatchObject({ includeLabelledRecords: true });
    expect(
      blueprintRoundsOptionsFromFlags((name) => (name === 'blueprint-rounds' ? '1' : undefined), {
        DEEPSEEK_API_KEY: 'k',
      }),
    ).toMatchObject({ includeLabelledRecords: false });
  });

  it('rejects a multi-class mapping that names an unknown offer', () => {
    expect(() => buildMultiClassBoard([{ id: '1' }], [{ id_left: '1', id_right: '2' }])).toThrow(
      /missing from offers.csv/,
    );
  });

  it('names the multi-class files the CLI reads', () => {
    expect(MULTI_CLASS_BOARD_FILES).toEqual({
      offers: 'offers.csv',
      positives: 'positive_mapping.csv',
    });
  });

  it('parses the cost ceiling flag and rejects invalid values', () => {
    expect(
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-max-cost-usd': '3.5',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toMatchObject({ maxCostUSD: 3.5 });
    for (const raw of ['0', '-2', 'abc', 'Infinity']) {
      expect(() =>
        blueprintRoundsOptionsFromFlags(
          (name) =>
            ({
              'blueprint-rounds': '1',
              'blueprint-rounds-max-cost-usd': raw,
            })[name],
          { DEEPSEEK_API_KEY: 'k' },
        ),
      ).toThrow(/must be a positive number/);
    }
  });

  it('parses the write-representative flag', () => {
    const options = blueprintRoundsOptionsFromFlags(
      (name) =>
        ({
          'blueprint-rounds': '1',
          'blueprint-rounds-write-representative': '1',
        })[name],
      { DEEPSEEK_API_KEY: 'k' },
    );
    expect(options).toMatchObject({ writeRepresentative: true });
    expect(
      blueprintRoundsOptionsFromFlags((name) => (name === 'blueprint-rounds' ? '1' : undefined), {
        DEEPSEEK_API_KEY: 'k',
      }),
    ).toMatchObject({ writeRepresentative: false });
  });

  it('defaults the model per provider and validates required flags', () => {
    expect(
      blueprintRoundsOptionsFromFlags((name) => (name === 'blueprint-rounds' ? '1' : undefined), {
        DEEPSEEK_API_KEY: 'd-key',
      }),
    ).toMatchObject({ provider: 'deepseek', model: 'deepseek-chat', recordRound: true });
    expect(blueprintRoundsOptionsFromFlags(() => undefined)).toBeUndefined();
    expect(() =>
      blueprintRoundsOptionsFromFlags((name) => (name === 'blueprint-rounds' ? '0' : undefined)),
    ).toThrow(/--blueprint-rounds=1 is required/);
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-provider': 'openai',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toThrow(/deepseek or zhipu/);
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (name) => (name === 'blueprint-rounds' ? '1' : undefined),
        {},
      ),
    ).toThrow(/DEEPSEEK_API_KEY is required/);
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-k': '0',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toThrow(/positive integer/);
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-record-round': 'maybe',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toThrow(/must be 0 or 1/);
    expect(() =>
      blueprintRoundsOptionsFromFlags(
        (name) =>
          ({
            'blueprint-rounds': '1',
            'blueprint-rounds-prompt-style': 'fancy',
          })[name],
        { DEEPSEEK_API_KEY: 'k' },
      ),
    ).toThrow(/prompt-style must be plain, codes or full/);
  });
});

describe('rankUnitCandidates', () => {
  it('orders by shared keys, then record-round blocker score, then unit index', () => {
    const shared = new Map<number, number>([
      [4, 1],
      [2, 1],
      [7, 2],
      [9, 1],
    ]);
    const blockers = new Map<number, number>([
      [4, 5.5],
      [2, 5.5],
      [9, 0.25],
    ]);
    // 7 wins on shared keys; 4 and 2 tie on both keys and blocker score so
    // the lower index goes first; 9 has no recorded edge score and is last.
    expect(rankUnitCandidates(shared, blockers, 4)).toEqual([7, 2, 4, 9]);
    expect(rankUnitCandidates(shared, blockers, 2)).toEqual([7, 2]);
  });

  it('keeps a blocker score of zero when the units never co-occur in a neighbour list', () => {
    const ranked = rankUnitCandidates(
      new Map<number, number>([
        [1, 1],
        [2, 1],
      ]),
      new Map([[1, 0.5]]),
      5,
    );
    expect(ranked).toEqual([1, 2]);
  });
});
