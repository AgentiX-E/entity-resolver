import { describe, expect, it } from 'vitest';
import {
  buildExtractionSchema,
  parseJsonObject,
  readPayloadFields,
  validateExtractionPayload,
} from '../schema.js';
import type { FieldSpec } from '../types.js';

const FIELDS: readonly FieldSpec[] = [
  {
    name: 'contact_name',
    type: 'person_name',
    description: 'Full name of the contact.',
    required: true,
  },
  { name: 'email', type: 'email', description: 'Primary email address.' },
  { name: 'phones', type: 'phone', description: 'All phone numbers.', multi: true },
  { name: 'tier', type: 'string', description: 'Customer tier.', enumValues: ['gold', 'silver'] },
];

describe('buildExtractionSchema', () => {
  it('emits a 2020-12 object schema', () => {
    const schema = buildExtractionSchema(FIELDS, '1.2.3');
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.type).toBe('object');
    expect(String(schema.description)).toContain('1.2.3');
  });

  it('requires only fields marked required', () => {
    const schema = buildExtractionSchema(FIELDS);
    const fields = schema.properties as Record<string, Record<string, unknown>>;
    const inner = fields.fields!;
    expect(inner.required).toEqual(['contact_name']);
  });

  it('declares array values for multi fields', () => {
    const schema = buildExtractionSchema(FIELDS);
    const fields = schema.properties as Record<string, Record<string, unknown>>;
    const inner = fields.fields as Record<string, Record<string, unknown>>;
    const props = inner.properties as Record<string, Record<string, unknown>>;
    const phones = props.phones as Record<string, Record<string, unknown>>;
    const phoneProps = phones.properties as Record<string, Record<string, unknown>>;
    const value = phoneProps.value!;
    expect(value.type).toBe('array');
    expect(value.items).toEqual({ type: 'string' });
  });

  it('embeds enum constraints', () => {
    const schema = buildExtractionSchema(FIELDS);
    const fields = schema.properties as Record<string, Record<string, unknown>>;
    const inner = fields.fields as Record<string, Record<string, unknown>>;
    const props = inner.properties as Record<string, Record<string, unknown>>;
    const tier = props.tier as Record<string, Record<string, unknown>>;
    const tierProps = tier.properties as Record<string, Record<string, unknown>>;
    expect(tierProps.value!.enum).toEqual(['gold', 'silver']);
  });

  it('uses number type for numeric fields', () => {
    const schema = buildExtractionSchema([
      { name: 'amount', type: 'number', description: 'Contract amount.' },
    ]);
    const fields = schema.properties as Record<string, Record<string, unknown>>;
    const inner = fields.fields as Record<string, Record<string, unknown>>;
    const props = inner.properties as Record<string, Record<string, unknown>>;
    const amount = props.amount as Record<string, Record<string, unknown>>;
    const amountProps = amount.properties as Record<string, Record<string, unknown>>;
    expect(amountProps.value!.type).toBe('number');
  });
});

describe('parseJsonObject', () => {
  it('parses a plain object', () => {
    expect(parseJsonObject('{"fields":{}}')).toEqual({ fields: {} });
  });

  it('parses fenced JSON', () => {
    expect(parseJsonObject('```json\n{"fields":{"a":1}}\n```')).toEqual({ fields: { a: 1 } });
  });

  it('ignores leading and trailing prose', () => {
    expect(parseJsonObject('Here you go: {"fields":{}} thanks')).toEqual({ fields: {} });
  });

  it('returns null for invalid JSON', () => {
    expect(parseJsonObject('{not json')).toBeNull();
  });

  it('returns null for arrays', () => {
    expect(parseJsonObject('[1,2,3]')).toBeNull();
  });

  it('returns null for an empty string', () => {
    expect(parseJsonObject('   ')).toBeNull();
  });
});

