import { describe, expect, it } from 'vitest';
import { normalizePhoneValue } from '../normalize.js';

/**
 * Regression tests for the service-number path of {@link normalizePhoneValue}.
 *
 * A mainland 400/800 hotline is a domestic service number: it is not dialable
 * internationally and must never be rewritten to `+86…`. The module contract
 * states it plainly — "Service numbers are not dialable internationally; their
 * digits are all the document can tell us". The no-region path honours this:
 * `4001234567` classifies as `service` with no E.164. But `withCountry()`
 * returned before that check ran, so the same number with
 * `defaultCountry: 'CN'` became a `landline` carrying a fabricated
 * `+864001234567`, emitted at the highest confidence (0.95). A caller region
 * must not turn a domestic hotline into an international landline.
 *
 * This is the same path-divergence family as ADR-057 / ADR-058: every path that
 * can attach a country must agree on what a number is before it writes E.164.
 * The fix must be mainland-specific — a non-CN caller region keeps its own
 * numbering plan (a US `4001234567` is a North American number, not a hotline).
 */
describe('normalizePhoneValue — service numbers survive defaultCountry CN', () => {
  it('keeps a 400 hotline a service number under a CN region', () => {
    const result = normalizePhoneValue('4001234567', { defaultCountry: 'CN' });
    expect(result.kind).toBe('service');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('4001234567');
  });

  it('keeps an 800 hotline a service number under a CN region', () => {
    const result = normalizePhoneValue('8001234567', { defaultCountry: 'CN' });
    expect(result.kind).toBe('service');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('8001234567');
  });

  it('keeps a formatted hotline faithful to its written digits', () => {
    const result = normalizePhoneValue('400-123-4567', { defaultCountry: 'CN' });
    expect(result.kind).toBe('service');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('4001234567');
  });

  it('agrees with the no-region path on the same hotline', () => {
    const bare = normalizePhoneValue('4001234567');
    const regional = normalizePhoneValue('4001234567', { defaultCountry: 'CN' });
    expect(regional.kind).toBe(bare.kind);
    expect(regional.e164).toBe(bare.e164);
    expect(regional.digits).toBe(bare.digits);
  });

  it('still converts a real mainland landline under a CN region', () => {
    const result = normalizePhoneValue('0512-6688 7712', { defaultCountry: 'CN' });
    expect(result.kind).toBe('landline');
    expect(result.e164).toBe('+8651266887712');
  });

  it('still converts an allocated mainland mobile under a CN region', () => {
    const result = normalizePhoneValue('139 5718 6620', { defaultCountry: 'CN' });
    expect(result.kind).toBe('mobile');
    expect(result.e164).toBe('+8613957186620');
  });

  it('does not change a non-CN caller region', () => {
    // A non-mainland region keeps its own numbering plan: a US caller's
    // 4001234567 is a North American number, not a mainland hotline.
    const result = normalizePhoneValue('4001234567', { defaultCountry: 'US' });
    expect(result.e164).toBe('+14001234567');
  });
});
