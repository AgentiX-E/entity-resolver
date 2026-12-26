// Parameter estimation from materialised comparison levels.
//
// The Fellegi-Sunter estimator in `em.ts` consumes comparison vectors: the
// label each field landed on for a record pair. A SQL engine can cheaply
// produce exactly that — one integer column per comparison — while pulling the
// underlying text back into JavaScript would cost O(pairs × field length).
// This module is the bridge: levels in, parameters and per-pair log-odds out.
//
// Why this matters: a blocking pass yields far more candidate pairs than true
// matches, and the ratio is dataset-specific. Fixed weights of ±log2(9) assume a
// 10:1 m/u split on every field, so on a corpus where a shared title word is
// almost meaningless the score cannot separate matches from the candidate
// population. EM learns the split from the candidates themselves.

import { estimateFromKeyRows, levelRanksFromSpecs } from './em.js';
import type { EMOptions } from './em.js';
import type { FSParameters } from './parameters.js';
import { MISSING_LEVEL, comparisonKey } from '../matching/comparison.js';
import type { ComparisonSpec, ComparisonVector } from '../matching/comparison.js';
import { priorWeight, weightToProbability } from './match-weight.js';
import { interactionWeightAt } from './conditional-dependence.js';

/**
 * One candidate pair as the SQL layer reports it: the level index each
 * comparison landed on, in the same order as the comparison list.
 *
 * `-1` means "no level matched" — the field disagreed at every threshold. It is
 * a distinct outcome (a negative signal), not a missing value, so it is kept as
 * its own level and learned like any other.
 */
export type LevelRow = readonly number[];

/** Level index used when a comparison matches none of its thresholds. */
export const NO_LEVEL = -1;

/**
 * Level index for a field missing on at least one side.
 *
 * Separate from {@link NO_LEVEL}: absence is not a disagreement, and merging
 * the two made a genuine contradiction look as weak as an unobserved field.
 * A spec that declares an explicit `isNull` level receives that level's index
 * instead of this sentinel.
 */
export const MISSING_LEVEL_INDEX = -2;

/** `log2(λ / (1-λ))` — the weight a pair carries before any field evidence. */
export function priorLogOdds(lambda: number): number {
  return priorWeight(lambda);
}

/** Label for a level index, or `not_match` beyond the configured levels. */
export function levelLabel(spec: ComparisonSpec, index: number): string {
  if (index === MISSING_LEVEL_INDEX) return MISSING_LEVEL;
  const level = spec.levels[index];
  return level === undefined ? 'not_match' : level.label;
}

/** Convert level rows into the comparison-vector shape EM consumes. */
export function levelsToVectors(
  rows: readonly LevelRow[],
  specs: readonly ComparisonSpec[],
): { field: string; level: string; score: number; scorer: string }[][] {
  return rows.map((row) =>
    specs.map((spec, i) => {
      const index = row[i] ?? NO_LEVEL;
      return {
        field: comparisonKey(spec),
        level: levelLabel(spec, index),
        // The numeric similarity is not recoverable from a level index, and EM
        // only reads the label. `NaN` keeps the field honest rather than
        // inventing a score that no caller measured.
        score: Number.NaN,
        scorer: spec.scorerName,
      };
    }),
  );
}

/** Records sampled per side for the chance-agreement (u) distribution. */
export const CHANCE_PAIR_SAMPLE = 40_000;

/** Result of training on level rows. */
export interface LevelTrainingResult {
  readonly parameters: FSParameters;
  readonly iterations: number;
  readonly converged: boolean;
  readonly logLikelihood: number;
  /** Log-likelihood at each EM iteration, as `estimateParameters` reports it. */
  readonly logLikelihoodHistory: readonly number[];
  /** Per-pair posterior match probabilities from the final E-step. */
  readonly posteriors: readonly number[];
  readonly pairsUsed: number;
  /** How u was obtained: from the random-pair sample, or from the candidates. */
  readonly uSource: 'random-pairs' | 'candidates';
}

