/**
 * Classification metrics with scientific rigor:
 * - F1, Precision, Recall via ground-truth comparison
 * - McNemar's test for pairwise statistical significance
 * - Clopper-Pearson binomial confidence intervals
 */
import type { ClassificationMetrics, AggregatedMetrics, MatchPair } from './types.js';

import * as fs from 'node:fs';

/** Parse the perfect mapping CSV into a set of "leftId|rightId" pairs. */
export function loadGroundTruth(mappingPath: string, delimiter = ','): Set<string> {
  const raw = fs.readFileSync(mappingPath, 'utf-8');
  const lines = raw.trim().split('\n');
  const truth = new Set<string>();

  // Skip header line
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i]!.split(delimiter);
    if (parts.length < 2) continue;
    const left = parts[0]!.trim().replace(/"/g, '');
    const right = parts[1]!.trim().replace(/"/g, '');
    if (left && right) truth.add(`${left}|${right}`);
  }

  return truth;
}

/**
 * Load a labelled pair universe (`id_left,id_right,label` CSV).
 *
 * Returns both the universe (every labelled pair, match or not) and the
 * positives. The harness filters candidate pairs through the universe before
 * scoring, which is the pair-wise protocol: only pairs the benchmark actually
 * labelled count as predictions or non-predictions.
 */
export function loadLabeledPairs(path: string): {
  universe: Set<string>;
  positives: Set<string>;
} {
  const raw = fs.readFileSync(path, 'utf-8');
  const lines = raw.trim().split('\n');
  const universe = new Set<string>();
  const positives = new Set<string>();
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i]!.split(',');
    if (parts.length < 3) continue;
    const left = parts[0]!.trim().replace(/"/g, '');
    const right = parts[1]!.trim().replace(/"/g, '');
    const label = parts[2]!.trim().replace(/"/g, '');
    if (!left || !right) continue;
    const key = pairKey(left, right);
    universe.add(key);
    if (label === '1') positives.add(key);
  }
  return { universe, positives };
}

/**
 * Load a cluster assignment (`id,cluster` CSV).
 *
 * Multi-class benchmarks label records, not pairs: every record carries the
 * entity it belongs to. The unordered pair key is built from the labels by
 * {@link clusterGroundTruth}.
 */
export function loadClusterLabels(path: string): Map<string, string> {
  const raw = fs.readFileSync(path, 'utf-8');
  const lines = raw.trim().split('\n');
  const labels = new Map<string, string>();
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i]!.split(',');
    if (parts.length < 2) continue;
    const id = parts[0]!.trim().replace(/"/g, '');
    const cluster = parts[1]!.trim().replace(/"/g, '');
    if (id && cluster) labels.set(id, cluster);
  }
  return labels;
}

/**
 * Expand a cluster assignment into its pairwise ground truth.
 *
 * The pairwise decisions a clustering implies are exactly the record pairs that
 * share a cluster. For the WDC Products multi-class splits every cluster holds
 * two offers, so this returns one pair per product and `trueMatchCount` equals
 * the cluster count; the loop is quadratic in cluster size to stay correct for
 * larger clusters.
 */
export function clusterGroundTruth(labels: Map<string, string>): Set<string> {
  const members = new Map<string, string[]>();
  for (const [id, cluster] of labels) {
    const bucket = members.get(cluster) ?? [];
    bucket.push(id);
    members.set(cluster, bucket);
  }
  const truth = new Set<string>();
  for (const bucket of members.values()) {
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        truth.add(pairKey(bucket[i]!, bucket[j]!));
      }
    }
  }
  return truth;
}

/**
 * Canonical key for an unordered pair.
 *
 * In deduplication both records live in the same table, so a predicted pair
 * carries no left/right orientation: whether blocking emits (a, b) or (b, a)
 * depends only on their positions in the array. Ground truth is written with a
 * fixed orientation, so comparing raw `left|right` strings silently counts half
 * the true matches as false positives. Ordering both ends makes the comparison
 * orientation-independent, and is harmless for linkage because the two ID
 * spaces do not overlap.
 */
export function pairKey(left: string, right: string): string {
  return left <= right ? `${left}|${right}` : `${right}|${left}`;
}