describe('validateExtractionPayload', () => {
  it('accepts a well-formed payload', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'Zhang San', evidence: 'Zhang San', confidence: 0.9 },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('reports a missing required field', () => {
    const result = validateExtractionPayload({ fields: {} }, FIELDS);
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.path).toBe('$.fields.contact_name');
  });

  it('reports unknown fields and properties', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B', extra: true },
          nickname: { value: 'x', evidence: 'x' },
        },
        debug: true,
      },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    const paths = result.issues.map((issue) => issue.path);
    expect(paths).toContain('$.debug');
    expect(paths).toContain('$.fields.nickname');
    expect(paths).toContain('$.fields.contact_name.extra');
  });

  it('rejects a non-object payload', () => {
    const result = validateExtractionPayload('nope', FIELDS);
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.message).toContain('not an object');
  });

  it('rejects a missing fields object', () => {
    const result = validateExtractionPayload({}, FIELDS);
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.path).toBe('$.fields');
  });

  it('accepts scalar cross-type values for later coercion', () => {
    const result = validateExtractionPayload(
      { fields: { contact_name: { value: 42, evidence: '42' } } },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  it('rejects a composite value for a scalar field', () => {
    const result = validateExtractionPayload(
      { fields: { contact_name: { value: { first: 'A' }, evidence: 'A' } } },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.message).toContain('expected a string');
  });

  it('accepts a single value for a multi field as a one-element list', () => {
    // Models answer a multi-valued field with one value when the document only
    // states one. Treating that as a schema failure discarded correct answers
    // and triggered a repair round that could not help.
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          phones: { value: '123', evidence: '123' },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  it('still rejects a non-scalar value for a multi field', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          phones: { value: { n: 1 }, evidence: '1' },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.path.includes('phones'))).toBe(true);
  });

  it('accepts a list of evidence quotes', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          phones: { value: ['123', '456'], evidence: ['123', 'call 456'] },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  it('rejects an evidence list containing a non-string', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          phones: { value: ['123'], evidence: ['123', 456] },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.path.endsWith('.evidence'))).toBe(true);
  });

  it('rejects array items that are not coercible scalars', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          phones: { value: [{ n: 1 }], evidence: '1' },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(false);
  });

  it('rejects enum violations', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          tier: { value: 'bronze', evidence: 'bronze' },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.message.includes('enum'))).toBe(true);
  });

  it('rejects out-of-range confidence', () => {
    const result = validateExtractionPayload(
      { fields: { contact_name: { value: 'A B', evidence: 'A B', confidence: 1.5 } } },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.path).toBe('$.fields.contact_name.confidence');
  });

  it('rejects non-numeric confidence and non-string evidence', () => {
    const result = validateExtractionPayload(
      { fields: { contact_name: { value: 'A B', evidence: 5, confidence: 'high' } } },
      FIELDS,
    );
    expect(result.valid).toBe(false);
    expect(result.issues).toHaveLength(2);
  });

  it('rejects a non-object field entry', () => {
    const result = validateExtractionPayload({ fields: { contact_name: 'A B' } }, FIELDS);
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.message).toContain('not an object');
  });

  it('accepts null optional values', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          email: { value: null, evidence: '' },
        },
      },
      FIELDS,
    );
    expect(result.valid).toBe(true);
  });

  it('defers numeric parseability to the verifier', () => {
    const result = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
        },
      },
      [...FIELDS, { name: 'amount', type: 'number', description: 'x' }],
    );
    // amount is optional and absent: still valid
    expect(result.valid).toBe(true);
    const deferred = validateExtractionPayload(
      {
        fields: {
          contact_name: { value: 'A B', evidence: 'A B' },
          amount: { value: 'NaN', evidence: 'x' },
        },
      },
      [...FIELDS, { name: 'amount', type: 'number', description: 'x' }],
    );
    expect(deferred.valid).toBe(true);
  });
});

describe('readPayloadFields', () => {
  it('reads present entries', () => {
    const entries = readPayloadFields(
      {
        fields: {
          contact_name: { value: 'Zhang San', evidence: 'Zhang San', confidence: 0.88 },
          email: { value: null, evidence: '' },
        },
      },
      FIELDS,
    );
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({
      name: 'contact_name',
      value: 'Zhang San',
      evidence: ['Zhang San'],
      confidence: 0.88,
    });
    expect(entries[1]?.value).toBeNull();
  });

  it('returns an empty list when fields are missing', () => {
    expect(readPayloadFields({}, FIELDS)).toEqual([]);
  });

  it('filters non-string array items', () => {
    const entries = readPayloadFields(
      { fields: { phones: { value: ['1', 2, '3'], evidence: 'x' } } },
      FIELDS,
    );
    expect(entries[0]?.value).toEqual(['1', '3']);
  });

  it('reads an evidence list, dropping empty quotes', () => {
    const entries = readPayloadFields(
      { fields: { phones: { value: ['1'], evidence: ['1', ''] } } },
      FIELDS,
    );
    expect(entries[0]?.evidence).toEqual(['1']);
  });

  it('reports no evidence for a non-string, non-list quote', () => {
    const entries = readPayloadFields(
      { fields: { phones: { value: ['1'], evidence: 42 } } },
      FIELDS,
    );
    expect(entries[0]?.evidence).toEqual([]);
  });

  it('wraps a single value into a list for a multi field', () => {
    const entries = readPayloadFields(
      { fields: { phones: { value: 123, evidence: '123' } } },
      FIELDS,
    );
    expect(entries[0]?.value).toEqual(['123']);
  });

  it('leaves a scalar field as a scalar', () => {
    const entries = readPayloadFields(
      { fields: { contact_name: { value: 'A B', evidence: 'A B' } } },
      FIELDS,
    );
    expect(entries[0]?.value).toBe('A B');
  });

  it('treats a non-object entry as absent', () => {
    expect(readPayloadFields({ fields: { email: 'x' } }, FIELDS)).toEqual([]);
  });
});

