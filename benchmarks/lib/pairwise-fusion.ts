// Score-level fusion of two per-pair prompt styles on the same board.
//
// i158 measured that the rule-guided prompt is an operating-point flip of the
// anchored prompt: on Billiger.de it buys precision and gives up recall, on WDC
// Products the reverse (i158). This module asks the follow-up question on the
// stored scores: can a per-pair combiner read both styles and beat each of them
// without another LLM call?
//
// The two reports must be aligned pair for pair: same board, same seed, same
// sampled pairs, same positive sequence. The combiners are deliberately simple
// and label-free (max / min / mean / weighted / gate) so a gain cannot come from
// fitting the labels of the board it is read on.
import {
  confusionAt,
  type PairwiseConfusion,
  type PairwiseScoreRow,
} from './pairwise-decision-arm.js';

/** Per-pair combiner of the anchored and rule-guided scores. */
export type FusionStrategy =
  | 'anchored'
  | 'rule-guided'
  | 'max'
  | 'min'
  | 'mean'
  | 'weighted-0.3'
  | 'weighted-0.5'
  | 'weighted-0.7'
  | 'gate-uncertain';

export const FUSION_STRATEGIES: readonly FusionStrategy[] = [
  'anchored',
  'rule-guided',
  'max',
  'min',
  'mean',
  'weighted-0.3',
  'weighted-0.5',
  'weighted-0.7',
  'gate-uncertain',
];

/** Two readings of the same pairs, in the same order. */
export interface AlignedStyleScores {
  readonly anchored: readonly PairwiseScoreRow[];
  readonly ruleGuided: readonly PairwiseScoreRow[];
}

/**
 * Check that two stored score lists describe the same pairs in the same order.
 *
 * Both styles are scored from the same deterministic sample of the board, so a
 * length mismatch or a moved label means the two reports cannot be combined
 * pair for pair and the comparison would be noise.
 */
export function alignStyleScores(
  anchored: readonly PairwiseScoreRow[],
  ruleGuided: readonly PairwiseScoreRow[],
): AlignedStyleScores {
  if (anchored.length !== ruleGuided.length) {
    throw new Error(
      `pairwise fusion: score lists differ in length (${anchored.length} vs ${ruleGuided.length})`,
    );
  }
  for (let i = 0; i < anchored.length; i++) {
    if (anchored[i]!.positive !== ruleGuided[i]!.positive) {
      throw new Error(`pairwise fusion: scores disagree on the label of pair ${i}`);
    }
  }
  return { anchored, ruleGuided };
}

/** Combine one pair's two scores with the named strategy. */
export function fuseScore(anchored: number, ruleGuided: number, strategy: FusionStrategy): number {
  switch (strategy) {
    case 'anchored':
      return anchored;
    case 'rule-guided':
      return ruleGuided;
    case 'max':
      return Math.max(anchored, ruleGuided);
    case 'min':
      return Math.min(anchored, ruleGuided);
    case 'mean':
      return (anchored + ruleGuided) / 2;
    case 'weighted-0.3':
      return 0.3 * ruleGuided + 0.7 * anchored;
    case 'weighted-0.5':
      return 0.5 * ruleGuided + 0.5 * anchored;
    case 'weighted-0.7':
      return 0.7 * ruleGuided + 0.3 * anchored;
    case 'gate-uncertain':
      // The rule-guided reply is near-binary; only a pair it answered in the
      // middle is handed to the anchored score.
      return ruleGuided > 0.05 && ruleGuided < 0.95 ? anchored : ruleGuided;
  }
}

/**
 * One fused row: a single-style strategy keeps that style's own neutral flag;
 * a combiner treats a neutral contribution as absent and only calls the pair
 * neutral when both styles were neutral.
 */
function fusedRow(
  anchored: PairwiseScoreRow,
  ruleGuided: PairwiseScoreRow,
  strategy: FusionStrategy,
): PairwiseScoreRow {
  if (strategy === 'anchored') return anchored;
  if (strategy === 'rule-guided') return ruleGuided;
  const neutral = anchored.neutral && ruleGuided.neutral;
  const anchoredScore = anchored.neutral ? 0 : anchored.score;
  const ruleScore = ruleGuided.neutral ? 0 : ruleGuided.score;
  return {
    score: fuseScore(anchoredScore, ruleScore, strategy),
    positive: anchored.positive,
    neutral,
  };
}

/** Confusion of one strategy at `threshold`, keeping each pair's neutral flag. */
export function evaluateFusion(
  aligned: AlignedStyleScores,
  strategy: FusionStrategy,
  threshold = 0.5,
): PairwiseConfusion {
  const fused: PairwiseScoreRow[] = aligned.anchored.map((row, i) =>
    fusedRow(row, aligned.ruleGuided[i]!, strategy),
  );
  return confusionAt(fused, threshold);
}

/** Counts of pairs where the two styles decide differently at 0.5. */
export interface DisagreementStats {
  /** Rule-positive pairs the anchored style rejects, and how many are true matches. */
  readonly ruleOnly: number;
  readonly ruleOnlyTrue: number;
  /** Anchored-positive pairs the rule style rejects, and how many are true matches. */
  readonly anchoredOnly: number;
  readonly anchoredOnlyTrue: number;
  /** Pairs both styles accept, and how many are true matches. */
  readonly both: number;
  readonly bothTrue: number;
}

/**
 * Disagreement of the two styles at the shipped 0.5 cut.
 *
 * A near-zero `ruleOnly` share means the styles are nested rather than
 * complementary, which caps what any combiner can add.
 */
export function disagreementStats(aligned: AlignedStyleScores): DisagreementStats {
  let ruleOnly = 0;
  let ruleOnlyTrue = 0;
  let anchoredOnly = 0;
  let anchoredOnlyTrue = 0;
  let both = 0;
  let bothTrue = 0;
  for (let i = 0; i < aligned.anchored.length; i++) {
    const a = aligned.anchored[i]!;
    const r = aligned.ruleGuided[i]!;
    const aPos = !a.neutral && a.score >= 0.5;
    const rPos = !r.neutral && r.score >= 0.5;
    if (rPos && !aPos) {
      ruleOnly++;
      if (a.positive) ruleOnlyTrue++;
    } else if (aPos && !rPos) {
      anchoredOnly++;
      if (a.positive) anchoredOnlyTrue++;
    } else if (aPos && rPos) {
      both++;
      if (a.positive) bothTrue++;
    }
  }
  return { ruleOnly, ruleOnlyTrue, anchoredOnly, anchoredOnlyTrue, both, bothTrue };
}
