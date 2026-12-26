// Expectation-Maximization (EM) algorithm for Fellegi-Sunter parameter estimation.
// Estimates m-probability and u-probability from unlabeled comparison vectors
// using the standard EM formulation with per-pair posteriors.
//
// Reference: Winkler (1988), "Using the EM Algorithm for Weight Computation
// in the Fellegi-Sunter Model of Record Linkage"
//
// The inner loop is written against integer key indices and typed arrays. The
// obvious implementation — string keys in a `Map`, for every field of every
// pair, on every iteration — costs ~46 ms per iteration at 50k pairs, which was
// 70% of the SQL pipeline's wall clock on DBLP-ACM. The two costs were never
// the arithmetic: building `${field}:${level}` strings 200k times per round,
// and calling `Math.log` 400k times per round on values that only change once
// per round. Hashing the keys once and refreshing a log table once per round
// removes both. The numbers are unchanged; `em-contract.test.ts` pins that.

import { ConvergenceError } from '../errors/hierarchy.js';
import { MISSING_LEVEL, comparisonKey } from '../matching/comparison.js';
import type { ComparisonSpec, ComparisonVector } from '../matching/comparison.js';
import { createDefaultParameters, freezeParameters } from './parameters.js';
import type { FSParameters } from './parameters.js';
import {
  estimateConditionalInteractions,
  type ConditionalDependenceOption,
  type FieldPairInteraction,
} from './conditional-dependence.js';
import { weightToProbability } from './match-weight.js';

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
   * Default initialisation (per-field exponential priors, see
   * `createDefaultParameters`) makes the first E-step assign almost every
   * candidate a high posterior on a small candidate set, after which λ
   * converges to "everything matches" and PAVA pools the levels. A caller that
   * knows the marginal level distribution supplies it here instead.
   */
  readonly initialState?: {
    readonly lambda?: number;
    readonly m?: ReadonlyMap<string, number>;
    readonly u?: ReadonlyMap<string, number>;
  };
  /**
   * Explicit comparison-level ordering for the monotonicity projection.
   *
   * Keyed by `field:level`; lower ranks are stronger evidence and `not_match`
   * is weaker than every configured level. Callers that own the comparison
   * specs supply this because the declared array order is the only place the
   * strength of a custom label such as `very_close` or `same_order` is known —
   * a name table cannot rank labels it has never seen. Without it, an unknown
   * label falls back to the lowest rank, which made PAVA pool it with
   * `not_match` and lose the configured ordering entirely.
   */
  readonly levelRanks?: ReadonlyMap<string, number>;
  /**
   * Price pairwise conditional dependence between comparisons with a
   * log-linear interaction contrast fitted after EM from the final
   * posteriors. Disabled by default; see `conditional-dependence.ts`.
   *
   * With this enabled the returned `parameters` carry the estimated
   * interaction tables and `posteriors` are refreshed under the corrected
   * log-odds; `logLikelihood` and its history still describe the main-effect
   * EM fit that produced them. For a caller that has unblocked random pairs,
   * the chance side of the contrast should come from those rows
   * (`trainFromLevels` supplies them).
   */
  readonly conditionalDependence?: ConditionalDependenceOption;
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

// ─── Internal representation ───────────────────────────────────

/**
 * The comparison vectors, hashed once.
 *
 * `pairKeys[i]` holds the key index of every field of pair `i`, in the field
 * order the caller supplied — the M-step's accumulation order depends on it,
 * and so does the floating-point result.
 */
interface IndexedCorpus {
  /** Every distinct `field:level` and `field:*` key, in first-appearance order. */
  readonly keys: readonly string[];
  readonly pairKeys: readonly (readonly number[])[];
  /** Level keys of each field (wildcards excluded), in first-appearance order. */
  readonly fieldKeys: readonly (readonly number[])[];
  /** Field index of each key. */
  readonly fieldOfKey: Int32Array;
  /** Comparison-level priority of each key, for the PAVA ordering. */
  readonly rankOfKey: Int32Array;
  /** Key index of `field:*` for each field. */
  readonly wildcardOfField: readonly number[];
}

/** Parameters in the shape the inner loop wants. */
interface IndexedState {
  lambda: number;
  m: Float64Array;
  u: Float64Array;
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
  return estimateFromKeyRows(
    pairVectors.map((pair) => pair.map((v) => `${v.field}:${v.level}`)),
    options,
  );
}

