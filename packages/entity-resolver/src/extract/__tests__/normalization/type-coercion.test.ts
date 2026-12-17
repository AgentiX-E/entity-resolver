import { describe, it, expect } from 'vitest';
import { coerce, coerceAll } from '../../normalization/type-coercion.js';

describe('coerce', () => {
  // ── String ──
  describe('string', () => {
    it('passes through string values', () => {
      const result = coerce('hello', 'string');
      expect(result.success).toBe(true);
      expect(result.value).toBe('hello');
    });

    it('trims whitespace', () => {
      const result = coerce('  hello  ', 'string');
      expect(result.value).toBe('hello');
    });

    it('converts number to string', () => {
      const result = coerce(42, 'string');
      expect(result.success).toBe(true);
      expect(result.value).toBe('42');
    });

    it('rejects empty string', () => {
      const result = coerce('  ', 'string');
      expect(result.success).toBe(false);
    });

    it('rejects null', () => {
      const result = coerce(null, 'string');
      expect(result.success).toBe(false);
    });
  });

  // ── Number ──
  describe('number', () => {
    it('coerces numeric string', () => {
      const result = coerce('42', 'number');
      expect(result.success).toBe(true);
      expect(result.value).toBe(42);
    });

    it('coerces float string', () => {
      const result = coerce('3.14', 'number');
      expect(result.success).toBe(true);
      expect(result.value).toBe(3.14);
    });

    it('coerces negative number', () => {
      const result = coerce('-10', 'number');
      expect(result.success).toBe(true);
      expect(result.value).toBe(-10);
    });

    it('strips thousand separators', () => {
      const result = coerce('1,234,567', 'number');
      expect(result.success).toBe(true);
      expect(result.value).toBe(1234567);
    });

    it('handles percentage', () => {
      const result = coerce('25%', 'number');
      expect(result.success).toBe(true);
      expect(result.value).toBe(0.25);
    });

    it('handles currency symbol', () => {
      const result = coerce('$99.99', 'number');
      expect(result.success).toBe(true);
      expect(result.value).toBe(99.99);
    });

    it('passes through number type', () => {
      const result = coerce(42, 'number');
      expect(result.success).toBe(true);
      expect(result.value).toBe(42);
    });

    it('rejects non-numeric string', () => {
      const result = coerce('hello', 'number');
      expect(result.success).toBe(false);
    });

    // Regression: parseFloat accepts a valid numeric prefix and ignores the
    // trailing junk (123abc -> 123). coerce() is the schema gate whose failure
    // hands a value to the ONNX/LLM fallback; a prefix match makes the gate
    // trust a value the source never stated. The cleaned string must be a
    // complete number, not merely start with one.
    it('rejects partially matched numeric junk instead of trusting a prefix', () => {
      const junk = ['123abc', '3.14.15', '12px', '1e3xyz', '12,34x'];
      for (const raw of junk) {
        const result = coerce(raw, 'number');
        expect(result.success, raw).toBe(false);
        expect(result.value, raw).toBeNull();
      }
      const asInteger = coerce('3.14.15', 'integer');
      expect(asInteger.success).toBe(false);
      expect(asInteger.value).toBeNull();
    });

    // Control: legitimate formatting must keep working — a naive "digits only"
    // guard would regress thousand separators, percent and currency forms.
    it('accepts complete formatted numbers with no regression', () => {
      const valid = [
        ['1,234,567', 1234567],
        ['25%', 0.25],
        ['$99.99', 99.99],
        ['-10', -10],
        ['3.14', 3.14],
        ['1e3', 1000],
      ] as const;
      for (const [raw, expected] of valid) {
        const result = coerce(raw, 'number');
        expect(result.success, raw).toBe(true);
        expect(result.value, raw).toBe(expected);
      }
    });
  });

  // ── Integer ──
  describe('integer', () => {
    it('coerces numeric string to integer', () => {
      const result = coerce('42', 'integer');
      expect(result.success).toBe(true);
      expect(result.value).toBe(42);
    });

    it('rounds float to integer', () => {
      const result = coerce('3.14', 'integer');
      expect(result.success).toBe(true);
      expect(result.value).toBe(3);
    });

    it('passes through integer type', () => {
      const result = coerce(42, 'integer');
      expect(result.success).toBe(true);
      expect(result.value).toBe(42);
    });

    it('rejects non-numeric', () => {
      const result = coerce('abc', 'integer');
      expect(result.success).toBe(false);
    });
  });

  // ── Boolean ──
  describe('boolean', () => {
    it('coerces "true"', () => {
      expect(coerce('true', 'boolean').value).toBe(true);
    });
    it('coerces "false"', () => {
      expect(coerce('false', 'boolean').value).toBe(false);
    });
    it('coerces "yes"', () => {
      expect(coerce('yes', 'boolean').value).toBe(true);
    });
    it('coerces "no"', () => {
      expect(coerce('no', 'boolean').value).toBe(false);
    });
    it('coerces "1"', () => {
      expect(coerce('1', 'boolean').value).toBe(true);
    });
    it('coerces "0"', () => {
      expect(coerce('0', 'boolean').value).toBe(false);
    });
    it('coerces Chinese 是', () => {
      expect(coerce('是', 'boolean').value).toBe(true);
    });
    it('coerces Chinese 否', () => {
      expect(coerce('否', 'boolean').value).toBe(false);
    });
    it('passes through boolean type', () => {
      expect(coerce(true, 'boolean').value).toBe(true);
    });

    it('rejects non-boolean', () => {
      const result = coerce('maybe', 'boolean');
      expect(result.success).toBe(false);
    });
  });

  // ── Date ──
  describe('date', () => {
    it('coerces ISO date string', () => {
      const result = coerce('2024-01-15', 'date');
      expect(result.success).toBe(true);
      expect(result.value).toBeInstanceOf(Date);
    });

    it('coerces ISO datetime string', () => {
      const result = coerce('2024-01-15T14:30:00Z', 'date');
      expect(result.success).toBe(true);
    });

    it('passes through Date object', () => {
      const d = new Date('2024-01-15');
      const result = coerce(d, 'date');
      expect(result.success).toBe(true);
      expect(result.value).toBe(d);
    });

    it('rejects non-date string', () => {
      const result = coerce('hello', 'date');
      expect(result.success).toBe(false);
    });

    it('rejects empty string', () => {
      const result = coerce('', 'date');
      expect(result.success).toBe(false);
    });

    // Regression: JS Date silently rolls an impossible calendar day forward
    // (2024-02-30 -> 2024-03-01). coerce() is the schema gate that decides
    // whether a value is accepted from the cheap pattern tier or handed to the
    // ONNX/LLM fallback. A rolled date must be rejected so the fallback runs,
    // matching normalizeDateValue's strict-readback contract.
    it('rejects calendar-invalid dates instead of rolling them over', () => {
      const invalid = ['2024-02-30', '2023-02-29', '2026-04-31', '2024-02-30T10:00:00Z'];
      for (const raw of invalid) {
        const result = coerce(raw, 'date');
        expect(result.success, raw).toBe(false);
        expect(result.value, raw).toBeNull();
      }
      const datetime = coerce('2024-02-30T10:00:00Z', 'datetime');
      expect(datetime.success).toBe(false);
      expect(datetime.value).toBeNull();
    });

    // The rolling guard must cover every numeric date shape `new Date()` accepts,
    // not only ISO hyphens. JS silently rolls an impossible day in slash-,
    // dot- and US month-first forms too (2024/02/30 -> 1 March,
    // 2023/02/29 -> 1 March), so those must be rejected at the schema gate as
    // well — otherwise a fabricated date reaches the caller and the ONNX/LLM
    // fallback never runs, disagreeing with normalizeDateValue's strict readback.
    it('rejects impossible days in slash, dot and US month-first dates', () => {
      const invalid = [
        '2024/02/30', // year-first slash: 30 February
        '2024.02.30', // year-first dot: 30 February
        '2024/04/31', // year-first slash: 31 April
        '2023/02/29', // year-first slash: leap day in a non-leap year
        '02/30/2024', // US month-first: 30 February
      ];
      for (const raw of invalid) {
        const result = coerce(raw, 'date');
        expect(result.success, raw).toBe(false);
        expect(result.value, raw).toBeNull();
      }
    });

    // Guard the fix: real dates in the same numeric shapes must still pass.
    it('accepts real dates in slash, dot and US month-first forms', () => {
      for (const raw of ['2024/02/29', '2024/12/25', '2024.12.25', '12/25/2024']) {
        expect(coerce(raw, 'date').success, raw).toBe(true);
      }
    });

    // Control: the calendar-aware guard must not reject real leap days or
    // otherwise valid ISO inputs — a naive month-length cap would be a regression.
    it('accepts real leap days and valid ISO datetimes', () => {
      const leap = coerce('2024-02-29', 'date');
      expect(leap.success).toBe(true);
      expect((leap.value as Date).toISOString().slice(0, 10)).toBe('2024-02-29');

      const datetime = coerce('2024-01-15T14:30:00Z', 'datetime');
      expect(datetime.success).toBe(true);
    });
  });

  // ── Time ──
  describe('time', () => {
    it('accepts HH:MM:SS format', () => {
      const result = coerce('14:30:00', 'time');
      expect(result.success).toBe(true);
      expect(result.value).toBe('14:30:00');
    });

    it('accepts HH:MM format and auto-fills seconds', () => {
      const result = coerce('14:30', 'time');
      expect(result.success).toBe(true);
      expect(result.value).toBe('14:30:00');
    });

    it('rejects non-time text', () => {
      const result = coerce('afternoon', 'time');
      expect(result.success).toBe(false);
    });
  });

  // ── Edge cases ──
  describe('edge cases', () => {
    it('handles undefined', () => {
      const result = coerce(undefined, 'string');
      expect(result.success).toBe(false);
    });

    it('handles null', () => {
      const result = coerce(null, 'number');
      expect(result.success).toBe(false);
    });

    it('unknown target type passes through as string', () => {
      const result = coerce(42, 'unknown' as never);
      expect(result.success).toBe(true);
      expect(result.value).toBe('42');
    });
  });
});

describe('coerceAll', () => {
  it('coerces multiple fields at once', () => {
    const results = coerceAll(
      { name: 'John', age: '42', active: 'true' },
      { name: 'string', age: 'number', active: 'boolean' },
    );
    expect(results.get('name')!.value).toBe('John');
    expect(results.get('age')!.value).toBe(42);
    expect(results.get('active')!.value).toBe(true);
  });

  it('falls back to string for unknown types', () => {
    const results = coerceAll({ x: 'hello' }, {});
    expect(results.get('x')!.value).toBe('hello');
    expect(results.get('x')!.targetType).toBe('string');
  });

  it('marks failed coercions', () => {
    const results = coerceAll({ x: 'hello' }, { x: 'number' });
    expect(results.get('x')!.success).toBe(false);
  });
});
