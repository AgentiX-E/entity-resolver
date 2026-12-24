/**
 * Cluster-level evaluation for the multi-class (dedupe) board.
 *
 * The pair-wise protocol scores a ranking of record pairs. A multi-class board
 * asks a different question — given the offers, which ones belong to one
 * entity? — so the score has to be a clustering metric, not a pair cut. Every
 * helper here uses the same operating-point convention as the rest of the
 * benchmark: sweep the score ranking, build the clustering a cut implies
 * (connected components), and report the best achievable point.
 *
 * Two independent paths are kept on purpose: the sweep computes B-cubed F1
 * incrementally at each effective cut, and {@link clusterMetricsAt} hands the
 * clustering at that cut to the product's own `evaluateClustering`. A unit test
 * asserts the two B-cubed numbers agree, so the benchmark cannot drift from
 * the metric the library ships.
 */
import { evaluateClustering } from '../../packages/entity-resolver/dist/index.js';
import type {
  Cluster,
  EntityId,
  EvaluationMetrics,
} from '../../packages/entity-resolver/dist/index.js';
import { rankScore } from './metrics.js';
import type { MatchPair } from './types.js';

/** B-cubed record-level clustering scores. */
export interface BCubedScores {
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
}

/** Best B-cubed operating point over the score ranking. */
export interface ClusterPoint extends BCubedScores {
  /** Ranking score of the last cut that produced this clustering. */
  readonly threshold: number;
}

function find(parent: number[], x: number): number {
  let root = parent[x]!;
  while (root !== x) {
    const next = parent[root]!;
    parent[x] = next;
    x = root;
    root = next;
  }
  return root;
}

/**
 * Reference cluster id per record position (`-1` for an unlabelled record).
 *
 * Positions follow the record array the run scored, so the id of a record is
 * its index; labels are the dataset's own cluster column, compacted to
 * integers in first-seen order.
 */
export function referenceAssignment(
  labels: ReadonlyMap<string, string>,
  ids: readonly string[],
): Int32Array {
  const byLabel = new Map<string, number>();
  const assignment = new Int32Array(ids.length).fill(-1);
  for (let i = 0; i < ids.length; i++) {
    const label = labels.get(ids[i]!);
    if (label === undefined) continue;
    let index = byLabel.get(label);
    if (index === undefined) {
      index = byLabel.size;
      byLabel.set(label, index);
    }
    assignment[i] = index;
  }
  return assignment;
}

/**
 * B-cubed precision, recall and F1 of a predicted assignment.
 *
 * Each labelled record contributes the share of its predicted cluster that
 * belongs to its reference cluster (precision) and the share of its reference
 * cluster that was predicted together (recall); the mean over labelled records
 * is the score.
 */
export function bCubedScores(
  assignment: ArrayLike<number>,
  reference: ArrayLike<number>,
  total: number,
): BCubedScores {
  const predictedSize = new Map<number, number>();
  const referenceSize = new Map<number, number>();
  const shared = new Map<string, number>();
  let labelled = 0;
  for (let i = 0; i < total; i++) {
    const predicted = assignment[i]!;
    const expected = reference[i]!;
    if (predicted < 0 || expected < 0) continue;
    labelled++;
    predictedSize.set(predicted, (predictedSize.get(predicted) ?? 0) + 1);
    referenceSize.set(expected, (referenceSize.get(expected) ?? 0) + 1);
    const key = `${predicted}:${expected}`;
    shared.set(key, (shared.get(key) ?? 0) + 1);
  }
  if (labelled === 0) return { precision: 0, recall: 0, f1: 0 };
  let sumPrecision = 0;
  let sumRecall = 0;
  for (let i = 0; i < total; i++) {
    const predicted = assignment[i]!;
    const expected = reference[i]!;
    if (predicted < 0 || expected < 0) continue;
    const common = shared.get(`${predicted}:${expected}`)!;
    sumPrecision += common / predictedSize.get(predicted)!;
    sumRecall += common / referenceSize.get(expected)!;
  }
  const precision = sumPrecision / labelled;
  const recall = sumRecall / labelled;
  return {
    precision,
    recall,
    f1: precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0,
  };
}

function validPairs(pairs: readonly MatchPair[], totalRecords: number): MatchPair[] {
  return pairs.filter(
    (pair) =>
      pair.leftId >= 0 &&
      pair.leftId < totalRecords &&
      pair.rightId >= 0 &&
      pair.rightId < totalRecords &&
      pair.leftId !== pair.rightId,
  );
}

/**
 * Best B-cubed F1 over every cut of the ranking.
 *
 * Pairs are added to a union-find in descending score order; a cut only
 * changes the predicted clustering when an edge merges two components, so
 * the score is evaluated after each merging tie group and ties are never
 * split. Returns `null` when no record is labelled.
 */
export interface BestClusterOptions {
  /**
   * How accepted pairs become clusters (default `connected`).
   *
   * `unique` is greedy one-to-one matching: pairs are walked in descending rank
   * and accepted only while both endpoints are still free, so no edge chains.
   * It is the benchmark mirror of the product's `mergePolicy: 'unique'`.
   */
  readonly mergePolicy?: 'connected' | 'unique';
}

