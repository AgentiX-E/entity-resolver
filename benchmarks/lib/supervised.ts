/**
 * Supervised baseline in the same harness: the same comparison features, the
 * same labelled universe, learned weights instead of EM-estimated ones.
 *
 * Why this exists
 * ---------------
 * Every board row for this project is a label-free engine, while the published
 * WDC Products leaderboard is dominated by supervised PLM matchers (Ditto,
 * R-SupCon, HierGAT). Without a supervised column measured in the *same*
 * harness one cannot tell how much of that gap is the model, how much is the
 * candidate space, and how much is simply access to labels. This module
 * provides the control: a logistic regression over exactly the features the
 * shipped WDC configuration emits, trained on the published development pairs.
 *
 * Two feature spaces, because they answer different questions:
 *
 *   raw     the continuous similarity per comparison (title, description,
 *           price). A linear model on the raw scale.
 *   levels  one-hot over the comparison levels the pipeline itself assigns
 *           (strong/moderate/weak/missing per field). This is the Fellegi–
 *           Sunter hypothesis class: per-level log-odds weights, and the only
 *           difference from the label-free pipeline is where the weights come
 *           from. Comparing `levels` with the EM engine isolates the value of
 *           supervision while holding the model class fixed.
 *
 * The optimizer is deterministic (zero-initialised full-batch gradient
 * descent with a fixed schedule), so a quoted number carries no seed spread —
 * the same property that lets the unsupervised rows report sigma = 0.
 */

import type {
  ComparisonSpec,
  ComparisonVector,
} from '../../packages/entity-resolver/src/matching/comparison.js';
import {
  MISSING_LEVEL,
  comparisonKey,
} from '../../packages/entity-resolver/src/matching/comparison.js';

/** One training row: a canonical pair key, its label and its feature vector. */
export interface SupervisedExample {
  readonly key: string;
  readonly label: number;
  readonly features: readonly number[];
}

/** A fitted logistic model, stored on standardized features. */
export interface LogisticModel {
  /** Weights on the standardized feature scale. */
  readonly weights: readonly number[];
  readonly bias: number;
  /** Feature means/std of the training set, applied before the logit. */
  readonly mean: readonly number[];
  readonly std: readonly number[];
  readonly variant: FeatureVariant;
  /** Mean logistic loss on the training set at the last iteration. */
  readonly finalLoss: number;
  readonly iterations: number;
}

export type FeatureVariant = 'raw' | 'levels';

export interface LogisticOptions {
  /** L2 penalty on the weights (default 0.01). */
  readonly l2?: number;
  /**
   * Step-size scale relative to the 1/L step (`L` is the smoothness constant
   * of the objective). 1.0 converges monotonically for a convex quadratic
   * with a smooth loss; lower values are a damping knob, higher values are
   * unstable by construction and are clamped.
   */
  readonly stepScale?: number;
  /** Maximum full-batch iterations (default 600). */
  readonly epochs?: number;
  /** Stop when the loss improves by less than this (default 1e-10). */
  readonly tolerance?: number;
  readonly variant?: FeatureVariant;
}

/** Feature names, in the same order the vectors are emitted. */
export function featureNames(specs: readonly ComparisonSpec[], variant: FeatureVariant): string[] {
  // The comparison's identity, not its source field: two comparisons can read
  // one field with different scorers (`title` and `title_digits`), and naming
  // both by the field collapsed them into one duplicate column.
  if (variant === 'raw') {
    return specs.map((spec) => `score:${comparisonKey(spec)}`);
  }
  const names: string[] = [];
  for (const spec of specs) {
    const key = comparisonKey(spec);
    for (const level of spec.levels ?? []) names.push(`${key}:${level.label}`);
    names.push(`${key}:${MISSING_LEVEL}`);
  }
  return names;
}

/**
 * Feature vector for one pair's comparison vectors.
 *
 * `raw` keeps the similarity width (which carries ordering information the
 * thresholds throw away); `levels` keeps the level the pipeline would count as
 * evidence (which carries the Fellegi–Sunter structure). The vectors must be
 * in `specs` order, which `generateComparisonVectors` guarantees.
 */
export function featureVector(
  vectors: readonly ComparisonVector[],
  specs: readonly ComparisonSpec[],
  variant: FeatureVariant,
): number[] {
  if (variant === 'raw') return vectors.map((vector) => vector.score);
  const features: number[] = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const vector = vectors[i];
    const levels = spec.levels ?? [];
    const observed = vector?.level ?? MISSING_LEVEL;
    for (const level of levels) features.push(observed === level.label ? 1 : 0);
    // Exactly one column per field fires unless the pair fell below the
    // weakest threshold, which `classifyComparisonLevel` reports as
    // `not_match`. That residual class is the reference category (an all-zero
    // row for the field), the same way a Fellegi-Sunter level table treats the
    // "no agreement" bucket, so it needs no column of its own.
    features.push(observed === MISSING_LEVEL ? 1 : 0);
  }
  return features;
}

