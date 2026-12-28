/**
 * Calibrated gate policy: the labelled audit decides which model decisions to
 * trust.
 *
 * The gate's remaining error is not spread evenly. In the iteration-132 audit
 * the same model, on the same question, was wrong about 90 % of the time it
 * rejected a saturated pair on one board (TGTM company names: 53 of 59
 * rejections with base >= 0.999 are true matches) and right about 95 % of the
 * time on another (OpenSanctions analyst: 2 true matches of 40 rejections in
 * the same stratum). No single global threshold serves both: `baseGuard`
 * (never reject a saturated pair) gained 1.3 points of accuracy on the first
 * and cost 1.4 F1 on the second, which is why it was rejected in iteration
 * 131. The lesson is the same one the conformal-prediction literature reports
 * for LLM extraction (arXiv:2603.00924): miscalibration is not a global model
 * property, so the threshold has to be fitted per stratum from labelled data
 * and carry a finite-sample bound.
 *
 * This module fits that table. Two symmetric tables come out of the same
 * audit rows:
 *
 * - `rejection` bins the base posterior. In a bin where the one-sided exact
 *   Clopper-Pearson lower bound on P(true match | rejected) still exceeds one
 *   half, the rejection is more often wrong than right and the gate keeps the
 *   pair instead (the paid second opinion is not spent there: there is nothing
 *   left to ask).
 * - `acceptance` bins the model's verdict. In a bin where the one-sided exact
 *   Clopper-Pearson upper bound on P(true match | accepted) is below one half,
 *   the acceptance is more often wrong than right and the gate drops the pair.
 *
 * Both rules act against the model only when the bound says the evidence is
 * clear, and neither needs a label or a token at inference time: the table is
 * fitted once on a labelled sample and then applied by comparison.
 *
 * The bounds are exact (Clopper-Pearson) rather than normal approximations so
 * the guarantee is a finite-sample one: with confidence `1 - alpha` the bound
 * holds for a binomial proportion at any sample size.
 *
 * By default the table is a **joint** certificate: every stratum bound is
 * corrected by Bonferroni over the whole family of `strata` candidate bins, so
 * all of them hold simultaneously with probability at least `confidence` — the
 * probability that any single overrule is wrong is not bounded by a per-bin
 * confidence that silently breaks when several bins act. Each bin also carries
 * the resulting selective-risk bound `risk` (the upper bound on the probability
 * that acting on the bin is an error), and a bin only overrules when that bound
 * is strictly below `riskTolerance` (default 0.5: act only when the bound says
 * acting is more likely right than wrong). Pass `joint: false` for the marginal
 * per-stratum table at `confidence` without the multiplicity correction.
 *
 * The rejection table and the acceptance table ask different questions and
 * `acceptanceRule` chooses which side of the acceptance bound acts:
 *
 * - `'risk'` (default) overrules an acceptance only when the upper bound on
 *   `P(true match | accepted)` lies below `riskTolerance`: the bin is
 *   certified more likely wrong than right. A bin the audit cannot settle is
 *   left as the model scored it.
 * - `'floor'` turns the lower bound into a precision floor: an acceptance is
 *   kept only when the lower bound on `P(true match | accepted)` reaches
 *   `1 - riskTolerance`; every other bin with enough support is dropped. With
 *   the default tolerance 0.5 the surviving accepted pairs are certified more
 *   likely true than false, which is the same statement the rejection table
 *   applies to a strata it trusts. The price is that a small bin whose point
 *   estimate is promising but whose bound is wide is dropped as well.
 *
 * Both rules are label-free at inference time and leave the scores of kept
 * pairs untouched; the choice only changes which accepted pairs survive.
 *
 * `correction` selects how the simultaneous certificate is corrected over the
 * family of strata. `'bonferroni'` (default) tests every stratum at
 * `1 - (1 - confidence) / strata` and is what every reading reported so far
 * was measured with. `'holm'` runs Holm's step-down procedure over the exact
 * one-sided binomial p-values of the same pre-registered family: strata are
 * ordered by p-value and the i-th smallest test is compared with
 * `(1 - confidence) / (strata - i + 1)`, so once stronger strata have been
 * certified the later ones are tested at a less severe level while the
 * family-wise confidence stays `confidence`. Holm is uniformly at least as
 * powerful as Bonferroni under arbitrary dependence, requires no labels and
 * no tokens beyond the same bin counts.
 *
 * `'ebh'` replaces the p-values with their e-value readout and runs the
 * e-BH procedure (Wang & Ramdas): each bin's mixture likelihood-ratio
 * e-value multiplies the binomial null at one half against a fixed equal-weight
 * grid of alternatives on the acting side (`{0.6, 0.7, 0.8, 0.9}` for a
 * lower-bound test, `{0.4, 0.3, 0.2, 0.1}` for an upper-bound one). Every grid
 * point is a valid test e-value for the composite null (its expectation is at
 * most one under every rate the null allows) and a mixture of e-values is an
 * e-value, so the bin's e-value is valid under arbitrary dependence between
 * strata. The largest `k` whose k-th e-value reaches `strata / (k * (1 -
 * confidence))` fixes the rejected family: every bin with an e-value at least
 * that threshold acts. e-BH controls the false discovery rate (hence the
 * family-wise error) at `1 - confidence`, and neither dominates the p-value
 * family: a 10-of-10 bin is certified by Holm but misses the e-BH threshold
 * 160, while eight 9-of-10 bins clear the e-BH threshold 20 together and
 * certify all eight where Holm's first threshold stops it.
 */

