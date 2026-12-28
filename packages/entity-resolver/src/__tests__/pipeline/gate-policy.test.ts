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
  DEFAULT_POLICY_ACCEPTANCE_RULE,
  DEFAULT_POLICY_CONFIDENCE,
  DEFAULT_POLICY_CORRECTION,
  DEFAULT_POLICY_JOINT,
  DEFAULT_POLICY_MIN_SUPPORT,
  DEFAULT_POLICY_RISK_TOLERANCE,
  DEFAULT_REJECTION_EDGES,
  type GatePolicyAcceptanceRule,
  type GatePolicyCorrection,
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
    expect(policy.joint).toBe(DEFAULT_POLICY_JOINT);
    expect(policy.joint).toBe(true);
    expect(policy.strata).toBe(8);
    expect(policy.riskTolerance).toBe(DEFAULT_POLICY_RISK_TOLERANCE);
    expect(policy.minSupport).toBe(DEFAULT_POLICY_MIN_SUPPORT);
    expect(policy.acceptanceRule).toBe(DEFAULT_POLICY_ACCEPTANCE_RULE);
    expect(DEFAULT_POLICY_ACCEPTANCE_RULE).toBe('risk');
    expect(policy.correction).toBe(DEFAULT_POLICY_CORRECTION);
    expect(DEFAULT_POLICY_CORRECTION).toBe('bonferroni');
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
    // With the default joint correction the bound is Beta.ppf at
    // 1 - 0.05/8 = 0.99375, not the marginal 0.95 quantile.
    const policy = calibrateGatePolicy(rows(40, 34, 0.9995, 0.05));
    const saturated = policy.rejection.at(-1)!;
    expect(saturated.pairs).toBe(40);
    expect(saturated.positives).toBe(34);
    expect(saturated.lower).toBeCloseTo(0.659913, 5);
    expect(saturated.upper).toBeCloseTo(0.957878, 5);
    expect(saturated.risk).toBeCloseTo(1 - 0.6599125531327614, 5);
    expect(saturated.overrule).toBe(true);
    expect(rejectionPolicyOverrules(policy, 0.9995)).toBe(true);
    expect(rejectionPolicyOverrules(policy, 0.999)).toBe(true);
  });

  it('trusts the same stratum when the audit says the rejections are right', () => {
    // The OpenSanctions analyst stratum: 2 of 40 rejections are true matches.
    const policy = calibrateGatePolicy(rows(40, 2, 0.9995, 0.05));
    const saturated = policy.rejection.at(-1)!;
    expect(saturated.lower).toBeCloseTo(0.002938, 5);
    expect(saturated.overrule).toBe(false);
    expect(rejectionPolicyOverrules(policy, 0.9995)).toBe(false);
  });

  it('needs the minimum support before acting on a bin', () => {
    // Seven identical successes miss the joint bound (0.484 at 0.99375);
    // eight clear it (0.530), and a higher support floor still refuses eight.
    const seven = calibrateGatePolicy(rows(7, 7, 0.9995, 0.05));
    expect(seven.rejection.at(-1)!.lower).toBeCloseTo(0.484313, 5);
    expect(seven.rejection.at(-1)!.overrule).toBe(false);
    const eight = calibrateGatePolicy(rows(8, 8, 0.9995, 0.05));
    expect(eight.rejection.at(-1)!.lower).toBeCloseTo(0.530255, 5);
    expect(eight.rejection.at(-1)!.overrule).toBe(true);
    const strict = calibrateGatePolicy(rows(8, 8, 0.9995, 0.05), { minSupport: 9 });
    expect(strict.rejection.at(-1)!.overrule).toBe(false);
  });

  it('corrects the bounds jointly when the default table tests eight bins', () => {
    // The multiplicity correction is what separates the joint table from the
    // marginal one: a 5/5 perfect bin clears the marginal 0.95 lower bound
    // (0.549) but not the Bonferroni one (0.362), so the joint policy refuses
    // to overrule on five observations.
    const marginal = calibrateGatePolicy(rows(5, 5, 0.9995, 0.05), { joint: false });
    expect(marginal.joint).toBe(false);
    expect(marginal.rejection.at(-1)!.lower).toBeCloseTo(0.54928, 5);
    expect(marginal.rejection.at(-1)!.overrule).toBe(true);
    expect(rejectionPolicyOverrules(marginal, 0.9995)).toBe(true);

    const joint = calibrateGatePolicy(rows(5, 5, 0.9995, 0.05));
    expect(joint.rejection.at(-1)!.lower).toBeCloseTo(0.36239, 5);
    expect(joint.rejection.at(-1)!.overrule).toBe(false);
    expect(rejectionPolicyOverrules(joint, 0.9995)).toBe(false);
    // The same counts at the same nominal level, only the family differs.
    expect(joint.confidence).toBe(marginal.confidence);
    expect(joint.strata).toBe(8);
  });

  it('counts custom edges in the Binomial family', () => {
    // Two rejection bins and four acceptance bins: six strata, so the
    // Bonferroni level is 1 - 0.05/6 = 0.991667 and the bound is looser than
    // the eight-bin table's.
    const policy = calibrateGatePolicy(rows(12, 12, 0.9995, 0.05), { rejectionEdges: [0.99] });
    expect(policy.strata).toBe(6);
    expect(policy.rejection).toHaveLength(2);
    expect(policy.rejection.at(-1)!.lower).toBeCloseTo(0.671019, 5);
  });

  it('overrules a bin only when its selective-risk bound beats the tolerance', () => {
    // 34/40 gives a joint lower bound of 0.659913, so the rejection's error
    // bound is 0.340087: it clears a 0.5 tolerance but not a 0.3 one.
    const loose = calibrateGatePolicy(rows(40, 34, 0.9995, 0.05));
    expect(loose.rejection.at(-1)!.risk).toBeCloseTo(0.340087, 5);
    expect(rejectionPolicyOverrules(loose, 0.9995)).toBe(true);
    const tight = calibrateGatePolicy(rows(40, 34, 0.9995, 0.05), { riskTolerance: 0.3 });
    expect(tight.riskTolerance).toBe(0.3);
    expect(tight.rejection.at(-1)!.risk).toBeCloseTo(0.340087, 5);
    expect(rejectionPolicyOverrules(tight, 0.9995)).toBe(false);
    // A loose tolerance can also arm an acceptance whose upper bound is high.
    const accept = calibrateGatePolicy(rows(10, 5, 0.8, 0.8), { riskTolerance: 0.9 });
    expect(accept.acceptance.find((b) => b.lo === 0.7)!.risk).toBeCloseTo(0.865005, 5);
    expect(acceptancePolicyOverrules(accept, 0.8)).toBe(true);
  });

  it('overrules acceptances the audit says are mostly wrong', () => {
    // Twenty acceptances with verdict 0.75, two true matches: the joint upper
    // bound is 0.378, below one half, so the acceptance is not trustworthy.
    const policy = calibrateGatePolicy([...rows(20, 2, 0.8, 0.75), ...rows(10, 10, 0.8, 0.95)]);
    const low = policy.acceptance.find((b) => b.lo === 0.7)!;
    expect(low.pairs).toBe(20);
    expect(low.upper).toBeCloseTo(0.378066, 5);
    expect(low.risk).toBeCloseTo(0.378066, 5);
    expect(low.overrule).toBe(true);
    expect(acceptancePolicyOverrules(policy, 0.75)).toBe(true);
    const high = policy.acceptance.find((b) => b.lo === 0.9)!;
    expect(high.overrule).toBe(false);
    expect(acceptancePolicyOverrules(policy, 0.95)).toBe(false);
  });

  it('keeps acceptances whose upper bound still clears one half', () => {
    // Five of ten at verdict 0.8: the joint upper bound is 0.865, not
    // evidence enough; the marginal bound (0.778) is not either.
    const policy = calibrateGatePolicy(rows(10, 5, 0.8, 0.8));
    const low = policy.acceptance.find((b) => b.lo === 0.7)!;
    expect(low.upper).toBeCloseTo(0.865005, 5);
    expect(low.overrule).toBe(false);
    expect(acceptancePolicyOverrules(policy, 0.8)).toBe(false);
    const marginal = calibrateGatePolicy(rows(10, 5, 0.8, 0.8), { joint: false });
    expect(marginal.acceptance.find((b) => b.lo === 0.7)!.upper).toBeCloseTo(0.777559, 5);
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
      ...rows(12, 12, 0.95, 0.1), // rejection, bin [0.9, 0.99)
      ...rows(12, 0, 0.5, 0.1), // rejection, bin [0, 0.9)
      ...rows(12, 12, 0.9, 0.75), // acceptance, bin [0.7, 0.9)
      ...rows(12, 0, 0.9, 0.95), // acceptance, bin [0.9, 0.99)
    ]);
    const midReject = policy.rejection.find((b) => b.lo === 0.9)!;
    const lowReject = policy.rejection.find((b) => b.lo === 0)!;
    expect([midReject.pairs, midReject.positives, midReject.overrule]).toStrictEqual([
      12,
      12,
      true,
    ]);
    expect([lowReject.pairs, lowReject.positives, lowReject.overrule]).toStrictEqual([
      12,
      0,
      false,
    ]);
    const midAccept = policy.acceptance.find((b) => b.lo === 0.7)!;
    const highAccept = policy.acceptance.find((b) => b.lo === 0.9)!;
    expect([midAccept.pairs, midAccept.positives, midAccept.overrule]).toStrictEqual([
      12,
      12,
      false,
    ]);
    expect([highAccept.pairs, highAccept.positives, highAccept.overrule]).toStrictEqual([
      12,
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
    const policy = calibrateGatePolicy([...rows(12, 12, 1, 0.05), ...rows(12, 0, 0.9995, 1)]);
    expect(rejectionPolicyOverrules(policy, 1)).toBe(true);
    expect(policy.acceptance.at(-1)!.pairs).toBe(12);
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

  it('drops an uncertified acceptance only under the precision-floor rule', () => {
    // Analyst's mixed strata: 9 of 20 accepted pairs at verdict 0.8 are true
    // (lower 0.186603, upper 0.735720), 134 of 139 at 0.95 (lower 0.903701),
    // and a perfect 13 of 13 at verdict 0.6 (lower 0.676787). The default
    // upper-bound rule keeps all three; the floor rule drops only the mixed
    // 0.7-0.9 bin because its lower bound misses the 0.5 floor.
    const sample = [
      ...rows(20, 9, 0.8, 0.8),
      ...rows(139, 134, 0.9, 0.95),
      ...rows(13, 13, 0.8, 0.6),
    ];
    const risk = calibrateGatePolicy(sample);
    expect(risk.acceptanceRule).toBe('risk');
    expect(risk.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(false);
    expect(acceptancePolicyOverrules(risk, 0.8)).toBe(false);

    const floor = calibrateGatePolicy(sample, { acceptanceRule: 'floor' });
    expect(floor.acceptanceRule).toBe('floor');
    const mixed = floor.acceptance.find((b) => b.lo === 0.7)!;
    expect(mixed.pairs).toBe(20);
    expect(mixed.positives).toBe(9);
    expect(mixed.lower).toBeCloseTo(0.186603, 5);
    expect(mixed.upper).toBeCloseTo(0.73572, 5);
    expect(mixed.risk).toBeCloseTo(0.73572, 5);
    expect(mixed.overrule).toBe(true);
    expect(acceptancePolicyOverrules(floor, 0.8)).toBe(true);

    const high = floor.acceptance.find((b) => b.lo === 0.9)!;
    expect(high.lower).toBeCloseTo(0.903701, 5);
    expect(high.overrule).toBe(false);
    expect(acceptancePolicyOverrules(floor, 0.95)).toBe(false);

    const low = floor.acceptance.find((b) => b.lo === 0)!;
    expect(low.lower).toBeCloseTo(0.676787, 5);
    expect(low.overrule).toBe(false);
    expect(acceptancePolicyOverrules(floor, 0.6)).toBe(false);
  });

  it('does not act on a bin below the minimum support under the floor rule', () => {
    // Four accepted pairs with one true match: the lower bound is 0.001566,
    // but four observations are not enough for the policy to drop the bin.
    const four = calibrateGatePolicy(rows(4, 1, 0.8, 0.8), { acceptanceRule: 'floor' });
    const small = four.acceptance.find((b) => b.lo === 0.7)!;
    expect(small.pairs).toBe(4);
    expect(small.lower).toBeCloseTo(0.001566, 5);
    expect(small.overrule).toBe(false);
    expect(acceptancePolicyOverrules(four, 0.8)).toBe(false);
    // Once the bin reaches five observations (9 rows, 5 true: lower 0.153588)
    // the floor rule drops it.
    const nine = calibrateGatePolicy(rows(9, 5, 0.8, 0.75), { acceptanceRule: 'floor' });
    expect(nine.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(true);
  });

  it('leaves the rejection table unchanged under the floor rule', () => {
    const sample = [...rows(40, 34, 0.9995, 0.05), ...rows(20, 9, 0.8, 0.8)];
    const risk = calibrateGatePolicy(sample);
    const floor = calibrateGatePolicy(sample, { acceptanceRule: 'floor' });
    expect(floor.rejection).toStrictEqual(risk.rejection);
    expect(floor.strata).toBe(8);
    expect(rejectionPolicyOverrules(floor, 0.9995)).toBe(true);
    // The tolerance is shared: the rejection table still acts on 0.340087.
    expect(floor.rejection.at(-1)!.risk).toBeCloseTo(0.340087, 5);
  });

  it('reads the floor as one minus the risk tolerance', () => {
    // 9 of 20 has lower 0.186603: at tolerance 0.7 the floor moves to 0.3 and
    // the bin still drops; at 0.85 it moves to 0.15 and the bin is kept.
    const tight = calibrateGatePolicy(rows(20, 9, 0.8, 0.8), {
      acceptanceRule: 'floor',
      riskTolerance: 0.7,
    });
    expect(tight.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(true);
    const loose = calibrateGatePolicy(rows(20, 9, 0.8, 0.8), {
      acceptanceRule: 'floor',
      riskTolerance: 0.85,
    });
    expect(loose.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(false);
  });

  it('reports the exact binomial p-value of each bin decision test', () => {
    // 9 of 20 acceptances at verdict 0.8: the upper-bound (risk) test reads
    // P(Bin(20, 0.5) <= 9) = 0.411901474; the floor test asks for the
    // opposite tail P(Bin(20, 0.5) >= 9) = 0.748277664. The rejection stratum
    // 34 of 40 reads P(Bin(40, 0.5) >= 34) = 4.182292e-6, and an empty bin
    // carries p = 1 rather than 0.
    const risk = calibrateGatePolicy(rows(20, 9, 0.8, 0.8));
    expect(risk.acceptance.find((b) => b.lo === 0.7)!.pValue).toBeCloseTo(0.41190147399902344, 12);
    expect(risk.rejection.every((b) => b.pValue === 1)).toBe(true);
    const floor = calibrateGatePolicy(rows(20, 9, 0.8, 0.8), { acceptanceRule: 'floor' });
    expect(floor.acceptance.find((b) => b.lo === 0.7)!.pValue).toBeCloseTo(0.7482776641845703, 12);
    const rejected = calibrateGatePolicy(rows(40, 34, 0.9995, 0.05));
    expect(rejected.rejection.at(-1)!.pValue / 4.182292286714073e-6).toBeCloseTo(1, 9);
  });

  it('defaults to the Bonferroni correction and refuses malformed corrections', () => {
    expect(calibrateGatePolicy([]).correction).toBe(DEFAULT_POLICY_CORRECTION);
    expect(DEFAULT_POLICY_CORRECTION).toBe('bonferroni');
    expect(() =>
      calibrateGatePolicy([], { correction: 'sidak' as unknown as GatePolicyCorrection }),
    ).toThrow(ValidationError);
    // Holm is a step-down family: on a marginal table there is nothing to
    // correct over, so the combination is refused instead of silently ignored.
    expect(() => calibrateGatePolicy([], { joint: false, correction: 'holm' })).toThrow(
      ValidationError,
    );
    expect(() => calibrateGatePolicy([], { joint: false, correction: 'ebh' })).toThrow(
      ValidationError,
    );
  });

  it('certifies with Holm a small perfect bin Bonferroni cannot reach', () => {
    // The upper-bound (risk) rule: three strata with p = 2^-100, 2^-50 and
    // 2^-40 precede a perfect 0/7 acceptance bin (p = 2^-7 = 0.0078125).
    // Bonferroni tests every stratum at 0.05/8 = 0.00625 and misses the 0/7
    // bin; Holm reaches rank four with 0.05/5 = 0.01 and certifies it.
    const riskSample = [
      ...rows(40, 40, 0.9995, 0.05), // rejection [0.999, 1): p = 2^-40
      ...rows(100, 0, 0.8, 0.95), // acceptance [0.9, 0.99): p = 2^-100
      ...rows(50, 0, 0.8, 0.995), // acceptance [0.99, 1): p = 2^-50
      ...rows(7, 0, 0.8, 0.75), // acceptance [0.7, 0.9): p = 0.0078125
    ];
    const bonferroni = calibrateGatePolicy(riskSample);
    expect(bonferroni.correction).toBe('bonferroni');
    expect(bonferroni.acceptance.find((b) => b.lo === 0.7)!.pValue).toBeCloseTo(0.0078125, 12);
    expect(bonferroni.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(false);

    const holm = calibrateGatePolicy(riskSample, { correction: 'holm' });
    expect(holm.correction).toBe('holm');
    expect(holm.strata).toBe(8);
    expect(holm.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(true);
    expect(acceptancePolicyOverrules(holm, 0.75)).toBe(true);
    // The bounds stay the conservative Bonferroni ones; only the decision
    // moves, and Holm never certifies less than Bonferroni did.
    expect(holm.acceptance.find((b) => b.lo === 0.7)!.upper).toBeCloseTo(
      bonferroni.acceptance.find((b) => b.lo === 0.7)!.upper,
      12,
    );
    const decisions = (p: typeof bonferroni) =>
      [...p.rejection, ...p.acceptance].map((b) => b.overrule);
    decisions(bonferroni).forEach((overrule, i) => {
      if (overrule) expect(decisions(holm)[i]).toBe(true);
    });

    // The lower-bound (floor) rule is the mirror image: a perfect 7/7 bin
    // (p = 0.0078125) is dropped by Bonferroni and kept by Holm, because a
    // certified bin is kept. The three leading p-values are 2^-100, 2^-50 and
    // 2^-40 again.
    const floorSample = [
      ...rows(40, 40, 0.9995, 0.05),
      ...rows(100, 100, 0.8, 0.995),
      ...rows(50, 50, 0.8, 0.95),
      ...rows(7, 7, 0.8, 0.75),
    ];
    const floorBon = calibrateGatePolicy(floorSample, { acceptanceRule: 'floor' });
    const floorHolm = calibrateGatePolicy(floorSample, {
      acceptanceRule: 'floor',
      correction: 'holm',
    });
    expect(floorBon.acceptance.find((b) => b.lo === 0.7)!.pValue).toBeCloseTo(0.0078125, 12);
    expect(floorBon.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(true);
    expect(floorHolm.acceptance.find((b) => b.lo === 0.7)!.overrule).toBe(false);
    decisions(floorHolm).forEach((overrule, i) => {
      if (overrule) expect(decisions(floorBon)[i]).toBe(true);
    });
    // The rejection decision is unchanged in both corrections.
    expect(rejectionPolicyOverrules(floorHolm, 0.9995)).toBe(true);
  });

  it('reports the mixture likelihood-ratio e-value of each bin', () => {
    // One-pair strata pin the closed forms: a 1/1 lower-test bin has
    // mean((2 p1)) over p1 in {0.6, 0.7, 0.8, 0.9} = 1.5, its 0/1 mirror
    // mean((2 (1 - p1))) = 0.5. The upper-test (risk) acceptance flips them;
    // the floor rule turns acceptance bins back into lower tests. Empty bins
    // carry e = 1 (the empty product).
    const sample = [
      ...rows(1, 1, 0.5, 0.1), // rejection [0, 0.9), 1/1
      ...rows(1, 0, 0.95, 0.1), // rejection [0.9, 0.99), 0/1
      ...rows(1, 1, 0.8, 0.6), // acceptance [0, 0.7), 1/1
      ...rows(1, 0, 0.8, 0.95), // acceptance [0.9, 0.99), 0/1
    ];
    const risk = calibrateGatePolicy(sample);
    expect(risk.rejection[0]!.eValue).toBeCloseTo(1.5, 12);
    expect(risk.rejection[1]!.eValue).toBeCloseTo(0.5, 12);
    expect(risk.rejection[2]!.eValue).toBe(1);
    expect(risk.acceptance[0]!.eValue).toBeCloseTo(0.5, 12);
    expect(risk.acceptance[2]!.eValue).toBeCloseTo(1.5, 12);
    expect(risk.acceptance[1]!.eValue).toBe(1);

    const floor = calibrateGatePolicy(sample, { acceptanceRule: 'floor' });
    expect(floor.acceptance[0]!.eValue).toBeCloseTo(1.5, 12);
    expect(floor.acceptance[2]!.eValue).toBeCloseTo(0.5, 12);

    // Nine of ten lower-test observations carry a mixture e-value of
    // 20.92102528 over the same grid; the evidence rises with the count.
    const nine = calibrateGatePolicy(rows(10, 9, 0.9995, 0.05));
    expect(nine.rejection[3]!.eValue).toBeCloseTo(20.92102528, 8);
    expect(nine.rejection[3]!.eValue).toBeGreaterThan(1);
    const one = calibrateGatePolicy(rows(10, 1, 0.9995, 0.05));
    expect(one.rejection[3]!.eValue).toBeLessThan(1);

    // A very long perfect bin overflows exp(): the reported e-value is capped
    // at Number.MAX_VALUE so the policy stays JSON-serialisable.
    const capped = calibrateGatePolicy(rows(1300, 1300, 0.9995, 0.05));
    expect(capped.rejection[3]!.eValue).toBe(Number.MAX_VALUE);
  });

  it('certifies with e-BH the eight strata a nine-of-ten audit supports', () => {
    // Every one of the eight pre-registered strata holds 10 pairs, 9 true.
    // p = P(Bin(10, 0.5) >= 9) = 0.0107421875 sits above Holm's first
    // threshold 0.05/8 = 0.00625, so Holm certifies nothing; each bin's
    // e-value 20.921 clears the e-BH threshold 8 / (8 * 0.05) = 20, so e-BH
    // certifies all eight at once and the floor rule keeps every acceptance
    // bin while overruling every rejection bin.
    const audit = [
      ...[0.5, 0.95, 0.995, 0.9995].flatMap((base) => rows(10, 9, base, 0.1)),
      ...[0.6, 0.8, 0.95, 0.995].flatMap((verdict) => rows(10, 9, 0.8, verdict)),
    ];
    const holm = calibrateGatePolicy(audit, { acceptanceRule: 'floor', correction: 'holm' });
    const ebh = calibrateGatePolicy(audit, { acceptanceRule: 'floor', correction: 'ebh' });
    expect(ebh.correction).toBe('ebh');
    expect(ebh.rejection.every((b) => b.eValue >= 20.921 && b.overrule)).toBe(true);
    expect(ebh.acceptance.every((b) => b.eValue >= 20.921 && !b.overrule)).toBe(true);
    expect(
      holm.rejection.every((b) => Math.abs(b.pValue - 0.0107421875) < 1e-12 && !b.overrule),
    ).toBe(true);
    expect(holm.acceptance.every((b) => b.overrule)).toBe(true);
  });

  it('shows neither correction dominates: Holm certifies a ten-of-ten bin e-BH misses', () => {
    // 10/10 has p = 2^-10 = 0.0009765625 <= 0.00625, so Holm certifies the
    // rejection stratum; its mixture e-value is 125.52877184, below the e-BH
    // threshold 8 / 0.05 = 160 for the only non-unit e-value, so e-BH
    // certifies nothing. Together with the previous test the two procedures
    // are incomparable, not ordered.
    const sample = rows(10, 10, 0.9995, 0.05);
    const holm = calibrateGatePolicy(sample, { correction: 'holm' });
    const ebh = calibrateGatePolicy(sample, { correction: 'ebh' });
    expect(holm.rejection[3]!.pValue).toBeCloseTo(0.0009765625, 12);
    expect(holm.rejection[3]!.overrule).toBe(true);
    expect(ebh.rejection[3]!.eValue).toBeCloseTo(125.52877184, 6);
    expect(ebh.rejection[3]!.overrule).toBe(false);
    expect(ebh.rejection.every((b) => !b.overrule)).toBe(true);
  });

  it('keeps the minimum support floor under the e-BH correction', () => {
    // 12/12 carries e = 375.97909274, above the e-BH threshold 160, but the
    // raised support floor 13 keeps the bin below action.
    const small = calibrateGatePolicy(rows(12, 12, 0.9995, 0.05), {
      correction: 'ebh',
      minSupport: 13,
    });
    const bin = small.rejection[3]!;
    expect(bin.eValue).toBeCloseTo(375.97909274, 6);
    expect(bin.overrule).toBe(false);
  });

  it('keeps the minimum support floor under the Holm correction', () => {
    // 4 of 4 at verdict 0.95 has p = 2^-4 = 0.0625: not certified, so the
    // floor rule would drop the bin if the support guard did not keep it.
    const small = calibrateGatePolicy(rows(4, 4, 0.8, 0.95), {
      acceptanceRule: 'floor',
      correction: 'holm',
    });
    const bin = small.acceptance.find((b) => b.lo === 0.9)!;
    expect(bin.pairs).toBe(4);
    expect(bin.pValue).toBeCloseTo(0.0625, 12);
    expect(bin.overrule).toBe(false);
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
    expect(() => calibrateGatePolicy([], { riskTolerance: 0 })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { riskTolerance: 1 })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { riskTolerance: Number.NaN })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { minSupport: 0 })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { minSupport: 2.5 })).toThrow(ValidationError);
    // Edges must be strictly increasing inside (0, 1).
    expect(() => calibrateGatePolicy([], { rejectionEdges: [0.9, 0.9] })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { rejectionEdges: [0.99, 0.9] })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { acceptanceEdges: [0.7, 1] })).toThrow(ValidationError);
    expect(() => calibrateGatePolicy([], { acceptanceEdges: [0, 0.9] })).toThrow(ValidationError);
    expect(() =>
      calibrateGatePolicy([], { acceptanceRule: 'mean' as unknown as GatePolicyAcceptanceRule }),
    ).toThrow(ValidationError);
  });
});