/** Column means and standard deviations of a training matrix. */
export function standardiseRows(rows: readonly (readonly number[])[]): {
  mean: number[];
  std: number[];
} {
  const width = rows[0]?.length ?? 0;
  const mean = new Array<number>(width).fill(0);
  const std = new Array<number>(width).fill(0);
  for (const row of rows) {
    for (let j = 0; j < width; j++) mean[j]! += row[j]! / rows.length;
  }
  for (const row of rows) {
    for (let j = 0; j < width; j++) {
      const d = row[j]! - mean[j]!;
      std[j]! += (d * d) / rows.length;
    }
  }
  for (let j = 0; j < width; j++) {
    std[j] = Math.sqrt(std[j]!);
    // A constant column (a level that never fires) standardises to zero and
    // contributes no gradient; keep the divisor at 1 so the weights stay finite.
    if (std[j]! < 1e-9) std[j] = 1;
  }
  return { mean, std };
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/**
 * Largest eigenvalue of the standardized design's Gram matrix `X^T X / n`,
 * by power iteration (deterministic start, 40 steps).
 *
 * The step of a full-batch gradient descent must be below `2 / (lambda + l2)`
 * to converge; using `1 / (lambda + l2)` makes the descent monotonically
 * decreasing for any penalty, which is what removes the NaN that a fixed
 * learning rate produced when a large L2 term was requested.
 */
function largestEigenvalue(xs: readonly (readonly number[])[], n: number, width: number): number {
  let v = new Array<number>(width).fill(1 / Math.sqrt(width));
  let lambda = 1;
  for (let iteration = 0; iteration < 40; iteration++) {
    const projected = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      const x = xs[i]!;
      let sum = 0;
      for (let j = 0; j < width; j++) sum += x[j]! * v[j]!;
      projected[i] = sum;
    }
    const next = new Array<number>(width).fill(0);
    for (let i = 0; i < n; i++) {
      const x = xs[i]!;
      const value = projected[i]! / n;
      for (let j = 0; j < width; j++) next[j]! += x[j]! * value;
    }
    let norm = 0;
    for (let j = 0; j < width; j++) norm += next[j]! * next[j]!;
    norm = Math.sqrt(norm);
    if (norm < 1e-12) break;
    lambda = norm;
    v = next.map((value) => value / norm);
  }
  return lambda;
}

/**
 * Fit a logistic regression by deterministic full-batch gradient descent.
 *
 * Objective: mean logistic loss + (l2 / 2) * ||w||^2, with the bias
 * unpenalised (a penalty on the intercept would bias the prior). Features are
 * standardised with the training set's own statistics and the standardised
 * scale is stored on the model, so scoring a validation or test row applies
 * the same transform.
 */
export function trainLogistic(
  rows: readonly SupervisedExample[],
  variant: FeatureVariant,
  options: LogisticOptions = {},
): LogisticModel {
  if (rows.length === 0) {
    throw new Error('trainLogistic: cannot fit on an empty training set');
  }
  const l2 = options.l2 ?? 0.01;
  const epochs = options.epochs ?? 600;
  const tolerance = options.tolerance ?? 1e-10;
  const width = rows[0]?.features.length ?? 0;
  const { mean, std } = standardiseRows(rows.map((row) => row.features));
  const xs = rows.map((row) => row.features.map((value, j) => (value - mean[j]!) / std[j]!));
  const ys = rows.map((row) => row.label);
  const n = rows.length;
  // Clamped to the stability region: a scale above 2 / (lambda + l2) would
  // diverge, and the clamp keeps the knob from silently producing NaNs.
  const smoothness = largestEigenvalue(xs, n, width) + l2;
  const learningRate =
    Math.min(options.stepScale ?? 1, 1.9) * (smoothness > 0 ? 1 / smoothness : 1);

  const w = new Array<number>(width).fill(0);
  let bias = 0;
  let loss = Infinity;
  let iterations = 0;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array<number>(width).fill(0);
    let gradB = 0;
    let totalLoss = 0;
    for (let i = 0; i < n; i++) {
      let z = bias;
      const x = xs[i]!;
      for (let j = 0; j < width; j++) z += w[j]! * x[j]!;
      const p = sigmoid(z);
      const y = ys[i]!;
      // Cross-entropy at the logit, clipped to keep log() finite on a
      // near-certain prediction.
      const pClipped = Math.min(Math.max(p, 1e-12), 1 - 1e-12);
      totalLoss += -(y * Math.log(pClipped) + (1 - y) * Math.log(1 - pClipped));
      const error = p - y;
      gradB += error;
      for (let j = 0; j < width; j++) gradW[j]! += error * x[j]!;
    }
    for (let j = 0; j < width; j++) gradW[j] = gradW[j]! / n + l2 * w[j]!;
    gradB = gradB / n;
    const nextLoss = totalLoss / n + (l2 / 2) * w.reduce((sum, value) => sum + value * value, 0);
    for (let j = 0; j < width; j++) w[j]! -= learningRate * gradW[j]!;
    bias -= learningRate * gradB;
    iterations = epoch + 1;
    if (Math.abs(loss - nextLoss) < tolerance) {
      loss = nextLoss;
      break;
    }
    loss = nextLoss;
  }

  return { weights: w, bias, mean, std, variant, finalLoss: loss, iterations };
}

/** Logit of a fitted model for one raw feature vector. */
export function logit(model: LogisticModel, features: readonly number[]): number {
  let z = model.bias;
  for (let j = 0; j < model.weights.length; j++) {
    z += model.weights[j]! * ((features[j]! - model.mean[j]!) / model.std[j]!);
  }
  return z;
}

/** Probability that a pair is a match, under a fitted model. */
export function probability(model: LogisticModel, features: readonly number[]): number {
  return sigmoid(logit(model, features));
}
