// Tests for the Blueprint-style semantic execution rounds: BM25 mutual
// neighbour lists, representative merging, anchored candidate-list decisions
// and the second hosted blocking-key design call.

import { describe, it, expect } from 'vitest';
import {
  buildAnchoredDecisionPrompt,
  buildNeighbourLists,
  designBlockingKeys,
  mergeRepresentative,
  modelCodeTokens,
  mutualNeighbourLists,
  parseBlockingKeyResponse,
  prepareBlockingKeyDesign,
  resolveAnchoredCandidates,
  SEMANTIC_ROUNDS_DEFAULT_CAP,
  tokenizeForBlocking,
} from '../../pipeline/semantic-rounds.js';
import type { LLMProvider, LLMRequest, LLMResponse } from '../../llm/providers.js';

function providerReturning(
  content: string,
  requests: LLMRequest[] = [],
  overrides: Partial<LLMResponse> = {},
): LLMProvider {
  return {
    id: 'stub:test',
    model: 'test-model',
    async complete(request: LLMRequest): Promise<LLMResponse> {
      requests.push(request);
      return {
        content,
        usage: { promptTokens: 11, completionTokens: 7 },
        model: 'test-model',
        ...overrides,
      };
    },
  };
}

describe('tokenizeForBlocking', () => {
  it('lowercases and splits Unicode words and digit runs', () => {
    expect(tokenizeForBlocking('Samsung Galaxy-S21 5G, café')).toEqual([
      'samsung',
      'galaxy',
      's21',
      '5g',
      'café',
    ]);
    expect(tokenizeForBlocking('...')).toEqual([]);
  });
});

describe('buildNeighbourLists', () => {
  const records = [
    { title: 'Samsung Galaxy S21 phone', brand: 'Samsung' },
    { title: 'Samsung Galaxy S20 phone', brand: 'Samsung' },
    { title: 'Sony headphones', brand: 'Sony' },
    { title: '', brand: '' },
  ];

  it('ranks neighbours by BM25 and keeps only the top k', () => {
    const lists = buildNeighbourLists(records, { fields: ['title', 'brand'], k: 1 });
    expect(lists.neighbours[0]).toEqual([1]);
    expect(lists.neighbours[1]).toEqual([0]);
    expect(lists.scores[0]!.length).toBe(1);
    expect(lists.scores[0]![0]).toBeGreaterThan(0);
    expect(lists.neighbours[2]).toEqual([]);
    expect(lists.neighbours[3]).toEqual([]);
  });

  it('breaks score ties by index and handles an all-empty corpus', () => {
    const lists = buildNeighbourLists(
      [{ title: 'alpha beta' }, { title: 'alpha beta' }, { title: 'alpha beta' }],
      { fields: ['title'], k: 2 },
    );
    expect(lists.neighbours[0]).toEqual([1, 2]);
    expect(lists.scores[0]![0]).toBe(lists.scores[0]![1]);
    const empty = buildNeighbourLists([{}, { title: '' }], { fields: ['title'] });
    expect(empty.neighbours).toEqual([[], []]);
  });

  it('truncates values to maxValueChars, reads numbers and accepts zero k1', () => {
    const lists = buildNeighbourLists(
      [
        { title: 'abcdefghxx', code: 42 },
        { title: 'abcdefghyy', code: 42 },
      ],
      { fields: ['title', 'code'], maxValueChars: 8, k: 2, k1: 0, b: 0 },
    );
    expect(lists.neighbours[0]).toEqual([1]);
    expect(lists.neighbours[1]).toEqual([0]);
  });

  it('validates its options', () => {
    expect(() => buildNeighbourLists(records, { fields: [] })).toThrow(/at least one field/);
    expect(() => buildNeighbourLists(records, { fields: [' '] })).toThrow(/non-empty/);
    expect(() => buildNeighbourLists(records, { fields: ['title'], k: 0 })).toThrow(
      /positive integer/,
    );
    expect(() => buildNeighbourLists(records, { fields: ['title'], maxValueChars: 0 })).toThrow(
      /maxValueChars/,
    );
    expect(() => buildNeighbourLists(records, { fields: ['title'], k1: -1 })).toThrow(/k1/);
    expect(() => buildNeighbourLists(records, { fields: ['title'], b: 2 })).toThrow(
      /within \[0, 1\]/,
    );
  });
});

