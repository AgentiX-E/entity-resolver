/**
 * Evaluation primitives.
 *
 * Benchmarks are only evidence if the statistics are correct and reproducible.
 * This module implements the metrics used by the extraction benchmarks and the
 * ablation study:
 *
 *   - field-level precision / recall / F1, micro and macro averaged;
 *   - document-level exact match (every field correct, no extras);
 *   - expected calibration error (ECE) for confidence;
 *   - bootstrap confidence intervals with a fixed seed;
 *   - exact McNemar test for paired system comparisons.
 *
 * Canonicalization is intentionally strict: case, width, and spacing are
 * ignored, but characters are not deleted. A wrong digit is a wrong answer.
 */

import { normalizePhoneValue } from './normalize.js';

export type FieldGold = Readonly<Record<string, readonly string[]>>;

export type FieldPrediction = Readonly<Record<string, readonly string[]>>;

export interface FieldScore {
  readonly field: string;
  readonly tp: number;
  readonly fp: number;
  readonly fn: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
}

export interface ScoreSummary {
  readonly perField: readonly FieldScore[];
  readonly macroF1: number;
  readonly microF1: number;
  readonly microPrecision: number;
  readonly microRecall: number;
  readonly documents: number;
}

/** Canonical form used for exact comparison after normalization. */
export function canonicalize(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[.,;:：；，。、()（）[\]【】"'`\-–—_/\\]/g, '');
}

/**
 * Canonical form for comparison, per field semantics.
 *
 * A normalizing extractor has to be scored with its own normalizer. The engine
 * returns `+8613957186620` for a document that writes `139 5718 6620`: same
 * number, two spellings. Comparing the raw strings counted every correct mobile
 * as a false positive *and* a false negative, and the phone column read 0.58
 * for reasons that had nothing to do with extraction.
 *
 * The rule is applied to both sides, so it cannot favour a prediction: a value
 * still matches only when the numbering plan agrees. A phone that was given a
 * country code the plan does not support — `+867700900123` for the London
 * `07700 900123` — still fails.
 */
export function canonicalizeValue(field: string, value: string): string {
  if (field === 'phone') {
    const phone = normalizePhoneValue(value);
    if (phone.digits.length >= 5) return phone.e164 ?? phone.digits;
  }
  return canonicalize(value);
}

function countMatches(
  field: string,
  predicted: readonly string[],
  gold: readonly string[],
): number {
  const goldSet = new Map<string, number>();
  for (const item of gold) {
    const key = canonicalizeValue(field, item);
    goldSet.set(key, (goldSet.get(key) ?? 0) + 1);
  }
  let tp = 0;
  for (const item of predicted) {
    const key = canonicalizeValue(field, item);
    const remaining = goldSet.get(key) ?? 0;
    if (remaining > 0) {
      tp++;
      goldSet.set(key, remaining - 1);
    }
  }
  return tp;
}

/** Score a batch of documents at field level. */
export function scoreFields(
  predictions: readonly FieldPrediction[],
  gold: readonly FieldGold[],
): ScoreSummary {
  if (predictions.length !== gold.length) {
    throw new Error(`prediction/gold length mismatch: ${predictions.length} vs ${gold.length}`);
  }
  const fields = new Set<string>();
  for (const entry of gold) for (const field of Object.keys(entry)) fields.add(field);
  for (const entry of predictions) for (const field of Object.keys(entry)) fields.add(field);

  const perField: FieldScore[] = [];
  let totalTp = 0;
  let totalFp = 0;
  let totalFn = 0;

  for (const field of [...fields].sort()) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let i = 0; i < gold.length; i++) {
      const goldValues = gold[i]![field] ?? [];
      const predValues = predictions[i]![field] ?? [];
      const matches = countMatches(field, predValues, goldValues);
      tp += matches;
      fp += predValues.length - matches;
      fn += goldValues.length - matches;
    }
    const precision = tp + fp === 0 ? (fn === 0 ? 1 : 0) : tp / (tp + fp);
    const recall = tp + fn === 0 ? (tp + fp === 0 ? 1 : 0) : tp / (tp + fn);
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    perField.push({ field, tp, fp, fn, precision, recall, f1 });
    totalTp += tp;
    totalFp += fp;
    totalFn += fn;
  }

  const active = perField.filter((score) => score.tp + score.fp + score.fn > 0);
  const macroF1 =
    active.length === 0 ? 1 : active.reduce((sum, score) => sum + score.f1, 0) / active.length;
  const microPrecision = totalTp + totalFp === 0 ? 1 : totalTp / (totalTp + totalFp);
  const microRecall = totalTp + totalFn === 0 ? 1 : totalTp / (totalTp + totalFn);
  const microF1 =
    microPrecision + microRecall === 0
      ? 0
      : (2 * microPrecision * microRecall) / (microPrecision + microRecall);

  return { perField, macroF1, microF1, microPrecision, microRecall, documents: gold.length };
}