import { ValidationError } from '../errors/hierarchy.js';

/**
 * The scorer's abstention score: a verdict of exactly 0.5 answered nothing and
 * is neither a rejection nor an acceptance. Mirrors `GATE_THRESHOLD`; kept
 * local so the module does not import the gate it is applied by.
 */
const NEUTRAL_VERDICT = 0.5;

/** Default base-score bin edges for the rejection table. */
export const DEFAULT_REJECTION_EDGES = [0.9, 0.99, 0.999] as const;

/** Default verdict bin edges for the acceptance table. */
export const DEFAULT_ACCEPTANCE_EDGES = [0.7, 0.9, 0.99] as const;

/**
 * Default confidence level of the Clopper-Pearson bounds (0.95).
 *
 * With the default joint correction this is the simultaneous confidence over
 * the whole family of bins, not a per-bin confidence.
 */
export const DEFAULT_POLICY_CONFIDENCE = 0.95;

/** Default for the joint (Bonferroni) correction over all candidate bins. */
export const DEFAULT_POLICY_JOINT = true;

/**
 * Default selective-risk tolerance (0.5): overrule only when the upper bound
 * on the probability that the overrule is wrong lies below one half.
 */
export const DEFAULT_POLICY_RISK_TOLERANCE = 0.5;

/**
 * Default minimum number of pairs a bin needs before the policy acts on it.
 *
 * A bound computed from four observations is a statement about four
 * observations; the 1-6 verdict bin is dropped and kept as the model scored
 * it rather than turned into a rule.
 */
export const DEFAULT_POLICY_MIN_SUPPORT = 5;

/**
 * How the acceptance table acts on a bin the bounds do not certify as wrong.
 *
 * `'risk'` drops only a bin certified more likely wrong than right (upper bound
 * below `riskTolerance`); `'floor'` keeps only a bin whose lower bound reaches
 * `1 - riskTolerance` and drops every other bin with enough support.
 */
export type GatePolicyAcceptanceRule = 'risk' | 'floor';

/** Default acceptance rule: overrule only a bin certified more likely wrong. */
export const DEFAULT_POLICY_ACCEPTANCE_RULE: GatePolicyAcceptanceRule = 'risk';

/**
 * How the simultaneous certificate is corrected over the strata family.
 *
 * `'bonferroni'` (default) is the per-stratum level every measured policy so
 * far used; `'holm'` is Holm's step-down procedure over the exact one-sided
 * binomial p-values of the same family: it certifies every stratum Bonferroni
 * certifies and can certify more because a stratum tested after stronger ones
 * faces `(1 - confidence) / (strata - rank + 1)` instead of
 * `(1 - confidence) / strata`. `'ebh'` is the e-BH procedure over the per-bin
 * mixture likelihood-ratio e-values: it controls the same family-wise error at
 * `1 - confidence` under arbitrary dependence and is incomparable to Holm (each
 * procedure certifies strata the other misses on constructed audits).
 */