/** Options for {@link trainFromLevels}. */
export interface LevelTrainingOptions extends EMOptions {
  /**
   * Level rows drawn *without* blocking (a random sample of cross-pool pairs).
   *
   * Supplying them switches u to the chance-agreement regime: u is measured on
   * pairs that were never selected for agreeing, so it is not inflated by the
   * blocker. This is the Fellegi-Sunter prescription — estimate u from the
   * population, m from the candidate set.
   */
  readonly randomRows?: readonly LevelRow[];
  /**
   * Starting value for the match rate λ.
   *
   * A two-pool linkage is usually one-to-one, so at most `min(|L|, |R|)` pairs
   * can match. That bound is available without labels and is a far better
   * starting point than 0.5: on a candidate set ten times larger than the
   * smaller pool, EM started from 0.5 spends its iterations explaining a match
   * rate an order of magnitude too high.
   */
  readonly initialMatchRate?: number;
}

/** Laplace smoothing so a level absent from one sample keeps a finite weight. */
const SMOOTHING = 1;

/**
 * Estimate m/u and the candidate-level prior from level rows.
 *
 * Returns `undefined` when there is nothing to learn from — a single pair
 * cannot distinguish levels, and EM on it would bias u towards whatever that
 * pair happened to agree on.
 */
export function trainFromLevels(
  rows: readonly LevelRow[],
  specs: readonly ComparisonSpec[],
  options: LevelTrainingOptions = {},
): LevelTrainingResult | undefined {
  if (rows.length < 2) return undefined;
  const { randomRows, initialMatchRate, ...emOptions } = options;
  // Keys are drawn from a per-field string pool: one reference per field per
  // pair, instead of one object plus one concatenation per field per pair.
  const keyRows = levelRowsToKeys(rows, specs);
  const m = levelFrequencies(rows, specs);
  const levelRanks = levelRanksFromSpecs(specs);
  const lambda0 =
    initialMatchRate !== undefined && Number.isFinite(initialMatchRate)
      ? Math.min(0.5, Math.max(1 / (rows.length + 1), initialMatchRate))
      : undefined;

  const conditional = options.conditionalDependence;
  const fit = (
    fixedU: Map<string, number> | undefined,
    chanceKeyRows: readonly (readonly string[])[] | undefined,
    categories: readonly (readonly string[])[] | undefined,
  ): {
    parameters: FSParameters;
    iterations: number;
    converged: boolean;
    logLikelihood: number;
    logLikelihoodHistory: readonly number[];
    posteriors: readonly number[];
  } => {
    const result = estimateFromKeyRows(
      keyRows,
      {
        maxIterations: 40,
        epsilon: 1e-7,
        ...emOptions,
        ...(fixedU === undefined ? {} : { fixedU: true }),
        levelRanks,
        initialState: {
          ...(fixedU === undefined ? {} : { u: fixedU }),
          ...(lambda0 === undefined ? {} : { lambda: lambda0 }),
          m,
        },
      },
      {
        ...(chanceKeyRows === undefined ? {} : { chanceKeyRows }),
        ...(categories === undefined ? {} : { categories }),
      },
    );
    return {
      parameters: result.parameters,
      iterations: result.iterations,
      converged: result.converged,
      logLikelihood: result.logLikelihood,
      logLikelihoodHistory: result.logLikelihoodHistory,
      posteriors: result.posteriors,
    };
  };

  // u comes from random pairs whenever they are available: that is the
  // quantity's definition, and letting EM re-fit it on the candidate set trades
  // a measurable gain for a systematic bias — blockers emit pairs *because*
  // they agree, so the empirical distribution inside the candidate set is
  // enriched exactly where u should be rare.
  //
  // The alternative was measured and rejected: on DBLP-ACM, candidate-fitted u
  // reaches a higher marginal likelihood while scoring worse, and on
  // Amazon-Google it collapses λ to a quarter of one percent. Likelihood and
  // ranking quality disagree, so the estimator with the clearer definition
  // wins.
  const fixedU =
    randomRows && randomRows.length >= 2 ? levelFrequencies(randomRows, specs) : undefined;
  // The conditional-dependence step needs the chance rows' labels (not just the
  // smoothed u marginal) and the full level vocabulary for Laplace smoothing;
  // build both only when the option is on so the default path stays untouched.
  const chanceKeyRows =
    conditional !== undefined &&
    conditional !== false &&
    fixedU !== undefined &&
    randomRows !== undefined
      ? levelRowsToKeys(randomRows, specs)
      : undefined;
  const categories =
    conditional !== undefined && conditional !== false
      ? specs.map((spec) => comparisonLabels(spec))
      : undefined;
  const fitted = fit(fixedU, chanceKeyRows, categories);
  return {
    parameters: fitted.parameters,
    iterations: fitted.iterations,
    converged: fitted.converged,
    logLikelihood: fitted.logLikelihood,
    logLikelihoodHistory: fitted.logLikelihoodHistory,
    posteriors: fitted.posteriors,
    pairsUsed: rows.length,
    uSource: fixedU === undefined ? 'candidates' : 'random-pairs',
  };
}