/** Document-level exact match: every gold field is correct and nothing extra. */
export function documentExactMatch(
  predictions: readonly FieldPrediction[],
  gold: readonly FieldGold[],
): number {
  if (gold.length === 0) return 1;
  let exact = 0;
  for (let i = 0; i < gold.length; i++) {
    const goldEntry = gold[i]!;
    const predEntry = predictions[i]!;
    let ok = true;
    for (const [field, values] of Object.entries(goldEntry)) {
      const predicted = predEntry[field] ?? [];
      if (predicted.length !== values.length) {
        ok = false;
        break;
      }
      if (countMatches(field, predicted, values) !== values.length) {
        ok = false;
        break;
      }
    }
    if (ok) {
      for (const [field, values] of Object.entries(predEntry)) {
        if (!(field in goldEntry) && values.length > 0) {
          ok = false;
          break;
        }
      }
    }
    if (ok) exact++;
  }
  return exact / gold.length;
}

export interface ExtractionCalibrationPoint {
  readonly confidence: number;
  readonly correct: boolean;
}

/** Expected calibration error over equal-width confidence bins. */
export function expectedCalibrationError(
  points: readonly ExtractionCalibrationPoint[],
  bins = 10,
): number {
  if (points.length === 0) return 0;
  const width = 1 / bins;
  let total = 0;
  for (let bin = 0; bin < bins; bin++) {
    const low = bin * width;
    const high = low + width;
    const inBin = points.filter((point) =>
      bin === bins - 1
        ? point.confidence >= low && point.confidence <= high
        : point.confidence >= low && point.confidence < high,
    );
    if (inBin.length === 0) continue;
    const accuracy = inBin.filter((point) => point.correct).length / inBin.length;
    const meanConfidence = inBin.reduce((sum, point) => sum + point.confidence, 0) / inBin.length;
    total += (inBin.length / points.length) * Math.abs(accuracy - meanConfidence);
  }
  return total;
}

/** Deterministic PRNG (mulberry32) for reproducible resampling. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ConfidenceInterval {
  readonly mean: number;
  readonly lower: number;
  readonly upper: number;
  readonly resamples: number;
}

/** Percentile bootstrap confidence interval for the mean. */
export function bootstrapCI(
  values: readonly number[],
  resamples = 1000,
  seed = 42,
  alpha = 0.05,
): ConfidenceInterval {
  if (values.length === 0) return { mean: 0, lower: 0, upper: 0, resamples: 0 };
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const rng = createRng(seed);
  const means: number[] = [];
  while (means.length < resamples) {
    let sum = 0;
    let drawn = 0;
    while (drawn < values.length) {
      const index = Math.floor(rng() * values.length);
      sum += values[index]!;
      drawn++;
    }
    means.push(sum / values.length);
  }
  means.sort((a, b) => a - b);
  const lowerIndex = Math.max(0, Math.floor((alpha / 2) * resamples));
  const upperIndex = Math.min(resamples - 1, Math.ceil((1 - alpha / 2) * resamples) - 1);
  return {
    mean,
    lower: means[lowerIndex]!,
    upper: means[upperIndex]!,
    resamples,
  };
}

function logFactorial(n: number): number {
  let sum = 0;
  for (let i = 2; i <= n; i++) sum += Math.log(i);
  return sum;
}

/**
 * Exact two-sided McNemar test.
 *
 * `a` = baseline correct / system wrong, `b` = baseline wrong / system correct.
 * Returns the p-value of the binomial test with p = 1/2.
 */
export function mcnemarExact(a: number, b: number): number {
  const n = a + b;
  if (n === 0) return 1;
  const k = Math.min(a, b);
  let logSum = 0;
  for (let i = 0; i <= k; i++) {
    logSum += Math.exp(logFactorial(n) - logFactorial(i) - logFactorial(n - i) - n * Math.log(2));
  }
  return Math.min(1, 2 * logSum);
}
