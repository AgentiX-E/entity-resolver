// Tests for Blueprint-style rule distillation: pseudonymization, prompt,
// strict policy validation, deterministic evaluation and the design call.

import { describe, it, expect } from 'vitest';
import {
  Pseudonymizer,
  assertPseudonymizedLeakFree,
  pseudonymizeSample,
  buildRuleDistillationPrompt,
  parseRulePolicy,
  parseRulePolicyResponse,
  evaluateRulePolicy,
  distillRulePolicy,
  projectRecord,
  blockingKeyFor,
  blockingKeysFor,
  classifyRecord,
  typesCompatible,
  RULE_DISTILL_MAX_CARD_CHARS,
  RULE_DISTILL_MAX_CONDITIONS,
  RULE_DISTILL_MAX_RULES,
  RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS,
  RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS,
  RULE_DISTILL_DEFAULT_MAX_PAYLOAD_CHARS,
} from '../../index.js';
import type {
  DistilledRulePolicy,
  LLMProvider,
  LLMRequest,
  LLMResponse,
  RawRecord,
  RuleDistillationOptions,
} from '../../index.js';
import { ValidationError } from '../../errors/hierarchy.js';

const VALID_POLICY = {
  identityCard: 'Two records denote the same company when the domain agrees.',
  rules: [
    {
      when: [{ field: 'domain', comparator: 'exact', operator: '>=', threshold: 1 }],
      verdict: 'match',
      confidence: 0.95,
    },
  ],
  defaultVerdict: 'pass',
  defaultConfidence: 0.5,
};

function parseFailure(mutate: (draft: Record<string, unknown>) => void, pattern: RegExp): void {
  const draft: Record<string, unknown> = structuredClone(VALID_POLICY);
  mutate(draft);
  expect(() => parseRulePolicy(draft)).toThrow(ValidationError);
  expect(() => parseRulePolicy(draft)).toThrow(pattern);
}

describe('Pseudonymizer', () => {
  it('substitutes letters, digits and CJK with same-class characters and keeps length', () => {
    const pseudonymizer = new Pseudonymizer(7);
    const mapped = pseudonymizer.mapText('Alice-42');
    expect(mapped).toHaveLength('Alice-42'.length);
    expect(mapped).toMatch(/^[A-Z][a-z]{4}-\d{2}$/);
    expect(mapped).not.toBe('Alice-42');
    for (let i = 0; i < mapped.length; i++) {
      if (/[A-Za-z0-9]/.test('Alice-42'[i]!)) expect(mapped[i]).not.toBe('Alice-42'[i]);
    }
  });

  it('covers Hanzi, hiragana, katakana and hangul within their own ranges', () => {
    const pseudonymizer = new Pseudonymizer(3);
    const han = pseudonymizer.mapText('张三');
    expect(Array.from(han)).toHaveLength(2);
    for (const char of han) {
      const cp = char.codePointAt(0)!;
      expect(cp).toBeGreaterThanOrEqual(0x4e00);
      expect(cp).toBeLessThanOrEqual(0x9fff);
    }
    expect(han).not.toBe('张三');

    const kana = pseudonymizer.mapText('あア');
    expect(kana.codePointAt(0)!).toBeGreaterThanOrEqual(0x3041);
    expect(kana.codePointAt(0)!).toBeLessThanOrEqual(0x3096);
    expect(kana.codePointAt(1)!).toBeGreaterThanOrEqual(0x30a1);
    expect(kana.codePointAt(1)!).toBeLessThanOrEqual(0x30fa);

    const hangul = pseudonymizer.mapText('가');
    expect(hangul.codePointAt(0)!).toBeGreaterThanOrEqual(0xac00);
    expect(hangul.codePointAt(0)!).toBeLessThanOrEqual(0xd7a3);
    expect(hangul).not.toBe('가');
  });

  it('leaves punctuation, symbols and emoji untouched', () => {
    const pseudonymizer = new Pseudonymizer(5);
    expect(pseudonymizer.mapText('--- ._/')).toBe('--- ._/');
    expect(pseudonymizer.mapText('😀')).toBe('😀');
    expect(pseudonymizer.mapText('')).toBe('');
  });

  it('substitutes non-Latin scripts within their own letter classes', () => {
    const pseudonymizer = new Pseudonymizer(17);
    const cases = [
      { source: 'Газпром', pattern: /^\p{Script=Cyrillic}+$/u },
      { source: 'Αθήνα', pattern: /^[\u0370-\u03ff\u1f00-\u1fff]+$/u },
      { source: 'القاهرة', pattern: /^\p{Script=Arabic}+$/u },
      { source: 'ירושלים', pattern: /^[\u05d0-\u05ea]+$/u },
      { source: 'Café', pattern: /^[A-Za-z\u00c0-\u024f]+$/u },
      { source: 'กรุงเทพ', pattern: /^[\u0e00-\u0e7f]+$/u },
      { source: 'दिल्ली', pattern: /^[\u0900-\u097f]+$/u },
    ] as const;
    for (const { source, pattern } of cases) {
      const mapped = pseudonymizer.mapText(source);
      expect(mapped).toHaveLength(source.length);
      expect(mapped).not.toBe(source);
      expect(mapped).toMatch(pattern);
      expect(pseudonymizer.mapText(source)).toBe(mapped);
    }
  });

  it('substitutes non-ASCII decimal digits and numeric symbols and preserves case', () => {
    const pseudonymizer = new Pseudonymizer(19);
    const mapped = pseudonymizer.mapText('१२३ ١٢٣');
    expect(mapped).not.toBe('१२३ ١٢٣');
    expect(mapped.split(' ')).toHaveLength(2);
    for (const token of mapped.split(' ')) {
      expect(token).toMatch(/^\p{Nd}+$/u);
    }
    expect(mapped.split(' ')[0]).not.toBe('१२३');
    expect(mapped.split(' ')[1]).not.toBe('١٢٣');

    const mixed = pseudonymizer.mapText('Ünlü АБВ abc');
    const [latin, cyrillic, ascii] = mixed.split(' ');
    expect(latin).toMatch(/^\p{Lu}\p{Ll}{3}$/u);
    expect(cyrillic).toMatch(/^\p{Script=Cyrillic}{3}$/u);
    expect(ascii).toMatch(/^[a-z]{3}$/u);

    const numeric = pseudonymizer.mapText('x²');
    expect(numeric).toHaveLength(2);
    expect(numeric[1]).not.toBe('²');
    expect(numeric[1]).toMatch(/^\p{N}$/u);
  });

  it('maps nested plain objects', () => {
    const pseudonymizer = new Pseudonymizer(23);
    const mapped = pseudonymizer.mapRecord({
      nested: { city: 'Москва', code: 42 },
    });
    const nested = mapped.nested as { city: string; code: number };
    expect(nested.city).not.toBe('Москва');
    expect(String(nested.code)).toHaveLength(2);
  });

  it('falls back to a same-case letter class for scripts outside the shipped blocks', () => {
    const pseudonymizer = new Pseudonymizer(29);
    const mapped = pseudonymizer.mapText('Ꭰ');
    expect(mapped).not.toBe('Ꭰ');
    expect(mapped).toMatch(/^\p{Lu}$/u);
  });

  it('is deterministic per seed and preserves shared prefixes', () => {
    const first = new Pseudonymizer(11);
    const second = new Pseudonymizer(11);
    const other = new Pseudonymizer(12);
    expect(first.mapText('Acme Corp')).toBe(second.mapText('Acme Corp'));
    expect(first.mapText('Acme Corp')).not.toBe(other.mapText('Acme Corp'));
    const short = first.mapText('Acme');
    const long = first.mapText('Acme Corporation');
    expect(long.startsWith(short)).toBe(true);
  });

  it('maps records recursively and leaves non-string scalars alone', () => {
    const pseudonymizer = new Pseudonymizer(9);
    const record: RawRecord = {
      name: 'Alice',
      count: 1234,
      tags: ['ab', 'cd'],
      flag: true,
      nothing: null,
      bad: Number.NaN,
    };
    const mapped = pseudonymizer.mapRecord(record);
    expect(mapped.name).not.toBe('Alice');
    expect(typeof mapped.count).toBe('number');
    expect(String(mapped.count)).toHaveLength(4);
    expect(mapped.count).not.toBe(1234);
    expect(Array.isArray(mapped.tags)).toBe(true);
    expect((mapped.tags as string[])[0]).not.toBe('ab');
    expect(mapped.flag).toBe(true);
    expect(mapped.nothing).toBeNull();
    expect(Number.isNaN(mapped.bad)).toBe(true);
    const negative = pseudonymizer.mapRecord({ delta: -42 });
    expect(String(negative.delta).startsWith('-')).toBe(true);
  });
});

