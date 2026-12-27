/**
 * Tests for the supporting modules that sit around the core pipeline:
 * domain extraction, native-JS scorers, embedding adapters, the SOP→config
 * bridge, block-parallel scoring and the legacy LLM adapter helpers.
 */
import { describe, it, expect } from 'vitest';
import { extractElectronicsFields, scoreProductPair } from '../../domain/electronics.js';
import {
  jsJaroWinkler,
  jsLevenshteinSimilarity,
  jsDice,
} from '../../matching/scorers/native-js.js';
import {
  normalizeMaxInputChars,
  openAICompatibleAdapter,
  readEmbeddingUsage,
  truncateEmbeddingInput,
  vertexAIAdapter,
} from '../../embedding/adapters.js';
import {
  selectBlockingStrategies,
  selectComparisons,
  buildPipelineConfig,
  detectCJK,
} from '../../pipeline/engine.js';
import { compareBlocks, groupByBlock } from '../../pipeline/parallel-scorer.js';
import {
  simpleMatchPrompt,
  fewShotMatchPrompt,
  standardMatchParser,
  deepSeekV4FlashConfig,
  glm4Config,
  glm4FlashConfig,
} from '../../pipeline/llm-adapter.js';
import type { MatchingSOP } from '../../pipeline/unified.js';
import type { ComparisonSpec } from '../../matching/comparison.js';
import type { FieldMetadata } from '../../types/core.js';

const SOP: MatchingSOP = {
  version: '1.0',
  domain: 'person',
  fieldHierarchy: {
    critical: ['email'],
    high: ['name', 'city'],
    medium: ['age'],
    low: ['notes'],
  },
  tolerances: { name: ['typo', 'reorder'], city: ['abbreviation'] },
  decisionRules: { match: 'm', review: 'r', nonMatch: 'n' },
  estimatedDensity: 0.1,
};

const fieldMeta = new Map<string, FieldMetadata>([
  ['name', { name: 'name', semanticType: 'name', cardinality: 10, isNumeric: false }],
]);

const nameComparison: ComparisonSpec = {
  field: 'name',
  scorerName: 'jaro_winkler',
  levels: [{ label: 'match', threshold: 0.8 }],
};

describe('extractElectronicsFields', () => {
  it('finds the longest known brand and the model codes', () => {
    const fields = extractElectronicsFields('Sony PS-LX350H Turntable 12 inch');
    expect(fields.brand).toBe('sony');
    expect(fields.models).toContain('PS-LX350H');
    expect(fields.size).toContain('12 inch');
  });

  it('leaves the brand empty when nothing is recognised', () => {
    const fields = extractElectronicsFields('generic widget x1');
    expect(fields.brand).toBe('');
  });

  it('captures numeric specs that are neither models nor sizes', () => {
    const fields = extractElectronicsFields('Sony 4K HDR TV 55 inch');
    expect(fields.specs).toContain('4K');
    expect(fields.color).toBe('');
  });
});

describe('scoreProductPair', () => {
  const sony = extractElectronicsFields('Sony PS-LX350H Turntable');

  it('rewards a brand and model match', () => {
    const result = scoreProductPair(sony, extractElectronicsFields('Sony PS-LX350H Turntable'));
    expect(result.brandMatch).toBe(1);
    expect(result.modelMatch).toBe(1);
    expect(result.score).toBeGreaterThan(0.6);
  });

  it('does not award a brand point when one side has no brand', () => {
    const result = scoreProductPair(
      { brand: '', models: ['X1'], specs: [], color: '', size: '' },
      { brand: 'sony', models: ['X1'], specs: [], color: '', size: '' },
    );
    expect(result.brandMatch).toBe(0);
    expect(result.modelMatch).toBe(1);
  });

  it('computes a Jaccard overlap over specs', () => {
    const result = scoreProductPair(
      { brand: 'a', models: [], specs: ['4k', 'hdr'], color: '', size: '' },
      { brand: 'a', models: [], specs: ['4k', 'hdr'], color: '', size: '' },
    );
    expect(result.score).toBeCloseTo(0.3 + 0.1, 6);
  });

  it('returns zero overlap when both spec sets are empty', () => {
    const result = scoreProductPair(
      { brand: 'a', models: [], specs: [], color: '', size: '' },
      { brand: 'a', models: [], specs: [], color: '', size: '' },
    );
    expect(result.score).toBeCloseTo(0.3, 6);
  });
});