/**
 * Canonicalise an already-joined `left|right` key.
 *
 * {@link bestKeyedPoint} accepts keys from another process, and a caller that
 * forgets to order them would match nothing and read as a total loss. Splitting
 * on the single separator makes the result independent of the caller's care.
 */
function normalizeKey(key: string): string {
  const separator = key.indexOf('|');
  if (separator < 0) return key;
  return pairKey(key.slice(0, separator), key.slice(separator + 1));
}

/**
 * Compute classification metrics for a set of predicted pairs against
 * ground truth. Uses ID-based matching where pairs[p].leftId/rightId
 * are indices into the left/right record arrays.
 */
export function computeMetrics(
  pairs: MatchPair[],
  groundTruth: Set<string>,
  leftIds: string[],
  rightIds: string[],
  threshold: number,
): ClassificationMetrics {
  const predicted = new Set<string>();

  for (const pair of pairs) {
    const effectiveScore = pair.probability ?? pair.score;
    if (effectiveScore >= threshold) {
      const lId = leftIds[pair.leftId] ?? String(pair.leftId);
      const rId = rightIds[pair.rightId] ?? String(pair.rightId);
      predicted.add(pairKey(lId, rId));
    }
  }

  const expected = new Set<string>();
  for (const entry of groundTruth) {
    const [left, right] = entry.split('|');
    expected.add(left !== undefined && right !== undefined ? pairKey(left, right) : entry);
  }

  let tp = 0;
  for (const p of predicted) {
    if (expected.has(p)) tp++;
  }

  const fp = predicted.size - tp;
  const fn = expected.size - tp;

  return {
    precision: predicted.size > 0 ? tp / predicted.size : 0,
    recall: groundTruth.size > 0 ? tp / groundTruth.size : 0,
    f1: tp > 0 ? (2 * tp) / (2 * tp + fp + fn) : 0,
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    predictedPairs: predicted.size,
    truePairs: expected.size,
  };
}

/**
 * Rank score a pair is sorted and cut on.
 *
 * Weight beats probability: the probability squash maps every weight above
 * ~53 bits to exactly 1.0, so a 60-bit and a 200-bit pair become equal and the
 * cut cannot separate them. Falling back keeps engines that emit only
 * probabilities comparable.
 */
/** The ranking score a pair is sorted on: weight, else probability, else score. */
export function rankScore(pair: MatchPair): number {
  return pair.weight ?? pair.probability ?? pair.score;
}

/** The cut that maximises F1, in the units the pairs were ranked on. */
export interface OperatingPoint {
  metrics: ClassificationMetrics;
  /** Cut applied to {@link rankScore}; every pair at or above it is predicted. */
  threshold: number;
  /** Same cut as a probability, for readability when ranking on weights. */
  probability: number;
  /** Which score the search ranked on. */
  scale: 'weight' | 'probability';
}

/** log-odds (bits) → probability, saturating instead of returning Infinity. */
function weightToProbability(weight: number): number {
  if (weight > 1000) return 1;
  if (weight < -1000) return 0;
  const odds = 2 ** weight;
  return odds / (1 + odds);
}

/**
 * Find the F1-optimal operating point over a tool's own scored pairs.
 *
 * This is the full precision-recall curve, not a fixed threshold grid. A grid
 * is a lossy proxy: on DBLP-ACM the posterior sits between 0.95 and 1.0, so
 * every grid point below 0.95 produced the same prediction set and the sweep
 * reported 0.8625 for a matcher whose best point is 0.9408. Every tool in the
 * suite is measured this way, so the comparison stays symmetric — each engine
 * is credited with the best cut it can produce from its own scores.
 *
 * Ties are never split: a cut at score `t` includes every pair scoring `t`,
 * because a threshold cannot separate equal scores. Among equal-F1 cuts the
 * highest (most precise) one wins, so the reported point is the most
 * conservative of the optima.
 */