describe('pseudonymizeSample and leak validation', () => {
  it('pseudonymizes records and pairs consistently and counts replacements', () => {
    const sample = pseudonymizeSample(
      {
        records: [
          { name: 'Acme Limited', city: 'Boston', missing: null },
          { name: 'Acme Limited', city: 'Boston', missing: null },
        ],
        pairs: [
          {
            left: { name: 'Acme Limited', city: 'Boston' },
            right: { name: 'Acme Ltd', city: 'Boston' },
          },
        ],
      },
      4,
    );
    expect(sample.leakFree).toBe(true);
    expect(sample.records).toHaveLength(2);
    expect(sample.pairs).toHaveLength(1);
    // name and city changed on both records: 4; two values per side of the pair: 4.
    expect(sample.replacedValues).toBe(8);
    expect(sample.records[0]!.name).toBe(sample.records[1]!.name);
    expect(sample.records[0]!.name).toBe(sample.pairs[0]!.left.name);
    expect(sample.pairs[0]!.right.name).not.toBe(sample.pairs[0]!.left.name);
    expect(sample.records[0]!.missing).toBeNull();
  });

  it('accepts a sample without pairs', () => {
    const sample = pseudonymizeSample({ records: [{ name: 'Solo' }] });
    expect(sample.pairs).toEqual([]);
    expect(sample.replacedValues).toBe(1);
  });

  it('retries with a derived seed when a synthetic token collides with an original token', () => {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz';
    let state = 123456789;
    const next = (): number => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state;
    };
    const tokens: string[] = [];
    for (let i = 0; i < 60; i++) {
      let token = '';
      for (let j = 0; j < 4; j++) token += alphabet.charAt(next() % 26);
      tokens.push(token);
    }
    const records: RawRecord[] = [{ name: tokens.join(' ') }];
    let collision: ReturnType<typeof pseudonymizeSample> | undefined;
    for (let seed = 0; seed < 600 && collision === undefined; seed++) {
      const candidate = pseudonymizeSample({ records }, seed);
      if (candidate.attempts > 1) collision = candidate;
    }
    expect(collision).toBeDefined();
    expect(collision!.attempts).toBeGreaterThan(1);
    expect(collision!.leakFree).toBe(true);
  });

  it('stays leak-free on non-Latin scripts', () => {
    const sample = pseudonymizeSample(
      {
        records: [
          { name: 'Газпром', city: 'Москва' },
          { name: 'Gazprom', city: 'Moscow' },
        ],
        pairs: [{ left: { name: 'Газпром' }, right: { name: 'Газпром Нефть' } }],
      },
      31,
    );
    expect(sample.leakFree).toBe(true);
    const serialized = JSON.stringify(sample);
    expect(serialized).not.toContain('Газпром');
    expect(serialized).not.toContain('Москва');
    expect(sample.records[0]!.name).not.toBe(sample.records[1]!.name);
  });

  it('rejects a payload that still carries an original identifying token', () => {
    expect(() => {
      assertPseudonymizedLeakFree(['SecretCompany'], ['SecretCompany']);
    }).toThrow(ValidationError);
    expect(() => {
      assertPseudonymizedLeakFree(['SecretCompany'], ['other']);
    }).not.toThrow();
    // Tokens shorter than three characters are not identifying.
    expect(() => {
      assertPseudonymizedLeakFree(['ab'], ['ab']);
    }).not.toThrow();
    // A three-character token with a digit is identifying, case-insensitively.
    expect(() => {
      assertPseudonymizedLeakFree(['ab1'], ['AB1']);
    }).toThrow(ValidationError);
    // A substring inside a longer synthetic token is not a leaked token.
    expect(() => {
      assertPseudonymizedLeakFree(['free'], ['lxfreefrolut']);
    }).not.toThrow();
    // Arrays and nested objects are traversed.
    expect(() => {
      assertPseudonymizedLeakFree([{ nested: ['DeepToken'] }], ['DeepToken']);
    }).toThrow(ValidationError);
    expect(() => {
      assertPseudonymizedLeakFree([['ListedName']], ['ListedName']);
    }).toThrow(ValidationError);
    expect(() => {
      assertPseudonymizedLeakFree([], ['anything']);
    }).not.toThrow();
    // Units are scoped: a different record's synthetic token may coincide with
    // this record's original token without being a leak of this record.
    expect(() => {
      assertPseudonymizedLeakFree(['free'], ['lxfreefrolut']);
    }).not.toThrow();
    expect(() => {
      assertPseudonymizedLeakFree(['abcd'], ['abcd']);
    }).toThrow(ValidationError);
    // Numeric values tokenize like strings and nulls are ignored.
    expect(() => {
      assertPseudonymizedLeakFree([1234], [1234]);
    }).toThrow(ValidationError);
    expect(() => {
      assertPseudonymizedLeakFree([null, 'DeepToken'], ['DeepToken']);
    }).toThrow(ValidationError);
  });
});