/**
 * Convert comparison vectors into the level rows the SQL path trains on.
 *
 * Both pipeline paths must learn from the same estimator, so the in-memory
 * vectors are projected onto the same `(level index)` encoding the SQL layer
 * produces: a configured level keeps its index, disagreement is `-1` and an
 * implicit missing value is `-2`.
 */
export function levelRowsFromVectors(
  pairVectors: readonly (readonly ComparisonVector[])[],
  specs: readonly ComparisonSpec[],
): LevelRow[] {
  const labelToIndex = specs.map((spec) => {
    const lookup = new Map<string, number>();
    spec.levels.forEach((level, index) => lookup.set(level.label, index));
    return lookup;
  });
  return pairVectors.map((vectors) =>
    specs.map((_spec, i) => {
      const level = vectors[i]?.level;
      if (level === undefined) return NO_LEVEL;
      if (level === MISSING_LEVEL) return MISSING_LEVEL_INDEX;
      if (level === 'not_match') return NO_LEVEL;
      return labelToIndex[i]!.get(level) ?? NO_LEVEL;
    }),
  );
}

/** z for a two-sided 95% normal interval. */
export const NORMAL_Z_95 = 1.959963984540054;

/** Sampling uncertainty of one chance-agreement level's weight. */
export interface ChanceLevelBound {
  /** Comparison key the level belongs to. */
  readonly field: string;
  /** Configured level label, `not_match`, or `missing`. */
  readonly level: string;
  /** Raw count in the uniform pair sample. */
  readonly count: number;
  /** Smoothed chance frequency `u`, the value the estimator uses. */
  readonly u: number;
  /** Plug-in standard error of `u` under the pair sample. */
  readonly standardError: number;
  /** Delta-method standard error of the log2 weight `log2(m/u)`, in bits. */
  readonly weightStandardErrorBits: number;
  /** Half-width of the 95% normal interval of that weight, in bits. */
  readonly weightHalfWidth95Bits: number;
}

/** Finite-sample bound on the chance-agreement sampling error. */
export interface ChanceVarianceBound {
  /** Number of independent pairs `n` in the sample. */
  readonly pairs: number;
  /** One entry per comparison level. */
  readonly levels: readonly ChanceLevelBound[];
  /** Largest weight standard error over all levels, in bits. */
  readonly maxWeightStandardErrorBits: number;
  /** Largest 95% half-width over all levels, in bits. */
  readonly maxWeightHalfWidth95Bits: number;
}

/**
 * Finite-sample variance of the chance-agreement estimate.
 *
 * Each level count in a uniform sample of `n` independent pairs is
 * `c ~ Binomial(n, u)`, so `Var(c/n) = u(1-u)/n`; the smoothed estimate
 * `û = (c+1)/(n+K)` keeps the same `O(n^-1/2)` term. A level's weight is
 * `W = log2(m/u)` with `m` estimated from the candidate set and `u` from this
 * sample; with `m` held fixed the delta method gives
 * `Var(W) = (1-u) / (n u (ln 2)^2)`, i.e. a standard error of
 * `sqrt((1-u)/(n u)) / ln 2` bits.
 *
 * Two consequences follow and both are reported: a level seen at rate `u` needs
 * `n ≳ 1/u` pairs before its weight is pinned to 0.1 bits, and the smoothed
 * `u = 1/(n+K)` of an unseen level is the worst case — it is a lower bound on
 * the weight, not a measured one. Returns `undefined` for fewer than two rows,
 * the same guard `trainFromLevels` uses.
 */
