// Expectation-Maximization (EM) algorithm for Fellegi-Sunter parameter estimation.
// Estimates m-probability and u-probability from unlabeled comparison vectors
// using the standard EM formulation with per-pair posteriors.
//
// Reference: Winkler (1988), "Using the EM Algorithm for Weight Computation

import { ConvergenceError } from '../errors/hierarchy.js';
// in the Fellegi-Sunter Model of Record Linkage"

import type { ComparisonVector } from '../matching/comparison.js';
import { createDefaultParameters, freezeParameters } from './parameters.js';
import type { FSParameters } from './parameters.js';

/** Configuration for the EM algorithm. */
export interface EMOptions {
  readonly maxIterations?: number;
  readonly epsilon?: number;
  readonly seed?: number;
  readonly numRestarts?: number;
  /**
   * Maximum number of pairs to use for EM training.
   * When set, pairs are deterministically sampled (hash-based) to cap
   * training data size. This enables EM to run on large datasets without
   * O(N²) memory. Uses Splink-style hash-based sampling for reproducibility.
   * Default: undefined (no cap — uses all pairs).
   */
  readonly maxPairs?: number;
  /**
   * Hold `u` fixed at its initial value.
   *
   * `u` is the chance-agreement distribution, and a candidate set is the wrong
   * place to measure it: blockers emit pairs precisely because they agree, so
   * the empirical distribution among candidates is enriched exactly where `u`
   * should be rare. Callers pass `u` estimated from random record pairs and set
   * this flag so the M-step leaves it alone.
   */
  readonly fixedU?: boolean;
  /**
   * Starting point for the parameters.
   *
   * Default initialisation (m=0.9, u=0.1 on every level) makes the first
   * E-step assign almost every candidate a high posterior, after which λ
   * converges to "everything matches" and PAVA pools the levels. A caller that
   * knows the marginal level distribution supplies it here instead.
   */
  readonly initialState?: {
    readonly lambda?: number;
    readonly m?: ReadonlyMap<string, number>;
    readonly u?: ReadonlyMap<string, number>;
  };
}

/** Result of EM parameter estimation. */
export interface EMResult {
  /** Estimated FS parameters. */
  readonly parameters: FSParameters;
  /** Number of iterations performed. */
  readonly iterations: number;
  /** Whether the algorithm converged (vs hit maxIterations). */
  readonly converged: boolean;
  /** Final log-likelihood. */
  readonly logLikelihood: number;
  /** History of log-likelihoods per iteration. */
  readonly logLikelihoodHistory: readonly number[];
  /** Per-pair posterior match probabilities from the final E-step. */
  readonly posteriors: readonly number[];
}

// ─── Internal state ────────────────────────────────────────────

interface EMState {
  lambda: number;
  mProbabilities: Map<string, number>;
  uProbabilities: Map<string, number>;
}

// ─── Public API ─────────────────────────────────────────────────

/**
 * Run the EM algorithm to estimate Fellegi-Sunter parameters
 * from a set of comparison vector groups (one group per record pair).
 *
 * Each element of `pairVectors` represents one record pair, containing
 * the comparison vectors for each field of that pair. The algorithm
 * computes a per-pair posterior match probability and uses those
 * posteriors to weight the M-step parameter updates.
 *
 * @param pairVectors - Comparison vectors grouped by record pair. Each element
 *   is an array of ComparisonVectors for one pair (one per field).
 * @param options - EM configuration
 * @returns Estimated parameters, convergence diagnostics, and per-pair posteriors
 */