/**
 * Build the comparison-level ordering for {@link EMOptions.levelRanks} from the
 * configured specs.
 *
 * The declared array order is the contract: levels are listed strongest first,
 * `not_match` comes after all configured levels, and the implicit `missing`
 * outcome last (it is excluded from PAVA but still needs a stable key). The
 * name table used as a fallback only knows the shipped vocabulary, so configs
 * with labels such as `very_close` or `same_order` must pass this map or PAVA
 * treats those levels as tied with `not_match` and pools them.
 */
export function levelRanksFromSpecs(specs: readonly ComparisonSpec[]): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const spec of specs) {
    spec.levels.forEach((level, index) => {
      ranks.set(`${comparisonKey(spec)}:${level.label}`, index);
    });
    ranks.set(`${comparisonKey(spec)}:not_match`, spec.levels.length);
    ranks.set(`${comparisonKey(spec)}:${MISSING_LEVEL}`, spec.levels.length + 1);
  }
  return ranks;
}

/**
 * The estimator over pre-composed `field:level` rows.
 *
 * `trainFromLevels` already knows each pair's field and level index; making it
 * allocate a `ComparisonVector` per field only for this function to turn it
 * back into a string is 200k allocations and 200k concatenations at 50k pairs.
 * The rows here are references into a per-field string pool, so the cost is
 * one hash lookup per field.
 *
 * @internal — not part of the package's public surface.
 */