export type GatePolicyCorrection = 'bonferroni' | 'holm' | 'ebh';

/** Default correction: the Bonferroni level every measured policy used. */
export const DEFAULT_POLICY_CORRECTION: GatePolicyCorrection = 'bonferroni';

/** The part of one labelled audit row the calibration reads. */
export interface GatePolicyRow {
  /** Base posterior score of the pair, in [0, 1]. */
  readonly base: number;
  /** Model verdict, or null when the pair was not read. */
  readonly verdict: number | null;
  /** Side of the cut the verdict answers for (default: `above`). */
  readonly side?: 'above' | 'below' | 'beyond';
  /** Gold label: true when the two records are the same entity. */
  readonly positive: boolean;
}

/** One calibrated stratum, with the counts and the bound behind its decision. */
export interface GatePolicyBin {
  /** Inclusive lower edge. */
  readonly lo: number;
  /** Exclusive upper edge, except on the last bin which includes 1. */
  readonly hi: number;
  /** Pairs that fell in this bin. */
  readonly pairs: number;
  /** Of those, the true matches. */
  readonly positives: number;
  /** One-sided exact lower bound on P(positive | bin) at `confidence`; 0 with no positives. */
  readonly lower: number;
  /** One-sided exact upper bound on P(positive | bin) at `confidence`; 1 with no negatives. */
  readonly upper: number;
  /**
   * Upper bound on the error probability of acting on this bin (selective
   * risk): `1 - lower` for a rejection (acting keeps the pair; it errs when the
   * pair is negative) and `upper` for an acceptance (acting drops the pair; it
   * errs when the pair is positive).
   */
  readonly risk: number;
  /**
   * Exact one-sided binomial p-value of the bin's decision test at
   * `riskTolerance`: evidence that the true rate beats the threshold that
   * makes acting right — `P(Bin(n, 1 - riskTolerance) >= positives)` for the
   * rejection table and the floor acceptance rule (the lower bound acts), and
   * `P(Bin(n, riskTolerance) <= positives)` for the upper-bound acceptance
   * rule. 1 for an empty bin.
   */
  readonly pValue: number;
  /**
   * Mixture likelihood-ratio e-value of the same decision test: the equal-weight
   * mean over the fixed alternative grid `{0.6, 0.7, 0.8, 0.9}` (or its mirror
   * `{0.4, 0.3, 0.2, 0.1}` for an upper-bound test) of `(p1 / 0.5)^k ((1 - p1) /
   * 0.5)^(n - k)`. Valid under the null for any rate it allows and capped at
   * `Number.MAX_VALUE` for JSON; 1 for an empty bin.
   */
  readonly eValue: number;
  /** True when the gate overrules the model's decision in this bin. */
  readonly overrule: boolean;
}

/** The calibrated table: which rejections and acceptances the audit supports. */
export interface GatePolicy {
  /** Confidence level of the Clopper-Pearson bounds (simultaneous when `joint`). */
  readonly confidence: number;
  /** True when the bounds are corrected over the whole bin family (Bonferroni). */
  readonly joint: boolean;
  /** How the joint certificate is corrected over the family (`'bonferroni'` or `'holm'`). */
  readonly correction: GatePolicyCorrection;
  /** Number of candidate bins the simultaneous bound is corrected over. */
  readonly strata: number;
  /** Selective-risk tolerance an overruled bin's bound must strictly beat. */
  readonly riskTolerance: number;
  /** Pairs a bin needs before the policy may act on it. */
  readonly minSupport: number;
  /** Which acceptance bound acts: `'risk'` (upper bound, drop certified-wrong) or `'floor'` (lower bound, keep certified-right). */
  readonly acceptanceRule: GatePolicyAcceptanceRule;
  /** Verdict at or above which an above-side pair counted as accepted. */
  readonly gateThreshold: number;
  /** Strata of the base posterior for rejections (sorted by `lo`). */
  readonly rejection: readonly GatePolicyBin[];
  /** Strata of the model verdict for acceptances (sorted by `lo`). */
  readonly acceptance: readonly GatePolicyBin[];
}