export function estimateParameters(
  pairVectors: readonly (readonly ComparisonVector[])[],
  options: EMOptions = {},
): EMResult {
  // A single E/M round is the minimum needed to produce any log-likelihood,
  // so an iteration budget of zero (or less) is promoted to one.
  const maxIterations = Math.max(1, options.maxIterations ?? 30);
  const { epsilon = 1e-6 } = options;

  if (pairVectors.length === 0) {
    throw new ConvergenceError('Cannot estimate parameters from empty pair set', {
      details: { pairCount: 0 },
    });
  }

  // Splink-style hash-based deterministic sampling for large datasets
  const { maxPairs } = options;
  let effectiveVectors: readonly (readonly ComparisonVector[])[];

  if (maxPairs && maxPairs > 0 && pairVectors.length > maxPairs) {
    // Position-based deterministic hash sampling for large datasets.
    // Uses the caller-provided order of pair vectors — reproducible given
    // a stable input ordering. For full pair-identity-based sampling,
    // callers should provide pair IDs via the ComparisonVector interface.
    const sampleRatio = maxPairs / pairVectors.length;
    const sampledVectors: ComparisonVector[][] = [];

    for (let i = 0; i < pairVectors.length; i++) {
      if (simpleHash32(i) < sampleRatio * 0xffffffff) {
        sampledVectors.push(pairVectors[i] as ComparisonVector[]);
      }
    }
    // Ensure at least 2 pairs for meaningful estimation
    if (sampledVectors.length < 2 && pairVectors.length >= 2) {
      sampledVectors.push(
        pairVectors[0] as ComparisonVector[],
        pairVectors[1] as ComparisonVector[],
      );
    }

    effectiveVectors = sampledVectors;
  } else {
    effectiveVectors = pairVectors;
  }

  // Extract all unique "field:level" keys and organize by field
  const { keys, fieldToKeys } = extractKeys(effectiveVectors);

  // Build per-pair key arrays
  const pairKeySets: string[][] = effectiveVectors.map((pair) =>
    pair.map((v) => `${v.field}:${v.level}`),
  );
  const N = effectiveVectors.length;

  // Helper: run EM iterations for a given state, return diagnostics
  const runEMLoop = (
    state: EMState,
  ): {
    converged: boolean;
    iterations: number;
    logLikelihood: number;
    logLikelihoodHistory: number[];
    posteriors: number[];
  } => {
    const localLLHistory: number[] = [];
    const localPosteriors = new Array<number>(N).fill(0);
    let localConverged = false;
    let localIter: number;

    for (localIter = 0; localIter < maxIterations; localIter++) {
      eStep(pairKeySets, state, localPosteriors);
      mStep(pairKeySets, fieldToKeys, localPosteriors, state, options.fixedU === true);

      const ll = computeLogLikelihood(pairKeySets, state);
      localLLHistory.push(ll);

      if (localIter > 0) {
        const prevLL = localLLHistory[localIter - 1]!;
        if (Math.abs(ll - prevLL) < epsilon) {
          localConverged = true;
          eStep(pairKeySets, state, localPosteriors);
          break;
        }
      }
    }

    if (!localConverged) {
      eStep(pairKeySets, state, localPosteriors);
    }

    // `localIter` exits at the index of the converging round, so the number of
    // E/M rounds actually performed is `localIter + 1`. When the budget is
    // exhausted instead, the loop counter already equals `maxIterations` and the
    // trailing E-step above is a posterior refresh, not a further EM round —
    // reporting `maxIterations + 1` would claim the budget was overrun.
    return {
      converged: localConverged,
      iterations: localConverged ? localIter + 1 : localIter,
      logLikelihood: localLLHistory[localLLHistory.length - 1]!,
      logLikelihoodHistory: localLLHistory,
      posteriors: localPosteriors,
    };
  };

  // Initial run
  let bestState: EMState = initializeState(keys, undefined, options.initialState);
  let bestResult = runEMLoop(bestState);
  let bestIteration = bestResult.iterations;

  // Multi-start: run EM from additional random initializations
  // and select the result with the highest log-likelihood.
  // Uses mulberry32 PRNG seeded from options.seed for reproducibility.
  // Restarts explore different basins; a caller-supplied initial state *is* the
  // chosen basin, and re-randomising away from it contradicts the call.
  const numRestarts = options.initialState ? 1 : (options.numRestarts ?? 1);
  const rng = mulberry32(options.seed ?? 42);
  for (let r = 1; r < numRestarts; r++) {
    const restartedState = initializeState(keys, {
      initialM: 0.7 + rng() * 0.2,
      initialU: 0.05 + rng() * 0.15,
      initialLambda: 0.001 + rng() * 0.01,
    });

    const restartedResult = runEMLoop(restartedState);

    if (restartedResult.logLikelihood > bestResult.logLikelihood) {
      bestState = restartedState;
      bestResult = restartedResult;
      bestIteration = restartedResult.iterations;
    }
  }

  return {
    parameters: freezeParameters(bestState),
    iterations: bestIteration,
    converged: bestResult.converged,
    logLikelihood: bestResult.logLikelihood,
    logLikelihoodHistory: bestResult.logLikelihoodHistory,
    posteriors: bestResult.posteriors,
  };
}