describe('mutualNeighbourLists', () => {
  it('keeps records with a mutual neighbour and orders own then reverse lists', () => {
    const lists = {
      neighbours: [[1], [0, 2], [1], [2]],
      scores: [[3], [3, 2], [2], [1]],
    };
    const mutual = mutualNeighbourLists(lists);
    expect(mutual[0]).toEqual([1]);
    expect(mutual[1]).toEqual([0, 2]);
    expect(mutual[2]).toEqual([1, 3]);
    // Record 3 is retrieved by 2 but does not retrieve 2 back.
    expect(mutual[3]).toEqual([]);
  });

  it('deduplicates, drops self and out-of-range entries and honours the cap', () => {
    const lists = {
      neighbours: [[1, 1, 0, 99, 2], [0, 2], [0]],
      scores: [[3, 2, 1, 1, 1], [2, 1], [1]],
    };
    expect(mutualNeighbourLists(lists, { cap: 1 })[0]).toEqual([1]);
    expect(mutualNeighbourLists(lists)[0]).toEqual([1, 2]);
    expect(SEMANTIC_ROUNDS_DEFAULT_CAP).toBe(59);
    expect(() => mutualNeighbourLists(lists, { cap: 0 })).toThrow(/positive integer/);
  });
});

describe('mergeRepresentative', () => {
  it('picks the longest non-empty string per field and the first other value', () => {
    const representative = mergeRepresentative([
      { title: 'Phone', brand: '', price: 10, note: undefined },
      { title: 'Phone Pro Max', brand: 'Samsung', price: 20 },
      { title: 'Other', brand: '  ', note: 'extra' },
    ]);
    expect(representative).toEqual({
      brand: 'Samsung',
      note: 'extra',
      price: 10,
      title: 'Phone Pro Max',
    });
  });

  it('keeps the earliest string on equal length and rejects an empty cluster', () => {
    expect(mergeRepresentative([{ a: 'abc' }, { a: 'xyz' }])).toEqual({ a: 'abc' });
    expect(mergeRepresentative([{ a: undefined }, { a: null }])).toEqual({});
    expect(() => mergeRepresentative([])).toThrow(/at least one record/);
  });
});

describe('modelCodeTokens', () => {
  it('extracts mixed letter-digit tokens from title and brand only', () => {
    const tokens = modelCodeTokens({
      title: 'Canon EOS 5D Mark II DSLR Body EOS5D',
      brand: 'Canon 3M',
      description: 'Compatible with BG-E6 grip and LP-E6 battery',
      price: 1200,
    });
    expect(tokens).toEqual(['3m', '5d', 'eos5d']);
  });

  it('drops single characters, pure words, pure digits and non-string values', () => {
    expect(
      modelCodeTokens({
        title: 'A 5 X 5D MARK 2009 55mm 5D',
        brand: ['x1'],
      }),
    ).toEqual(['55mm', '5d']);
    expect(modelCodeTokens({ title: 'No codes here', brand: null })).toEqual([]);
    expect(modelCodeTokens({ title: 'D700 body' }, ['description'])).toEqual([]);
  });
});