/** Options of {@link calibrateGatePolicy}. */
export interface GatePolicyOptions {
  /** Confidence level of the bounds, in (0, 1) (default 0.95). */
  readonly confidence?: number;
  /** Apply the Bonferroni correction over all candidate bins (default true). */
  readonly joint?: boolean;
  /**
   * Simultaneous correction (default `'bonferroni'`): `'holm'` runs Holm's
   * step-down over the same strata family, `'ebh'` runs e-BH over its mixture
   * e-values; both need `joint: true`.
   */
  readonly correction?: GatePolicyCorrection;
  /** Selective-risk tolerance, in (0, 1) (default 0.5). */
  readonly riskTolerance?: number;
  /** Minimum support per bin (default 5). */
  readonly minSupport?: number;
  /** Base-score bin edges, strictly increasing inside (0, 1) (default [0.9, 0.99, 0.999]). */
  readonly rejectionEdges?: readonly number[];
  /** Verdict bin edges, strictly increasing inside (0, 1) (default [0.7, 0.9, 0.99]). */
  readonly acceptanceEdges?: readonly number[];
  /** Verdict at or above which an above-side pair counts as accepted (default 0.5). */
  readonly gateThreshold?: number;
  /**
   * Acceptance rule (default `'risk'`): `'risk'` overrules only a bin whose
   * upper bound on P(true match | accepted) is below `riskTolerance`;
   * `'floor'` keeps a bin only when its lower bound reaches
   * `1 - riskTolerance`.
   */
  readonly acceptanceRule?: GatePolicyAcceptanceRule;
}

// ═══════════════════════════════════════════════════════════════
// Exact binomial bounds
// ═══════════════════════════════════════════════════════════════

/**
 * Lanczos approximation of log Γ(z).
 *
 * Every call is `logGamma(a + b)`, `logGamma(a)` or `logGamma(b)` with counts
 * a >= 1 and b >= 1 (a binomial bound never asks for a smaller parameter), so
 * the reflection formula for small z is not needed and has no branch here.
 */
function logGamma(z: number): number {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  const shifted = z - 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < coefficients.length; i++) {
    x += coefficients[i]! / (shifted + i + 1);
  }
  const t = shifted + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

const CF_MAX_ITERATIONS = 300;
const CF_EPSILON = 3e-14;
const CF_TINY = 1e-300;

/** Keep a continued-fraction term away from underflow before dividing by it. */
function clamped(value: number): number {
  return Math.abs(value) < CF_TINY ? CF_TINY : value;
}

/**
 * Continued fraction for the incomplete beta function (Lentz's method).
 *
 * Shared by both branches of {@link regularizedIncompleteBeta}; the series is
 * evaluated exactly as in Numerical Recipes and converges in a handful of
 * terms for the parameters a binomial proportion produces.
 */
function betaContinuedFraction(a: number, b: number, x: number): number {
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 / clamped(1 - (qab * x) / qap);
  let h = d;
  for (let m = 1; m <= CF_MAX_ITERATIONS; m++) {
    const m2 = 2 * m;
    let numerator = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 / clamped(1 + numerator * d);
    c = clamped(1 + numerator / c);
    h *= d * c;
    numerator = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 / clamped(1 + numerator * d);
    c = clamped(1 + numerator / c);
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < CF_EPSILON) break;
  }
  return h;
}

/**
 * Regularized incomplete beta function I_x(a, b).
 *
 * Bisection only calls this with 0 < x < 1 (midpoints of [0, 1]), so the
 * degenerate endpoints have no branch here.
 */
function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  const logBeta = logGamma(a + b) - logGamma(a) - logGamma(b);
  if (x < (a + 1) / (a + b + 2)) {
    const front = Math.exp(logBeta + a * Math.log(x) + b * Math.log(1 - x));
    return (front * betaContinuedFraction(a, b, x)) / a;
  }
  const front = Math.exp(logBeta + b * Math.log(1 - x) + a * Math.log(x));
  return 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

/** x in [0, 1] with I_x(a, b) = target, by bisection; I_x is increasing in x. */
function inverseRegularizedIncompleteBeta(a: number, b: number, target: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (regularizedIncompleteBeta(a, b, mid) < target) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-12) break;
  }
  return (lo + hi) / 2;
}

/**
 * One-sided exact (Clopper-Pearson) lower bound on a binomial proportion.
 *
 * With `k` successes in `n` trials, returns the largest p whose probability of
 * observing at least `k` successes is `1 - confidence`; the lower bound of the
 * exact interval. `k = 0` returns 0.
 */