// ═══════════════════════════════════════════════════════════════
// Linear score calibration (I41 — GoldenMatch pattern)
// ═══════════════════════════════════════════════════════════════

/**
 * Calibrate raw Fellegi-Sunter match weights to [0, 1] probability range.
 *
 * Uses linear calibration: score = (W - W_min) / (W_max - W_min).
 * This is the GoldenMatch approach — measured better than posterior
 * probability calibration on DBLP-ACM benchmark.
 *
 * W = sum of per-field log₂(m_k / u_k) for each pair.
 *
 * @param scores — raw match weights
 * @returns calibrated scores in [0, 1]
 */
export function calibrateLinear(scores: readonly number[]): number[] {
  if (scores.length === 0) return [];
  if (scores.length === 1) return [0.5]; // Single pair: neutral

  let wMin = Infinity;
  let wMax = -Infinity;

  for (const w of scores) {
    if (w < wMin) wMin = w;
    if (w > wMax) wMax = w;
  }

  const range = wMax - wMin;
  if (range === 0) return scores.map(() => 0.5);

  return scores.map((w) => {
    const calibrated = (w - wMin) / range;
    return Math.max(0, Math.min(1, calibrated));
  });
}

/**
 * Extract per-pair match weights from comparison vectors and
 * calibrated FS parameters.
 *
 * weight = Σ log₂(m_k / u_k) for each field:level in the pair.
 */
export function computePairWeights(
  pairVectors: readonly (readonly ComparisonVector[])[],
  params: FSParameters,
): number[] {
  return pairVectors.map((vectors) => {
    let weight = 0;
    for (const v of vectors) {
      const key = `${v.field}:${v.level}`;
      const m = params.mProbabilities.get(key) ?? params.mProbabilities.get(`${v.field}:*`) ?? 0.9;
      const u = params.uProbabilities.get(key) ?? params.uProbabilities.get(`${v.field}:*`) ?? 0.1;
      weight += Math.log2(m / u);
    }
    return weight;
  });
}

// ─── Initialization ─────────────────────────────────────────────

function initializeState(
  keys: readonly string[],
  overrides?: { initialM?: number; initialU?: number; initialLambda?: number },
  initial?: {
    readonly lambda?: number;
    readonly m?: ReadonlyMap<string, number>;
    readonly u?: ReadonlyMap<string, number>;
  },
): EMState {
  const defaults = createDefaultParameters(keys, {
    initialLambda: overrides?.initialLambda ?? 0.5,
    initialM: overrides?.initialM ?? 0.9,
    initialU: overrides?.initialU ?? 0.1,
  });
  const mProbabilities = new Map(defaults.mProbabilities);
  const uProbabilities = new Map(defaults.uProbabilities);
  // Only seeded keys are overwritten: a map entry for a level the sample never
  // produced would add a category that the M-step's normalisation does not
  // account for.
  if (initial?.m)
    for (const [key, value] of initial.m)
      if (mProbabilities.has(key)) mProbabilities.set(key, value);
  if (initial?.u)
    for (const [key, value] of initial.u)
      if (uProbabilities.has(key)) uProbabilities.set(key, value);
  return {
    lambda: initial?.lambda ?? defaults.lambda,
    mProbabilities,
    uProbabilities,
  };
}

function extractKeys(pairVectors: readonly (readonly ComparisonVector[])[]): {
  keys: string[];
  fieldToKeys: Map<string, string[]>;
} {
  const keySet = new Set<string>();
  const fieldToKeys = new Map<string, string[]>();

  for (const pair of pairVectors) {
    for (const v of pair) {
      const key = `${v.field}:${v.level}`;
      keySet.add(key);

      // Track wildcard key per field for fallback
      const wildKey = `${v.field}:*`;
      keySet.add(wildKey);

      if (!fieldToKeys.has(v.field)) {
        fieldToKeys.set(v.field, []);
      }
      const fieldKeys = fieldToKeys.get(v.field)!;
      if (!fieldKeys.includes(key)) {
        fieldKeys.push(key);
      }
    }
  }

  return { keys: [...keySet], fieldToKeys };
}

// INVARIANT: `extractKeys` runs on the exact vector set used for training and
// every key it returns (plus its `field:*` wildcard) is seeded into both
// probability maps before the first E-step. Keys are never removed afterwards,
// so the `!` lookups below document a real invariant rather than hiding a
// missing case behind a silent default.

// ─── E-step: Per-pair posterior computation ─────────────────────