describe('buildAnchoredDecisionPrompt', () => {
  it('anchors the identity card and numbers the candidate list', () => {
    const prompt = buildAnchoredDecisionPrompt({
      identityCard: 'Same product when the title and brand agree.',
      target: { title: 'Phone S21', brand: 'Samsung', nested: { x: 1 } },
      candidates: [{ title: 'Phone S20', brand: 'Samsung' }, { title: 'Headset' }],
    });
    expect(prompt.system).toContain('Identity card: Same product when the title and brand agree.');
    expect(prompt.system).toContain('{"selected":[candidate indexes]}');
    expect(prompt.user).toContain('Target: {"brand":"Samsung","title":"Phone S21"}');
    expect(prompt.user).toContain('[0] {"brand":"Samsung","title":"Phone S20"}');
    expect(prompt.user).toContain('[1] {"title":"Headset"}');
    expect(prompt.user).not.toContain('nested');
    expect(prompt.system).not.toContain('Model-code rule');
    expect(prompt.user).not.toContain('codes=');
  });

  it('states the model-code rule and appends code signatures in the codes style', () => {
    const prompt = buildAnchoredDecisionPrompt({
      identityCard: 'Same product when the title and brand agree.',
      promptStyle: 'codes',
      target: { title: 'Nikon D700 Body', brand: 'Nikon' },
      candidates: [
        { title: 'Nikon D80 Body', brand: 'Nikon' },
        { title: 'Nikon Camera Strap', brand: 'Nikon' },
      ],
    });
    expect(prompt.system).toContain('Model-code rule:');
    expect(prompt.system).toContain('both non-empty and differ');
    expect(prompt.system).toContain('ends with ` | codes=`');
    expect(prompt.user).toContain(
      'Target: {"brand":"Nikon","title":"Nikon D700 Body"} | codes=d700',
    );
    expect(prompt.user).toContain('[0] {"brand":"Nikon","title":"Nikon D80 Body"} | codes=d80');
    expect(prompt.user).toContain('[1] {"brand":"Nikon","title":"Nikon Camera Strap"}');
    expect(prompt.user).not.toContain('Nikon Camera Strap"} | codes=');
  });

  it('keeps the rule without the hints when codeHints is off', () => {
    const prompt = buildAnchoredDecisionPrompt({
      identityCard: 'Same product when the title and brand agree.',
      promptStyle: 'codes',
      codeHints: false,
      target: { title: 'Nikon D700 Body' },
      candidates: [{ title: 'Nikon D80 Body' }],
    });
    expect(prompt.system).toContain('Model-code rule:');
    expect(prompt.system).not.toContain('ends with ` | codes=`');
    expect(prompt.user).not.toContain('codes=');
  });

  it('states the full rule set and gives the identity card precedence in the full style', () => {
    const prompt = buildAnchoredDecisionPrompt({
      identityCard: 'IDENTIFIES: model code. VARIANT: capacity.',
      promptStyle: 'full',
      target: { title: 'Nikon D700 Body', brand: 'Nikon' },
      candidates: [{ title: 'Nikon D80 Body', brand: 'Nikon' }],
    });
    expect(prompt.system).toContain('You are an entity resolution expert.');
    expect(prompt.system).toContain('appears on one side only or differs');
    expect(prompt.system).toContain('Weigh numeric attributes');
    expect(prompt.system).toContain('lacks or contradicts');
    expect(prompt.system).toContain('A wrong match cannot be undone later');
    expect(prompt.system).toContain('it takes precedence');
    expect(prompt.system).toContain('IDENTIFIES: model code. VARIANT: capacity.');
    expect(prompt.system).toContain('{"selected":[candidate indexes]}');
    expect(prompt.system).not.toContain('Model-code rule:');
    expect(prompt.user).toContain('Target: {"brand":"Nikon","title":"Nikon D700 Body"}');
    expect(prompt.user).not.toContain('codes=');
  });

  it('requests a merged representative record when writeRepresentative is on', () => {
    const prompt = buildAnchoredDecisionPrompt({
      identityCard: 'Same product when the title and brand agree.',
      writeRepresentative: true,
      target: { title: 'Nikon D700 Body', brand: 'Nikon' },
      candidates: [{ title: 'Nikon D700 Body', brand: 'Nikon' }],
    });
    expect(prompt.system).toContain('also write one canonical representative record');
    expect(prompt.system).toContain("copy the target's values into the representative");
    expect(
      prompt.system.endsWith(
        'Return one JSON object only (no markdown, no prose): {"selected":[candidate indexes],"rep":{"<attribute>":"...", ...}}',
      ),
    ).toBe(true);
  });

  it('appends the representative request to the full rule set as well', () => {
    const prompt = buildAnchoredDecisionPrompt({
      identityCard: 'IDENTIFIES: model code.',
      promptStyle: 'full',
      writeRepresentative: true,
      target: { title: 'Nikon D700 Body', brand: 'Nikon' },
      candidates: [{ title: 'Nikon D80 Body', brand: 'Nikon' }],
    });
    expect(prompt.system).toContain('A wrong match cannot be undone later');
    expect(prompt.system).toContain('also write one canonical representative record');
    expect(prompt.system).toContain('{"selected":[candidate indexes],"rep":');
  });

  it('appends the representative request to the codes style as well', () => {
    const prompt = buildAnchoredDecisionPrompt({
      identityCard: 'Same product when the title and brand agree.',
      promptStyle: 'codes',
      writeRepresentative: true,
      target: { title: 'Nikon D700 Body', brand: 'Nikon' },
      candidates: [{ title: 'Nikon D80 Body', brand: 'Nikon' }],
    });
    expect(prompt.system).toContain('Model-code rule:');
    expect(prompt.system).toContain('also write one canonical representative record');
    expect(prompt.system).toContain('{"selected":[candidate indexes],"rep":');
  });

  it('rejects an unknown prompt style', () => {
    expect(() =>
      buildAnchoredDecisionPrompt({
        identityCard: 'x',
        target: { title: 'a' },
        candidates: [{ title: 'b' }],
        promptStyle: 'fancy' as never,
      }),
    ).toThrow(/promptStyle must be plain, codes or full/);
  });
});

