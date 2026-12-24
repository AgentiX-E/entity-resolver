/**
 * Continuous-score aggregation: exponential tilt of the chance distribution.
 *
 * The Fellegi-Sunter estimator turns every comparison into one of a few
 * threshold levels and learns a per-level weight. Whatever ordering remains
 * inside a level is discarded, and the level ladder is coarse by design: five
 * buckets on a cosine range from 0 to 1 can only say that 0.82 and 0.90
 * landed in the same bin. Supervision on raw similarities has measured how
 * much that costs: on the multi-class WDC Products candidate pool an
 * unsupervised severity model is beaten by a three-parameter logistic fit on
 * the raw similarities (see BENCHMARKS.md).
 *
 * This module recovers that ordering without labels. Model the chance
 * distribution of the raw comparison scores over random record pairs as `u`,
 * and the match distribution as an exponential tilt of it:
 *
 *     m(x) = u(x) * exp(theta . x) / Z(theta),
 *     Z(theta) = E_{x ~ u}[exp(theta . x)].
 *
 * Then the match log-odds is linear in the raw scores,
 *
 *     logit P(match | x) = log(prior / (1 - prior)) - log Z(theta) + theta . x,
 *
 * and the parameters minimize the marginal likelihood of the unlabeled
 * candidate pairs: an EM whose E-step is the posterior under the current
 * tilt and whose M-step is a convex Gaussian-exponential-family fit solved by
 * Newton steps. The `u` expectation is estimated from a deterministic sample of
 * uniformly random record pairs — the same quantity the discrete estimator
 * takes from its random-pair sample — so no labels and no API calls are
 * involved. Only one parameter per comparison plus the prior is fitted, which
 * is the same hypothesis class the supervised control's `raw` variant uses.
 *
 * Measured on the multi-class WDC Products grid, this label-free tier recovers
 * most of the supervised raw headroom (composite evaluation in BENCHMARKS.md);
 * on the pair-wise grid it follows the same sign pattern as that control
 * (improves half-seen and unseen cells, trades on seen ones), which is why it
 * ships as an explicit aggregation mode rather than replacing the level
 * estimator by default.
 */
import { ValidationError } from '../errors/hierarchy.js';
import type { ComparisonSpec } from '../matching/comparison.js';

/** Default prior match probability inside a blocked candidate pool. */
export const DEFAULT_CONTINUOUS_PRIOR = 0.03;

/** L2 penalty on the tilt weights (keeps a singular covariance solvable). */
export const DEFAULT_CONTINUOUS_RIDGE = 0.01;

/** Outer EM iterations before the fit stops at its current parameters. */
export const DEFAULT_CONTINUOUS_ITERATIONS = 80;

/** Random record pairs drawn per side to estimate the chance expectation. */
export const DEFAULT_CONTINUOUS_SAMPLE_PER_SIDE = 400;

/** Newton steps per M-step (the subproblem is three to six variables). */
const NEWTON_STEPS = 8;

/** Largest coordinate step per Newton round, in logit units. */
const MAX_STEP = 2;

/** Newton convergence threshold on the largest coordinate step. */
const STEP_TOLERANCE = 1e-8;

/** Outer EM convergence threshold on the largest parameter change. */
const EM_TOLERANCE = 1e-8;

/** Options naming how the continuous aggregation is fitted. */
export interface ContinuousAggregationOptions {
  /** Prior match probability used by the E-step and the intercept. */
  readonly prior?: number;
  /** L2 penalty on the tilt weights. */
  readonly ridge?: number;
  /** Outer EM iterations. */
  readonly iterations?: number;
  /** Records sampled per side for the chance-pair expectation. */
  readonly samplePerSide?: number;
}

/** Options after defaults and validation have been applied. */
export type ResolvedContinuousAggregation = Required<ContinuousAggregationOptions>;

/** A fitted exponential-tilt model. Weights and intercept are log2 bits. */
export interface ContinuousTiltModel {
  /** Comparison keys the weight vector is ordered by. */
  readonly fields: readonly string[];
  /** Prior match probability the fit used. */
  readonly prior: number;
  /** Intercept in log2 bits: `log2(prior/(1-prior)) - log2(Z)` in effect. */
  readonly intercept: number;
  /** Per-field log2 odds weight on the raw comparison score. */
  readonly weights: readonly number[];
  /** Outer iterations actually consumed. */
  readonly iterations: number;
  /** Whether the Newton M-step reached its fixed point. */
  readonly converged: boolean;
}

/** Anything with a comparison list — a `PipelineConfig` or a settings draft. */
export interface ContinuousAggregationHost {
  readonly comparisons: readonly ComparisonSpec[];
}