/**
 * Compute P(match_i | γ_i, θ) for each pair.
 *
 * w_i = λ * ∏_f m_f(γ_i^f) / [λ * ∏_f m_f(γ_i^f) + (1-λ) * ∏_f u_f(γ_i^f)]
 *
 * Uses log-space computation for numerical stability.
 * Results are written into the pre-allocated `posteriors` array.
 */
function eStep(pairKeySets: readonly string[][], state: EMState, posteriors: number[]): void {
  const logPrior = safeLog(state.lambda);
  const log1MinusPrior = safeLog(1 - state.lambda);

  for (let i = 0; i < pairKeySets.length; i++) {
    const pairKeys = pairKeySets[i]!;
    let logMatchProb = 0;
    let logNonMatchProb = 0;

    for (const key of pairKeys) {
      logMatchProb += safeLog(state.mProbabilities.get(key)!);
      logNonMatchProb += safeLog(state.uProbabilities.get(key)!);
    }

    const logNumerator = logPrior + logMatchProb;
    const logDenominator = logSumExp(logPrior + logMatchProb, log1MinusPrior + logNonMatchProb);

    posteriors[i] = Math.exp(logNumerator - logDenominator);
  }
}

// ─── M-step: Posterior-weighted parameter update ────────────────

/**
 * Re-estimate m, u, and λ using per-pair posterior weights.
 *
 * For each field:level key k belonging to field f:
 *   m_k = (Σ_i w_i · I(γ_i contains k) + α) / (Σ_i w_i + α · |levels_f|)
 *   u_k = (Σ_i (1-w_i) · I(γ_i contains k) + α) / (Σ_i (1-w_i) + α · |levels_f|)
 *
 * λ = (1/N) · Σ_i w_i
 *
 * Laplace smoothing α = 1 prevents zero probabilities for unseen levels.
 */
function mStep(
  pairKeySets: readonly string[][],
  fieldToKeys: Map<string, string[]>,
  posteriors: readonly number[],
  state: EMState,
  fixedU = false,
): void {
  const N = pairKeySets.length;
  const laplace = 1; // Laplace smoothing (add-1)

  // Accumulate weighted counts per field:level key
  const keyMatchWeight = new Map<string, number>(); // Σ w_i · I(contains key)
  const keyNonMatchWeight = new Map<string, number>(); // Σ (1-w_i) · I(contains key)

  // Accumulate total match/non-match weight per field across ALL pairs
  const fieldTotalMatch = new Map<string, number>();
  const fieldTotalNonMatch = new Map<string, number>();

  for (let i = 0; i < N; i++) {
    const w = posteriors[i]!;
    const antiW = 1 - w;
    for (const key of pairKeySets[i]!) {
      keyMatchWeight.set(key, (keyMatchWeight.get(key) ?? 0) + w);
      keyNonMatchWeight.set(key, (keyNonMatchWeight.get(key) ?? 0) + antiW);

      // Track per-field totals across all pairs
      const field = fieldFromKey(key);
      fieldTotalMatch.set(field, (fieldTotalMatch.get(field) ?? 0) + w);
      fieldTotalNonMatch.set(field, (fieldTotalNonMatch.get(field) ?? 0) + antiW);
    }
  }

  // Update m/u for each field:level
  for (const [, fieldKeys] of fieldToKeys) {
    const numLevels = fieldKeys.length;
    const sampleKey = fieldKeys[0]!;
    const field = fieldFromKey(sampleKey);

    // Total weight across ALL pairs for this field
    const totalW = fieldTotalMatch.get(field)!;
    const totalAW = fieldTotalNonMatch.get(field)!;

    for (const key of fieldKeys) {
      const weightedMatchCount = keyMatchWeight.get(key)!;
      const weightedNonMatchCount = keyNonMatchWeight.get(key)!;

      const m = (weightedMatchCount + laplace) / (totalW + laplace * numLevels);
      const u = (weightedNonMatchCount + laplace) / (totalAW + laplace * numLevels);

      state.mProbabilities.set(key, clampProb(m));
      // `fixedU` keeps the chance-agreement distribution the caller supplied.
      if (!fixedU) state.uProbabilities.set(key, clampProb(u));
    }

    // Enforce monotonicity constraint: higher comparison levels should have
    // higher m-probabilities and lower u-probabilities.
    // Without this constraint, EM is not identifiable when all data shares
    // the same comparison level (e.g., all "not_match" pairs).
    enforceLevelOrdering(fieldKeys, state, fixedU);

    // Update wildcard key (field:*) as fallback for unknown levels.
    // Computed as unweighted average of all level-specific m/u for the field.
    const wildKey = `${field}:*`;
    let mSum = 0;
    let uSum = 0;
    let levelCount = 0;
    for (const key of fieldKeys) {
      const mVal = state.mProbabilities.get(key);
      const uVal = state.uProbabilities.get(key);
      if (mVal !== undefined && uVal !== undefined) {
        mSum += mVal;
        uSum += uVal;
        levelCount++;
      }
    }
    if (levelCount > 0) {
      state.mProbabilities.set(wildKey, clampProb(mSum / levelCount));
      state.uProbabilities.set(wildKey, clampProb(uSum / levelCount));
    }
  }

  // Update lambda: mean of per-pair posteriors (standard EM formula)
  const totalPosterior = posteriors.reduce((a, b) => a + b, 0);
  state.lambda = clampProb(totalPosterior / N);
}