export function bestOperatingPoint(
  pairs: readonly MatchPair[],
  groundTruth: Set<string>,
  leftIds: string[],
  rightIds: string[],
  fallbackThreshold: number,
): OperatingPoint {
  const keyed = pairs.map((pair) => ({
    key: pairKey(
      leftIds[pair.leftId] ?? String(pair.leftId),
      rightIds[pair.rightId] ?? String(pair.rightId),
    ),
    score: rankScore(pair),
  }));
  const fallback = computeMetrics(
    pairs as MatchPair[],
    groundTruth,
    leftIds,
    rightIds,
    fallbackThreshold,
  );
  return bestKeyedPoint(keyed, groundTruth, fallback, fallbackThreshold, pairs.some(hasWeight));
}

/** True when a pair carries an un-saturated score. */
function hasWeight(pair: MatchPair): boolean {
  return pair.weight !== undefined;
}

/**
 * Same search, for a tool that already reports scored pairs as string keys.
 *
 * The competitor bridge reads pairs back from another process, where record
 * indices are meaningless to this side of the pipe; keys are what both sides
 * agree on. Sharing this function keeps one implementation of the protocol, so
 * a fix to the search cannot drift between engines.
 */
export function bestKeyedPoint(
  pairs: readonly { key: string; score: number }[],
  groundTruth: Set<string>,
  fallbackMetrics: ClassificationMetrics,
  fallbackThreshold: number,
  rankedOnWeight = false,
): OperatingPoint {
  const expected = new Set<string>();
  for (const entry of groundTruth) {
    expected.add(normalizeKey(entry));
  }

  // One row per predicted pair at its best score: duplicate emissions and the
  // two orientations of a dedupe pair are the same prediction.
  const best = new Map<string, number>();
  for (const pair of pairs) {
    const key = normalizeKey(pair.key);
    const previous = best.get(key);
    if (previous === undefined || pair.score > previous) best.set(key, pair.score);
  }

  if (best.size === 0 || expected.size === 0) {
    return {
      metrics: fallbackMetrics,
      threshold: fallbackThreshold,
      probability: fallbackThreshold,
      scale: 'probability',
    };
  }

  const ranked = [...best.entries()].sort((a, b) => b[1] - a[1]);
  let tp = 0;
  let fp = 0;
  let optimum: { f1: number; threshold: number; tp: number; fp: number } | null = null;

  for (let i = 0; i < ranked.length; i++) {
    const [key, score] = ranked[i]!;
    if (expected.has(key)) tp++;
    else fp++;

    // Evaluate only at the end of a tie group, so a cut never splits equal
    // scores.
    const next = ranked[i + 1];
    if (next !== undefined && next[1] === score) continue;

    const recall = tp / expected.size;
    const precision = tp / (tp + fp);
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    if (optimum === null || f1 > optimum.f1) optimum = { f1, threshold: score, tp, fp };
  }

  const point = optimum!;
  return {
    metrics: {
      precision: point.tp / (point.tp + point.fp),
      recall: point.tp / expected.size,
      f1: point.f1,
      truePositives: point.tp,
      falsePositives: point.fp,
      falseNegatives: expected.size - point.tp,
      predictedPairs: point.tp + point.fp,
      truePairs: expected.size,
    },
    threshold: point.threshold,
    probability: rankedOnWeight ? weightToProbability(point.threshold) : point.threshold,
    scale: rankedOnWeight ? 'weight' : 'probability',
  };
}

/**
 * Metrics of a keyed ranking at one fixed cut.
 *
 * `bestKeyedPoint` answers "how good can this matcher be", which is the right
 * question for a leaderboard that scores every tool at its best operating point.
 * It is the wrong question for a gate, whose whole job is to act at the
 * operator's *own* cut: a pair removed at 0.5 is invisible to a sweep that
 * decides at 0.95. Reporting only the swept number made a gate that removed 455
 * pairs look like it did nothing.
 */
