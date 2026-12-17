import { describe, it, expect } from 'vitest';
import { coerce, coerceAll } from '../../normalization/type-coercion.js';

/**
 * Regression: `coerce()` is the schema gate that decides whether a value is
 * trusted from the cheap tier or handed to the ONNX/LLM fallback. A comma is
 * only a thousands separator when it groups exactly three digits (the grammar
 * the pattern layer matches). Stripping every comma made `1,2,3` the fabricated
 * value 123 and `1234,567` the value 1234567 — a fact the document never
 * stated. These tests pin the gate to fail closed on malformed grouping.
 */
describe('coerce number comma grouping', () => {
  describe('rejects malformed groups (fail closed to fallback)', () => {
    const malformed = [
      '1,2,3', // one-digit groups
      '12,34', // two-digit tail group
      '1,23,456', // a two-digit middle group
      '1234,567', // a four-digit head group
      '1,234,56', // a two-digit tail group after a valid one
      '10,00,000', // Indian 3:2:2 grouping is not in the documented contract
      '1,2,3.4', // malformed groups with a fractional part
      '1,234,567,8', // one stray digit after valid groups
    ];
    for (const raw of malformed) {
      it(`rejects ${raw}`, () => {
        const result = coerce(raw, 'number');
        expect(result.success, raw).toBe(false);
        expect(result.value, raw).toBeNull();
      });
    }

    it('rejects malformed grouping on the integer target too', () => {
      const result = coerce('1,2,3', 'integer');
      expect(result.success).toBe(false);
      expect(result.value).toBeNull();
    });

    it('rejects malformed grouping through coerceAll', () => {
      const results = coerceAll(
        { amount: '1,2,3', name: 'ok' },
        { amount: 'number', name: 'string' },
      );
      expect(results.get('amount')?.success).toBe(false);
      expect(results.get('name')?.value).toBe('ok');
    });
  });

  describe('accepts well-formed groups and ungrouped values (no regression)', () => {
    const valid = [
      ['1,234', 1234],
      ['1,234,567', 1234567],
      ['12,345,678', 12345678],
      ['1,234.56', 1234.56],
      ['-1,234', -1234],
      ['$1,234.56', 1234.56],
      ['1,234%', 12.34],
      ['1,234e3', 1234000],
      ['1 234', 1234], // space grouping is unchanged by this gate
      ['3.14', 3.14],
      ['1e3', 1000],
    ] as const;
    for (const [raw, expected] of valid) {
      it(`accepts ${raw}`, () => {
        const result = coerce(raw, 'number');
        expect(result.success, raw).toBe(true);
        expect(result.value, raw).toBe(expected);
      });
    }
  });
});
