import { describe, expect, it } from 'vitest';
import { normalizePhoneValue } from '../normalize.js';

/**
 * Regression tests for the `defaultCountry: 'CN'` path of
 * {@link normalizePhoneValue}.
 *
 * The module contract settles an eleven-digit run beginning with `1` by the
 * mainland allocation plan, not by digit shape: `139` belongs to China Mobile,
 * `141` is assigned to nobody. Three code paths write a mainland mobile
 * classification and all three must consult the same table (ADR-057):
 *
 *   1. the bare mobile path,
 *   2. the explicit `+`/`00` international path — fixed in R74,
 *   3. the `defaultCountry: 'CN'` path — `withCountry()`.
 *
 * Path 3 used a ternary that returned `mobile` only for allocated prefixes but
 * fell through to `landline` for every other number, including an unallocated
 * eleven-digit `1`-prefix such as `14100001234`. That is a fail-open of the
 * same family as R74: it asserts a mainland landline that cannot exist and,
 * because the caller supplied the country, attaches a `+86` E.164 — so the
 * value is emitted at the highest confidence. The allocation plan that R74
 * made authoritative for the other two paths must decide this one too: a
 * mobile-shaped number whose prefix is unallocated is neither a mobile nor a
 * landline, so its classification is withheld (`unknown`) while the E.164 the
 * caller explicitly authorised is kept.
 *
 * These are classification (`kind`) assertions. The `e164` and `digits` are
 * faithful to what the caller stated (an explicit `defaultCountry`, plus the
 * written digits), so they stay.
 */
describe('normalizePhoneValue — defaultCountry honours the allocation plan', () => {
  it('does not label an unallocated mainland 1-prefix as landline', () => {
    // Shape says 'mainland mobile', the allocation plan says nobody owns it.
    // Fail closed: withhold the class rather than assert a landline that cannot
    // exist. Mirrors the explicit +86 path fixed in ADR-057 / R74.
    for (const prefix of ['140', '141', '142', '143', '144', '154']) {
      const result = normalizePhoneValue(`${prefix}00001234`, { defaultCountry: 'CN' });
      expect(result.kind, `${prefix} under defaultCountry CN`).toBe('unknown');
    }
  });

  it('keeps the e164 and digits the caller explicitly authorised', () => {
    // Withholding a classification must not rewrite what the document wrote
    // nor the country the caller supplied. Only the inferred kind is withheld.
    const result = normalizePhoneValue('14100001234', { defaultCountry: 'CN' });
    expect(result.e164).toBe('+8614100001234');
    expect(result.digits).toBe('14100001234');
  });

  it('still labels allocated mainland prefixes as mobile', () => {
    for (const prefix of ['130', '138', '139', '149', '150', '162', '165', '199']) {
      const result = normalizePhoneValue(`${prefix}00001234`, { defaultCountry: 'CN' });
      expect(result.kind, `+86${prefix}`).toBe('mobile');
    }
  });

  it('keeps a leading-zero mainland landline as landline', () => {
    // A real landline carries a trunk `0` and an area code; stripping the trunk
    // yields a national number that is not an eleven-digit 1-prefix. The fix
    // must not disturb it.
    const beijing = normalizePhoneValue('010-12345678', { defaultCountry: 'CN' });
    expect(beijing.kind).toBe('landline');
    expect(beijing.e164).toBe('+861012345678');

    const suzhou = normalizePhoneValue('0512-6688 7712', { defaultCountry: 'CN' });
    expect(suzhou.kind).toBe('landline');
    expect(suzhou.e164).toBe('+8651266887712');
  });

  it('leaves the bare (no defaultCountry) path on its established contract', () => {
    // Without a caller country the same digits remain a written-out North
    // American shape, exactly as ADR-057 / R74 pinned it. This fix is scoped to
    // the defaultCountry path only.
    expect(normalizePhoneValue('14100001234').kind).toBe('international');
  });

  it('does not change a non-CN caller region', () => {
    // The plan is mainland-specific; a GB or US caller region keeps the landline
    // classification it had before.
    expect(normalizePhoneValue('14100001234', { defaultCountry: 'GB' }).kind).toBe('landline');
    expect(normalizePhoneValue('14100001234', { defaultCountry: 'US' }).kind).toBe('landline');
  });
});