// ─── Level ordering constraint ──────────────────────────────────

/** Extract field name from composite key "field:level".
 *  Uses lastIndexOf(':') to handle field names that contain colons
 *  (e.g., "location:city:exact_match" → "location:city").
 *  @internal — exported for testing transparency. */
export function fieldFromKey(key: string): string {
  const idx = key.lastIndexOf(':');
  return idx >= 0 ? key.slice(0, idx) : key;
}

/** Standard comparison level priority — lower index = stronger evidence.
 *  Custom levels not listed here receive the lowest priority (99). */
const LEVEL_RANK: Readonly<Record<string, number>> = {
  exact_match: 0,
  match: 0, // same rank as exact_match (our default label)
  strong_match: 1,
  moderate_match: 2,
  within_30_days: 2,
  weak_match: 3,
  partial: 3, // same rank as weak_match (our partial label)
  not_match: 99,
};

/** Get the priority rank of a comparison level name.
 *  Extracts the level portion from composite key using lastIndexOf(':')
 *  to handle field names containing colons. */
function levelRank(key: string): number {
  // A key without a separator is its own level name; `lastIndexOf` returns -1
  // and `slice(0)` yields the whole key.
  const level = key.slice(key.lastIndexOf(':') + 1);
  return LEVEL_RANK[level] ?? 99;
}

/**
 * Enforce monotonicity: for levels l1 > l2 (stronger > weaker),
 * ensure m(l1) ≥ m(l2) and u(l1) ≤ u(l2).
 *
 * This is the identifiability constraint from the Fellegi-Sunter model —
 * higher comparison levels should have higher probability under the match
 * distribution and lower probability under the non-match distribution.
 */