export function clopperPearsonLowerBound(k: number, n: number, confidence: number): number {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n <= 0 || k < 0 || k > n) {
    throw new ValidationError(
      `clopperPearsonLowerBound needs 0 <= k <= n with n > 0, got ${k}/${n}`,
    );
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new ValidationError(
      `clopperPearsonLowerBound confidence must lie in (0, 1), got ${confidence}`,
    );
  }
  if (k === 0) return 0;
  return inverseRegularizedIncompleteBeta(k, n - k + 1, 1 - confidence);
}

/**
 * One-sided exact (Clopper-Pearson) upper bound on a binomial proportion.
 *
 * The mirror of {@link clopperPearsonLowerBound}: the upper bound of `k`
 * successes in `n` trials is one minus the lower bound of the `n - k`
 * failures. `k = n` returns 1.
 */
export function clopperPearsonUpperBound(k: number, n: number, confidence: number): number {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n <= 0 || k < 0 || k > n) {
    throw new ValidationError(
      `clopperPearsonUpperBound needs 0 <= k <= n with n > 0, got ${k}/${n}`,
    );
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new ValidationError(
      `clopperPearsonUpperBound confidence must lie in (0, 1), got ${confidence}`,
    );
  }
  if (k === n) return 1;
  return 1 - clopperPearsonLowerBound(n - k, n, confidence);
}

/**
 * Exact binomial tail probabilities behind the bin decision tests.
 *
 * `P(Bin(n, p) >= k) = I_p(k, n - k + 1)` and
 * `P(Bin(n, p) <= k) = P(Bin(n, 1 - p) >= n - k) = I_{1 - p}(n - k, k + 1)`;
 * both go straight to the regularized incomplete beta instead of subtracting
 * from one, so a tail that underflows keeps its relative accuracy. Callers
 * pass a non-empty bin, so `0 <= k <= n` holds and only the two closed ends
 * need a branch.
 */
function binomialUpperTail(successes: number, trials: number, probability: number): number {
  if (successes <= 0) return 1;
  return regularizedIncompleteBeta(successes, trials - successes + 1, probability);
}

function binomialLowerTail(successes: number, trials: number, probability: number): number {
  if (successes >= trials) return 1;
  return regularizedIncompleteBeta(trials - successes, successes + 1, 1 - probability);
}

// ═══════════════════════════════════════════════════════════════
// Fitting the table
// ═══════════════════════════════════════════════════════════════

/** Validate bin edges: strictly increasing and inside (0, 1). */
function validatedEdges(edges: readonly number[], name: string): number[] {
  let previous = 0;
  for (const edge of edges) {
    if (!Number.isFinite(edge) || edge <= previous || edge >= 1) {
      throw new ValidationError(
        `GatePolicyOptions.${name} must be strictly increasing inside (0, 1), got [${edges.join(', ')}]`,
      );
    }
    previous = edge;
  }
  return [...edges];
}

/** Bin layout: [0, e1), [e1, e2), ..., [ek, 1]. */
function binLayout(edges: readonly number[]): { lo: number; hi: number }[] {
  const layout: { lo: number; hi: number }[] = [];
  let lo = 0;
  for (const hi of edges) {
    layout.push({ lo, hi });
    lo = hi;
  }
  layout.push({ lo, hi: 1 });
  return layout;
}

/** Index of the bin holding `value`; the last bin also holds 1. */
function binIndex(layout: readonly { lo: number; hi: number }[], value: number): number {
  for (let i = 0; i < layout.length - 1; i++) {
    if (value < layout[i]!.hi) return i;
  }
  return layout.length - 1;
}

/** One row's contribution to a bin: counts only. */
interface BinTally {
  pairs: number;
  positives: number;
}

/** Alternative grid of the lower-bound (rejection / floor acceptance) e-value. */
const E_VALUE_ALTERNATIVES_ABOVE = [0.6, 0.7, 0.8, 0.9] as const;

/** Mirror grid of the upper-bound (risk acceptance) e-value. */
const E_VALUE_ALTERNATIVES_BELOW = [0.4, 0.3, 0.2, 0.1] as const;