function invalid(operation: string, message: string, details?: Record<string, unknown>): never {
  throw new ValidationError(`${operation}: ${message}`, {
    operation,
    ...(details === undefined ? {} : { details }),
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validate options and fill every default.
 *
 * A partial config arriving as JSON passes through here before any fit, so a
 * typo in one option is rejected instead of silently leaving the default.
 */
export function resolveContinuousAggregation(
  options?: ContinuousAggregationOptions,
): ResolvedContinuousAggregation {
  if (options !== undefined && !isPlainObject(options)) {
    invalid('resolveContinuousAggregation', 'options must be an object');
  }
  const raw = (options ?? {}) as ContinuousAggregationOptions;
  const prior = raw.prior ?? DEFAULT_CONTINUOUS_PRIOR;
  if (typeof prior !== 'number' || !Number.isFinite(prior) || prior <= 0 || prior >= 1) {
    invalid('resolveContinuousAggregation', 'prior must be a finite number in (0, 1)', { prior });
  }
  const ridge = raw.ridge ?? DEFAULT_CONTINUOUS_RIDGE;
  if (typeof ridge !== 'number' || !Number.isFinite(ridge) || ridge < 0) {
    invalid('resolveContinuousAggregation', 'ridge must be a finite number >= 0', { ridge });
  }
  const iterations = raw.iterations ?? DEFAULT_CONTINUOUS_ITERATIONS;
  if (!Number.isInteger(iterations) || iterations < 1) {
    invalid('resolveContinuousAggregation', 'iterations must be an integer >= 1', { iterations });
  }
  const samplePerSide = raw.samplePerSide ?? DEFAULT_CONTINUOUS_SAMPLE_PER_SIDE;
  if (!Number.isInteger(samplePerSide) || samplePerSide < 1) {
    invalid('resolveContinuousAggregation', 'samplePerSide must be an integer >= 1', {
      samplePerSide,
    });
  }
  return { prior, ridge, iterations, samplePerSide };
}

/**
 * Return a copy of a configuration with continuous aggregation enabled.
 *
 * The input is not mutated. A configuration that already carries the option is
 * rejected rather than silently replaced: two different fits under one config
 * would make the reported numbers unreproducible from the object itself.
 */
export function withContinuousAggregation<
  T extends ContinuousAggregationHost & { readonly continuousAggregation?: unknown },
>(config: T, options?: ContinuousAggregationOptions): T {
  if (!isPlainObject(config) || !Array.isArray(config.comparisons)) {
    invalid('withContinuousAggregation', 'config must carry a comparisons array');
  }
  if (config.continuousAggregation !== undefined) {
    invalid('withContinuousAggregation', 'config already declares continuousAggregation');
  }
  if (config.comparisons.length === 0) {
    invalid('withContinuousAggregation', 'config must declare at least one comparison');
  }
  return { ...config, continuousAggregation: resolveContinuousAggregation(options) };
}

/**
 * Deterministic record sample used by the in-memory path for chance pairs.
 *
 * Evenly spaced indices spread the sample across the input without hashing,
 * and `perSide >= total` returns every index. The SQL path draws its own
 * uniform sample from the table; both estimate the same expectation.
 */
export function sampleRecordIndices(total: number, perSide: number): number[] {
  if (!Number.isInteger(total) || total < 0) {
    invalid('sampleRecordIndices', 'total must be a non-negative integer', { total });
  }
  if (!Number.isInteger(perSide) || perSide < 1) {
    invalid('sampleRecordIndices', 'perSide must be a positive integer', { perSide });
  }
  if (total <= perSide) {
    const all: number[] = [];
    for (let i = 0; i < total; i++) all.push(i);
    return all;
  }
  const out: number[] = [];
  for (let k = 0; k < perSide; k++) {
    out.push(Math.floor(((2 * k + 1) * total) / (2 * perSide)));
  }
  return out;
}

/** Runtime array guard that returns a narrowable predicate on `unknown`. */
function isUnknownArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value);
}

/** Validate a score matrix against the field list. */
function requireScoreRows(
  name: string,
  rows: readonly (readonly number[])[],
  width: number,
): readonly (readonly number[])[] {
  const raw: unknown = rows;
  if (!isUnknownArray(raw)) {
    invalid('fitContinuousTilt', `${name} must be an array of score rows`);
  }
  for (let i = 0; i < raw.length; i++) {
    const row: unknown = raw[i];
    if (!isUnknownArray(row) || row.length !== width) {
      invalid('fitContinuousTilt', `${name} row ${i} must carry ${width} scores`, {
        expected: width,
        received: isUnknownArray(row) ? row.length : typeof row,
      });
    }
    for (let f = 0; f < width; f++) {
      const value = row[f];
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        invalid('fitContinuousTilt', `${name} row ${i} score ${f} must be finite`, {
          value: String(value),
        });
      }
    }
  }
  return rows;
}