describe('resolveAnchoredCandidates', () => {
  const options = {
    identityCard: 'Same product when the title and brand agree.',
    target: { title: 'Phone S21' },
    candidates: [{ title: 'Phone S20' }, { title: 'Phone S21' }, { title: 'Headset' }],
  };

  it('returns the sorted, deduplicated, in-range selection and its usage', async () => {
    const requests: LLMRequest[] = [];
    const provider = providerReturning('Here: {"selected":[2,1,1,9,-1,0.5,"x"]}', requests);
    const result = await resolveAnchoredCandidates(provider, {
      ...options,
      temperature: 0.1,
      maxValueChars: 40,
      maxTokens: 50,
    });
    expect(result).toEqual({
      selected: [1, 2],
      parsed: true,
      usage: { promptTokens: 11, completionTokens: 7 },
      model: 'test-model',
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]!.maxTokens).toBe(50);
    expect(requests[0]!.temperature).toBe(0.1);
    expect(requests[0]!.system).not.toContain('Model-code rule');
  });

  it('forwards the codes prompt style to the request', async () => {
    const requests: LLMRequest[] = [];
    const provider = providerReturning('{"selected":[1]}', requests);
    await resolveAnchoredCandidates(provider, {
      ...options,
      target: { title: 'Nikon D700' },
      promptStyle: 'codes',
    });
    expect(requests[0]!.system).toContain('Model-code rule:');
    expect(requests[0]!.user).toContain('| codes=d700');
  });

  it('parses a model-written representative when one was requested', async () => {
    const provider = providerReturning(
      '{"selected":[1],"rep":{"title":"  Phone S21 256GB  ","brand":"Samsung","price":299,"blank":"  ","nested":{"x":1},"list":["a"]}}',
    );
    const result = await resolveAnchoredCandidates(provider, {
      ...options,
      maxValueChars: 12,
      writeRepresentative: true,
    });
    expect(result.selected).toEqual([1]);
    expect(result.parsed).toBe(true);
    expect(result.representative).toEqual({
      title: 'Phone S21 25',
      brand: 'Samsung',
      price: '299',
    });
    expect(result.usage).toEqual({ promptTokens: 11, completionTokens: 7 });
  });

  it('drops an empty representative and ignores one that was not requested', async () => {
    const requested = await resolveAnchoredCandidates(
      providerReturning('{"selected":[],"rep":{"title":"   ","nested":{"x":1},"list":[]}}'),
      { ...options, writeRepresentative: true },
    );
    expect(requested.representative).toBeUndefined();
    expect('representative' in requested).toBe(false);
    for (const body of [
      '{"selected":[1],"rep":[]}',
      '{"selected":[1],"rep":"text"}',
      '{"selected":[1]}',
    ]) {
      const result = await resolveAnchoredCandidates(providerReturning(body), {
        ...options,
        writeRepresentative: true,
      });
      expect(result.selected).toEqual([1]);
      expect(result.representative).toBeUndefined();
    }
    const notRequested = await resolveAnchoredCandidates(
      providerReturning('{"selected":[0],"rep":{"title":"Phone S21"}}'),
      options,
    );
    expect(notRequested.representative).toBeUndefined();
    expect('representative' in notRequested).toBe(false);
  });

  it('treats an unparseable completion or a missing array as an empty selection', async () => {
    for (const content of [
      'no json here',
      '{"selected":',
      '{not json}',
      '{"other":1}',
      '{"selected":"1"}',
      '[1,2]',
      '{"selected":[1]} extra',
    ]) {
      const result = await resolveAnchoredCandidates(providerReturning(content), options);
      if (content === '{"selected":[1]} extra') {
        expect(result.selected).toEqual([1]);
        expect(result.parsed).toBe(true);
      } else {
        expect(result.selected).toEqual([]);
        expect(result.parsed).toBe(false);
      }
    }
  });

  it('validates its inputs', async () => {
    const provider = providerReturning('{"selected":[]}');
    await expect(
      resolveAnchoredCandidates(provider, { ...options, identityCard: '  ' }),
    ).rejects.toThrow(/identityCard/);
    await expect(
      resolveAnchoredCandidates(provider, { ...options, candidates: [] }),
    ).rejects.toThrow(/at least one candidate/);
    await expect(
      resolveAnchoredCandidates(provider, { ...options, maxValueChars: 0 }),
    ).rejects.toThrow(/maxValueChars/);
    await expect(resolveAnchoredCandidates(provider, { ...options, maxTokens: 0 })).rejects.toThrow(
      /maxTokens/,
    );
  });
});