describe('native JS scorers', () => {
  it('scores identical and empty strings at the extremes', () => {
    expect(jsJaroWinkler('abc', 'abc')).toBe(1);
    expect(jsJaroWinkler('', 'abc')).toBe(0);
    expect(jsLevenshteinSimilarity('abc', 'abc')).toBe(1);
    expect(jsLevenshteinSimilarity('', '')).toBe(1);
    expect(jsLevenshteinSimilarity('a', '')).toBe(0);
    expect(jsDice('abc', 'abc')).toBe(1);
    expect(jsDice('a', '')).toBe(0);
  });

  it('scores a near match below a perfect match', () => {
    const score = jsJaroWinkler('martha', 'marhta');
    expect(score).toBeGreaterThan(0.9);
    expect(score).toBeLessThan(1);
  });

  it('returns zero when no character matches', () => {
    expect(jsJaroWinkler('abc', 'xyz')).toBe(0);
  });

  it('scores levenshtein similarity by normalised distance', () => {
    expect(jsLevenshteinSimilarity('kitten', 'sitting')).toBeCloseTo(1 - 3 / 7, 6);
  });

  it('scores dice by bigram overlap', () => {
    expect(jsDice('night', 'nacht')).toBeCloseTo(2 / 8, 6);
  });
});

describe('embedding adapters', () => {
  it('builds and parses an OpenAI-compatible payload', () => {
    const adapter = openAICompatibleAdapter('embedding-3');
    expect(adapter.buildRequest(['a'])).toStrictEqual({ model: 'embedding-3', input: ['a'] });
    const vectors = adapter.parseResponse({ data: [{ embedding: [1, '2'] }] });
    expect(Array.from(vectors[0]!)).toStrictEqual([1, 2]);
  });

  it('reads embedding usage from prompt_tokens, total_tokens and rejects absent or malformed blocks', () => {
    expect(readEmbeddingUsage({ usage: { prompt_tokens: 12, total_tokens: 15 } })).toStrictEqual({
      promptTokens: 12,
    });
    expect(readEmbeddingUsage({ usage: { total_tokens: 9 } })).toStrictEqual({ promptTokens: 9 });
    expect(readEmbeddingUsage({})).toBeUndefined();
    expect(readEmbeddingUsage({ usage: null })).toBeUndefined();
    expect(readEmbeddingUsage({ usage: { prompt_tokens: '12' } })).toBeUndefined();
    expect(readEmbeddingUsage({ usage: { prompt_tokens: -1 } })).toBeUndefined();
    expect(readEmbeddingUsage({ usage: { total_tokens: Number.NaN } })).toBeUndefined();
  });

  it('rejects an OpenAI-compatible payload without data', () => {
    const adapter = openAICompatibleAdapter('m');
    expect(() => adapter.parseResponse({})).toThrow(/Missing data/);
    expect(() => adapter.parseResponse({ data: [{}] })).toThrow(/Missing data/);
  });

  it('names the provider error carried in a 2xx body that lacks data', () => {
    const adapter = openAICompatibleAdapter('m');
    expect(() => adapter.parseResponse({ error: { message: 'quota exhausted' } })).toThrow(
      /Missing data\[\]\.embedding \(provider error: quota exhausted\)/,
    );
    expect(() => adapter.parseResponse({ error: { message: '' } })).toThrow(/Missing data/);
    expect(() => adapter.parseResponse({ error: { code: '1214' } })).toThrow(/Missing data/);
  });

  it('bounds an input text without splitting a surrogate pair', () => {
    expect(truncateEmbeddingInput('abcdef', 10)).toBe('abcdef');
    expect(truncateEmbeddingInput('abcdef', 3)).toBe('abc');
    // U+1F600 is a surrogate pair: cutting between its halves drops the pair.
    expect(truncateEmbeddingInput('ab\u{1F600}', 3)).toBe('ab');
    expect(truncateEmbeddingInput('ab\u{1F600}', 4)).toBe('ab\u{1F600}');
  });

  it('validates the optional per-text character ceiling', () => {
    expect(normalizeMaxInputChars(undefined)).toBeUndefined();
    expect(normalizeMaxInputChars(6000)).toBe(6000);
    expect(() => normalizeMaxInputChars(0)).toThrow(/positive integer/);
    expect(() => normalizeMaxInputChars(1.5)).toThrow(/positive integer/);
  });

  it('builds and parses a Vertex AI payload', () => {
    const adapter = vertexAIAdapter();
    expect(adapter.buildRequest(['a'])).toStrictEqual({ instances: [{ content: 'a' }] });
    const vectors = adapter.parseResponse({ predictions: [{ embeddings: { values: [3, 4] } }] });
    expect(Array.from(vectors[0]!)).toStrictEqual([3, 4]);
  });

  it('rejects a malformed Vertex AI payload', () => {
    const adapter = vertexAIAdapter();
    expect(() => adapter.parseResponse({})).toThrow(/Missing predictions/);
    expect(() => adapter.parseResponse({ predictions: [{}] })).toThrow(/predictions/);
  });
});