/** 1 / (1 + exp(-x)) without overflowing at either end. */
function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const exp = Math.exp(x);
  return exp / (1 + exp);
}

/** Solve `A x = b` by Gaussian elimination with partial pivoting. */
function solveLinear(A: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const matrix = A.map((row, i) => {
    const out = new Array<number>(n + 1).fill(0);
    for (let j = 0; j < n; j++) out[j] = row[j]!;
    out[n] = b[i]!;
    return out;
  });
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(matrix[row]![col]!) > Math.abs(matrix[pivot]![col]!)) pivot = row;
    }
    if (pivot !== col) {
      const swap = matrix[col]!;
      matrix[col] = matrix[pivot]!;
      matrix[pivot] = swap;
    }
    const active = matrix[col]!;
    const diagonal = active[col]!;
    // A zero pivot means the penalized Hessian is singular (ridge 0 on
    // collinear scores). The step that direction is undefined, so leave it at
    // zero and let the caller's convergence check stop the loop.
    if (Math.abs(diagonal) < 1e-12) continue;
    for (let k = col; k <= n; k++) active[k] = active[k]! / diagonal;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const target = matrix[row]!;
      const factor = target[col]!;
      for (let k = col; k <= n; k++) target[k] = target[k]! - factor * active[k]!;
    }
  }
  return matrix.map((row) => row[n]!);
}

/** `log(mean_j exp(theta . u_j))`, computed with a max shift. */
function logMeanExp(scores: readonly (readonly number[])[], theta: readonly number[]): number {
  let max = -Infinity;
  for (const row of scores) {
    let dot = 0;
    for (let f = 0; f < theta.length; f++) dot += theta[f]! * row[f]!;
    if (dot > max) max = dot;
  }
  let sum = 0;
  for (const row of scores) {
    let dot = 0;
    for (let f = 0; f < theta.length; f++) dot += theta[f]! * row[f]!;
    sum += Math.exp(dot - max);
  }
  return max + Math.log(sum / scores.length);
}

/**
 * Fit the exponential-tilt model from unlabeled candidate scores and a
 * uniformly random pair sample.
 *
 * `candidateScores` are the blocked candidate pairs (the population whose
 * marginal likelihood is maximised); `chanceScores` are random record pairs
 * (the reference distribution `u` the tilt is normalised against). Both carry
 * one raw comparison score per column in `fields` order.
 */
