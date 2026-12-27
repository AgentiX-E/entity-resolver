/**
 * The calibrated gate policy's contract.
 *
 * The numbers these tests assert were computed with SciPy's `beta.ppf` — the
 * exact Clopper-Pearson quantiles — so an implementation that drifts to a
 * normal approximation fails here rather than in a report.
 */
import { describe, it, expect } from 'vitest';
import { ValidationError } from '../../errors/hierarchy.js';
import {
  acceptancePolicyOverrules,
  calibrateGatePolicy,
  clopperPearsonLowerBound,
  clopperPearsonUpperBound,
  rejectionPolicyOverrules,
  DEFAULT_ACCEPTANCE_EDGES,
  DEFAULT_POLICY_CONFIDENCE,
  DEFAULT_POLICY_MIN_SUPPORT,
  DEFAULT_REJECTION_EDGES,
  type GatePolicyRow,
} from '../../pipeline/gate-policy.js';

describe('clopperPearsonLowerBound', () => {
  it('matches the exact Beta quantile at 95 %', () => {
    // Beta.ppf(0.05, k, n - k + 1) for the reference pairs.
    expect(clopperPearsonLowerBound(2, 40, 0.95)).toBeCloseTo(0.008957, 5);
    expect(clopperPearsonLowerBound(34, 40, 0.95)).toBeCloseTo(0.725255, 5);
    expect(clopperPearsonLowerBound(5, 10, 0.95)).toBeCloseTo(0.222441, 5);
    expect(clopperPearsonLowerBound(1, 6, 0.95)).toBeCloseTo(0.008512, 5);
    expect(clopperPearsonLowerBound(28, 31, 0.95)).toBeCloseTo(0.768497, 5);
    expect(clopperPearsonLowerBound(3, 7, 0.95)).toBeCloseTo(0.128756, 5);
    expect(clopperPearsonLowerBound(9, 10, 0.95)).toBeCloseTo(0.605837, 5);
  });

  it('reduces to the closed forms at the two ends', () => {
    expect(clopperPearsonLowerBound(0, 10, 0.95)).toBe(0);
    // All n successes: the bound is (1 - confidence)^(1/n).
    expect(clopperPearsonLowerBound(10, 10, 0.95)).toBeCloseTo(Math.pow(0.05, 1 / 10), 10);
  });

  it('rises with the confidence level and with the observed rate', () => {
    const loose = clopperPearsonLowerBound(7, 10, 0.9);
    const strict = clopperPearsonLowerBound(7, 10, 0.99);
    expect(strict).toBeLessThan(loose);
    expect(clopperPearsonLowerBound(8, 10, 0.95)).toBeGreaterThan(
      clopperPearsonLowerBound(7, 10, 0.95),
    );
  });

  it('stays finite when the counts are large enough to underflow a term', () => {
    // At n = 1e17 the first continued-fraction denominator is ~0; the clamp
    // keeps the bound finite instead of dividing by zero.
    const bound = clopperPearsonLowerBound(5e16, 1e17, 0.95);
    expect(Number.isFinite(bound)).toBe(true);
    expect(bound).toBeGreaterThan(0.49);
    expect(bound).toBeLessThan(0.51);
  });

  it('refuses impossible counts and confidences', () => {
    expect(() => clopperPearsonLowerBound(-1, 10, 0.95)).toThrow(ValidationError);
    expect(() => clopperPearsonLowerBound(11, 10, 0.95)).toThrow(ValidationError);
    expect(() => clopperPearsonLowerBound(1, 0, 0.95)).toThrow(ValidationError);
    expect(() => clopperPearsonLowerBound(1.5, 10, 0.95)).toThrow(ValidationError);
    expect(() => clopperPearsonLowerBound(1, 10, 1)).toThrow(ValidationError);
    expect(() => clopperPearsonLowerBound(1, 10, 0)).toThrow(ValidationError);
  });
});

describe('clopperPearsonUpperBound', () => {
  it('matches the exact Beta quantile at 95 %', () => {
    expect(clopperPearsonUpperBound(2, 40, 0.95)).toBeCloseTo(0.149152, 5);
    expect(clopperPearsonUpperBound(34, 40, 0.95)).toBeCloseTo(0.932599, 5);
    expect(clopperPearsonUpperBound(5, 10, 0.95)).toBeCloseTo(0.777559, 5);
    expect(clopperPearsonUpperBound(5, 6, 0.95)).toBeCloseTo(0.991488, 5);
    expect(clopperPearsonUpperBound(0, 5, 0.95)).toBeCloseTo(0.45072, 5);
    expect(clopperPearsonUpperBound(9, 10, 0.95)).toBeCloseTo(0.994884, 5);
  });

  it('is the mirror of the lower bound and reaches 1 on all successes', () => {
    expect(clopperPearsonUpperBound(10, 10, 0.95)).toBe(1);
    expect(clopperPearsonUpperBound(0, 10, 0.95)).toBeCloseTo(1 - Math.pow(0.05, 1 / 10), 10);
    expect(clopperPearsonUpperBound(3, 7, 0.95)).toBeCloseTo(
      1 - clopperPearsonLowerBound(4, 7, 0.95),
      12,
    );
  });

  it('refuses impossible counts and confidences', () => {
    expect(() => clopperPearsonUpperBound(-1, 10, 0.95)).toThrow(ValidationError);
    expect(() => clopperPearsonUpperBound(11, 10, 0.95)).toThrow(ValidationError);
    expect(() => clopperPearsonUpperBound(1, 0, 0.95)).toThrow(ValidationError);
    expect(() => clopperPearsonUpperBound(1, 10, 2)).toThrow(ValidationError);
  });
});