describe('buildRuleDistillationPrompt', () => {
  it('includes the comparator catalogue, field profile and pseudonymized payload only', () => {
    const sample = pseudonymizeSample(
      {
        records: [
          { name: 'Zephyr Holdings', city: 'Portland', note: '', empty: null, tags: ['a', 'b'] },
          { name: 'Zephyr Holdings', city: 'Portland', note: '', empty: null, tags: ['a', 'b'] },
        ],
        pairs: [
          {
            left: { name: 'Zephyr Holdings', city: 'Portland' },
            right: { name: 'Zephyr Holding', city: 'Portland' },
          },
        ],
      },
      6,
    );
    const prompt = buildRuleDistillationPrompt(sample);
    expect(prompt.system).toContain('token_set');
    expect(prompt.system).toContain("@base' with comparator 'score'");
    expect(prompt.system).toContain(String(RULE_DISTILL_MAX_RULES));
    expect(prompt.system).toContain(String(RULE_DISTILL_MAX_CONDITIONS));
    expect(prompt.user).not.toContain('Zephyr');
    expect(prompt.user).not.toContain('Portland');

    const payload = JSON.parse(prompt.user.split('\n')[1]!) as {
      fields: {
        field: string;
        present: number;
        distinct: number;
        avgLength: number;
        examples: string[];
      }[];
      records: RawRecord[];
      nearDuplicatePairs: unknown[];
    };
    const byName = new Map(payload.fields.map((entry) => [entry.field, entry]));
    expect(byName.get('name')!.present).toBe(2);
    expect(byName.get('name')!.distinct).toBe(1);
    expect(byName.get('name')!.avgLength).toBeGreaterThan(0);
    expect(byName.get('name')!.examples).toHaveLength(1);
    // Empty strings and nulls are missing, not values.
    expect(byName.get('note')!.present).toBe(0);
    expect(byName.get('empty')!.present).toBe(0);
    expect(byName.get('empty')!.avgLength).toBe(0);
    expect(byName.get('empty')!.examples).toEqual([]);
    // Arrays are profiled through their JSON text.
    expect(byName.get('tags')!.present).toBe(2);
    expect(payload.records).toHaveLength(2);
    expect(payload.nearDuplicatePairs).toHaveLength(1);
  });

  it('handles a prompt with no evidence pairs', () => {
    const sample = pseudonymizeSample({ records: [{ name: 'Solo' }] });
    const prompt = buildRuleDistillationPrompt(sample);
    const payload = JSON.parse(prompt.user.split('\n')[1]!) as { nearDuplicatePairs: unknown[] };
    expect(payload.nearDuplicatePairs).toEqual([]);
  });

  it('asks for the four-part card only in the structured card style', () => {
    const sample = pseudonymizeSample({ records: [{ name: 'Solo' }] });
    const sentence = buildRuleDistillationPrompt(sample);
    const structured = buildRuleDistillationPrompt(sample, { cardStyle: 'structured' });
    expect(sentence.system).toContain('one-sentence definition of when two records are the same');
    expect(sentence.system).not.toContain('IDENTIFIES:');
    expect(structured.system).toContain('IDENTIFIES:');
    expect(structured.system).toContain('HARMLESS:');
    expect(structured.system).toContain('VARIANT:');
    expect(structured.system).toContain('SAME MEANS:');
    expect(structured.system).toContain('at most 120 words');
    expect(structured.user).toEqual(sentence.user);
    expect(() => buildRuleDistillationPrompt(sample, { cardStyle: 'fancy' as never })).toThrow(
      /cardStyle must be sentence or structured/,
    );
  });
});

describe('design payload projection', () => {
  function promptStub(content: string): { provider: LLMProvider; requests: LLMRequest[] } {
    const requests: LLMRequest[] = [];
    return {
      requests,
      provider: {
        id: 'stub',
        model: 'stub-model',
        complete: (request: LLMRequest) => {
          requests.push(request);
          return Promise.resolve({
            content,
            usage: { promptTokens: 11, completionTokens: 22 },
            model: 'stub-model',
            finishReason: 'stop',
          });
        },
      },
    };
  }

  it('truncates strings by code points, caps arrays and recurses into objects', () => {
    const projected = projectRecord(
      {
        title: 'A'.repeat(200),
        tags: ['t1', 't2', 't3', 't4', 't5', 't6'],
        count: 42,
        ratio: 0.5,
        flag: true,
        empty: null,
        emoji: '😀😀😀😀😀',
        nested: { note: 'B'.repeat(100), list: [1, 2, 3, 4, 5] },
      },
      { maxValueChars: 10, maxArrayItems: 3 },
    );
    expect(projected.title).toBe('AAAAAAAAAA');
    expect(projected.tags).toEqual(['t1', 't2', 't3']);
    expect(projected.count).toBe(42);
    expect(projected.ratio).toBe(0.5);
    expect(projected.flag).toBe(true);
    expect(projected.empty).toBeNull();
    const nested = projected.nested as { note: string; list: number[] };
    expect(nested.note).toBe('BBBBBBBBBB');
    expect(nested.list).toEqual([1, 2, 3]);

    const shortEmoji = projectRecord({ emoji: '😀😀😀😀😀' }, { maxValueChars: 3 });
    expect(shortEmoji.emoji).toBe('😀😀😀');
    expect((shortEmoji.emoji as string).length).toBe(6);
  });

  it('keeps only the allowlisted fields, in allowlist order, and applies the default caps', () => {
    const projected = projectRecord(
      {
        name: 'Alpha Inc',
        domain: 'alpha.example',
        notes: 'X'.repeat(500),
        list: Array.from({ length: 10 }, (_, index) => index),
      },
      { fields: ['name', 'unknown', 'notes', 'list'] },
    );
    expect(Object.keys(projected)).toEqual(['name', 'notes', 'list']);
    expect((projected.notes as string).length).toBe(RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS);
    expect((projected.list as number[]).length).toBe(RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS);
  });

  it('rejects invalid projection limits and empty field allowlists before any call', async () => {
    const stub = promptStub(JSON.stringify(VALID_POLICY));
    for (const [option, pattern] of [
      [{ maxValueChars: 0 }, /maxValueChars must be a positive integer/],
      [{ maxValueChars: 1.5 }, /maxValueChars must be a positive integer/],
      [{ maxArrayItems: -1 }, /maxArrayItems must be a positive integer/],
      [{ maxPayloadChars: 0 }, /maxPayloadChars must be a positive integer/],
      [{ fields: [] }, /fields must list at least one field name/],
      [{ fields: ['name', '  '] }, /fields must contain non-empty field names/],
    ] as const) {
      await expect(
        distillRulePolicy(stub.provider, { records: [{ name: 'Alpha' }], ...option }),
      ).rejects.toThrow(pattern);
    }
    expect(stub.requests).toHaveLength(0);
  });

  it('projects before pseudonymizing and trims the payload to its character budget', async () => {
    const stub = promptStub(JSON.stringify(VALID_POLICY));
    const records = Array.from({ length: 5 }, (_, index) => ({
      name: `Company ${index}`,
      aliases: Array.from({ length: 8 }, (__, alias) => `alias-${index}-${alias}`),
      notes: 'Z'.repeat(400),
    }));
    const pairs = Array.from({ length: 3 }, (_, index) => ({
      left: { name: `Company ${index}` },
      right: { name: `Company ${index + 1}` },
    }));
    const unbounded = await distillRulePolicy(stub.provider, {
      records,
      pairs,
      fields: ['name', 'aliases'],
      maxValueChars: 12,
      maxArrayItems: 2,
    });
    expect(unbounded.projection.fields).toBe(2);
    expect(unbounded.projection.maxValueChars).toBe(12);
    expect(unbounded.projection.maxArrayItems).toBe(2);
    expect(unbounded.projection.maxPayloadChars).toBe(RULE_DISTILL_DEFAULT_MAX_PAYLOAD_CHARS);
    expect(unbounded.projection.droppedRecords).toBe(0);
    expect(unbounded.projection.droppedPairs).toBe(0);
    expect(unbounded.projection.withinBudget).toBe(true);
    expect(unbounded.pseudonymization.records).toBe(5);
    expect(unbounded.pseudonymization.pairs).toBe(3);

    const promptRequest = stub.requests[0]!;
    const userPayload = JSON.parse(promptRequest.user.split('\n')[1]!) as {
      records: Record<string, unknown>[];
      nearDuplicatePairs: unknown[];
    };
    expect(Object.keys(userPayload.records[0]!)).toEqual(['name', 'aliases']);
    expect((userPayload.records[0]!.aliases as string[]).length).toBe(2);
    expect(promptRequest.user).not.toContain('Company');
    expect(promptRequest.user).not.toContain('alias-');

    const budgeted = await distillRulePolicy(promptStub(JSON.stringify(VALID_POLICY)).provider, {
      records,
      pairs,
      fields: ['name', 'aliases'],
      maxValueChars: 12,
      maxArrayItems: 2,
      maxPayloadChars: unbounded.projection.payloadCharacters - 1,
    });
    expect(budgeted.projection.droppedPairs + budgeted.projection.droppedRecords).toBeGreaterThan(
      0,
    );
    expect(budgeted.projection.payloadCharacters).toBeLessThanOrEqual(
      unbounded.projection.payloadCharacters - 1,
    );
    expect(budgeted.projection.withinBudget).toBe(true);
    expect(budgeted.pseudonymization.records + budgeted.projection.droppedRecords).toBe(5);
    expect(budgeted.pseudonymization.pairs + budgeted.projection.droppedPairs).toBe(3);

    const impossible = await distillRulePolicy(promptStub(JSON.stringify(VALID_POLICY)).provider, {
      records,
      pairs,
      fields: ['name', 'aliases'],
      maxValueChars: 12,
      maxArrayItems: 2,
      maxPayloadChars: 1,
    });
    expect(impossible.pseudonymization.records).toBe(1);
    expect(impossible.pseudonymization.pairs).toBe(0);
    expect(impossible.projection.withinBudget).toBe(false);
  });
});