export function bestClusterPoint(
  pairs: readonly MatchPair[],
  totalRecords: number,
  labels: ReadonlyMap<string, string>,
  ids: readonly string[],
  options: BestClusterOptions = {},
): ClusterPoint | null {
  if (totalRecords <= 0) return null;
  const reference = referenceAssignment(labels, ids);
  let labelled = 0;
  for (const value of reference) if (value >= 0) labelled++;
  if (labelled === 0) return null;

  const ranked = validPairs(pairs, totalRecords)
    .map((pair) => ({ left: pair.leftId, right: pair.rightId, rank: rankScore(pair) }))
    // Same canonical tie order as the product's `uniqueMapping`, so the mirror
    // and the engine agree on ties and on shuffled inputs.
    .sort((a, b) => b.rank - a.rank || a.left - b.left || a.right - b.right);

  const unique = options.mergePolicy === 'unique';
  const parent = Array.from({ length: totalRecords }, (_, i) => i);
  const used = new Uint8Array(totalRecords);
  const assignment = new Int32Array(totalRecords);
  let best: ClusterPoint | null = null;
  let i = 0;
  while (i < ranked.length) {
    const rank = ranked[i]!.rank;
    let changed = false;
    while (i < ranked.length && ranked[i]!.rank === rank) {
      const edge = ranked[i]!;
      i++;
      if (unique && (used[edge.left] === 1 || used[edge.right] === 1)) continue;
      const a = find(parent, edge.left);
      const b = find(parent, edge.right);
      if (a !== b) {
        parent[b] = a;
        changed = true;
        if (unique) {
          used[edge.left] = 1;
          used[edge.right] = 1;
        }
      }
    }
    if (!changed) continue;
    for (let r = 0; r < totalRecords; r++) assignment[r] = find(parent, r);
    const scores = bCubedScores(assignment, reference, totalRecords);
    if (best === null || scores.f1 > best.f1) best = { ...scores, threshold: rank };
  }
  return best;
}

/** Predicted clustering at a cut, with every record in exactly one cluster. */
export function predictedClusters(
  pairs: readonly MatchPair[],
  totalRecords: number,
  threshold: number,
  mergePolicy: 'connected' | 'unique' = 'connected',
): Map<EntityId, Cluster> {
  const groups = new Map<number, number[]>();
  if (mergePolicy === 'unique') {
    // Greedy one-to-one matching: the product's `uniqueMapping` accepts an
    // edge only while both endpoints are free, walking the ranking in
    // descending rank with the canonical tie order.
    const ranked = validPairs(pairs, totalRecords)
      .filter((pair) => rankScore(pair) >= threshold)
      .map((pair) => ({ left: pair.leftId, right: pair.rightId, rank: rankScore(pair) }))
      .sort((a, b) => b.rank - a.rank || a.left - b.left || a.right - b.right);
    const used = new Uint8Array(totalRecords);
    for (const edge of ranked) {
      if (used[edge.left] === 1 || used[edge.right] === 1) continue;
      used[edge.left] = 1;
      used[edge.right] = 1;
      groups.set(edge.left, [edge.left, edge.right]);
    }
    for (let i = 0; i < totalRecords; i++) {
      if (used[i] === 0) groups.set(i, [i]);
    }
  } else {
    const parent = Array.from({ length: totalRecords }, (_, i) => i);
    for (const pair of validPairs(pairs, totalRecords)) {
      if (rankScore(pair) < threshold) continue;
      const a = find(parent, pair.leftId);
      const b = find(parent, pair.rightId);
      if (a !== b) parent[b] = a;
    }
    for (let i = 0; i < totalRecords; i++) {
      const root = find(parent, i);
      const members = groups.get(root);
      if (members === undefined) groups.set(root, [i]);
      else members.push(i);
    }
  }
  const clusters = new Map<EntityId, Cluster>();
  for (const [root, memberIds] of groups) {
    const clusterId = `pred_${root}`;
    clusters.set(clusterId, { clusterId, memberIds, cohesion: 0 });
  }
  return clusters;
}

/** Reference clustering from the dataset's `id,cluster` labels. */
export function referenceClusters(
  labels: ReadonlyMap<string, string>,
  ids: readonly string[],
): Map<EntityId, Cluster> {
  const groups = new Map<string, number[]>();
  for (let i = 0; i < ids.length; i++) {
    const label = labels.get(ids[i]!);
    if (label === undefined) continue;
    const members = groups.get(label);
    if (members === undefined) groups.set(label, [i]);
    else members.push(i);
  }
  const clusters = new Map<EntityId, Cluster>();
  for (const [label, memberIds] of groups) {
    const clusterId = `ref_${label}`;
    clusters.set(clusterId, { clusterId, memberIds, cohesion: 0 });
  }
  return clusters;
}

/**
 * The product's full clustering evaluation at one cut.
 *
 * Used once per arm at its best cut to publish the metrics beyond B-cubed
 * (pairwise, cluster-level F1, ARI, V-measure) without calling the full
 * evaluator inside the sweep.
 */
export function clusterMetricsAt(
  pairs: readonly MatchPair[],
  totalRecords: number,
  threshold: number,
  labels: ReadonlyMap<string, string>,
  ids: readonly string[],
): EvaluationMetrics {
  return evaluateClustering(
    predictedClusters(pairs, totalRecords, threshold),
    referenceClusters(labels, ids),
  );
}