describe('parseBlockingKeyResponse', () => {
  it('reads blocking keys and repairs raw regex backslashes', () => {
    expect(
      parseBlockingKeyResponse('{"blockingKeys":[{"field":"title","mode":"prefix","width":4}]}'),
    ).toEqual([{ field: 'title', mode: 'prefix', width: 4 }]);
    expect(
      parseBlockingKeyResponse(
        '```json\n{"blockingKeys":[{"field":"title","mode":"prefix","width":4}]}\n```',
      ),
    ).toEqual([{ field: 'title', mode: 'prefix', width: 4 }]);
    expect(parseBlockingKeyResponse('{"blockingKeys":[],"note":"\\p{L}"}')).toEqual([]);
    expect(parseBlockingKeyResponse('{"note":"nothing"}')).toEqual([]);
    expect(parseBlockingKeyResponse('{"blockingKeys":[]}')).toEqual([]);
  });

  it('rejects malformed completions', () => {
    expect(() => parseBlockingKeyResponse('no braces')).toThrow(/not valid JSON/);
    expect(() => parseBlockingKeyResponse('{not json}')).toThrow(/not valid JSON/);
    expect(() => parseBlockingKeyResponse('[1,2]')).toThrow(/not valid JSON/);
    expect(() =>
      parseBlockingKeyResponse('{"blockingKeys":[{"field":"title","mode":"bogus"}]}'),
    ).toThrow(/blockingKeys/);
    expect(
      parseBlockingKeyResponse(
        '{"blockingKeys":[{"field":"title","mode":"prefix","width":4}],"note":"\\p{L}"}',
      ),
    ).toEqual([{ field: 'title', mode: 'prefix', width: 4 }]);
  });
});