/** `count` above-side rows sharing base and verdict, `positives` of them true. */
function rows(
  count: number,
  positives: number,
  base: number,
  verdict: number | null,
  extra: Partial<GatePolicyRow> = {},
): GatePolicyRow[] {
  return Array.from({ length: count }, (_, i) => ({
    base,
    verdict,
    positive: i < positives,
    ...extra,
  }));
}

describe('calibrateGatePolicy', () => {
  it('defaults to the documented bins and confidence', () => {
    const policy = calibrateGatePolicy([]);
    expect(policy.confidence).toBe(DEFAULT_POLICY_CONFIDENCE);
    expect(policy.minSupport).toBe(DEFAULT_POLICY_MIN_SUPPORT);
    expect(policy.gateThreshold).toBe(0.5);
    expect(policy.rejection.map((b) => [b.lo, b.hi])).toStrictEqual([
      [0, 0.9],
      [0.9, 0.99],
      [0.99, 0.999],
      [0.999, 1],
    ]);
    expect(policy.acceptance.map((b) => [b.lo, b.hi])).toStrictEqual([
      [0, 0.7],
      [0.7, 0.9],
      [0.9, 0.99],
      [0.99, 1],
    ]);
    // No evidence: no bin acts.
    expect(policy.rejection.every((b) => b.pairs === 0 && !b.overrule)).toBe(true);
    expect(DEFAULT_REJECTION_EDGES).toStrictEqual([0.9, 0.99, 0.999]);
    expect(DEFAULT_ACCEPTANCE_EDGES).toStrictEqual([0.7, 0.9, 0.99]);
  });

  it('overrules saturated rejections when the audit says they are true matches', () => {
    // The TGTM stratum: 34 of 40 rejections at base 0.9995 are true matches.
    const policy = calibrateGatePolicy(rows(40, 34, 0.9995, 0.05));
    const saturated = policy.rejection.at(-1)!;
    expect(saturated.pairs).toBe(40);
    expect(saturated.positives).toBe(34);
    expect(saturated.lower).toBeCloseTo(0.725255, 5);
    expect(saturated.overrule).toBe(true);
    expect(rejectionPolicyOverrules(policy, 0.9995)).toBe(true);
    expect(rejectionPolicyOverrules(policy, 0.999)).toBe(true);
  });

  it('trusts the same stratum when the audit says the rejections are right', () => {
    // The OpenSanctions analyst stratum: 2 of 40 rejections are true matches.
    const policy = calibrateGatePolicy(rows(40, 2, 0.9995, 0.05));
    const saturated = policy.rejection.at(-1)!;
    expect(saturated.lower).toBeCloseTo(0.008957, 5);
    expect(saturated.overrule).toBe(false);
    expect(rejectionPolicyOverrules(policy, 0.9995)).toBe(false);
  });

  it('needs the minimum support before acting on a bin', () => {
    // Five identical successes clear the 0.5 bound; four do not, and six are
    // still refused when the caller demands more support.
    const four = calibrateGatePolicy(rows(4, 4, 0.9995, 0.05));
    expect(four.rejection.at(-1)!.lower).toBeLessThan(0.5);
    expect(four.rejection.at(-1)!.overrule).toBe(false);
    const five = calibrateGatePolicy(rows(5, 5, 0.9995, 0.05));
    expect(five.rejection.at(-1)!.overrule).toBe(true);
    const strict = calibrateGatePolicy(rows(6, 6, 0.9995, 0.05), { minSupport: 7 });
    expect(strict.rejection.at(-1)!.overrule).toBe(false);
  });

  it('overrules acceptances the audit says are mostly wrong', () => {
    // Ten acceptances with verdict 0.6, one true match: the upper bound is
    // below one half, so the acceptance is not trustworthy.
    const policy = calibrateGatePolicy([...rows(10, 1, 0.8, 0.75), ...rows(10, 10, 0.8, 0.95)]);
    const low = policy.acceptance.find((b) => b.lo === 0.7)!;
    expect(low.pairs).toBe(10);
    expect(low.upper).toBeCloseTo(0.394163, 5);
    expect(low.overrule).toBe(true);
    expect(acceptancePolicyOverrules(policy, 0.75)).toBe(true);
    const high = policy.acceptance.find((b) => b.lo === 0.9)!;
    expect(high.overrule).toBe(false);
    expect(acceptancePolicyOverrules(policy, 0.95)).toBe(false);
  });

  it('keeps acceptances whose upper bound still clears one half', () => {
    // Five of ten at verdict 0.6: the upper bound is 0.78, not evidence enough.
    const policy = calibrateGatePolicy(rows(10, 5, 0.8, 0.8));
    const low = policy.acceptance.find((b) => b.lo === 0.7)!;
    expect(low.upper).toBeCloseTo(0.777559, 5);
    expect(low.overrule).toBe(false);
    expect(acceptancePolicyOverrules(policy, 0.8)).toBe(false);
  });

  it('ignores rows that answer other questions', () => {
    // Below-side, beyond-side, unread and neutral rows are not rejections or
    // acceptances of the margin: they must not move either table.
    const policy = calibrateGatePolicy([
      ...rows(10, 0, 0.9995, 0.05, { side: 'below' }),
      ...rows(10, 0, 0.9995, 0.05, { side: 'beyond' }),
      ...rows(10, 10, 0.9995, null),
      ...rows(10, 10, 0.9995, 0.5),
    ]);
    expect(policy.rejection.every((b) => b.pairs === 0 && !b.overrule)).toBe(true);
    expect(policy.acceptance.every((b) => b.pairs === 0 && !b.overrule)).toBe(true);
  });

  it('bins on the base score for rejections and on the verdict for acceptances', () => {
    const policy = calibrateGatePolicy([
      ...rows(6, 6, 0.95, 0.1), // rejection, bin [0.9, 0.99)
      ...rows(6, 0, 0.5, 0.1), // rejection, bin [0, 0.9)
      ...rows(6, 6, 0.9, 0.75), // acceptance, bin [0.7, 0.9)
      ...rows(6, 0, 0.9, 0.95), // acceptance, bin [0.9, 0.99)
    ]);
    const midReject = policy.rejection.find((b) => b.lo === 0.9)!;
    const lowReject = policy.rejection.find((b) => b.lo === 0)!;
    expect([midReject.pairs, midReject.positives, midReject.overrule]).toStrictEqual([6, 6, true]);
    expect([lowReject.pairs, lowReject.positives, lowReject.overrule]).toStrictEqual([6, 0, false]);
    const midAccept = policy.acceptance.find((b) => b.lo === 0.7)!;
    const highAccept = policy.acceptance.find((b) => b.lo === 0.9)!;
    expect([midAccept.pairs, midAccept.positives, midAccept.overrule]).toStrictEqual([6, 6, false]);
    expect([highAccept.pairs, highAccept.positives, highAccept.overrule]).toStrictEqual([
      6,
      0,
      true,
    ]);
  });

  it('honours a non-default gate threshold when splitting rejections from acceptances', () => {
    const policy = calibrateGatePolicy(rows(6, 6, 0.9995, 0.55), { gateThreshold: 0.7 });
    // 0.55 is below a 0.7 gate threshold: a rejection, not an acceptance.
    expect(policy.rejection.at(-1)!.pairs).toBe(6);
    expect(policy.acceptance.every((b) => b.pairs === 0)).toBe(true);
    expect(policy.gateThreshold).toBe(0.7);
  });

  it('maps a value of exactly 1 into the last bin', () => {
    const policy = calibrateGatePolicy([...rows(6, 6, 1, 0.05), ...rows(6, 0, 0.9995, 1)]);
    expect(rejectionPolicyOverrules(policy, 1)).toBe(true);
    expect(policy.acceptance.at(-1)!.pairs).toBe(6);
    expect(acceptancePolicyOverrules(policy, 1)).toBe(true);
  });

  it('returns false from both lookups when no policy was fitted', () => {
    expect(rejectionPolicyOverrules(undefined, 0.9995)).toBe(false);
    expect(acceptancePolicyOverrules(undefined, 0.6)).toBe(false);
  });

  it('returns false from both lookups when a table is empty', () => {
    // A hand-built policy can carry empty tables; without a stratum there is
    // nothing to overrule and the lookup must not index past the end.
    const policy = calibrateGatePolicy([]);
    expect(rejectionPolicyOverrules({ ...policy, rejection: [] }, 0.9995)).toBe(false);
    expect(acceptancePolicyOverrules({ ...policy, acceptance: [] }, 0.6)).toBe(false);
  });

  it('refuses malformed rows and options', () => {
    expect(() => calibrateGatePolicy([{ base: 1.2, verdict: 0.1, positive: true }])).toThrow(
      ValidationError,
    );
    expect(() => calibrateGatePolicy([{ base: 0.5, verdict: 1.5, positive: true }])).toThrow(
      ValidationError,
    );
    expect(() =>
      calibrateGatePolicy([{ base: Number.NaN, verdict: 0.1, positive: false }]),
    ).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { confidence: 0 })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { confidence: 1 })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { minSupport: 0 })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { minSupport: 2.5 })).toThrow(ValidationError);
    // Edges must be strictly increasing inside (0, 1).
    expect(() => calibrateGatePolicy([], { rejectionEdges: [0.9, 0.9] })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { rejectionEdges: [0.99, 0.9] })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { acceptanceEdges: [0.7, 1] })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { acceptanceEdges: [0, 0.9] })).toThrow(ValidationError);
  });
});