export function estimateFromKeyRows(
  pairKeyRows: readonly (readonly string[])[],
  options: EMOptions = {},
  context: {
    readonly chanceKeyRows?: readonly (readonly string[])[];
    readonly categories?: readonly (readonly string[])[];
  } = {},
): EMResult {
  // A single E/M round is the minimum needed to produce any log-likelihood,
  // so an iteration budget of zero (or less) is promoted to one.
  const maxIterations = Math.max(1, options.maxIterations ?? 30);
  const { epsilon = 1e-6 } = options;

  if (pairKeyRows.length === 0) {
    throw new ConvergenceError('Cannot estimate parameters from empty pair set', {
      details: { pairCount: 0 },
    });
  }

  // Splink-style hash-based deterministic sampling for large datasets
  const { maxPairs } = options;
  let effectiveVectors: readonly (readonly string[])[];

  if (maxPairs && maxPairs > 0 && pairKeyRows.length > maxPairs) {
    // Position-based deterministic hash sampling for large datasets.
    // Uses the caller-provided order of pair vectors — reproducible given
    // a stable input ordering. For full pair-identity-based sampling,
    // callers should provide pair IDs via the ComparisonVector interface.
    const sampleRatio = maxPairs / pairKeyRows.length;
    const sampledRows: (readonly string[])[] = [];

    for (let i = 0; i < pairKeyRows.length; i++) {
      if (simpleHash32(i) < sampleRatio * 0xffffffff) {
        sampledRows.push(pairKeyRows[i]!);
      }
    }
    // Ensure at least 2 pairs for meaningful estimation
    if (sampledRows.length < 2 && pairKeyRows.length >= 2) {
      sampledRows.push(pairKeyRows[0]!, pairKeyRows[1]!);
    }

    effectiveVectors = sampledRows;
  } else {
    effectiveVectors = pairKeyRows;
  }

  const corpus = buildCorpus(effectiveVectors, options.levelRanks);
  const keyCount = corpus.keys.length;
  const N = corpus.pairKeys.length;

  // Refreshed once per round, not once per pair: `Math.log` on 400k values per
  // iteration was the single most expensive operation in this loop, and the
  // value it computes changes at most #keys times per round.
  const logM = new Float64Array(keyCount);
  const logU = new Float64Array(keyCount);

  const refreshLogs = (state: IndexedState): void => {
    for (let i = 0; i < keyCount; i++) {
      logM[i] = safeLog(state.m[i]!);
      logU[i] = safeLog(state.u[i]!);
    }
  };

  // Helper: run EM iterations for a given state, return diagnostics
  const runEMLoop = (
    state: IndexedState,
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
      refreshLogs(state);
      eStep(corpus.pairKeys, state, logM, logU, localPosteriors);
      mStep(corpus, localPosteriors, state, options.fixedU === true);

      refreshLogs(state);
      const ll = computeLogLikelihood(corpus.pairKeys, state, logM, logU);
      localLLHistory.push(ll);

      if (localIter > 0) {
        const prevLL = localLLHistory[localIter - 1]!;
        if (Math.abs(ll - prevLL) < epsilon) {
          localConverged = true;
          refreshLogs(state);
          eStep(corpus.pairKeys, state, logM, logU, localPosteriors);
          break;
        }
      }
    }

    if (!localConverged) {
      refreshLogs(state);
      eStep(corpus.pairKeys, state, logM, logU, localPosteriors);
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
  let bestState = createInitialState(corpus, undefined, options.initialState);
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
    const restartedState = createInitialState(corpus, {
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

  let parameters = toParameters(bestState, corpus.keys);
  let posteriors = bestResult.posteriors;

  if (options.conditionalDependence !== undefined && options.conditionalDependence !== false) {
    const firstRow = corpus.pairKeys[0]!;
    const keys: string[] = [];
    for (const keyOfPosition of firstRow) {
      keys.push(fieldFromKey(corpus.keys[keyOfPosition]!));
    }
    if (keys.length >= 2) {
      const labelOfKey = corpus.keys.map(levelFromKey);
      const candidateRows = corpus.pairKeys.map((row) => row.map((k) => labelOfKey[k]!));
      const chanceRows = context.chanceKeyRows?.map((row) => row.map(levelFromKey));
      const interactions = estimateConditionalInteractions({
        keys,
        candidateRows,
        posteriors: bestResult.posteriors,
        ...(chanceRows === undefined ? {} : { chanceRows }),
        ...(context.categories === undefined ? {} : { categories: context.categories }),
        option: options.conditionalDependence,
      });
      if (interactions.length > 0) {
        parameters = { ...parameters, interactions };
        posteriors = refreshPosteriorsWithInteractions(corpus, bestState, interactions);
      }
    }
  }

  return {
    parameters,
    iterations: bestIteration,
    converged: bestResult.converged,
    logLikelihood: bestResult.logLikelihood,
    logLikelihoodHistory: bestResult.logLikelihoodHistory,
    posteriors,
  };
}

/** Label portion of a composed `field:level` key (the same split as weights). */
function levelFromKey(key: string): string {
  return key.slice(key.lastIndexOf(':') + 1);
}

/**
 * Recompute per-pair posteriors under the extended log-odds.
 *
 * The interaction tables were estimated from the main-effect posteriors; the
 * returned model scores with the correction added to the log-odds, so the
 * reported posteriors are refreshed to match that score:
 *   P(match | γ) = 2^(M_FS + Σ δ) / (1 + 2^(M_FS + Σ δ)).
 */
function refreshPosteriorsWithInteractions(
  corpus: IndexedCorpus,
  state: IndexedState,
  interactions: readonly FieldPairInteraction[],
): number[] {
  const N = corpus.pairKeys.length;
  const logM = new Float64Array(corpus.keys.length);
  const logU = new Float64Array(corpus.keys.length);
  for (let i = 0; i < corpus.keys.length; i++) {
    logM[i] = safeLog(state.m[i]!);
    logU[i] = safeLog(state.u[i]!);
  }

  const labelOfKey = corpus.keys.map(levelFromKey);
  const firstRow = corpus.pairKeys[0]!;
  const fieldPosition = new Map<string, number>();
  for (let p = 0; p < firstRow.length; p++) {
    fieldPosition.set(fieldFromKey(corpus.keys[firstRow[p]!]!), p);
  }
  const tables = interactions.map((table) => ({
    posA: fieldPosition.get(table.fieldA)!,
    posB: fieldPosition.get(table.fieldB)!,
    weights: table.weights,
  }));

  const logPrior = safeLog(state.lambda) - safeLog(1 - state.lambda);
  const posteriors = new Array<number>(N);
  for (let i = 0; i < N; i++) {
    const row = corpus.pairKeys[i]!;
    let logOddsNats = logPrior;
    for (const key of row) {
      logOddsNats += logM[key]! - logU[key]!;
    }
    let correctionBits = 0;
    for (const table of tables) {
      const levelA = labelOfKey[row[table.posA]!]!;
      const levelB = labelOfKey[row[table.posB]!]!;
      correctionBits += table.weights.get(levelA)?.get(levelB) ?? 0;
    }
    posteriors[i] = weightToProbability(logOddsNats / Math.LN2 + correctionBits);
  }
  return posteriors;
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

// ─── Indexing ───────────────────────────────────────────────────

/**
 * Hash the comparison vectors once.
 *
 * Key order follows first appearance, which is the order the previous
 * string-keyed implementation used; `createDefaultParameters` reads that order
 * to build its per-field priors, so preserving it is what keeps the
 * initialisation — and therefore every number that follows — identical.
 */
function buildCorpus(
  pairKeyRows: readonly (readonly string[])[],
  configuredRanks?: ReadonlyMap<string, number>,
): IndexedCorpus {
  const index = new Map<string, number>();
  const keys: string[] = [];
  const pairKeys: number[][] = [];
  const fieldKeys: number[][] = [];
  const fieldIndex = new Map<string, number>();
  const wildcardOfField: number[] = [];

  const intern = (key: string): number => {
    const existing = index.get(key);
    if (existing !== undefined) return existing;
    const next = keys.length;
    index.set(key, next);
    keys.push(key);
    // `fieldFromKey` is the same split the parameter maps use (last colon), so
    // a field name containing a colon stays one field here as well.
    const field = fieldFromKey(key);
    let f = fieldIndex.get(field);
    if (f === undefined) {
      f = fieldKeys.length;
      fieldIndex.set(field, f);
      fieldKeys.push([]);
      wildcardOfField.push(-1);
    }
    return next;
  };

  for (const pair of pairKeyRows) {
    const row: number[] = [];
    for (const key of pair) {
      const keyIndex = intern(key);
      row.push(keyIndex);
      const field = fieldFromKey(key);
      const f = fieldIndex.get(field)!;
      if (!key.endsWith(':*')) {
        const levels = fieldKeys[f]!;
        if (!levels.includes(keyIndex)) levels.push(keyIndex);
      }
      // The wildcard is interned next to its first level, exactly as
      // `extractKeys` added `field:*` while walking the same vectors.
      if (wildcardOfField[f] === -1) {
        const wild = intern(`${field}:*`);
        wildcardOfField[f] = wild;
      }
    }
    pairKeys.push(row);
  }

  const fieldOfKey = new Int32Array(keys.length);
  for (const f of fieldIndex.values()) {
    for (const keyIndex of fieldKeys[f]!) fieldOfKey[keyIndex] = f;
    fieldOfKey[wildcardOfField[f]!] = f;
  }

  const rankOfKey = new Int32Array(keys.length);
  for (let i = 0; i < keys.length; i++)
    rankOfKey[i] = configuredRanks?.get(keys[i]!) ?? levelRank(keys[i]!);

  return { keys, pairKeys, fieldKeys, fieldOfKey, rankOfKey, wildcardOfField };
}

/**
 * Build the starting parameters.
 *
 * The priors themselves come from `createDefaultParameters`, unchanged: it
 * assigns per-field exponential m-priors by level order, and re-deriving that
 * here would be a second implementation to keep in sync for no gain. The Map it
 * returns is converted once per run, not once per iteration.
 */
function createInitialState(
  corpus: IndexedCorpus,
  overrides?: { initialM?: number; initialU?: number; initialLambda?: number },
  initial?: {
    readonly lambda?: number;
    readonly m?: ReadonlyMap<string, number>;
    readonly u?: ReadonlyMap<string, number>;
  },
): IndexedState {
  const defaults = createDefaultParameters(corpus.keys, {
    initialLambda: overrides?.initialLambda ?? 0.5,
    initialM: overrides?.initialM ?? 0.9,
    initialU: overrides?.initialU ?? 0.1,
  });

  const m = new Float64Array(corpus.keys.length);
  const u = new Float64Array(corpus.keys.length);
  for (let i = 0; i < corpus.keys.length; i++) {
    const key = corpus.keys[i]!;
    // Only seeded keys are overwritten: an entry for a level the sample never
    // produced would add a category the M-step's normalisation does not
    // account for.
    m[i] = initial?.m?.get(key) ?? defaults.mProbabilities.get(key)!;
    u[i] = initial?.u?.get(key) ?? defaults.uProbabilities.get(key)!;
  }

  return {
    lambda: initial?.lambda ?? defaults.lambda,
    m,
    u,
  };
}

/** Convert the typed-array state back to the public Map-based shape. */
function toParameters(state: IndexedState, keys: readonly string[]): FSParameters {
  const mProbabilities = new Map<string, number>();
  const uProbabilities = new Map<string, number>();
  for (let i = 0; i < keys.length; i++) {
    mProbabilities.set(keys[i]!, state.m[i]!);
    uProbabilities.set(keys[i]!, state.u[i]!);
  }
  return freezeParameters({ lambda: state.lambda, mProbabilities, uProbabilities });
}

// ─── E-step: Per-pair posterior computation ─────────────────────

/**
 * Compute P(match_i | γ_i, θ) for each pair.
 *
 * w_i = λ * ∏_f m_f(γ_i^f) / [λ * ∏_f m_f(γ_i^f) + (1-λ) * ∏_f u_f(γ_i^f)]
 *
 * Uses log-space computation for numerical stability.
 * Results are written into the pre-allocated `posteriors` array.
 */
function eStep(
  pairKeys: readonly (readonly number[])[],
  state: IndexedState,
  logM: Float64Array,
  logU: Float64Array,
  posteriors: number[],
): void {
  const logPrior = safeLog(state.lambda);
  const log1MinusPrior = safeLog(1 - state.lambda);

  for (let i = 0; i < pairKeys.length; i++) {
    const keys = pairKeys[i]!;
    let logMatchProb = 0;
    let logNonMatchProb = 0;

    for (const key of keys) {
      logMatchProb += logM[key]!;
      logNonMatchProb += logU[key]!;
    }

    // P(match | γ) = 1 / (1 + exp(logNonMatch − logMatch)), with both sides
    // carrying the prior. The log-sum-exp denominator cancels algebraically, and
    // computing it anyway — two exponentials and a logarithm per pair, per
    // iteration — was the largest single cost in the estimator. One exponential
    // with a branch for the sign is stable in both directions: exp overflows
    // only when the result is already 0 or 1 to within double precision.
    const logOdds = logPrior + logMatchProb - log1MinusPrior - logNonMatchProb;
    posteriors[i] =
      logOdds >= 0 ? 1 / (1 + Math.exp(-logOdds)) : Math.exp(logOdds) / (1 + Math.exp(logOdds));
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
  corpus: IndexedCorpus,
  posteriors: readonly number[],
  state: IndexedState,
  fixedU = false,
): void {
  const N = corpus.pairKeys.length;
  const laplace = 1; // Laplace smoothing (add-1)
  const keyCount = corpus.keys.length;
  const fieldCount = corpus.fieldKeys.length;

  // Accumulate weighted counts per key and per field. Typed arrays are
  // zero-filled, which is exactly the `(map.get(key) ?? 0)` the string-keyed
  // version needed a branch for.
  const keyMatchWeight = new Float64Array(keyCount);
  const keyNonMatchWeight = new Float64Array(keyCount);
  const fieldTotalMatch = new Float64Array(fieldCount);
  const fieldTotalNonMatch = new Float64Array(fieldCount);

  for (let i = 0; i < N; i++) {
    const w = posteriors[i]!;
    const antiW = 1 - w;
    const keys = corpus.pairKeys[i]!;
    for (const key of keys) {
      keyMatchWeight[key] = keyMatchWeight[key]! + w;
      keyNonMatchWeight[key] = keyNonMatchWeight[key]! + antiW;

      const field = corpus.fieldOfKey[key]!;
      fieldTotalMatch[field] = fieldTotalMatch[field]! + w;
      fieldTotalNonMatch[field] = fieldTotalNonMatch[field]! + antiW;
    }
  }

  // Update m/u for each field:level
  for (let f = 0; f < fieldCount; f++) {
    const fieldKeys = corpus.fieldKeys[f]!;
    const numLevels = fieldKeys.length;

    // Total weight across ALL pairs for this field
    const totalW = fieldTotalMatch[f]!;
    const totalAW = fieldTotalNonMatch[f]!;

    for (let k = 0; k < numLevels; k++) {
      const key = fieldKeys[k]!;
      const weightedMatchCount = keyMatchWeight[key]!;
      const weightedNonMatchCount = keyNonMatchWeight[key]!;

      const m = (weightedMatchCount + laplace) / (totalW + laplace * numLevels);
      const u = (weightedNonMatchCount + laplace) / (totalAW + laplace * numLevels);

      state.m[key] = clampProb(m);
      // `fixedU` keeps the chance-agreement distribution the caller supplied.
      if (!fixedU) state.u[key] = clampProb(u);
    }

    // Enforce monotonicity constraint: higher comparison levels should have
    // higher m-probabilities and lower u-probabilities.
    // Without this constraint, EM is not identifiable when all data shares
    // the same comparison level (e.g., all "not_match" pairs).
    enforceLevelOrdering(fieldKeys, corpus, state, fixedU);

    // Update wildcard key (field:*) as fallback for unknown levels.
    // Computed as unweighted average of all level-specific m/u for the field.
    const wildKey = corpus.wildcardOfField[f]!;
    let mSum = 0;
    let uSum = 0;
    for (let k = 0; k < numLevels; k++) {
      const key = fieldKeys[k]!;
      mSum += state.m[key]!;
      uSum += state.u[key]!;
    }
    state.m[wildKey] = clampProb(mSum / numLevels);
    state.u[wildKey] = clampProb(uSum / numLevels);
  }

  // Update lambda: mean of per-pair posteriors (standard EM formula)
  let totalPosterior = 0;
  for (let i = 0; i < N; i++) totalPosterior += posteriors[i]!;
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

/** True when the key names the implicit missing outcome. */
function isImplicitMissingKey(key: string): boolean {
  return key.slice(key.lastIndexOf(':') + 1) === 'missing';
}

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
function enforceLevelOrdering(
  fieldKeys: readonly number[],
  corpus: IndexedCorpus,
  state: IndexedState,
  fixedU = false,
): void {
  // ── PAVA for m-probabilities ──
  // Sort weakest-first (rank descending) so that the monotonicity constraint
  // m_weak <= m_strong maps naturally to PAVA's non-decreasing enforcement.
  // The implicit `missing` outcome is not on the agreement scale: it is
  // neither weak agreement nor disagreement, so it keeps its M-step estimate
  // and is excluded from PAVA pooling (it still enters the normalisation).
  const mLevels = fieldKeys
    .filter((key) => !isImplicitMissingKey(corpus.keys[key]!))
    .sort((a, b) => corpus.rankOfKey[b]! - corpus.rankOfKey[a]!);

  const mBlocks: { indices: number[]; avgValue: number; totalWeight: number }[] = [];
  for (let i = 0; i < mLevels.length; i++) {
    const key = mLevels[i]!;
    mBlocks.push({ indices: [i], avgValue: state.m[key]!, totalWeight: 1 });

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
      state.m[mLevels[idx]!] = block.avgValue;
    }
  }

  // A fixed u is the caller's measurement, not something EM may reshape.
  // Applying a monotone projection here was measured and rejected: it changed
  // Amazon-Google from 0.5343 to 0.5107 F1, because the supplied chance
  // distribution is already a measured quantity and re-pooling its levels
  // altered their relative weights.
  if (fixedU) return;

  // ── PAVA for u-probabilities ──
  // Sort strongest-first (rank ascending) so that the monotonicity constraint
  // u_strong <= u_weak maps to PAVA's non-decreasing enforcement.
  const uLevels = fieldKeys
    .filter((key) => !isImplicitMissingKey(corpus.keys[key]!))
    .sort((a, b) => corpus.rankOfKey[a]! - corpus.rankOfKey[b]!);

  const uBlocks: { indices: number[]; avgValue: number; totalWeight: number }[] = [];
  for (let i = 0; i < uLevels.length; i++) {
    const key = uLevels[i]!;
    uBlocks.push({ indices: [i], avgValue: state.u[key]!, totalWeight: 1 });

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
      state.u[uLevels[idx]!] = block.avgValue;
    }
  }

  // Re-normalize m/u probabilities for this field after PAVA pooling.
  // PAVA may create blocks whose average values violate the per-field
  // probability distribution constraint (∑_k m_k = 1, ∑_k u_k = 1).
  let mSum = 0;
  let uSum = 0;
  for (const key of fieldKeys) {
    mSum += state.m[key]!;
    uSum += state.u[key]!;
  }
  // Probabilities are strictly positive (Laplace-smoothed), so both sums are.
  for (const key of fieldKeys) {
    state.m[key] = clampProb(state.m[key]! / mSum);
    state.u[key] = clampProb(state.u[key]! / uSum);
  }
}

// ─── Log-likelihood computation ─────────────────────────────────

/**
 * Compute the complete-data log-likelihood for convergence monitoring.
 *
 * L(θ) = Σ_i log[ λ · ∏_f m_f(γ_i^f) + (1-λ) · ∏_f u_f(γ_i^f) ]
 */
function computeLogLikelihood(
  pairKeys: readonly (readonly number[])[],
  state: IndexedState,
  logM: Float64Array,
  logU: Float64Array,
): number {
  const logPrior = safeLog(state.lambda);
  const log1MinusPrior = safeLog(1 - state.lambda);
  let ll = 0;

  for (const keys of pairKeys) {
    let logMatchProb = 0;
    let logNonMatchProb = 0;

    for (const key of keys) {
      logMatchProb += logM[key]!;
      logNonMatchProb += logU[key]!;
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