describe('parseRulePolicy', () => {
  it('accepts a valid policy and ignores unknown keys', () => {
    const policy = parseRulePolicy({ ...VALID_POLICY, explanation: 'ignored by the validator' });
    expect(policy).toEqual(VALID_POLICY);
    expect(parseRulePolicy({ ...VALID_POLICY, rules: [] }).rules).toEqual([]);
  });

  it('accepts an @base condition with the score comparator', () => {
    const parsed = parseRulePolicy({
      ...VALID_POLICY,
      rules: [
        {
          when: [{ field: '@base', comparator: 'score', operator: '>=', threshold: 0.8 }],
          verdict: 'no_match',
          confidence: 0.9,
        },
      ],
    });
    expect(parsed.rules[0]!.when[0]).toEqual({
      field: '@base',
      comparator: 'score',
      operator: '>=',
      threshold: 0.8,
    });
    expect(evaluateRulePolicy(parsed, {}, {}, 0.9).firedRule).toBe(0);
    expect(evaluateRulePolicy(parsed, {}, {}, 0.7).firedRule).toBeNull();
  });

  it('rejects every malformed shape with a ValidationError', () => {
    expect(() => parseRulePolicy(null)).toThrow(/must be a JSON object/);
    expect(() => parseRulePolicy([])).toThrow(/must be a JSON object/);
    parseFailure((d) => delete d.identityCard, /identityCard: must be a string/);
    parseFailure((d) => (d.identityCard = '   '), /identityCard: must not be empty/);
    parseFailure(
      (d) => (d.identityCard = 'x'.repeat(RULE_DISTILL_MAX_CARD_CHARS + 1)),
      /identityCard: must be at most/,
    );
    parseFailure((d) => (d.rules = 'none'), /rules: must be an array/);
    parseFailure(
      (d) =>
        (d.rules = Array.from({ length: RULE_DISTILL_MAX_RULES + 1 }, () => VALID_POLICY.rules[0])),
      /rules: must hold at most/,
    );
    parseFailure((d) => (d.rules = [null]), /rules\[0\]: must be an object/);
    parseFailure(
      (d) => (d.rules = [{ ...VALID_POLICY.rules[0], when: [] }]),
      /when: must be a non-empty array/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          {
            ...VALID_POLICY.rules[0],
            when: Array.from(
              { length: RULE_DISTILL_MAX_CONDITIONS + 1 },
              () => VALID_POLICY.rules[0]!.when[0],
            ),
          },
        ]),
      /when: must hold at most/,
    );
    parseFailure(
      (d) => (d.rules = [{ ...VALID_POLICY.rules[0], when: [null] }]),
      /when\[0\]: must be an object/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          { ...VALID_POLICY.rules[0], when: [{ ...VALID_POLICY.rules[0]!.when[0], field: '' }] },
        ]),
      /field: must not be empty/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          { ...VALID_POLICY.rules[0], when: [{ ...VALID_POLICY.rules[0]!.when[0], field: 7 }] },
        ]),
      /field: must be a string/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          {
            ...VALID_POLICY.rules[0],
            when: [{ field: '@base', comparator: 'exact', operator: '>=', threshold: 0.5 }],
          },
        ]),
      /comparator: must be "score" for the @base field/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          {
            ...VALID_POLICY.rules[0],
            when: [{ field: 'name', comparator: 'not_a_scorer', operator: '>=', threshold: 0.5 }],
          },
        ]),
      /unknown comparator "not_a_scorer"/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          {
            ...VALID_POLICY.rules[0],
            when: [{ ...VALID_POLICY.rules[0]!.when[0], operator: '==' }],
          },
        ]),
      /operator: must be one of/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          {
            ...VALID_POLICY.rules[0],
            when: [{ ...VALID_POLICY.rules[0]!.when[0], threshold: 1.2 }],
          },
        ]),
      /threshold: must be a number in \[0, 1\]/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          {
            ...VALID_POLICY.rules[0],
            when: [{ ...VALID_POLICY.rules[0]!.when[0], threshold: Number.NaN }],
          },
        ]),
      /threshold: must be a number in \[0, 1\]/,
    );
    parseFailure(
      (d) =>
        (d.rules = [
          {
            ...VALID_POLICY.rules[0],
            when: [{ ...VALID_POLICY.rules[0]!.when[0], threshold: '0.5' }],
          },
        ]),
      /threshold: must be a number in \[0, 1\]/,
    );
    parseFailure((d) => (d.defaultVerdict = 'maybe'), /defaultVerdict: must be/);
    parseFailure((d) => delete d.defaultVerdict, /defaultVerdict: must be a string/);
    parseFailure(
      (d) => (d.defaultConfidence = 0.4),
      /defaultConfidence: must be a number in \[0.5, 1\]/,
    );
    parseFailure(
      (d) => (d.rules = [{ ...VALID_POLICY.rules[0], verdict: 'maybe' }]),
      /verdict: must be/,
    );
    parseFailure(
      (d) => (d.rules = [{ ...VALID_POLICY.rules[0], verdict: 1 }]),
      /verdict: must be a string/,
    );
    parseFailure(
      (d) => (d.rules = [{ ...VALID_POLICY.rules[0], confidence: 0.49 }]),
      /confidence: must be a number/,
    );
  });
});