describe('SOP → pipeline config', () => {
  it('derives exact, token and soundex strategies from the hierarchy', () => {
    const strategies = selectBlockingStrategies(SOP);
    expect(strategies.map((s) => s.name)).toStrictEqual([
      'exact_email',
      'fuzzy_name',
      'soundex_name',
      'fuzzy_city',
      'soundex_city',
    ]);
    expect(strategies[2]!.transforms).toStrictEqual(['soundex']);
  });

  it('falls back to a composite strategy when the SOP is empty', () => {
    const strategies = selectBlockingStrategies({
      ...SOP,
      fieldHierarchy: { critical: [], high: [], medium: [], low: [] },
    });
    expect(strategies).toStrictEqual([
      { name: 'all', type: 'composite', fields: [], transforms: ['lowercase'] },
    ]);
  });

  it('chooses exact comparisons for identifiers and fuzzy ones for tolerant fields', () => {
    const specs = selectComparisons(SOP, {
      email: 'email',
      name: 'text',
      city: 'text',
      age: 'numeric',
    });
    const byField = new Map(specs.map((s) => [s.field, s]));
    expect(byField.get('email')!.scorerName).toBe('exact');
    expect(byField.get('name')!.levels).toHaveLength(3);
    expect(byField.get('city')!.levels).toHaveLength(3);
    expect(byField.get('age')!.scorerName).toBe('exact');
  });

  it('uses the two-level fuzzy ladder for a field without tolerance rules', () => {
    const specs = selectComparisons(
      {
        ...SOP,
        fieldHierarchy: { critical: [], high: [], medium: ['nickname'], low: [] },
        tolerances: {},
      },
      {},
    );
    expect(specs[0]!.levels).toHaveLength(2);
  });

  it('builds a pipeline config and attaches the boundary gate on request', () => {
    const plan = buildPipelineConfig(SOP, { email: 'email' }, { useLLM: true, llmApiKey: 'k' });
    expect(plan.comparisons.length).toBeGreaterThan(0);
    expect(plan.blocking.passes).toHaveLength(3);
    expect(plan.boundaryGate?.apiKey).toBe('k');
    expect(plan.boundaryGate?.pairsPerRun).toBe(400);
    expect(plan.boundaryGate?.tokenBudget).toBe(200_000);
  });

  it('omits the boundary gate without a key', () => {
    const plan = buildPipelineConfig(SOP, { email: 'email' }, { useLLM: true });
    expect(plan.boundaryGate).toBeUndefined();
  });

  it('detects CJK content in the sampled rows', () => {
    expect(detectCJK([{ name: '张三' }], ['name'])).toBe(true);
    expect(detectCJK([{ name: 'Ann' }], ['name'])).toBe(false);
  });
});