/**
 * Mixture likelihood-ratio e-value of one binomial bin.
 *
 * Under the null rate 0.5 every simple likelihood ratio of an alternative rate
 * has expectation at most one whenever the alternative is on the acting side of
 * the null (for a lower-bound test every rate the null allows is at most 0.5,
 * and the likelihood-ratio expectation is linear in the true rate with value
 * one at 0.5), so each grid point is a valid e-value and so is their equal
 * mixture. The product is accumulated in log space and capped at
 * `Number.MAX_VALUE`, because a long perfect bin overflows `Math.exp` while the
 * value stays JSON-serialisable.
 */
function mixtureEValue(positives: number, pairs: number, lowerBoundActs: boolean): number {
  const alternatives = lowerBoundActs ? E_VALUE_ALTERNATIVES_ABOVE : E_VALUE_ALTERNATIVES_BELOW;
  let maxLog = Number.NEGATIVE_INFINITY;
  const logs: number[] = [];
  for (const alternative of alternatives) {
    const logLikelihood =
      positives * Math.log(alternative / 0.5) +
      (pairs - positives) * Math.log((1 - alternative) / 0.5);
    logs.push(logLikelihood);
    if (logLikelihood > maxLog) maxLog = logLikelihood;
  }
  let scaled = 0;
  for (const logLikelihood of logs) scaled += Math.exp(logLikelihood - maxLog);
  const logValue = maxLog + Math.log(scaled / logs.length);
  return Math.min(Math.exp(logValue), Number.MAX_VALUE);
}

/** Turn tallies into bins with bounds and the decision each bound supports. */
function finalizeBins(
  layout: readonly { lo: number; hi: number }[],
  tallies: readonly BinTally[],
  confidence: number,
  minSupport: number,
  direction: 'reject' | 'accept',
  riskTolerance: number,
  acceptanceRule: GatePolicyAcceptanceRule,
): GatePolicyBin[] {
  return layout.map((edges, i) => {
    const { pairs, positives } = tallies[i]!;
    // An empty bin has no evidence either way: no bound to act on.
    const lower = pairs === 0 ? 0 : clopperPearsonLowerBound(positives, pairs, confidence);
    const upper = pairs === 0 ? 1 : clopperPearsonUpperBound(positives, pairs, confidence);
    const risk = direction === 'reject' ? 1 - lower : upper;
    // A rejection bin and a floor-rule acceptance act on the lower bound, so
    // their test asks for evidence that the true rate exceeds 1 - tolerance;
    // the upper-bound acceptance rule asks for evidence that it falls below
    // the tolerance.
    const lowerBoundActs = direction === 'reject' || acceptanceRule === 'floor';
    const testThreshold = lowerBoundActs ? 1 - riskTolerance : riskTolerance;
    const pValue =
      pairs === 0
        ? 1
        : lowerBoundActs
          ? binomialUpperTail(positives, pairs, testThreshold)
          : binomialLowerTail(positives, pairs, testThreshold);
    const eValue = mixtureEValue(positives, pairs, lowerBoundActs);
    const overrule =
      pairs < minSupport
        ? false
        : direction === 'reject' || acceptanceRule === 'risk'
          ? risk < riskTolerance
          : lower < 1 - riskTolerance;
    return {
      lo: edges.lo,
      hi: edges.hi,
      pairs,
      positives,
      lower,
      upper,
      risk,
      pValue,
      eValue,
      overrule,
    };
  });
}

/**
 * Holm's step-down certification over the exact binomial p-values.
 *
 * The i-th smallest p-value (1-based) is compared with
 * `alpha / (strata - i + 1)` while every smaller one is certified; once a test
 * fails the procedure stops and no remaining stratum is certified. The
 * family-wise error rate stays at `1 - confidence` under any dependence
 * between strata.
 */
function holmCertified(pValues: readonly number[], confidence: number): boolean[] {
  const alpha = 1 - confidence;
  const order = pValues.map((p, index) => ({ p, index })).sort((a, b) => a.p - b.p);
  const certified = pValues.map(() => false);
  for (let rank = 0; rank < order.length; rank++) {
    if (order[rank]!.p <= alpha / (order.length - rank)) certified[order[rank]!.index] = true;
    else break;
  }
  return certified;
}

