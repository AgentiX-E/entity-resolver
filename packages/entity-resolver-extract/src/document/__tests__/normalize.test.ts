import { describe, expect, it } from 'vitest';
import {
  isValidCnId,
  isValidUscc,
  normalizeDateValue,
  normalizeEmailValue,
  normalizeOrganization,
  normalizePersonName,
  normalizePhoneValue,
} from '../normalize.js';

describe('normalizePhoneValue', () => {
  it('normalizes a mainland mobile number with spaces', () => {
    const result = normalizePhoneValue('138 0013 8000');
    expect(result).toEqual({
      e164: '+8613800138000',
      digits: '13800138000',
      extension: null,
      kind: 'mobile',
    });
  });

  it('normalizes a mobile with dashes and country code', () => {
    expect(normalizePhoneValue('+86-138-0013-8000').e164).toBe('+8613800138000');
  });

  it('normalizes a mobile already prefixed with 86', () => {
    expect(normalizePhoneValue('8613800138000').e164).toBe('+8613800138000');
  });

  it('converts a 00 international prefix', () => {
    const result = normalizePhoneValue('0044 20 7946 0958');
    expect(result.e164).toBe('+442079460958');
    expect(result.kind).toBe('international');
  });

  it('normalizes a landline with area code', () => {
    const result = normalizePhoneValue('010-12345678');
    expect(result.e164).toBe('+861012345678');
    expect(result.kind).toBe('landline');
  });

  it('keeps service numbers as digits without a country code', () => {
    const result = normalizePhoneValue('400-123-4567');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('service');
    expect(result.digits).toBe('4001234567');
  });

  it('keeps local numbers without inventing a country code', () => {
    const result = normalizePhoneValue('1234567');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('landline');
  });

  it('extracts an extension', () => {
    const result = normalizePhoneValue('+86 21 1234 5678 ext. 123');
    expect(result.extension).toBe('123');
    expect(result.e164).toBe('+862112345678');
  });

  it('extracts a CJK extension marker', () => {
    expect(normalizePhoneValue('021-12345678转888').extension).toBe('888');
  });

  it('rejects numbers that are too short', () => {
    const result = normalizePhoneValue('123');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('unknown');
  });

  it('rejects an over-long international number', () => {
    const result = normalizePhoneValue('+1234567890123456789');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('unknown');
  });

  it('treats a bare 8-digit number as a local landline', () => {
    expect(normalizePhoneValue('87654321').kind).toBe('landline');
  });

  it('classifies an unknown 10-digit international number', () => {
    const result = normalizePhoneValue('4420794609');
    expect(result.kind).toBe('international');
    expect(result.e164).toBe('+4420794609');
  });
});

describe('normalizeEmailValue', () => {
  it('lowercases and trims a valid address', () => {
    expect(normalizeEmailValue('  Zhang.San@Example.COM ')).toBe('zhang.san@example.com');
  });

  it('strips a mailto prefix', () => {
    expect(normalizeEmailValue('mailto:info@example.com')).toBe('info@example.com');
  });

  it('strips trailing punctuation', () => {
    expect(normalizeEmailValue('info@example.com,')).toBe('info@example.com');
  });

  it('rejects malformed addresses', () => {
    expect(normalizeEmailValue('not-an-email')).toBeNull();
    expect(normalizeEmailValue('a@b')).toBeNull();
    expect(normalizeEmailValue('a@@b.com')).toBeNull();
    expect(normalizeEmailValue('a@b..com')).toBeNull();
    expect(normalizeEmailValue('a@.com')).toBeNull();
    expect(normalizeEmailValue('a@b.com.')).toBeNull();
  });
});

describe('normalizePersonName', () => {
  it('strips a leading honorific', () => {
    expect(normalizePersonName('Mr. John Smith')).toBe('John Smith');
    expect(normalizePersonName('Dr. Li Wei')).toBe('Li Wei');
  });

  it('strips a trailing CJK honorific', () => {
    expect(normalizePersonName('张三先生')).toBe('张三');
    expect(normalizePersonName('李四女士')).toBe('李四');
  });

  it('collapses whitespace', () => {
    expect(normalizePersonName('  John    Smith  ')).toBe('John Smith');
  });

  it('strips enclosing punctuation', () => {
    expect(normalizePersonName('：张三，')).toBe('张三');
  });
});

describe('normalizeOrganization', () => {
  it('normalizes spacing around parentheses', () => {
    expect(normalizeOrganization('示例科技（北京）有限公司')).toBe('示例科技 (北京) 有限公司');
  });

  it('collapses whitespace and strips trailing punctuation', () => {
    expect(normalizeOrganization('  Acme   Corp.  ')).toBe('Acme Corp.');
  });
});

describe('normalizeDateValue', () => {
  it('accepts ISO dates', () => {
    expect(normalizeDateValue('2026-03-05')).toBe('2026-03-05');
  });

  it('accepts CJK dates', () => {
    expect(normalizeDateValue('2026年3月5日')).toBe('2026-03-05');
  });

  it('accepts slashed and dotted dates', () => {
    expect(normalizeDateValue('2026/03/05')).toBe('2026-03-05');
    expect(normalizeDateValue('2026.3.5')).toBe('2026-03-05');
  });

  it('accepts a leap day in a leap year', () => {
    expect(normalizeDateValue('2024-02-29')).toBe('2024-02-29');
  });

  it('rejects an impossible calendar date', () => {
    expect(normalizeDateValue('2026-02-30')).toBeNull();
    expect(normalizeDateValue('2025-02-29')).toBeNull();
  });

  it('rejects ambiguous month-first dates', () => {
    expect(normalizeDateValue('03/05/2026')).toBeNull();
  });

  it('rejects out-of-range months and days', () => {
    expect(normalizeDateValue('2026-13-01')).toBeNull();
    expect(normalizeDateValue('2026-00-10')).toBeNull();
    expect(normalizeDateValue('2026-01-00')).toBeNull();
  });

  it('rejects years outside the supported range', () => {
    expect(normalizeDateValue('0999-01-01')).toBeNull();
    expect(normalizeDateValue('3000-01-01')).toBeNull();
  });

  it('returns null when no date is present', () => {
    expect(normalizeDateValue('no date here')).toBeNull();
  });
});

describe('isValidUscc', () => {
  it('accepts a valid credit code', () => {
    expect(isValidUscc('91350100M000100Y43')).toBe(true);
  });

  it('accepts lowercase input', () => {
    expect(isValidUscc('91350100m000100y43')).toBe(true);
  });

  it('rejects a mutated checksum', () => {
    expect(isValidUscc('91350100M000100Y44')).toBe(false);
  });

  it('rejects the wrong length', () => {
    expect(isValidUscc('91350100M000100Y4')).toBe(false);
  });

  it('rejects characters outside the charset', () => {
    expect(isValidUscc('91350100M000100Y4I')).toBe(false);
  });
});

describe('isValidCnId', () => {
  it('accepts a valid identity number', () => {
    expect(isValidCnId('11010519491231002X')).toBe(true);
  });

  it('accepts lowercase x as checksum', () => {
    expect(isValidCnId('11010519491231002x')).toBe(true);
  });

  it('rejects a mutated checksum', () => {
    expect(isValidCnId('110105194912310021')).toBe(false);
  });

  it('rejects non-digit bodies', () => {
    expect(isValidCnId('1101051949123100XX')).toBe(false);
    expect(isValidCnId('1101051949123100')).toBe(false);
  });
});
