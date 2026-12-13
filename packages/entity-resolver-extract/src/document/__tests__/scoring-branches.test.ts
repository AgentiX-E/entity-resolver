import { describe, expect, it } from 'vitest';
import {
  bootstrapCI,
  documentExactMatch,
  scoreFields,
} from '../evaluate.js';
import {
  buildExtractionSchema,
  parseJsonObject,
  validateExtractionPayload,
} from '../schema.js';
import { isValidUscc, normalizeEmailValue } from '../normalize.js';
import { joinItems, readingOrder, unionBBox } from '../reading-order.js';
import type { FieldSpec, TextItem } from '../types.js';

describe('scoreFields — asymmetric cases', () => {
  it('scores a field that only the prediction reports', () => {
    const summary = scoreFields([{ email: ['a@b.com'] }], [{}]);
    const email = summary.perField.find((score) => score.field === 'email');
    expect(email?.precision).toBe(0);
    expect(email?.recall).toBe(0);
    expect(summary.microF1).toBe(0);
  });

  it('scores a field that only the gold reports', () => {
    const summary = scoreFields([{}], [{ email: ['a@b.com'] }]);
    const email = summary.perField.find((score) => score.field === 'email');
    expect(email?.precision).toBe(0);
    expect(email?.recall).toBe(0);
  });
});

describe('documentExactMatch — multi-valued fields', () => {
  it('rejects a document that reports only part of the gold list', () => {
    const exact = documentExactMatch([{ email: ['a@b.com'] }], [{ email: ['a@b.com', 'c@d.com'] }]);
    expect(exact).toBe(0);
  });

  it('accepts a document that reports the full list', () => {
    const exact = documentExactMatch(
      [{ email: ['c@d.com', 'a@b.com'] }],
      [{ email: ['a@b.com', 'c@d.com'] }],
    );
    expect(exact).toBe(1);
  });
});

describe('bootstrapCI — degenerate inputs', () => {
  it('returns a zero interval for an empty sample', () => {
    expect(bootstrapCI([])).toStrictEqual({ mean: 0, lower: 0, upper: 0, resamples: 0 });
  });
});

const enumMultiField: FieldSpec = {
  name: 'colors',
  type: 'string',
  description: 'colors',
  multi: true,
  enumValues: ['red', 'blue'],
};

describe('buildExtractionSchema', () => {
  it('constrains array items to the enum for a multi-valued field', () => {
    const schema = JSON.stringify(buildExtractionSchema([enumMultiField]));
    expect(schema).toContain('"colors":{"type":"object"');
    expect(schema).toContain('"value":{"type":"array","items":{"type":"string","enum":["red","blue"]}');
  });
});

describe('parseJsonObject', () => {
  it('rejects a top-level array', () => {
    expect(parseJsonObject('[1,2,3]')).toBeNull();
  });

  it('rejects malformed json', () => {
    expect(parseJsonObject('{ "fields": ')).toBeNull();
  });
});

describe('validateExtractionPayload — enum and numeric edges', () => {
  it('rejects a non-member item in a multi-valued enum', () => {
    const result = validateExtractionPayload(
      { fields: { colors: { value: ['green'], evidence: 'x' } } },
      [enumMultiField],
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.message === 'value not in enum')).toBe(true);
  });

  it('accepts a member item in a multi-valued enum', () => {
    const result = validateExtractionPayload(
      { fields: { colors: { value: ['red', 'blue'], evidence: 'x' } } },
      [enumMultiField],
    );
    expect(result.valid).toBe(true);
  });

  it('compares a numeric enum member by its string form', () => {
    const numericEnum: FieldSpec = {
      name: 'count',
      type: 'string',
      description: 'count',
      enumValues: ['42'],
    };
    expect(
      validateExtractionPayload({ fields: { count: { value: 42, evidence: 'x' } } }, [numericEnum])
        .valid,
    ).toBe(true);
  });

  it('compares a boolean enum member by its string form', () => {
    const booleanEnum: FieldSpec = {
      name: 'flag',
      type: 'string',
      description: 'flag',
      enumValues: ['true'],
    };
    expect(
      validateExtractionPayload({ fields: { flag: { value: true, evidence: 'x' } } }, [booleanEnum])
        .valid,
    ).toBe(true);
  });

  it('rejects a non-finite number', () => {
    const numberField: FieldSpec = { name: 'amount', type: 'number', description: 'amount' };
    const result = validateExtractionPayload(
      { fields: { amount: { value: Number.NaN, evidence: 'x' } } },
      [numberField],
    );
    expect(result.valid).toBe(false);
  });
});

describe('normalizeEmailValue', () => {
  it('rejects an empty domain label', () => {
    expect(normalizeEmailValue('a@b..com')).toBeNull();
  });
});

describe('isValidUscc', () => {
  it('rejects a character outside the credit-code alphabet', () => {
    expect(isValidUscc('91350100M0001000DI')).toBe(false);
  });

  it('accepts a code whose weighted sum is a multiple of 31', () => {
    // Body chosen so that sum(weights * index) % 31 === 0, hence check digit 0.
    expect(isValidUscc('91350100M0001000D0')).toBe(true);
  });
});

describe('reading order — degenerate geometry', () => {
  const item = (text: string, x0: number, y0: number, x1: number, y1: number): TextItem => ({
    text,
    bbox: { x0, y0, x1, y1 },
  });

  it('returns an empty box for an empty item list', () => {
    expect(unionBBox([])).toStrictEqual({ x0: 0, y0: 0, x1: 0, y1: 0 });
  });

  it('handles items that overlap completely (no gutter to split on)', () => {
    const items = [item('a', 0, 0, 10, 10), item('b', 0, 0, 10, 10)];
    expect(readingOrder(items)).toHaveLength(2);
  });

  it('keeps zero-height items on separate lines (no overlap to group by)', () => {
    const items = [item('a', 0, 0, 10, 0), item('b', 20, 0, 30, 0)];
    expect(joinItems(items)).toBe('a\nb');
  });

  it('keeps input order for a single item', () => {
    const items = [item('only', 0, 0, 10, 10)];
    expect(joinItems(items)).toBe('only');
  });
});