describe('parseRulePolicyResponse', () => {
  it('parses bare, fenced and prose-wrapped JSON', () => {
    expect(parseRulePolicyResponse(JSON.stringify(VALID_POLICY))).toEqual(VALID_POLICY);
    expect(
      parseRulePolicyResponse(
        '```json\n{"identityCard":"x","rules":[],"defaultVerdict":"pass","defaultConfidence":0.5}\n```',
      ),
    ).toEqual({
      identityCard: 'x',
      rules: [],
      defaultVerdict: 'pass',
      defaultConfidence: 0.5,
    });
    expect(
      parseRulePolicyResponse(
        '```{"identityCard":"x","rules":[],"defaultVerdict":"pass","defaultConfidence":0.5}```',
      ),
    ).toEqual({
      identityCard: 'x',
      rules: [],
      defaultVerdict: 'pass',
      defaultConfidence: 0.5,
    });
    expect(
      parseRulePolicyResponse(`Here is the policy: ${JSON.stringify(VALID_POLICY)} thanks.`),
    ).toEqual(VALID_POLICY);
    // A truncated fence without the closing marker still parses its object.
    expect(parseRulePolicyResponse(`\`\`\`json\n${JSON.stringify(VALID_POLICY)}`)).toEqual(
      VALID_POLICY,
    );
  });

  it('rejects a completion without a JSON object and invalid JSON', () => {
    expect(() => parseRulePolicyResponse('no braces here')).toThrow(/no JSON object/);
    expect(() => parseRulePolicyResponse('}{')).toThrow(/no JSON object/);
    expect(() => parseRulePolicyResponse('{not json}')).toThrow(/not valid JSON/);
  });
});

