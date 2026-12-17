import { describe, expect, it } from 'vitest';
import { normalizePhoneValue } from '../normalize.js';

/**
 * Regression tests for the `+`/`00` international-prefix path of
 * {@link normalizePhoneValue}. The module contract states that an eleven-digit
 * run beginning with `1` is settled by the mainland allocation plan, not by
 * digit shape: `139` is allocated to China Mobile, `141` is assigned to nobody.
 * The bare-`86` path and the `defaultCountry` path both consult
 * `CN_MOBILE_PREFIXES`; the explicit-international path must not be looser.
 *
 * These are classification (`kind`) assertions. The `e164` value is faithful to
 * what the document wrote (`+86` is an explicit statement), so it stays.
 */
describe('normalizePhoneValue — international path honours the allocation plan', () => {
  it('does not label an unallocated mainland 1-prefix as mobile', () => {
    for (const prefix of ['140', '141', '142', '143', '144', '154']) {
      const result = normalizePhoneValue(`+86${prefix}00001234`);
      expect(result.kind, `+86${prefix}`).toBe('international');
    }
  });

  it('does not label an unallocated 00-prefixed mainland number as mobile', () => {
    for (const prefix of ['141', '144', '154']) {
      const result = normalizePhoneValue(`0086${prefix}00001234`);
      expect(result.kind, `0086${prefix}`).toBe('international');
    }
  });

  it('keeps the e164 faithful to the written +86 prefix', () => {
    // Fail-closed on classification must not rewrite the digits the document
    // stated. The country code is explicit, so the E.164 form still holds.
    const result = normalizePhoneValue('+8614100001234');
    expect(result.e164).toBe('+8614100001234');
    expect(result.digits).toBe('8614100001234');
  });

  it('still labels allocated mainland prefixes as mobile', () => {
    for (const prefix of ['130', '138', '139', '149', '150', '162', '165', '199']) {
      const result = normalizePhoneValue(`+86${prefix}00001234`);
      expect(result.kind, `+86${prefix}`).toBe('mobile');
    }
  });

  it('keeps allocated 00-prefixed mainland numbers as mobile', () => {
    const result = normalizePhoneValue('008613900001234');
    expect(result.kind).toBe('mobile');
    expect(result.e164).toBe('+8613900001234');
  });

  it('leaves non-Chinese international numbers as international', () => {
    expect(normalizePhoneValue('+1 415 555 0142').kind).toBe('international');
    expect(normalizePhoneValue('0044 20 7946 0958').kind).toBe('international');
  });
});