function enforceLevelOrdering(fieldKeys: readonly string[], state: EMState, fixedU = false): void {
  // ── PAVA for m-probabilities ──
  // Sort weakest-first (rank descending) so that the monotonicity constraint
  // m_weak <= m_strong maps naturally to PAVA's non-decreasing enforcement.
  const mLevels = [...fieldKeys].sort((a, b) => {
    return levelRank(b) - levelRank(a);
  });

  const mBlocks: { indices: number[]; avgValue: number; totalWeight: number }[] = [];
  for (let i = 0; i < mLevels.length; i++) {
    const key = mLevels[i]!;
    const mVal = state.mProbabilities.get(key)!;
    mBlocks.push({ indices: [i], avgValue: mVal, totalWeight: 1 });

    // Merge backward while violation exists (PAVA)
    while (mBlocks.length >= 2) {
      const last = mBlocks[mBlocks.length - 1]!;
      const prev = mBlocks[mBlocks.length - 2]!;
      if (prev.avgValue <= last.avgValue) break; // Monotonic ✓

      const merged = {
        indices: [...prev.indices, ...last.indices],
        avgValue:
          (prev.avgValue * prev.totalWeight + last.avgValue * last.totalWeight) /
          (prev.totalWeight + last.totalWeight),
        totalWeight: prev.totalWeight + last.totalWeight,
      };
      mBlocks.splice(mBlocks.length - 2, 2, merged);
    }
  }

  for (const block of mBlocks) {
    for (const idx of block.indices) {
      state.mProbabilities.set(mLevels[idx]!, block.avgValue);
    }
  }

  // A fixed u is the caller's measurement, not something EM may reshape.
  if (fixedU) return;

  // ── PAVA for u-probabilities ──
  // Sort strongest-first (rank ascending) so that the monotonicity constraint
  // u_strong <= u_weak maps to PAVA's non-decreasing enforcement.
  const uLevels = [...fieldKeys].sort((a, b) => {
    return levelRank(a) - levelRank(b);
  });

  const uBlocks: { indices: number[]; avgValue: number; totalWeight: number }[] = [];
  for (let i = 0; i < uLevels.length; i++) {
    const key = uLevels[i]!;
    const uVal = state.uProbabilities.get(key)!;
    uBlocks.push({ indices: [i], avgValue: uVal, totalWeight: 1 });

    while (uBlocks.length >= 2) {
      const last = uBlocks[uBlocks.length - 1]!;
      const prev = uBlocks[uBlocks.length - 2]!;
      if (prev.avgValue <= last.avgValue) break; // Monotonic ✓

      const merged = {
        indices: [...prev.indices, ...last.indices],
        avgValue:
          (prev.avgValue * prev.totalWeight + last.avgValue * last.totalWeight) /
          (prev.totalWeight + last.totalWeight),
        totalWeight: prev.totalWeight + last.totalWeight,
      };
      uBlocks.splice(uBlocks.length - 2, 2, merged);
    }
  }

  for (const block of uBlocks) {
    for (const idx of block.indices) {
      state.uProbabilities.set(uLevels[idx]!, block.avgValue);
    }
  }

  // Re-normalize m/u probabilities for this field after PAVA pooling.
  // PAVA may create blocks whose average values violate the per-field
  // probability distribution constraint (∑_k m_k = 1, ∑_k u_k = 1).
  let mSum = 0;
  let uSum = 0;
  for (const key of fieldKeys) {
    mSum += state.mProbabilities.get(key)!;
    uSum += state.uProbabilities.get(key)!;
  }
  // Probabilities are strictly positive (Laplace-smoothed), so both sums are.
  for (const key of fieldKeys) {
    state.mProbabilities.set(key, clampProb(state.mProbabilities.get(key)! / mSum));
    state.uProbabilities.set(key, clampProb(state.uProbabilities.get(key)! / uSum));
  }
}

// ─── Log-likelihood computation ─────────────────────────────────

/**
 * Compute the complete-data log-likelihood for convergence monitoring.
 *
 * L(θ) = Σ_i log[ λ · ∏_f m_f(γ_i^f) + (1-λ) · ∏_f u_f(γ_i^f) ]
 */
function computeLogLikelihood(pairKeySets: readonly string[][], state: EMState): number {
  const logPrior = safeLog(state.lambda);
  const log1MinusPrior = safeLog(1 - state.lambda);
  let ll = 0;

  for (const pairKeys of pairKeySets) {
    let logMatchProb = 0;
    let logNonMatchProb = 0;

    for (const key of pairKeys) {
      logMatchProb += safeLog(state.mProbabilities.get(key)!);
      logNonMatchProb += safeLog(state.uProbabilities.get(key)!);
    }

    ll += logSumExp(logPrior + logMatchProb, log1MinusPrior + logNonMatchProb);
  }

  return ll;
}

// ─── Numerical stability helpers ────────────────────────────────

/** @internal Safe log: returns a large negative number instead of -Infinity. */
export function safeLog(x: number): number {
  if (x <= 0) return -1e10;
  return Math.log(x);
}

/** @internal Log-sum-exp for numerical stability: log(exp(a) + exp(b)). */
export function logSumExp(a: number, b: number): number {
  if (!Number.isFinite(a) && a < 0) return b;
  if (!Number.isFinite(b) && b < 0) return a;
  const max = Math.max(a, b);
  return max + Math.log(Math.exp(a - max) + Math.exp(b - max));
}

/** @internal Clamp a probability to (0, 1) with safeguards against edge values. */
export function clampProb(p: number): number {
  if (!Number.isFinite(p) || p <= 0) return 1e-10;
  if (p >= 1) return 1 - 1e-10;
  return p;
}

/** Simple 32-bit hash for deterministic pair sampling. */
function simpleHash32(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ 61 ^ (h >>> 16), 9) | 0;
  h = h ^ (h >>> 4);
  h = Math.imul(h, 0x27d4eb2d) | 0;
  h = h ^ (h >>> 15);
  return h >>> 0;
}

/** Mulberry32 PRNG: seedable 32-bit random number generator.
 *  @internal Returns a function that produces deterministic values in [0, 1). */
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