describe('evaluateRulePolicy', () => {
  const policy = (
    rules: DistilledRulePolicy['rules'],
    rest: Partial<DistilledRulePolicy> = {},
  ): DistilledRulePolicy => ({
    identityCard: 'card',
    rules,
    defaultVerdict: 'pass',
    defaultConfidence: 0.5,
    ...rest,
  });

  it('fires the first matching rule in order and maps verdicts to probabilities', () => {
    const matchPolicy = policy([
      {
        when: [{ field: 'domain', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'match',
        confidence: 0.9,
      },
      {
        when: [{ field: 'name', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'no_match',
        confidence: 0.8,
      },
    ]);
    const first = evaluateRulePolicy(
      matchPolicy,
      { domain: 'a.com', name: 'x' },
      { domain: 'a.com', name: 'y' },
      0.2,
      { blend: 'override' },
    );
    expect(first).toEqual({ probability: 0.9, firedRule: 0, verdict: 'match' });
    const second = evaluateRulePolicy(
      matchPolicy,
      { domain: 'a.com', name: 'x' },
      { domain: 'b.com', name: 'x' },
      0.7,
      { blend: 'override' },
    );
    expect(second.firedRule).toBe(1);
    expect(second.verdict).toBe('no_match');
    expect(second.probability).toBeCloseTo(0.2, 12);
  });

  it('evaluates each comparison operator on both sides of the threshold', () => {
    const base = { name: 'x' };
    const cases: [
      DistilledRulePolicy['rules'][number]['when'][number]['operator'],
      number,
      number,
      boolean,
    ][] = [
      ['>=', 0.5, 0.5, true],
      ['>=', 0.5, 0.49, false],
      ['>', 0.5, 0.5, false],
      ['>', 0.5, 0.51, true],
      ['<=', 0.5, 0.5, true],
      ['<=', 0.5, 0.51, false],
      ['<', 0.5, 0.5, false],
      ['<', 0.5, 0.49, true],
    ];
    for (const [operator, threshold, value, expected] of cases) {
      const outcome = evaluateRulePolicy(
        policy([
          {
            when: [{ field: '@base', comparator: 'score', operator, threshold }],
            verdict: 'match',
            confidence: 0.75,
          },
        ]),
        base,
        base,
        value,
        { blend: 'override' },
      );
      expect(outcome.firedRule).toBe(expected ? 0 : null);
      expect(outcome.probability).toBe(expected ? 0.75 : value);
    }
  });

  it('returns the base probability clamped to [0, 1] when the default passes', () => {
    const empty = policy([]);
    expect(evaluateRulePolicy(empty, {}, {})).toEqual({
      probability: 0.5,
      firedRule: null,
      verdict: 'pass',
    });
    expect(evaluateRulePolicy(empty, {}, {}, 2).probability).toBe(1);
    expect(evaluateRulePolicy(empty, {}, {}, -1).probability).toBe(0);
  });

  it('uses the default verdict when no rule fires', () => {
    const matchDefault = policy([], { defaultVerdict: 'match', defaultConfidence: 0.8 });
    expect(evaluateRulePolicy(matchDefault, {}, {}, 0.1, { blend: 'override' })).toEqual({
      probability: 0.8,
      firedRule: null,
      verdict: 'match',
    });
    const noMatchDefault = policy([], { defaultVerdict: 'no_match', defaultConfidence: 0.7 });
    const noMatch = evaluateRulePolicy(noMatchDefault, {}, {}, 0.9, { blend: 'override' });
    expect(noMatch.firedRule).toBeNull();
    expect(noMatch.verdict).toBe('no_match');
    expect(noMatch.probability).toBeCloseTo(0.3, 12);
  });

  it('monotone blending only moves the base probability in the verdict direction', () => {
    const policyMonotone = policy([
      {
        when: [{ field: 'domain', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'match',
        confidence: 0.9,
      },
      {
        when: [{ field: 'name', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'no_match',
        confidence: 0.8,
      },
    ]);
    const options = { blend: 'monotone' as const };
    // A match rule promotes a low base to its confidence and never lowers a
    // base that is already stronger than the rule.
    expect(
      evaluateRulePolicy(policyMonotone, { domain: 'a.com' }, { domain: 'a.com' }, 0.2, options)
        .probability,
    ).toBe(0.9);
    expect(
      evaluateRulePolicy(policyMonotone, { domain: 'a.com' }, { domain: 'a.com' }, 0.99, options)
        .probability,
    ).toBe(0.99);
    // A no_match rule caps the base at 1 - confidence and never raises it.
    expect(
      evaluateRulePolicy(policyMonotone, { name: 'x' }, { name: 'x' }, 0.7, options).probability,
    ).toBeCloseTo(0.2, 12);
    expect(
      evaluateRulePolicy(policyMonotone, { name: 'x' }, { name: 'x' }, 0.1, options).probability,
    ).toBe(0.1);
    // Default non-pass verdicts combine the same way; a pass leaves base intact.
    const matchDefault = policy([], { defaultVerdict: 'match', defaultConfidence: 0.8 });
    const noMatchDefault = policy([], { defaultVerdict: 'no_match', defaultConfidence: 0.7 });
    expect(evaluateRulePolicy(matchDefault, {}, {}, 0.1, options).probability).toBe(0.8);
    expect(evaluateRulePolicy(matchDefault, {}, {}, 0.95, options).probability).toBe(0.95);
    expect(evaluateRulePolicy(noMatchDefault, {}, {}, 0.9, options).probability).toBeCloseTo(
      0.3,
      12,
    );
    expect(evaluateRulePolicy(noMatchDefault, {}, {}, 0.1, options).probability).toBe(0.1);
    expect(evaluateRulePolicy(policy([]), {}, {}, 0.42, options).probability).toBe(0.42);
  });

  it('log-odds blending adds calibrated evidence and ignores a 0.5-confidence rule', () => {
    const policyLogodds = policy([
      {
        when: [{ field: 'domain', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'match',
        confidence: 0.97,
      },
      {
        when: [{ field: 'name', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'no_match',
        confidence: 0.55,
      },
      {
        when: [{ field: 'city', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'no_match',
        confidence: 0.5,
      },
    ]);
    const options = { blend: 'logodds' as const };
    const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
    const logit = (p: number): number => Math.log(p / (1 - p));
    const raised = evaluateRulePolicy(
      policyLogodds,
      { domain: 'a' },
      { domain: 'a' },
      0.6,
      options,
    ).probability;
    expect(raised).toBeCloseTo(sigmoid(logit(0.6) + logit(0.97)), 12);
    // A confident base stays confident rather than being pulled to 0.97.
    const confident = evaluateRulePolicy(
      policyLogodds,
      { domain: 'a' },
      { domain: 'a' },
      0.99,
      options,
    ).probability;
    expect(confident).toBeGreaterThan(0.999);
    // A weak no_match (0.55) barely lowers a high base.
    const lowered = evaluateRulePolicy(
      policyLogodds,
      { name: 'x' },
      { name: 'x' },
      0.9,
      options,
    ).probability;
    expect(lowered).toBeCloseTo(sigmoid(logit(0.9) + logit(0.45)), 12);
    expect(lowered).toBeGreaterThan(0.8);
    // A 0.5-confidence rule carries no evidence at all.
    expect(
      evaluateRulePolicy(policyLogodds, { city: 'x' }, { city: 'x' }, 0.37, options).probability,
    ).toBeCloseTo(0.37, 12);
    // Clamping keeps the sigmoid finite at the base extremes.
    expect(
      evaluateRulePolicy(policyLogodds, { domain: 'a' }, { domain: 'a' }, 1, options).probability,
    ).toBeLessThanOrEqual(1);
    expect(
      evaluateRulePolicy(policyLogodds, { name: 'x' }, { name: 'x' }, 0, options).probability,
    ).toBeGreaterThanOrEqual(0);
    // The product default is the measured best blend.
    expect(
      evaluateRulePolicy(policyLogodds, { domain: 'a' }, { domain: 'a' }, 0.6).probability,
    ).toBeCloseTo(raised, 12);
  });

  it('override blending keeps the rule confidence verbatim, even below a stronger base', () => {
    const matchPolicy = policy([
      {
        when: [{ field: 'domain', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'match',
        confidence: 0.9,
      },
    ]);
    expect(
      evaluateRulePolicy(matchPolicy, { domain: 'a' }, { domain: 'a' }, 0.99, {
        blend: 'override',
      }).probability,
    ).toBe(0.9);
  });

  it('fails a condition when the field is missing, null or empty on either side', () => {
    const rule = policy([
      {
        when: [{ field: 'postcode', comparator: 'exact', operator: '>=', threshold: 1 }],
        verdict: 'match',
        confidence: 0.9,
      },
    ]);
    const absent: [RawRecord, RawRecord][] = [
      [{}, { postcode: '12345' }],
      [{ postcode: '12345' }, {}],
      [{ postcode: null }, { postcode: '12345' }],
      [{ postcode: '12345' }, { postcode: null }],
      [{ postcode: '' }, { postcode: '12345' }],
      [{ postcode: '12345' }, { postcode: '' }],
    ];
    for (const [left, right] of absent) {
      expect(evaluateRulePolicy(rule, left, right, 0.3)).toEqual({
        probability: 0.3,
        firedRule: null,
        verdict: 'pass',
      });
    }
    expect(
      evaluateRulePolicy(rule, { postcode: '12345' }, { postcode: '12345' }, 0.3).firedRule,
    ).toBe(0);
  });
});

describe('distillRulePolicy', () => {
  function stubProvider(
    content: string,
    response: Partial<LLMResponse> = {},
  ): { provider: LLMProvider; requests: LLMRequest[] } {
    const requests: LLMRequest[] = [];
    return {
      requests,
      provider: {
        id: 'stub',
        model: 'stub-model',
        complete: (request: LLMRequest) => {
          requests.push(request);
          return Promise.resolve({
            content,
            usage: { promptTokens: 11, completionTokens: 22 },
            model: 'stub-model',
            ...response,
          });
        },
      },
    };
  }

  const baseOptions: RuleDistillationOptions = {
    records: [
      { name: 'Zephyr Holdings', city: 'Portland' },
      { name: 'Zephyr Holdings', city: 'Portland' },
      { other: 'Distinct Row' },
    ],
    pairs: [
      { left: { name: 'Zephyr Holdings' }, right: { name: 'Zephyr Holding' } },
      { left: { name: 'Alpha' }, right: { name: 'Alpha' } },
      { left: { name: 'Beta' }, right: { name: 'Gamma' } },
    ],
  };

  it('makes one design call with pseudonymized content and returns the policy and usage', async () => {
    const stub = stubProvider(JSON.stringify(VALID_POLICY), { finishReason: 'stop' });
    const result = await distillRulePolicy(stub.provider, {
      ...baseOptions,
      maxPairs: 2,
      maxRecords: 1,
    });
    expect(result.policy).toEqual(VALID_POLICY);
    expect(result.usage).toEqual({ promptTokens: 11, completionTokens: 22 });
    expect(result.model).toBe('stub-model');
    expect(result.finishReason).toBe('stop');
    expect(result.promptCharacters).toBeGreaterThan(100);
    expect(result.pseudonymization.records).toBe(1);
    expect(result.pseudonymization.pairs).toBe(2);
    expect(result.pseudonymization.replacedValues).toBeGreaterThan(0);
    expect(stub.requests).toHaveLength(1);
    const request = stub.requests[0]!;
    expect(request.user).not.toContain('Zephyr');
    expect(request.user).not.toContain('Portland');
    expect(request.maxTokens).toBe(2000);
    expect(request.temperature).toBe(0);
  });

  it('honours overrides and omits finishReason when the provider does not report one', async () => {
    const stub = stubProvider(JSON.stringify(VALID_POLICY));
    const result = await distillRulePolicy(stub.provider, {
      ...baseOptions,
      maxTokens: 123,
      temperature: 0.2,
      maxRecords: 10,
      maxPairs: 10,
    });
    expect(result.finishReason).toBeUndefined();
    expect(result.pseudonymization.records).toBe(2);
    expect(result.pseudonymization.pairs).toBe(3);
    expect(stub.requests[0]!.maxTokens).toBe(123);
    expect(stub.requests[0]!.temperature).toBe(0.2);
  });

  it('forwards the structured card style to the design request', async () => {
    const stub = stubProvider(JSON.stringify(VALID_POLICY));
    await distillRulePolicy(stub.provider, { ...baseOptions, cardStyle: 'structured' });
    expect(stub.requests[0]!.system).toContain('IDENTIFIES:');
    expect(stub.requests[0]!.system).toContain('SAME MEANS:');
  });

  it('accepts a records-only design request without evidence pairs', async () => {
    const stub = stubProvider(JSON.stringify(VALID_POLICY));
    const result = await distillRulePolicy(stub.provider, {
      records: [{ name: 'Solo Record' }, { name: 'Second Record' }],
    });
    expect(result.pseudonymization.pairs).toBe(0);
    expect(result.pseudonymization.records).toBe(2);
    expect(stub.requests[0]!.user).toContain('"nearDuplicatePairs":[]');
  });

  it('rejects invalid options and malformed completions before evaluating anything', async () => {
    const stub = stubProvider(JSON.stringify(VALID_POLICY));
    await expect(distillRulePolicy(stub.provider, { records: [] })).rejects.toThrow(
      /at least one record/,
    );
    await expect(
      distillRulePolicy(stub.provider, { ...baseOptions, maxRecords: 0 }),
    ).rejects.toThrow(/maxRecords must be a positive integer/);
    await expect(
      distillRulePolicy(stub.provider, { ...baseOptions, maxRecords: 1.5 }),
    ).rejects.toThrow(/maxRecords must be a positive integer/);
    await expect(distillRulePolicy(stub.provider, { ...baseOptions, maxPairs: 0 })).rejects.toThrow(
      /maxPairs must be a positive integer/,
    );
    await expect(distillRulePolicy(stubProvider('not json').provider, baseOptions)).rejects.toThrow(
      ValidationError,
    );
  });
});

describe('design-side blocking keys and entity-type classifiers (K and kappa)', () => {
  it('keeps the optional keys absent when the model omits them', () => {
    const policy = parseRulePolicy(structuredClone(VALID_POLICY));
    expect(policy.blockingKeys).toBeUndefined();
    expect(policy.entityTypes).toBeUndefined();
  });

  it('parses blocking keys and entity types strictly', () => {
    const policy = parseRulePolicy({
      ...structuredClone(VALID_POLICY),
      blockingKeys: [
        { field: 'title', mode: 'token' },
        { field: 'title', mode: 'prefix', width: 4 },
        { field: 'description', mode: 'digits' },
        { field: 'brand', mode: 'suffix', width: 3 },
      ],
      entityTypes: [
        { name: 'product', patterns: ['^\\p{L}+\\s\\p{N}+$', '^\\p{N}{4,}$'] },
        { name: 'person', patterns: ['^\\p{Lu}\\p{Ll}+$'] },
      ],
    });
    expect(policy.blockingKeys).toEqual([
      { field: 'title', mode: 'token' },
      { field: 'title', mode: 'prefix', width: 4 },
      { field: 'description', mode: 'digits' },
      { field: 'brand', mode: 'suffix', width: 3 },
    ]);
    expect(policy.entityTypes).toEqual([
      { name: 'product', patterns: ['^\\p{L}+\\s\\p{N}+$', '^\\p{N}{4,}$'] },
      { name: 'person', patterns: ['^\\p{Lu}\\p{Ll}+$'] },
    ]);
  });

  it('rejects malformed blocking keys', () => {
    expect(() =>
      parseRulePolicy({ ...structuredClone(VALID_POLICY), blockingKeys: 'title' }),
    ).toThrow(/blockingKeys: must be an array/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        blockingKeys: Array.from({ length: 9 }, () => ({ field: 'title', mode: 'value' })),
      }),
    ).toThrow(/blockingKeys: must hold at most 8 keys/);
    expect(() =>
      parseRulePolicy({ ...structuredClone(VALID_POLICY), blockingKeys: ['title'] }),
    ).toThrow(/blockingKeys\[0\]: must be an object/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        blockingKeys: [{ field: ' ', mode: 'value' }],
      }),
    ).toThrow(/blockingKeys\[0\]\.field: must not be empty/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        blockingKeys: [{ field: 'title', mode: 'stem' }],
      }),
    ).toThrow(/blockingKeys\[0\]\.mode: must be one of/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        blockingKeys: [{ field: 'title', mode: 'prefix' }],
      }),
    ).toThrow(/blockingKeys\[0\]\.width: must be an integer in \[1, 32\]/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        blockingKeys: [{ field: 'title', mode: 'suffix', width: 0 }],
      }),
    ).toThrow(/blockingKeys\[0\]\.width: must be an integer in \[1, 32\]/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        blockingKeys: [{ field: 'title', mode: 'prefix', width: 1.5 }],
      }),
    ).toThrow(/blockingKeys\[0\]\.width: must be an integer in \[1, 32\]/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        blockingKeys: [{ field: 'title', mode: 'prefix', width: 33 }],
      }),
    ).toThrow(/blockingKeys\[0\]\.width: must be an integer in \[1, 32\]/);
    const tolerated = parseRulePolicy({
      ...structuredClone(VALID_POLICY),
      blockingKeys: [
        { field: 'title', mode: 'value', width: 4 },
        { field: 'title', mode: 'digits', width: 3 },
        { field: 'title', mode: 'token', width: 2 },
      ],
    });
    expect(tolerated.blockingKeys).toEqual([
      { field: 'title', mode: 'value' },
      { field: 'title', mode: 'digits' },
      { field: 'title', mode: 'token' },
    ]);
  });

  it('rejects malformed entity types and regular expressions', () => {
    expect(() =>
      parseRulePolicy({ ...structuredClone(VALID_POLICY), entityTypes: 'product' }),
    ).toThrow(/entityTypes: must be an array/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: Array.from({ length: 13 }, (_, i) => ({ name: `t${i}`, patterns: ['^a$'] })),
      }),
    ).toThrow(/entityTypes: must hold at most 12 types/);
    expect(() =>
      parseRulePolicy({ ...structuredClone(VALID_POLICY), entityTypes: ['product'] }),
    ).toThrow(/entityTypes\[0\]: must be an object/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: [{ name: '', patterns: ['^a$'] }],
      }),
    ).toThrow(/entityTypes\[0\]\.name: must not be empty/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: [{ name: 'product', patterns: [] }],
      }),
    ).toThrow(/entityTypes\[0\]\.patterns: must be a non-empty array/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: [{ name: 'product', patterns: '^a$' }],
      }),
    ).toThrow(/entityTypes\[0\]\.patterns: must be a non-empty array/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: [{ name: 'product', patterns: Array.from({ length: 9 }, () => '^a$') }],
      }),
    ).toThrow(/entityTypes\[0\]\.patterns: must hold at most 8 patterns/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: [{ name: 'product', patterns: [''] }],
      }),
    ).toThrow(/entityTypes\[0\]\.patterns\[0\]: must not be empty/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: [{ name: 'product', patterns: ['a'.repeat(201)] }],
      }),
    ).toThrow(/entityTypes\[0\]\.patterns\[0\]: must be at most 200 characters/);
    expect(() =>
      parseRulePolicy({
        ...structuredClone(VALID_POLICY),
        entityTypes: [{ name: 'product', patterns: ['('] }],
      }),
    ).toThrow(/entityTypes\[0\]\.patterns\[0\]: must be a valid Unicode regular expression/);
  });

  it('states the blocking-key and entity-type schema in the design prompt', () => {
    const sample = pseudonymizeSample({ records: [{ title: 'Alpha 42' }] }, 3);
    const prompt = buildRuleDistillationPrompt(sample);
    expect(prompt.system).toContain('"blockingKeys":[{"field":"title","mode":"prefix","width":4}]');
    expect(prompt.system).toContain(
      '"entityTypes":[{"name":"product","patterns":["^\\p{L}+\\s\\p{N}+$"]}]}',
    );
    expect(prompt.system).toContain('shape only');
  });

  it('derives blocking keys in every mode and skips missing or empty fields', () => {
    const record: RawRecord = {
      title: '  Samsung Galaxy S21 5G  ',
      description: 'Model SM-G991B 128GB',
      brand: 'Samsung',
      price: 21990,
      empty: '   ',
    };
    expect(blockingKeyFor(record, { field: 'title', mode: 'value' })).toBe('samsung galaxy s21 5g');
    expect(blockingKeyFor(record, { field: 'title', mode: 'token' })).toBe('samsung');
    expect(blockingKeyFor(record, { field: 'title', mode: 'prefix', width: 7 })).toBe('samsung');
    expect(blockingKeyFor(record, { field: 'title', mode: 'suffix', width: 2 })).toBe('5g');
    expect(blockingKeyFor(record, { field: 'title', mode: 'prefix', width: 80 })).toBe(
      'samsung galaxy s21 5g',
    );
    expect(blockingKeyFor(record, { field: 'title', mode: 'digits' })).toBe('21-5');
    expect(blockingKeyFor(record, { field: 'description', mode: 'digits' })).toBe('991-128');
    expect(blockingKeyFor(record, { field: 'price', mode: 'value' })).toBe('21990');
    expect(
      blockingKeyFor({ title: 'No digits here' }, { field: 'title', mode: 'digits' }),
    ).toBeUndefined();
    expect(blockingKeyFor(record, { field: 'empty', mode: 'value' })).toBeUndefined();
    expect(blockingKeyFor(record, { field: 'missing', mode: 'value' })).toBeUndefined();
    expect(blockingKeyFor({ title: 12345 }, { field: 'title', mode: 'prefix', width: 3 })).toBe(
      '123',
    );
    expect(
      blockingKeyFor({ title: { nested: true } }, { field: 'title', mode: 'value' }),
    ).toBeUndefined();
    expect(blockingKeyFor({ title: null }, { field: 'title', mode: 'value' })).toBeUndefined();
    expect(blockingKeyFor({ title: true }, { field: 'title', mode: 'value' })).toBeUndefined();
    expect(blockingKeyFor({ title: 'Galaxy' }, { field: 'title', mode: 'prefix' })).toBeUndefined();
    expect(blockingKeyFor({ title: '---' }, { field: 'title', mode: 'token' })).toBeUndefined();
  });

  it('lists every key of a record with its field and mode prefix', () => {
    const keys = blockingKeysFor(
      { title: 'Galaxy S21', brand: 'Samsung' },
      {
        blockingKeys: [
          { field: 'title', mode: 'token' },
          { field: 'brand', mode: 'prefix', width: 3 },
          { field: 'missing', mode: 'value' },
        ],
      },
    );
    expect(keys).toEqual(['title:token:galaxy', 'brand:prefix:sam']);
    expect(blockingKeysFor({ title: 'Galaxy S21' }, {})).toEqual([]);
  });

  it('classifies records by shape patterns and checks type compatibility', () => {
    const policy = {
      identityCard: 'card',
      rules: [],
      defaultVerdict: 'pass' as const,
      defaultConfidence: 0.5,
      entityTypes: [
        { name: 'product', patterns: ['^\\p{L}+\\s\\p{N}+$'] },
        { name: 'numeric', patterns: ['^\\p{N}{3}$'] },
      ],
    };
    expect(classifyRecord({ title: 'Galaxy 21' }, policy)).toEqual(['product']);
    expect(classifyRecord({ price: 123 }, policy)).toEqual(['numeric']);
    expect(classifyRecord({ title: 'Galaxy' }, policy)).toEqual([]);
    expect(classifyRecord({ title: 'Galaxy 21' }, { ...policy, entityTypes: undefined })).toEqual(
      [],
    );
    expect(classifyRecord({}, policy)).toEqual([]);
    expect(classifyRecord({ flag: true, score: Number.NaN }, policy)).toEqual([]);
    expect(typesCompatible(['product'], ['product', 'numeric'])).toBe(true);
    expect(typesCompatible(['product'], ['numeric'])).toBe(false);
    expect(typesCompatible([], ['numeric'])).toBe(true);
    expect(typesCompatible(['product'], [])).toBe(true);
  });
});