describe('per-field lists of entry objects', () => {
  it('merges a list of value/evidence entries into one field entry', () => {
    const payload = {
      fields: {
        contact_name: { value: 'A B', evidence: 'A B' },
        phones: [
          { value: '123', evidence: 'call 123', confidence: 0.9 },
          { value: '456', evidence: 'call 456', confidence: 0.7 },
        ],
      },
    };
    expect(validateExtractionPayload(payload, FIELDS).valid).toBe(true);
    const phones = readPayloadFields(payload, FIELDS).find((entry) => entry.name === 'phones');
    expect(phones?.value).toEqual(['123', '456']);
    expect(phones?.evidence).toEqual(['call 123', 'call 456']);
    expect(phones?.confidence).toBe(0.7);
  });

  it('reads an empty list as an absent multi field', () => {
    const payload = {
      fields: { contact_name: { value: 'A B', evidence: 'A B' }, phones: [] },
    };
    expect(validateExtractionPayload(payload, FIELDS).valid).toBe(true);
    const phones = readPayloadFields(payload, FIELDS).find((entry) => entry.name === 'phones');
    expect(phones?.value).toEqual([]);
    expect(phones?.evidence).toEqual([]);
  });

  it('keeps rejecting a list that contains a non-entry', () => {
    const payload = {
      fields: { contact_name: { value: 'A B', evidence: 'A B' }, phones: ['123', '456'] },
    };
    const result = validateExtractionPayload(payload, FIELDS);
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.path === '$.fields.phones')).toBe(true);
  });

  it('keeps rejecting an unexpected property inside an entry list', () => {
    const payload = {
      fields: {
        contact_name: { value: 'A B', evidence: 'A B' },
        phones: [{ value: '123', evidence: '123', extra: true }],
      },
    };
    const result = validateExtractionPayload(payload, FIELDS);
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.path === '$.fields.phones')).toBe(true);
  });

  it('reads a one-entry list for a single-valued field', () => {
    const payload = { fields: { contact_name: [{ value: 'A B', evidence: 'A B' }] } };
    expect(validateExtractionPayload(payload, FIELDS).valid).toBe(true);
    const entry = readPayloadFields(payload, FIELDS).find((item) => item.name === 'contact_name');
    expect(entry?.value).toBe('A B');
  });

  it('rejects two distinct values for a single-valued field', () => {
    const payload = {
      fields: {
        contact_name: [
          { value: 'A B', evidence: 'A B' },
          { value: 'C D', evidence: 'C D' },
        ],
      },
    };
    expect(validateExtractionPayload(payload, FIELDS).valid).toBe(false);
  });

  it('flattens array values and keeps only string quotes inside entries', () => {
    const payload = {
      fields: {
        contact_name: { value: 'A B', evidence: 'A B' },
        phones: [
          { value: ['123', '124'], evidence: ['123', '', 45], confidence: 'high' },
          { value: null, evidence: 42 },
        ],
      },
    };
    expect(validateExtractionPayload(payload, FIELDS).valid).toBe(true);
    const phones = readPayloadFields(payload, FIELDS).find((entry) => entry.name === 'phones');
    expect(phones?.value).toEqual(['123', '124']);
    expect(phones?.evidence).toEqual(['123']);
    expect(phones?.confidence).toBeNull();
  });

  it('reads an empty or null-only list for a scalar field as absent', () => {
    for (const raw of [[], [{ value: null, evidence: '' }]]) {
      const payload = { fields: { contact_name: raw } };
      expect(validateExtractionPayload(payload, FIELDS).valid).toBe(true);
      const entry = readPayloadFields(payload, FIELDS).find((item) => item.name === 'contact_name');
      expect(entry?.value).toBeNull();
      expect(entry?.evidence).toEqual([]);
      expect(entry?.confidence).toBeNull();
    }
  });

  it('still reports an unknown field answered as a list', () => {
    const payload = {
      fields: {
        contact_name: { value: 'A B', evidence: 'A B' },
        nickname: [{ value: 'x', evidence: 'x' }],
      },
    };
    const result = validateExtractionPayload(payload, FIELDS);
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.path === '$.fields.nickname')).toBe(true);
  });
});
