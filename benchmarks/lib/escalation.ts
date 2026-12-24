/**
 * Bounded LLM escalation on the ambiguous band: the pure arithmetic.
 *
 * The boundary gate itself lives in the product (`pipeline/boundary-gate.ts`).
 * This module holds only what the escalation study needs to say whether the
 * gate earned its bill: the B-cubed score at a fixed cut, the same-size
 * drop-by-score control, and the 2026 published escalation prices the measured
 * bill is compared against.
 *
 * Everything here is deterministic and testable without a key or a network.
 */
import { bCubedScores, predictedClusters, referenceAssignment } from './cluster-metrics.js';
import type { BCubedScores } from './cluster-metrics.js';
import { rankScore } from './metrics.js';
import type { MatchPair } from './types.js';

/**
 * Published per-1,000-pair prices of a 2026 LLM escalation ladder on a WDC
 * Products ambiguous subset (Zenodo 20089435, 2,518 pairs), with the F1 each
 * model reached there. The reference point is the tuned fuzzy baseline 0.445
 * and a logistic similarity fit 0.596 on the same subset.
 *
 * Prices are the vendor-independent unit the study reports against: a gate
 * that costs more per 1,000 pairs than the ladder's cheapest model has to buy
 * more than that model's accuracy to be worth deploying.
 */
export const ESCALATION_LADDER_2026: readonly {
  readonly name: string;
  readonly usdPer1000Pairs: number;
  readonly f1: number;
}[] = [
  { name: 'Claude Sonnet 4.6', usdPer1000Pairs: 3.95, f1: 0.961 },
  { name: 'Claude Haiku 4.5', usdPer1000Pairs: 1.3, f1: 0.958 },
  { name: 'Gemini 2.5 Flash-Lite', usdPer1000Pairs: 0.086, f1: 0.877 },
];

/**
 * B-cubed precision, recall and F1 at one fixed cut.
 *
 * `bestClusterPoint` sweeps the ranking and reports the best cut; the gate is
 * applied at a fixed cut (the label-free optimum), so the before/after
 * comparison has to evaluate the clustering that cut implies rather than the
 * best cut of each arm — otherwise a gate that removes a wrong pair could
 * "improve" by moving the cut instead of by removing the pair.
 */
export function bCubedAtCut(
  pairs: readonly MatchPair[],
  totalRecords: number,
  labels: ReadonlyMap<string, string>,
  ids: readonly string[],
  cut: number,
  mergePolicy: 'connected' | 'unique' = 'connected',
): BCubedScores {
  const reference = referenceAssignment(labels, ids);
  const clusters = predictedClusters(pairs, totalRecords, cut, mergePolicy);
  const assignment = new Int32Array(totalRecords).fill(-1);
  let clusterIndex = 0;
  for (const cluster of clusters.values()) {
    for (const member of cluster.memberIds) assignment[Number(member)] = clusterIndex;
    clusterIndex++;
  }
  return bCubedScores(assignment, reference, totalRecords);
}

/**
 * The same-size control: drop the `count` lowest-ranked pairs at or above the
 * cut and keep everything else.
 *
 * If dropping that many pairs by score does as well as the gate, the delta is
 * a threshold move rather than a verdict, and the model did not earn its
 * tokens. Ties break on the pair key so a rerun drops the same pairs.
 */
export function dropLowestAtCut(
  pairs: readonly MatchPair[],
  cut: number,
  count: number,
): MatchPair[] {
  if (count <= 0) return [...pairs];
  const eligible = pairs
    .filter((pair) => rankScore(pair) >= cut)
    .sort((a, b) => {
      const delta = rankScore(a) - rankScore(b);
      if (delta !== 0) return delta;
      const ka = `${String(a.leftId)}:${String(a.rightId)}`;
      const kb = `${String(b.leftId)}:${String(b.rightId)}`;
      return (ka > kb ? 1 : 0) - (ka < kb ? 1 : 0);
    })
    .slice(0, count);
  const dropped = new Set(eligible.map((pair) => `${String(pair.leftId)}:${String(pair.rightId)}`));
  return pairs.filter((pair) => !dropped.has(`${String(pair.leftId)}:${String(pair.rightId)}`));
}