describe('parseRulePolicyResponse backslash repair', () => {
  it('repairs raw regex backslashes that JSON forbids', () => {
    const content =
      '{"identityCard":"c","rules":[],"defaultVerdict":"pass","defaultConfidence":0.5,' +
      '"entityTypes":[{"name":"product","patterns":["^\\p{L}+\\s\\p{N}+$","\\d{4}\\.\\d{2}"]}]}';
    const policy = parseRulePolicyResponse(content);
    expect(policy.entityTypes).toEqual([
      { name: 'product', patterns: ['^\\p{L}+\\s\\p{N}+$', '\\d{4}\\.\\d{2}'] },
    ]);
  });

  it('keeps valid escapes and unicode escapes intact during a repair', () => {
    const content =
      '{"identityCard":"line\\nnext \\u00e9 \\"quoted\\" \\\\","rules":[],' +
      '"defaultVerdict":"pass","defaultConfidence":0.5,' +
      '"entityTypes":[{"name":"product","patterns":["^\\p{L}+$"]}]}';
    const policy = parseRulePolicyResponse(content);
    expect(policy.identityCard).toBe('line\nnext é "quoted" \\');
    expect(policy.entityTypes).toEqual([{ name: 'product', patterns: ['^\\p{L}+$'] }]);
  });

  it('still rejects a completion whose JSON cannot be repaired', () => {
    expect(() => parseRulePolicyResponse('{"identityCard":"c","rules":}')).toThrow(
      /not valid JSON/,
    );
    expect(() => parseRulePolicyResponse('{"identityCard":"c","rules":[')).toThrow(
      /contains no JSON object/,
    );
  });

  it('repairs an incomplete unicode escape', () => {
    const badUnicode = String.raw`{"identityCard":"a\uZZZZ","rules":[],"defaultVerdict":"pass","defaultConfidence":0.5}`;
    expect(parseRulePolicyResponse(badUnicode).identityCard).toBe('a\\uZZZZ');
  });
});
