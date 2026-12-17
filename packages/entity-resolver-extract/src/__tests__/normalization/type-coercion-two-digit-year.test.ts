import { describe, expect, it } from 'vitest';
import { coerce } from '../../normalization/type-coercion.js';

/**
 * Regression: hasRolledCalendarDay() only matched a four-digit year in its
 * US month-first branch. Two-digit-year numeric dates such as `02-30-24`
 * bypassed the guard and were handed to `new Date()`, which silently rolls an
 * impossible day into a date the document never stated (30 February 2024 ->
 * 1 March 2024; 29 February 1999 -> 1 March 1999). coerce() is the schema gate
 * deciding whether a value is trusted or handed to the ONNX/LLM fallback, so a
 * rolled date must fail closed — the same contract R70/R71/R72 established for
 * four-digit years.
 *
 * V8 maps a two-digit year with the ECMA-262 legacy rule: 00-68 -> 2000-2068,
 * 69-99 -> 1969-1999. The guard must apply the same century extension so a
 * leap day is judged against the correct month length (02-29-24 is real,
 * 02-29-99 is not).
 */
describe('coerce(date): two-digit-year month-first dates', () => {
  it('rejects impossible days in month-first two-digit-year dates', () => {
    const impossible = [
      '02-30-24', // 30 February 2024 -> rolls to 1 March
      '02/30/24', // slash separator
      '02.30.24', // dot separator
      '2-30-24', // single-digit month
      '02-29-99', // 1999 is not a leap year -> rolls to 1 March
      '02-29-69', // 1969 is not a leap year
      '02-31-68', // 31 February 2068 -> rolls
      '99-02-30', // year-first two-digit with impossible day
    ];
    for (const raw of impossible) {
      const result = coerce(raw, 'date');
      expect(result.success, raw).toBe(false);
      expect(result.value, raw).toBeNull();
    }
  });

  it('rejects impossible two-digit-year dates carrying a time suffix', () => {
    for (const raw of ['02-30-24T10:00:00Z', '02/30/24 10:00', '02-29-99T23:59:00']) {
      const result = coerce(raw, 'date');
      expect(result.success, raw).toBe(false);
      expect(result.value, raw).toBeNull();
      expect(coerce(raw, 'datetime').success, raw).toBe(false);
    }
  });

  it('accepts real two-digit-year dates including leap days', () => {
    const real = [
      '02-29-24', // 2024 leap day
      '02-29-00', // 2000 leap day (divisible by 400)
      '02-29-68', // 2068 leap day
      '12-31-99', // valid end of 1999
      '01-15-24', // ordinary date
    ];
    for (const raw of real) {
      expect(coerce(raw, 'date').success, raw).toBe(true);
    }
  });

  it('fails closed on two-digit-year shapes JS cannot parse at all', () => {
    // These match the numeric shape but `new Date()` rejects them outright;
    // the guard must still fail closed rather than let them reach the caller.
    for (const raw of ['00-00-00', '99-99-99', '12-99-24']) {
      const result = coerce(raw, 'date');
      expect(result.success, raw).toBe(false);
      expect(result.value, raw).toBeNull();
    }
  });

  it('rejects a month that only exists after JS rolls it into another year', () => {
    // 01-13-01: JS reads YY-M-D = 2001-13-01 and rolls month 13 into
    // 2002-01-12. The written month is out of range and must be rejected.
    const result = coerce('01-13-01', 'date');
    expect(result.success).toBe(false);
    expect(result.value).toBeNull();
  });

  it('keeps four-digit-year behaviour unchanged', () => {
    for (const raw of ['2024-02-29', '12/25/2024', '2024/02/29']) {
      expect(coerce(raw, 'date').success, raw).toBe(true);
    }
    for (const raw of ['2024-02-30', '02/30/2024', '2023-02-29']) {
      expect(coerce(raw, 'date').success, raw).toBe(false);
    }
  });
});