/**
 * Fit a calibrated gate policy from labelled audit rows.
 *
 * Only above-side rows with a verdict take part: a rejection is a row whose
 * verdict fell below `gateThreshold` (and was not the neutral 0.5), an
 * acceptance one that reached it. Rows on the other sides of the cut, unread
 * rows and neutral verdicts answer different questions and are ignored.
 */
export function calibrateGatePolicy(
  rows: readonly GatePolicyRow[],
  options: GatePolicyOptions = {},
): GatePolicy {
  const confidence = options.confidence ?? DEFAULT_POLICY_CONFIDENCE;
  const joint = options.joint ?? DEFAULT_POLICY_JOINT;
  const riskTolerance = options.riskTolerance ?? DEFAULT_POLICY_RISK_TOLERANCE;
  const minSupport = options.minSupport ?? DEFAULT_POLICY_MIN_SUPPORT;
  const gateThreshold = options.gateThreshold ?? 0.5;
  const requestedRule: unknown = options.acceptanceRule ?? DEFAULT_POLICY_ACCEPTANCE_RULE;
  if (requestedRule !== 'risk' && requestedRule !== 'floor') {
    throw new ValidationError(
      `GatePolicyOptions.acceptanceRule must be "risk" or "floor", got ${String(requestedRule)}`,
    );
  }
  const acceptanceRule: GatePolicyAcceptanceRule = requestedRule;
  const requestedCorrection: unknown = options.correction ?? DEFAULT_POLICY_CORRECTION;
  if (
    requestedCorrection !== 'bonferroni' &&
    requestedCorrection !== 'holm' &&
    requestedCorrection !== 'ebh'
  ) {
    throw new ValidationError(
      `GatePolicyOptions.correction must be "bonferroni", "holm" or "ebh", got ${String(requestedCorrection)}`,
    );
  }
  const correction: GatePolicyCorrection = requestedCorrection;
  if (!joint && correction !== 'bonferroni') {
    throw new ValidationError(
      `GatePolicyOptions.correction "${correction}" needs joint: true: a simultaneous family has nothing to correct when the table is marginal`,
    );
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new ValidationError(`GatePolicyOptions.confidence must lie in (0, 1), got ${confidence}`);
  }
  if (!Number.isFinite(riskTolerance) || riskTolerance <= 0 || riskTolerance >= 1) {
    throw new ValidationError(
      `GatePolicyOptions.riskTolerance must lie in (0, 1), got ${riskTolerance}`,
    );
  }
  if (!Number.isInteger(minSupport) || minSupport < 1) {
    throw new ValidationError(
      `GatePolicyOptions.minSupport must be a positive integer, got ${minSupport}`,
    );
  }
  const rejectionLayout = binLayout(
    validatedEdges(options.rejectionEdges ?? DEFAULT_REJECTION_EDGES, 'rejectionEdges'),
  );
  const acceptanceLayout = binLayout(
    validatedEdges(options.acceptanceEdges ?? DEFAULT_ACCEPTANCE_EDGES, 'acceptanceEdges'),
  );
  // The family is every bin of both tables, fixed before the rows are seen: a
  // Bonferroni correction over a family chosen after looking at the counts
  // would not bound the family-wise error.
  const strata = rejectionLayout.length + acceptanceLayout.length;
  const localConfidence = joint ? 1 - (1 - confidence) / strata : confidence;
  const rejectionTallies: BinTally[] = rejectionLayout.map(() => ({ pairs: 0, positives: 0 }));
  const acceptanceTallies: BinTally[] = acceptanceLayout.map(() => ({ pairs: 0, positives: 0 }));

  for (const row of rows) {
    if (!Number.isFinite(row.base) || row.base < 0 || row.base > 1) {
      throw new ValidationError(`gate policy rows need a base in [0, 1], got ${row.base}`);
    }
    if ((row.side ?? 'above') !== 'above') continue;
    if (row.verdict === null) continue;
    const verdict = row.verdict;
    if (!Number.isFinite(verdict) || verdict < 0 || verdict > 1) {
      throw new ValidationError(`gate policy rows need a verdict in [0, 1], got ${verdict}`);
    }
    if (verdict === NEUTRAL_VERDICT) continue;
    if (verdict < gateThreshold) {
      const cell = rejectionTallies[binIndex(rejectionLayout, row.base)]!;
      cell.pairs++;
      if (row.positive) cell.positives++;
    } else {
      const cell = acceptanceTallies[binIndex(acceptanceLayout, verdict)]!;
      cell.pairs++;
      if (row.positive) cell.positives++;
    }
  }

  const rejection = finalizeBins(
    rejectionLayout,
    rejectionTallies,
    localConfidence,
    minSupport,
    'reject',
    riskTolerance,
    acceptanceRule,
  );
  const acceptance = finalizeBins(
    acceptanceLayout,
    acceptanceTallies,
    localConfidence,
    minSupport,
    'accept',
    riskTolerance,
    acceptanceRule,
  );
  const decided =
    correction === 'bonferroni'
      ? { rejection, acceptance }
      : applyFamilyCorrection(
          rejection,
          acceptance,
          confidence,
          minSupport,
          acceptanceRule,
          correction,
        );

  return {
    confidence,
    joint,
    correction,
    strata,
    riskTolerance,
    minSupport,
    acceptanceRule,
    gateThreshold,
    rejection: decided.rejection,
    acceptance: decided.acceptance,
  };
}