describe('parallel scorer', () => {
  const records = [
    { name: 'ann lee' },
    { name: 'ann lee' },
    { name: 'bob ray' },
    { name: 'bob ray' },
  ];

  it('scores every pair inside every block', async () => {
    const scored = await compareBlocks(
      records,
      [[{ leftId: 0, rightId: 1 }], [{ leftId: 2, rightId: 3 }]],
      [nameComparison],
      fieldMeta,
      { concurrency: 2 },
    );
    expect(scored).toHaveLength(2);
    expect(scored[0]!.score).toBeCloseTo(1, 6);
    expect(scored[1]!.score).toBeCloseTo(1, 6);
  });

  it('returns an empty list for no blocks', async () => {
    await expect(compareBlocks(records, [], [nameComparison], fieldMeta)).resolves.toStrictEqual(
      [],
    );
  });

  it('chunks candidates into at most eight groups', () => {
    const candidates = Array.from({ length: 20 }, (_, i) => ({ leftId: i, rightId: i + 1 }));
    const groups = groupByBlock(candidates);
    expect(groups.flat()).toHaveLength(20);
    expect(groups.length).toBeLessThanOrEqual(8);
  });

  it('honours the minimum block size', () => {
    const groups = groupByBlock([{ leftId: 0, rightId: 1 }], 4);
    expect(groups).toHaveLength(1);
  });
});

describe('legacy LLM adapter helpers', () => {
  const pairs = [
    { leftId: 0, rightId: 1, leftText: 'Sony PSLX350H', rightText: 'Sony PS-LX350H' },
    { leftId: 2, rightId: 3, leftText: 'Bose 161', rightText: 'Boss 161 Speaker' },
  ];

  it('builds a numbered simple prompt', () => {
    const prompt = simpleMatchPrompt()(pairs);
    expect(prompt).toContain('1. Sony PSLX350H');
    expect(prompt).toContain('2. Bose 161');
  });

  it('builds a few-shot prompt with examples', () => {
    const prompt = fewShotMatchPrompt()(pairs);
    expect(prompt).toContain('Example:');
    expect(prompt).toContain('1. Sony PSLX350H | Sony PS-LX350H');
  });

  it('parses numbered verdicts case-insensitively', () => {
    const verdicts = standardMatchParser()('1. match\n2. NO_MATCH', pairs);
    expect(verdicts).toStrictEqual([
      { leftId: 0, rightId: 1, verdict: 'match' },
      { leftId: 2, rightId: 3, verdict: 'deny' },
    ]);
  });

  it('skips pairs the model did not answer', () => {
    expect(standardMatchParser()('1. MATCH', pairs)).toHaveLength(1);
  });

  it('accepts a parenthesised list marker', () => {
    const verdicts = standardMatchParser()('1) MATCH', [pairs[0]!]);
    expect(verdicts[0]!.verdict).toBe('match');
  });

  it('exposes ready-made configs with distinct endpoints', () => {
    expect(deepSeekV4FlashConfig('k').endpoint).toContain('deepseek.com');
    expect(glm4Config('k').endpoint).toContain('bigmodel.cn');
    expect(glm4FlashConfig('k').model).toBe('glm-4-flash');
    expect(glm4Config('k').headers.Authorization).toBe('Bearer k');
  });
});