export function keyedAtThreshold(
  pairs: readonly { key: string; score: number }[],
  groundTruth: Set<string>,
  threshold: number,
): ClassificationMetrics {
  const expected = new Set<string>();
  for (const entry of groundTruth) expected.add(normalizeKey(entry));

  const best = new Map<string, number>();
  for (const pair of pairs) {
    const key = normalizeKey(pair.key);
    const previous = best.get(key);
    if (previous === undefined || pair.score > previous) best.set(key, pair.score);
  }

  let tp = 0;
  let fp = 0;
  for (const [key, score] of best) {
    if (score < threshold) continue;
    if (expected.has(key)) tp++;
    else fp++;
  }

  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = expected.size === 0 ? 0 : tp / expected.size;
  return {
    precision,
    recall,
    f1: precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0,
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: expected.size - tp,
    predictedPairs: tp + fp,
    truePairs: expected.size,
  };
}

/** Aggregate metrics from N repeated runs into mean ± stdDev. */
export function aggregateMetrics(runs: ClassificationMetrics[]): AggregatedMetrics {
  const n = runs.length;
  if (n === 0) {
    return {
      precision: 0,
      recall: 0,
      f1: 0,
      truePositives: 0,
      falsePositives: 0,
      falseNegatives: 0,
      predictedPairs: 0,
      truePairs: 0,
      f1StdDev: 0,
      precisionStdDev: 0,
      recallStdDev: 0,
      runs: 0,
      f1Values: [],
    };
  }

  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
  const mean = (arr: number[]) => sum(arr) / arr.length;
  const stdDev = (arr: number[], m: number) => {
    if (arr.length < 2) return 0;
    const variance = sum(arr.map((x) => (x - m) ** 2)) / (arr.length - 1);
    return Math.sqrt(variance);
  };

  const f1s = runs.map((r) => r.f1);
  const ps = runs.map((r) => r.precision);
  const rs = runs.map((r) => r.recall);

  const mF1 = mean(f1s);
  const mP = mean(ps);
  const mR = mean(rs);

  return {
    precision: mP,
    recall: mR,
    f1: mF1,
    truePositives: Math.round(mean(runs.map((r) => r.truePositives))),
    falsePositives: Math.round(mean(runs.map((r) => r.falsePositives))),
    falseNegatives: Math.round(mean(runs.map((r) => r.falseNegatives))),
    predictedPairs: Math.round(mean(runs.map((r) => r.predictedPairs))),
    truePairs: runs[0]!.truePairs,
    f1StdDev: stdDev(f1s, mF1),
    precisionStdDev: stdDev(ps, mP),
    recallStdDev: stdDev(rs, mR),
    runs: n,
    f1Values: f1s,
  };
}

/**
 * McNemar's test for paired nominal data.
 * Tests whether two classifiers have the same error rate.
 * Returns a p-value (two-sided, with continuity correction).
 *
 * Reference: McNemar (1947), "Note on the sampling error of the
 * difference between correlated proportions or percentages."
 */
export function mcnemarTest(
  predA: Set<string>,
  predB: Set<string>,
  groundTruth: Set<string>,
): { statistic: number; pValue: number; significant: boolean } {
  // Build contingency table
  let b = 0; // A wrong, B correct
  let c = 0; // A correct, B wrong

  const allSamples = new Set([...predA, ...predB]);
  for (const sample of allSamples) {
    const aCorrect = groundTruth.has(sample) === predA.has(sample);
    const bCorrect = groundTruth.has(sample) === predB.has(sample);
    if (aCorrect && !bCorrect) c++;
    if (!aCorrect && bCorrect) b++;
  }

  // McNemar statistic with Yates continuity correction
  const statistic = b + c > 0 ? (Math.abs(b - c) - 1) ** 2 / (b + c) : 0;

  // Chi-square 1-df p-value approximation
  const pValue = 1 - chi2Cdf(statistic, 1);

  return {
    statistic: Math.round(statistic * 1e4) / 1e4,
    pValue: Math.round(pValue * 1e4) / 1e4,
    significant: pValue < 0.05,
  };
}

/** Chi-square CDF approximation (Wilson-Hilferty). */
function chi2Cdf(x: number, df: number): number {
  if (x <= 0) return 0;
  const z = ((x / df) ** (1 / 3) - 1 + 2 / (9 * df)) / Math.sqrt(2 / (9 * df));
  return normalCdf(z);
}

/** Standard normal CDF approximation (Abramowitz & Stegun 26.2.17). */
function normalCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}