/**
 * e-BH certification over the bin e-values.
 *
 * Sort the e-values descending; the largest rank `k` whose k-th e-value reaches
 * `strata / (k * (1 - confidence))` fixes the certified family (the `k` largest
 * e-values). Ties are broken by stratum order so the result is deterministic.
 */
function evalueCertified(eValues: readonly number[], confidence: number): boolean[] {
  const alpha = 1 - confidence;
  const strata = eValues.length;
  const order = eValues
    .map((eValue, index) => ({ eValue, index }))
    .sort((a, b) => b.eValue - a.eValue || a.index - b.index);
  let certifiedCount = 0;
  for (let k = 1; k <= strata; k++) {
    if (order[k - 1]!.eValue >= strata / (k * alpha)) certifiedCount = k;
  }
  const certified = eValues.map(() => false);
  for (let i = 0; i < certifiedCount; i++) certified[order[i]!.index] = true;
  return certified;
}

/**
 * Replace the per-bin decisions with the family-wise certification of `holm` or
 * `ebh`.
 *
 * The bounds on the bins stay the conservative Bonferroni ones; only
 * `overrule` follows the certification. A rejection bin and a `'risk'`
 * acceptance act when certified, a `'floor'` acceptance is kept when certified
 * and dropped otherwise; a bin below `minSupport` never acts.
 */
function applyFamilyCorrection(
  rejection: readonly GatePolicyBin[],
  acceptance: readonly GatePolicyBin[],
  confidence: number,
  minSupport: number,
  acceptanceRule: GatePolicyAcceptanceRule,
  correction: Exclude<GatePolicyCorrection, 'bonferroni'>,
): { rejection: GatePolicyBin[]; acceptance: GatePolicyBin[] } {
  const bins = [...rejection, ...acceptance];
  const certified =
    correction === 'holm'
      ? holmCertified(
          bins.map((bin) => bin.pValue),
          confidence,
        )
      : evalueCertified(
          bins.map((bin) => bin.eValue),
          confidence,
        );
  const decide = (bins: readonly GatePolicyBin[], offset: number, direction: 'reject' | 'accept') =>
    bins.map((bin, i) => {
      if (bin.pairs < minSupport) return bin;
      const acts = direction === 'reject' || acceptanceRule === 'risk';
      return { ...bin, overrule: acts ? certified[offset + i]! : !certified[offset + i]! };
    });
  return {
    rejection: decide(rejection, 0, 'reject'),
    acceptance: decide(acceptance, rejection.length, 'accept'),
  };
}

/** True when the policy overrules a rejection of a pair with this base score. */
export function rejectionPolicyOverrules(policy: GatePolicy | undefined, base: number): boolean {
  if (policy === undefined) return false;
  const layout = policy.rejection;
  if (layout.length === 0) return false;
  return layout[binIndex(layout, base)]!.overrule;
}

/** True when the policy overrules an acceptance with this verdict. */
export function acceptancePolicyOverrules(
  policy: GatePolicy | undefined,
  verdict: number,
): boolean {
  if (policy === undefined) return false;
  const layout = policy.acceptance;
  if (layout.length === 0) return false;
  return layout[binIndex(layout, verdict)]!.overrule;
}