export function chanceAgreementVariance(
  randomRows: readonly LevelRow[],
  specs: readonly ComparisonSpec[],
): ChanceVarianceBound | undefined {
  if (randomRows.length < 2) return undefined;
  const n = randomRows.length;
  const levels: ChanceLevelBound[] = [];
  let maxWeightStandardErrorBits = 0;
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const labels = comparisonLabels(spec);
    const counts = new Float64Array(labels.length);
    for (const row of randomRows) {
      const bucket = levelBucket(spec, row[i] ?? NO_LEVEL);
      counts[bucket] = counts[bucket]! + 1;
    }
    const total = counts.reduce((sum, count) => sum + count, 0);
    const denominator = total + SMOOTHING * labels.length;
    for (let j = 0; j < labels.length; j++) {
      const count = counts[j]!;
      const u = (count + SMOOTHING) / denominator;
      const standardError = Math.sqrt((u * (1 - u)) / n);
      const weightStandardErrorBits = standardError / (u * Math.LN2);
      if (weightStandardErrorBits > maxWeightStandardErrorBits) {
        maxWeightStandardErrorBits = weightStandardErrorBits;
      }
      levels.push({
        field: comparisonKey(spec),
        level: labels[j]!,
        count,
        u,
        standardError,
        weightStandardErrorBits,
        weightHalfWidth95Bits: NORMAL_Z_95 * weightStandardErrorBits,
      });
    }
  }
  return {
    pairs: n,
    levels,
    maxWeightStandardErrorBits,
    maxWeightHalfWidth95Bits: NORMAL_Z_95 * maxWeightStandardErrorBits,
  };
}

/**
 * Uniform fallback when there are too few rows to learn from: every agreement
 * is 10:1, the pre-EM behaviour. Shared with the SQL path so both fall back
 * identically.
 */
export function uniformParameters(comparisons: readonly ComparisonSpec[]): FSParameters {
  const m = new Map<string, number>();
  const u = new Map<string, number>();
  for (const spec of comparisons) {
    for (const level of spec.levels) {
      m.set(`${comparisonKey(spec)}:${level.label}`, 0.9);
      u.set(`${comparisonKey(spec)}:${level.label}`, 0.1);
    }
    if (!spec.levels.some((level) => level.isNull === true)) {
      // Absence is neutral without training: it is neither agreement nor a
      // contradiction.
      m.set(`${comparisonKey(spec)}:${MISSING_LEVEL}`, 0.5);
      u.set(`${comparisonKey(spec)}:${MISSING_LEVEL}`, 0.5);
    }
    m.set(`${comparisonKey(spec)}:not_match`, 0.1);
    u.set(`${comparisonKey(spec)}:not_match`, 0.9);
  }
  return { lambda: 0.5, mProbabilities: m, uProbabilities: u };
}

/**
 * Compose each pair's `field:level` keys from a per-field pool.
 *
 * The pool has one string per (field, level) plus `not_match`; a pair stores
 * references, so the only work per pair is an index lookup. `levelsToVectors`
 * remains the public conversion to the richer shape, but the estimator does not
 * need the objects — and at 50k candidate pairs the allocation is the cost.
 */
function levelRowsToKeys(rows: readonly LevelRow[], specs: readonly ComparisonSpec[]): string[][] {
  // One slot per configured level, then `not_match`, then `missing` (which is
  // reserved for specs without an explicit isNull level).
  const pool = specs.map((spec) => [
    ...spec.levels.map((level) => `${comparisonKey(spec)}:${level.label}`),
    `${comparisonKey(spec)}:not_match`,
    `${comparisonKey(spec)}:${spec.levels.some((level) => level.isNull === true) ? 'not_match' : MISSING_LEVEL}`,
  ]);
  return rows.map((row) => specs.map((spec, i) => pool[i]![levelSlot(spec, row[i] ?? NO_LEVEL)]!));
}

/** Pool slot: configured level index, `not_match`, or `missing`. */
function levelSlot(spec: ComparisonSpec, value: number): number {
  if (value >= 0 && value < spec.levels.length) return value;
  if (value === MISSING_LEVEL_INDEX) return spec.levels.length + 1;
  return spec.levels.length;
}