describe('prepareBlockingKeyDesign', () => {
  const records = [
    { title: 'Samsung Galaxy S21', brand: 'Samsung' },
    { title: 'Apple iPhone 13', brand: 'Apple' },
  ];
  const mergedPairs = [
    {
      left: { title: 'Samsung Galaxy S21', brand: 'Samsung' },
      right: { title: 'Galaxy S21 5G', brand: 'Samsung' },
      differingFields: ['title'],
    },
  ];
  const keptApartPairs = [
    {
      left: { title: 'Samsung Galaxy S21', brand: 'Samsung' },
      right: { title: 'Samsung Galaxy S20', brand: 'Samsung' },
    },
  ];

  it('pseudonymizes every value and annotates differing fields', () => {
    const prepared = prepareBlockingKeyDesign({ records, mergedPairs, keptApartPairs, seed: 5 });
    expect(prepared.records).toBe(2);
    expect(prepared.mergedPairs).toBe(1);
    expect(prepared.keptApartPairs).toBe(1);
    expect(prepared.replacedValues).toBeGreaterThan(0);
    expect(prepared.droppedRecords).toBe(0);
    expect(prepared.droppedPairs).toBe(0);
    expect(prepared.withinBudget).toBe(true);
    expect(prepared.prompt.system).toContain('blocking-key functions');
    expect(prepared.prompt.user).toContain('"differingFields":["title"]');
    expect(prepared.prompt.user).not.toContain('Samsung');
    expect(prepared.prompt.user).not.toContain('Galaxy');
    expect(prepared.prompt.user).toContain('"records"');
  });

  it('annotates merged pairs that omit differingFields with an empty list', () => {
    const prepared = prepareBlockingKeyDesign({
      records,
      mergedPairs: [{ left: records[0]!, right: records[1]! }],
      keptApartPairs,
    });
    expect(prepared.mergedPairs).toBe(1);
    expect(prepared.prompt.user).toContain('"differingFields":[]');
  });

  it('accepts an explicit field allowlist and defaults the optional evidence', () => {
    const prepared = prepareBlockingKeyDesign({
      records,
      fields: ['title'],
      maxValueChars: 4,
      maxArrayItems: 1,
      maxPayloadChars: 10,
    });
    expect(prepared.records).toBe(1);
    expect(prepared.mergedPairs).toBe(0);
    expect(prepared.keptApartPairs).toBe(0);
    expect(prepared.withinBudget).toBe(false);
    expect(prepared.droppedRecords).toBe(1);
    expect(prepared.prompt.user).not.toContain('brand');
  });

  it('drops kept-apart pairs, then merged pairs, then records to meet the budget', () => {
    const withPairs = prepareBlockingKeyDesign({
      records,
      mergedPairs,
      keptApartPairs,
      maxPayloadChars: 1,
    });
    expect(withPairs.mergedPairs).toBe(0);
    expect(withPairs.keptApartPairs).toBe(0);
    expect(withPairs.records).toBe(1);
    expect(withPairs.droppedPairs).toBe(2);
    expect(withPairs.droppedRecords).toBe(1);

    const full = prepareBlockingKeyDesign({ records, mergedPairs, keptApartPairs });
    const partial = prepareBlockingKeyDesign({
      records,
      mergedPairs,
      keptApartPairs,
      maxPayloadChars: full.payloadCharacters - 1,
    });
    expect(partial.keptApartPairs).toBe(0);
    expect(partial.mergedPairs).toBe(1);
    expect(partial.records).toBe(2);
    expect(partial.droppedPairs).toBe(1);
  });

  it('validates its options', () => {
    expect(() => prepareBlockingKeyDesign({ records, fields: [] })).toThrow(/fields/);
    expect(() => prepareBlockingKeyDesign({ records, fields: [' '] })).toThrow(/fields/);
    expect(() => prepareBlockingKeyDesign({ records, maxValueChars: 0 })).toThrow(/maxValueChars/);
    expect(() => prepareBlockingKeyDesign({ records, maxArrayItems: 0 })).toThrow(/maxArrayItems/);
    expect(() => prepareBlockingKeyDesign({ records, maxPayloadChars: 0 })).toThrow(
      /maxPayloadChars/,
    );
  });
});

describe('designBlockingKeys', () => {
  it('spends one call and returns the parsed keys and projection', async () => {
    const requests: LLMRequest[] = [];
    const provider = providerReturning(
      '{"blockingKeys":[{"field":"title","mode":"prefix","width":5},{"field":"brand","mode":"value"}]}',
      requests,
      { finishReason: 'stop' },
    );
    const result = await designBlockingKeys(provider, {
      records: [{ title: 'Samsung Galaxy S21', brand: 'Samsung' }],
      seed: 3,
      fields: ['title', 'brand'],
      maxValueChars: 60,
      maxTokens: 900,
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]!.maxTokens).toBe(900);
    expect(result.blockingKeys).toEqual([
      { field: 'title', mode: 'prefix', width: 5 },
      { field: 'brand', mode: 'value' },
    ]);
    expect(result.finishReason).toBe('stop');
    expect(result.model).toBe('test-model');
    expect(result.promptCharacters).toBeGreaterThan(0);
    expect(result.pseudonymization.records).toBe(1);
    expect(result.projection).toMatchObject({
      fields: 2,
      maxValueChars: 60,
      withinBudget: true,
    });
  });

  it('reports an absent finish reason and default projection limits', async () => {
    const provider = providerReturning('{"blockingKeys":[]}');
    const result = await designBlockingKeys(provider, { records: [{ title: 'A' }] });
    expect(result.finishReason).toBeUndefined();
    expect(result.blockingKeys).toEqual([]);
    expect(result.projection.fields).toBeNull();
  });
});