export function fitContinuousTilt(
  fields: readonly string[],
  candidateScores: readonly (readonly number[])[],
  chanceScores: readonly (readonly number[])[],
  options?: ContinuousAggregationOptions,
): ContinuousTiltModel {
  const rawFields: unknown = fields;
  if (!isUnknownArray(rawFields) || rawFields.length === 0) {
    invalid('fitContinuousTilt', 'fields must be a non-empty array');
  }
  const fieldNames: string[] = [];
  for (const field of rawFields) {
    if (typeof field !== 'string' || field.trim() === '') {
      invalid('fitContinuousTilt', 'fields must be non-blank strings');
    }
    fieldNames.push(field);
  }
  if (new Set(fieldNames).size !== fieldNames.length) {
    invalid('fitContinuousTilt', 'fields must be unique');
  }
  const width = fieldNames.length;
  const candidates = requireScoreRows('candidateScores', candidateScores, width);
  const chance = requireScoreRows('chanceScores', chanceScores, width);
  if (candidates.length === 0) {
    invalid('fitContinuousTilt', 'candidateScores must contain at least one pair');
  }
  if (chance.length === 0) {
    invalid('fitContinuousTilt', 'chanceScores must contain at least one pair');
  }
  const { prior, ridge, iterations } = resolveContinuousAggregation(options);
  const priorLogit = Math.log(prior / (1 - prior));
  const n = candidates.length;
  const theta = new Array<number>(width).fill(0);
  const posteriors = new Float64Array(n);
  let converged = false;
  let used = 0;

  for (let outer = 0; outer < iterations; outer++) {
    used = outer + 1;
    // Parameters entering this iteration: convergence is the change the
    // M-step makes across the whole outer iteration, not how fast Newton
    // settles the subproblem for fixed posteriors.
    const previous = theta.slice();
    // E-step: posteriors under the current tilt, with the intercept fixed by
    // the normalisation of the match density.
    const logZ = logMeanExp(chance, theta);
    const b0 = priorLogit - logZ;
    let posteriorSum = 0;
    for (let i = 0; i < n; i++) {
      const row = candidates[i]!;
      let eta = b0;
      for (let f = 0; f < width; f++) eta += theta[f]! * row[f]!;
      const p = sigmoid(eta);
      posteriors[i] = p;
      posteriorSum += p;
    }
    if (posteriorSum < 1e-12) {
      // Every candidate is far from the tilted match component; there is no
      // weighted mean to match, so the current parameters are already the
      // stationary point of the penalized objective.
      converged = true;
      break;
    }

    // M-step: Newton on the convex exponential-family objective
    //   Q(theta) = sum_i p_i (theta . x_i) - posteriorSum * log Z(theta)
    //              - ridge / 2 * ||theta||^2.
    for (let newton = 0; newton < NEWTON_STEPS; newton++) {
      let max = -Infinity;
      const dots = new Float64Array(chance.length);
      for (let j = 0; j < chance.length; j++) {
        const row = chance[j]!;
        let dot = 0;
        for (let f = 0; f < width; f++) dot += theta[f]! * row[f]!;
        dots[j] = dot;
        if (dot > max) max = dot;
      }
      let partition = 0;
      for (let j = 0; j < chance.length; j++) {
        const weight = Math.exp(dots[j]! - max);
        dots[j] = weight;
        partition += weight;
      }
      const mean = new Array<number>(width).fill(0);
      for (let j = 0; j < chance.length; j++) {
        const weight = dots[j]! / partition;
        const row = chance[j]!;
        for (let f = 0; f < width; f++) mean[f] = mean[f]! + weight * row[f]!;
      }
      const gradient = new Array<number>(width).fill(0);
      for (let f = 0; f < width; f++) gradient[f] = -ridge * theta[f]! - posteriorSum * mean[f]!;
      for (let i = 0; i < n; i++) {
        const row = candidates[i]!;
        const p = posteriors[i]!;
        for (let f = 0; f < width; f++) gradient[f] = gradient[f]! + p * row[f]!;
      }
      const hessian: number[][] = [];
      for (let a = 0; a < width; a++) {
        const row = new Array<number>(width).fill(0);
        hessian.push(row);
      }
      for (let a = 0; a < width; a++) hessian[a]![a] = ridge;
      for (let j = 0; j < chance.length; j++) {
        const weight = dots[j]! / partition;
        const row = chance[j]!;
        for (let a = 0; a < width; a++) {
          const da = row[a]! - mean[a]!;
          for (let b = 0; b < width; b++) {
            hessian[a]![b] = hessian[a]![b]! + posteriorSum * weight * da * (row[b]! - mean[b]!);
          }
        }
      }
      const step = solveLinear(hessian, gradient);
      let maxStep = 0;
      for (const value of step) maxStep = Math.max(maxStep, Math.abs(value));
      if (maxStep < STEP_TOLERANCE) break;
      const scale = maxStep > MAX_STEP ? MAX_STEP / maxStep : 1;
      for (let f = 0; f < width; f++) theta[f] = theta[f]! + scale * step[f]!;
    }
    let change = 0;
    for (let f = 0; f < width; f++) {
      change = Math.max(change, Math.abs(theta[f]! - previous[f]!));
    }
    if (change < EM_TOLERANCE) {
      converged = true;
      break;
    }
  }

  const ln2 = Math.LN2;
  const intercept = (priorLogit - logMeanExp(chance, theta)) / ln2;
  return {
    fields: [...fieldNames],
    prior,
    intercept,
    weights: theta.map((value) => value / ln2),
    iterations: used,
    converged,
  };
}

/** Score one pair's raw comparisons under a fitted tilt model (log2 bits). */
export function continuousTiltWeight(
  scores: readonly number[],
  model: ContinuousTiltModel,
): number {
  const raw: unknown = scores;
  if (!isUnknownArray(raw) || raw.length !== model.weights.length) {
    invalid('continuousTiltWeight', `scores must carry ${model.weights.length} values`, {
      expected: model.weights.length,
      received: isUnknownArray(raw) ? raw.length : typeof raw,
    });
  }
  let weight = model.intercept;
  for (let f = 0; f < model.weights.length; f++) {
    const value = raw[f];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      invalid('continuousTiltWeight', `score ${f} must be finite`, { value: String(value) });
    }
    weight += model.weights[f]! * value;
  }
  return weight;
}