/**
 * Empirical level distribution, one multinomial per comparison.
 *
 * Each pair contributes exactly one level per field, so the counts are a proper
 * distribution once smoothed — and smoothing is required: a level that no
 * random pair happened to hit would otherwise get u = 0 and an infinite weight.
 *
 * Counts are indexed by level position rather than by a composed string: the
 * composed key exists only for the levels that are kept, not for every field of
 * every pair.
 */
function levelFrequencies(
  rows: readonly LevelRow[],
  specs: readonly ComparisonSpec[],
): Map<string, number> {
  const counts = specs.map((spec) => new Float64Array(comparisonLabels(spec).length));
  for (const row of rows) {
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i]!;
      const bucket = counts[i]!;
      const position = levelBucket(spec, row[i] ?? NO_LEVEL);
      bucket[position] = bucket[position]! + 1;
    }
  }

  const frequencies = new Map<string, number>();
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const labels = comparisonLabels(spec);
    const bucket = counts[i]!;
    let total = 0;
    for (let j = 0; j < labels.length; j++) total += bucket[j]!;
    for (let j = 0; j < labels.length; j++) {
      frequencies.set(
        `${comparisonKey(spec)}:${labels[j]!}`,
        (bucket[j]! + SMOOTHING) / (total + SMOOTHING * labels.length),
      );
    }
  }
  return frequencies;
}

/** Bucket in `comparisonLabels`: level index, `not_match`, or implicit missing. */
function levelBucket(spec: ComparisonSpec, value: number): number {
  if (value >= 0 && value < spec.levels.length) return value;
  if (value === MISSING_LEVEL_INDEX) {
    const hasExplicit = spec.levels.some((level) => level.isNull === true);
    return hasExplicit ? spec.levels.length : spec.levels.length + 1;
  }
  return spec.levels.length;
}

/**
 * Every label a comparison can produce, including `not_match` and — unless
 * the spec declares its own isNull level — the implicit `missing` outcome.
 */
function comparisonLabels(spec: ComparisonSpec): readonly string[] {
  const labels = [...spec.levels.map((level) => level.label), 'not_match'];
  if (!spec.levels.some((level) => level.isNull === true)) labels.push(MISSING_LEVEL);
  return labels;
}

/**
 * Weight of one comparison level: `log2(m/u)`.
 *
 * An unseen level falls back to the field average (`field:*`) and then to the
 * 0.9/0.1 default. Falling back rather than returning zero matters: a zero
 * weight would treat "the postcode matches" and "nobody looked at the postcode"
 * as the same evidence.
 */
export function levelWeight(spec: ComparisonSpec, label: string, parameters: FSParameters): number {
  const key = comparisonKey(spec);
  const m = probabilityFor(parameters.mProbabilities, key, label, 0.9);
  const u = probabilityFor(parameters.uProbabilities, key, label, 0.1);
  return Math.log2(m / u);
}

/**
 * Total weight for one level row: prior log-odds plus every field's evidence.
 *
 * This is log2 of the posterior odds, so `weightToProbability` on it yields the
 * probability the pair is a match — the same quantity the in-memory matcher
 * reports.
 */
export function scoreLevelRow(
  row: LevelRow,
  specs: readonly ComparisonSpec[],
  parameters: FSParameters,
): number {
  let weight = priorLogOdds(parameters.lambda);
  const levels = new Map<string, string>();
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const label = levelLabel(spec, row[i] ?? NO_LEVEL);
    levels.set(comparisonKey(spec), label);
    weight += levelWeight(spec, label, parameters);
  }
  return weight + interactionWeightAt(parameters.interactions, levels);
}

/** Match probability for one level row. */
export function probabilityForLevelRow(
  row: LevelRow,
  specs: readonly ComparisonSpec[],
  parameters: FSParameters,
): number {
  return weightToProbability(scoreLevelRow(row, specs, parameters));
}

function probabilityFor(
  map: ReadonlyMap<string, number>,
  field: string,
  label: string,
  fallback: number,
): number {
  const direct = map.get(`${field}:${label}`);
  const wildcard = map.get(`${field}:*`);
  const raw = direct ?? wildcard ?? fallback;
  return Math.min(1 - 1e-6, Math.max(1e-6, raw));
}
