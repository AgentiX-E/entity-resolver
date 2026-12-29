/**
 * The boundary gate: the one part of LLM reranking that measurement kept.
 *
 * Everything here is the survivor of three measured mistakes, and the comments
 * say which, because each one looked reasonable at the time.
 *
 * 1. **A fixed score band selects nothing.** The obvious design sends pairs to
 *    the model when their score falls in `[lo, hi]`. On Abt-Buy the posterior is
 *    bimodal — median 0.0038, the F1-optimal cut at 0.9437 — so a band of
 *    `[0.4, 0.8]` contains 0 of 400 pairs and the feature silently does nothing.
 *    The gate therefore selects the `pairsPerRun` weakest pairs *at or above* the
 *    decision threshold — the margin of the decision.
 *
 * 2. **Asking about the most confident pairs is not asking about errors.**
 *    Sorting by score and taking the head spends the budget where the lexical
 *    matcher is already right: measured +0.0034 F1, inside the noise.
 *
 * 3. **Substituting the model's score discards the calibrated one.** Gating
 *    ("does this pair belong at all") keeps the ranking of what survives;
 *    replacing puts a different scale on the same axis. Measured against a
 *    same-size re-cut of the base ranking, gating won by +9.9 / +12.6 / +3.7
 *    points on three runs; replacing lost to it.
 *
 * The asymmetry that makes this safe: a pair the model does not answer for is
 * *kept*. Neutral is 0.5, the gate threshold is 0.5, so an unparseable reply,
 * an open circuit or a provider failure never turns into a silent precision
 * claim. Precision is bought only where the model actually spoke.
 */

import type { ScoredPair } from '../types/core.js';
import type { ILogger } from '../interfaces/ILogger.js';
import { LLMError } from '../errors/hierarchy.js';
import { pairKey } from '../matching/sql-comparison.js';
import { scoreWithLLM } from '../llm/scorer.js';
import type { LLMProviderKind, LLMScorerResult, NeutralCause, PromptStyle } from '../llm/scorer.js';
import {
  acceptancePolicyOverrules,
  rejectionPolicyOverrules,
  type GatePolicy,
} from './gate-policy.js';

// ═══════════════════════════════════════════════════════════════
// Configuration
// ═══════════════════════════════════════════════════════════════

/** A verdict at or above this confirms a pair. */
export const GATE_THRESHOLD = 0.5;

/**
 * How many boundary pairs one run reads by default.
 *
 * The WDC Products multi-class grid measured the gain monotone through 400
 * pairs per cell under a 200,000-token ceiling (connected merge
 * +0.0180..+0.0320 at 200 and +0.0498..+0.0591 at 400, one-to-one merge
 * +0.0019..+0.0157, 399-599 tokens per pair). The OpenSanctions Pairs
 * analyst-judged split then measured the width past 400: 400 pairs under a
 * 400,000-token ceiling read 0.9602 best F1 (340 evaluated), while 800 pairs
 * under an 800,000-token ceiling evaluated all 800 and read **0.9685**
 * (P 0.9677 / R 0.9692, 582,132 + 50,536 tokens = $0.0957). The default
 * follows the top of that measured range.
 */
export const DEFAULT_PAIRS_PER_RUN = 800;

/**
 * Default total-token ceiling for one gated run (prompt + completion).
 *
 * 800,000 tokens covers the 800-pair width measured on OpenSanctions Pairs
 * (realized 632,668 tokens, $0.0957); tighter ceilings stop mid-boundary
 * (200,000 stopped at 195 pairs and 0.9484, 400,000 at 340 pairs and 0.9602),
 * so the ceiling is a real stop rather than a decoration.
 */
export const DEFAULT_GATE_TOKEN_BUDGET = 800_000;

/**
 * Where a confirmed below-threshold pair is lifted to.
 *
 * The gate above the threshold can only remove; a pair below it was already
 * cut, so no "remove" verdict can change a prediction there. A pair the model
 * confirms on the below side is a recovered false negative, and it only
 * changes the prediction if its score clears the cut: the decision boundary is
 * 0.5 probability = 0 bits, so one bit (2/3 probability) is the smallest
 * positive weight that turns it into a match without pretending the pair is a
 * near-certain duplicate. A pair that already weighed more keeps its weight.
 */
export const PROMOTED_WEIGHT_BITS = 1;
/** Probability matching {@link PROMOTED_WEIGHT_BITS} (2/3). */
export const PROMOTED_PROBABILITY = 2 / 3;

/**
 * Default verdict a below-threshold pair needs to be lifted (0.9).
 *
 * The below arm's confirmations were the least reliable decisions the gate
 * made: auditing the OpenSanctions Pairs runs, 10 of 14 promotions were false
 * on the `script_eval` split and 3 of 26 on the analyst split, while above-side
 * acceptances were under 1 % false. Only the top verdict decile (>= 0.9) was
 * reliably positive. Offline replay moved analyst 0.97304 -> 0.97352 and
 * `script_eval` 0.98173 -> 0.98441; runner cells at the same 1.6M budget then
 * read 0.9730 -> 0.9735 and 0.9836 -> 0.9844. The default is the measured
 * optimum; a config with a stricter `gateThreshold` keeps that threshold as the
 * floor.
 */
export const DEFAULT_PROMOTION_THRESHOLD = 0.9;

/**
 * Base posterior an above-margin rejection needs before the conflict-framed
 * re-ask reads it (0.999).
 *
 * Measured, not assumed: the labelled audit of the TGTM company board found 54
 * of the 60 rejected pairs with a base posterior of at least 0.999 are true
 * matches, while the same stratum held 2 true pairs of 41 on the OpenSanctions
 * analyst split. The floor targets that stratum and leaves every weaker
 * rejection alone, which is what makes the re-ask pay: on the runner it moved
 * TGTM 0.9194 -> 0.92375 accuracy, `script_eval` 0.9844 -> 0.9852 and analyst
 * 0.9728 -> 0.9730 at the same budget, while the floorless re-ask (0.999
 * removed) was negative on analyst.
 */
export const DEFAULT_SECOND_OPINION_BASE_FLOOR = 0.999;

/**
 * Base posterior an above-margin rejection needs before the independent
 * reviewer reads it (0.9).
 *
 * The conflict-framed second opinion shares the first pass's model, so its
 * blind spots are the first pass's blind spots; the audit's remaining error is
 * concentrated there — on the TGTM company board 72 of the 96 rejected true
 * matches sat below the 0.999 saturated stratum, many of them renamings the
 * similarity model itself had confidently rejected. A model from another
 * vendor does not inherit that prompt's failure mode. 0.9 keeps the review on
 * confident rejections (where the base ranking had real evidence) and leaves
 * the weak tail alone; pass 0 to review every above-margin rejection.
 */
export const DEFAULT_REVIEWER_BASE_FLOOR = 0.9;

/**
 * Room for a reasoning model to think and still emit its JSON.
 *
 * 200 tokens truncated `deepseek-reasoner` in 56% of replies, and a truncated
 * reply is not an abstention — it was being counted as one until the neutral
 * reasons were separated.
 */
export const DEFAULT_MAX_TOKENS_PER_PAIR = 900;

/**
 * Pairs per round trip. Five concurrent requests, then the next five: enough
 * parallelism to keep the connection busy, few enough to stay inside provider
 * rate limits without a retry storm.
 */
const REQUESTS_PER_BATCH = 5;

/** How the model's verdicts are applied to the base ranking. */
export type GateMode = 'gate' | 'replace';

/** What the gate needs, and nothing it can infer badly. */
export interface BoundaryGateConfig {
  /** API key for the provider. MUST be injected — never read from the environment. */
  readonly apiKey: string;
  /** Provider (default: the scorer's DeepSeek default). */
  readonly provider?: LLMProviderKind;
  /** Model name (default: the provider's chat model). */
  readonly model?: string;
  /** Base URL override for OpenAI-compatible gateways. */
  readonly apiBaseUrl?: string;
  /**
   * Framing of the gate's pair prompt (default: `'similarity'`, or `'anchored'`
   * when a non-empty `identityCard` is supplied and no style is named).
   *
   * `'anchored'` uses an identity card distilled by the design call as the
   * definition of a match, so the design step and the gate agree on what a
   * match is. `'conflict'` is the contradiction-detection framing. Both keep
   * the same numeric score contract as the default prompt.
   */
  readonly promptStyle?: PromptStyle;
  /** Identity card that anchors the `'anchored'` prompt style (required then). */
  readonly identityCard?: string;
  /**
   * Pairs read just *below* `threshold`, closest to the cut first (default: 0).
   *
   * The one-sided gate can only remove, and its pairs are already predicted
   * matches. A pair below the cut that the model confirms is a false negative
   * the one-sided boundary cannot see; this is the second half of the
   * boundary. Below pairs are read only after the above pairs, so a tight
   * budget still buys precision first, and a confirmed below pair is promoted
   * to {@link PROMOTED_WEIGHT_BITS} bits (2/3 probability) instead of dropped.
   * Zero keeps the measured one-sided behaviour bit-identical.
   */
  readonly belowPairs?: number;
  /**
   * Pairs read in the band beyond the margin (default: 0).
   *
   * The margin is the weakest `pairsPerRun` pairs above the cut, where the
   * model's rejections were nearly always right on OpenSanctions Pairs
   * (229 rejections, 3 true matches). Beyond that margin the base scores are
   * already confident and the same rejection rule starts to err against them:
   * widening the weak selection from 800 to 1,600 pairs read 800 more pairs,
   * rejected 68, and 36 of those rejections were true matches — 32 false
   * positives removed for 36 true matches lost, 0.9685 -> 0.9669. This band is
   * read with the stricter rule of `beyondRejectBelow` instead of the margin's
   * rule, after the margin and the below cut have had their turn. Zero keeps
   * the measured gate unchanged.
   */
  readonly beyondPairs?: number;
  /**
   * Verdict below which a beyond-margin pair is rejected (default: gateThreshold).
   *
   * A rejection in the beyond band only counts when the model was sure. A
   * verdict in `[beyondRejectBelow, gateThreshold)` is kept exactly as scored
   * and counted as `uncertain`, the same fail-open rule that protects a
   * neutral verdict: a dubious rejection must not silently drop a pair the
   * confident base ranking kept. Must lie in `[0, gateThreshold]`.
   */
  readonly beyondRejectBelow?: number;
  /**
   * Verdict at or above which a below-threshold pair is lifted
   * (default: max(gateThreshold, 0.9)).
   *
   * The below side recovers false negatives, and its confirmations are far less
   * reliable than the margin's: auditing the OpenSanctions Pairs runs, promoted
   * pairs were 3/26 false on the analyst split and 10/14 false on the
   * `script_eval` split, while acceptances on the above side were under 1%
   * false. Requiring a higher verdict to promote keeps only the confident
   * recoveries: offline replay on those audit rows moved the analyst split
   * 0.97304 -> 0.97352 and `script_eval` 0.98173 -> 0.98441 with 0.9 (the
   * runner then read 0.9730 -> 0.9735 and 0.9836 -> 0.9844 at the same 1.6M
   * budget), the same direction on both splits. Must lie in
   * `[gateThreshold, 1]`.
   */
  readonly promotionThreshold?: number;
  /**
   * Re-ask above-margin rejections with a conflict-detection prompt
   * (default: false).
   *
   * The gate's one remaining scored error is the above-margin rejection that
   * overrules a confident lexical match: the labelled audit of the TGTM
   * company board found 95 of 416 rejections were true matches with a base
   * posterior near 1, almost all given a verdict near 0. A verdict threshold
   * cannot separate them because the first prompt's "are these the same
   * entity?" framing is what is confidently wrong on that side. This option
   * re-asks only the rejected above-margin pairs with the conflict framing
   * (`promptStyle: 'conflict'`, the OpenSanctions Pairs Appendix C.1
   * contradiction-detection rule: the default is the same entity unless an
   * explicit conflict is found). A second opinion at or above
   * `secondOpinionThreshold` overrules the rejection and keeps the pair at the
   * base score it was scored with; anything else — including a neutral
   * reply — leaves the rejection standing. Costs one extra request per
   * rejected pair, inside the same token budget. Default false: an extra paid
   * read is an arm, not a shipped default, until the runner measures it.
   */
  readonly secondOpinion?: boolean;
  /**
   * Score a second opinion must reach to overrule a rejection
   * (default: gateThreshold).
   *
   * A neutral (0.5) second opinion never overrules: an unanswered re-ask
   * abstains, and the first pass's rejection stands. Must lie in [0, 1].
   */
  readonly secondOpinionThreshold?: number;
  /**
   * Only re-ask above-margin rejections whose base posterior is at or above
   * this floor (default: 0, every rejection).
   *
   * The labelled audit put the recoverable error in one stratum: on the TGTM
   * company board 54 of the 60 rejected pairs with a base posterior of at
   * least 0.999 are true matches, while the same stratum holds 2 true pairs
   * of 41 on the OpenSanctions analyst split. The floor therefore both
   * targets the re-read at the saturated stratum and caps its spend, since
   * only pairs at or above it are re-asked. Defaults to
   * `DEFAULT_SECOND_OPINION_BASE_FLOOR` (0.999); pass 0 to re-ask every
   * above-margin rejection. Must lie in [0, 1].
   */
  readonly secondOpinionBaseFloor?: number;
  /**
   * Re-ask above-margin rejections with an independent reviewer from another
   * vendor (default: false).
   *
   * The second opinion asks the same model a different question; the blind
   * spot it shares with the first pass stays. The reviewer is a different
   * vendor's model (default Zhipu GLM-4.7-Flash, free) answering the same
   * conflict-framed question, so a rejection survives only if two
   * independent models agree it stands. That costs one request per reviewed
   * rejection, inside the same token budget. Default false: an extra read is
   * an arm until the runner measures it.
   */
  readonly reviewer?: boolean;
  /** Provider of the independent reviewer (default: `'zhipu'`). */
  readonly reviewerProvider?: LLMProviderKind;
  /** Model of the independent reviewer (default: the provider's chat model). */
  readonly reviewerModel?: string;
  /** API key for the reviewer's provider. Required when `reviewer` is true. */
  readonly reviewerApiKey?: string;
  /** Base URL override for the reviewer's provider (never inherited from the first pass). */
  readonly reviewerBaseUrl?: string;
  /**
   * Score the reviewer must reach to overrule a rejection (default:
   * gateThreshold). A neutral (0.5) review abstains and the rejection stands.
   * Must lie in [0, 1].
   */
  readonly reviewerThreshold?: number;
  /**
   * Only review above-margin rejections whose base posterior is at or above
   * this floor (default: `DEFAULT_REVIEWER_BASE_FLOOR`, 0.9; 0 reviews every
   * rejection). Must lie in [0, 1].
   */
  readonly reviewerBaseFloor?: number;
  /**
   * Calibrated decision policy (default: none).
   *
   * A table fitted by `calibrateGatePolicy` from labelled audit rows: in each
   * base-posterior stratum it says whether an above-margin rejection is more
   * often wrong than right (the pair is kept instead, and the paid second
   * opinion is not spent on it), and in each verdict stratum whether an
   * acceptance is more often wrong than right (the pair is dropped). The
   * policy is a lookup at inference time: no label and no token is read. See
   * `gate-policy.ts` for the finite-sample bound behind each stratum.
   */
  readonly policy?: GatePolicy;
  /**
   * Pairs per prompt (default: 1).
   *
   * Forwarded to the scorer. One pair per request repeats the instruction for
   * every pair; a batched prompt pays it once per group. Measured, not assumed:
   * batching changes verdicts as well as cost, so 1 stays the default.
   */
  readonly pairsPerPrompt?: number;
  /**
   * Boundary pairs to read per run (default: 800).
   *
   * This is the cost dial. Cost is linear in it — 800 pairs measured 582K-633K
   * prompt tokens and $0.096 on the OpenSanctions analyst split — and the F1
   * return stayed positive at 800 and turned negative at 1,600 (a wider margin
   * starts rejecting true matches), so the default sits on the measured
   * optimum. Pair it with `tokenBudget` when the provider bill must be bounded.
   */
  readonly pairsPerRun?: number;
  /**
   * Completion token ceiling per pair (default: 900).
   *
   * A single-pair request gets exactly this cap; a batched prompt carrying
   * `pairsPerPrompt` pairs gets one cap per pair so a group cannot truncate
   * its JSON array down to a single-pair budget.
   */
  readonly maxTokensPerPair?: number;
  /**
   * Hard ceiling on total tokens (prompt + completion) for the whole run.
   *
   * When a batch would exceed it, the run stops and the remaining pairs keep
   * their lexical scores. A budget that is only a hope is not a budget; this one
   * is checked between round trips, so the overshoot is at most one batch.
   */
  readonly tokenBudget?: number;
  /** How to apply verdicts (default: 'gate'). */
  readonly mode?: GateMode;
  /** Verdict at or above this confirms a pair (default: 0.5). */
  readonly gateThreshold?: number;
  /** Retries per pair on a transient failure (default: the scorer's 3). */
  readonly maxRetries?: number;
  /** Base backoff in ms (default: the scorer's 1000). */
  readonly retryBaseMs?: number;
  /**
   * Consecutive failures that open the breaker (default: the scorer's 5).
   *
   * Lower values fail faster, which is what a budgeted run wants: a provider
   * outage should end the gate, not spend the budget on 429s.
   */
  readonly circuitBreakerThreshold?: number;
}

// ═══════════════════════════════════════════════════════════════
// Report — the run's cost and its decisions, in one object
// ═══════════════════════════════════════════════════════════════

/** What one gate run cost and decided. Mirrors the benchmark's accounting. */
export interface BoundaryGateReport {
  readonly mode: GateMode;
  /** Decision threshold the boundary was drawn around. */
  readonly threshold: number;
  /** Pairs requested per run. */
  readonly pairsPerRun: number;
  /** Pairs actually sent to the model. */
  readonly evaluated: number;
  /** Verdict confirming a pair. */
  readonly accepted: number;
  /** Verdicts rejecting a pair — the only source of precision here. */
  readonly rejected: number;
  /** Below-threshold pairs requested with `belowPairs` (0 when one-sided). */
  readonly belowPairs: number;
  /** Below-threshold pairs actually sent to the model. */
  readonly belowEvaluated: number;
  /** Below-threshold pairs the model confirmed at least at `promotionThreshold` and lifted over the cut. */
  readonly promoted: number;
  /** Verdict a below-threshold pair needed to be lifted (mirrors the config). */
  readonly promotionThreshold: number;
  /** Beyond-margin pairs requested with `beyondPairs` (0 when not requested). */
  readonly beyondPairs: number;
  /** Beyond-margin pairs actually sent to the model. */
  readonly beyondEvaluated: number;
  /** Beyond-margin verdicts that leaned non-match but not below `beyondRejectBelow`; kept. */
  readonly uncertain: number;
  /** Verdicts that decided nothing; these pairs were kept. */
  readonly neutral: number;
  /** Above-margin rejections re-asked with the conflict prompt (0 when off). */
  readonly secondOpinionEvaluated: number;
  /** Re-asked rejections the second opinion overruled and kept (0 when off). */
  readonly secondOpinionRecovered: number;
  /** Score a second opinion needed to overrule a rejection. */
  readonly secondOpinionThreshold: number;
  /** Base posterior an above-margin rejection needed to be re-asked. */
  readonly secondOpinionBaseFloor: number;
  /**
   * Neutral second opinions, split by why the model did not answer.
   *
   * A neutral re-ask abstains and leaves the rejection standing; without the
   * split a failed request and an admitted ambiguity read the same in the
   * report. `secondOpinionEvaluated - secondOpinionRecovered` includes both
   * neutral answers and confident rejections; these four count only the
   * abstentions, and their sum is the neutral re-asks.
   */
  readonly secondOpinionUnparseable: number;
  readonly secondOpinionCircuitOpen: number;
  readonly secondOpinionRequestFailed: number;
  readonly secondOpinionDeclined: number;
  /** Above-margin rejections sent to the independent reviewer (0 when off). */
  readonly reviewerEvaluated: number;
  /** Rejections the independent reviewer overruled and kept (0 when off). */
  readonly reviewerRecovered: number;
  /** Score the independent reviewer needed to overrule a rejection. */
  readonly reviewerThreshold: number;
  /** Base posterior a rejection needed before the independent reviewer read it. */
  readonly reviewerBaseFloor: number;
  /** Neutral reviewer answers, split by cause (same accounting as the second opinion). */
  readonly reviewerUnparseable: number;
  readonly reviewerCircuitOpen: number;
  readonly reviewerRequestFailed: number;
  readonly reviewerDeclined: number;
  /** Above-margin rejections overruled by the calibrated policy (0 when none). */
  readonly policyOverruledRejections: number;
  /** Above-margin acceptances overruled by the calibrated policy (0 when none). */
  readonly policyOverruledAcceptances: number;
  readonly unparseable: number;
  readonly circuitOpen: number;
  readonly requestFailed: number;
  readonly declined: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
  /** True when `tokenBudget` stopped the run before the boundary was exhausted. */
  readonly stoppedForBudget: boolean;
}

/**
 * What the second opinion said about one above-margin rejection.
 *
 * The first pass rejected the pair; this is the conflict-framed re-ask of that
 * same pair. `recovered` means the re-ask overruled the rejection and the pair
 * was kept exactly as the base scorer ranked it.
 */
export interface GateSecondOpinion {
  readonly key: string;
  /** Score from the conflict-framed prompt, on the same 0-1 axis. */
  readonly score: number;
  /** True when the score overruled the rejection. */
  readonly recovered: boolean;
  /** Present only on a neutral answer — why the model did not answer. */
  readonly cause?: NeutralCause;
}

/**
 * What the independent reviewer said about one above-margin rejection.
 *
 * Same shape as {@link GateSecondOpinion}: the first pass rejected the pair
 * and a model from another vendor answered the conflict-framed question. The
 * score lives on the same 0-1 axis; `recovered` means it overruled the
 * rejection and the pair was kept as the base scorer ranked it.
 */
export interface GateReviewerOpinion {
  readonly key: string;
  /** Score from the reviewer's conflict-framed prompt, on the same 0-1 axis. */
  readonly score: number;
  /** True when the score overruled the rejection. */
  readonly recovered: boolean;
  /** Present only on a neutral answer — why the model did not answer. */
  readonly cause?: NeutralCause;
}

/** The pairs after the gate, and the run that decided them. */
export interface BoundaryGateOutcome {
  readonly pairs: readonly ScoredPair[];
  readonly report: BoundaryGateReport;
  /**
   * Every verdict the run obtained, in read order.
   *
   * The report is the tally; this is the evidence behind it. Callers that
   * audit a run (why a true match was dropped, how verdicts are calibrated by
   * side) need the per-pair verdict and not only the counts, and a run that
   * asked a paid provider cannot be replayed for free.
   */
  readonly verdicts: readonly GateVerdict[];
  /** The conflict-framed re-asks of above-margin rejections (empty when off). */
  readonly secondOpinions: readonly GateSecondOpinion[];
  /** The independent reviewer's answers about above-margin rejections (empty when off). */
  readonly reviewerOpinions: readonly GateReviewerOpinion[];
}

// ═══════════════════════════════════════════════════════════════
// Selection — the boundary is where the decision is
// ═══════════════════════════════════════════════════════════════

/** The score a pair is ranked by: the calibrated posterior when present. */
export function pairScore(pair: ScoredPair): number {
  return pair.probability ?? pair.score;
}

/** Stable identity of a pair, for joining verdicts back to scores. */
function keyOf(pair: ScoredPair): string {
  return pairKey(pair.leftId, pair.rightId);
}

/**
 * Tie-break on the pair key, so two runs over the same pairs read the same
 * pairs — without it, a rerun costing real tokens could not be compared to the
 * last one.
 *
 * Spaceship without a third arm: the keys are unique, so an explicit "equal"
 * case would be a branch no input can reach.
 */
function byKey(a: ScoredPair, b: ScoredPair): number {
  const ka = keyOf(a);
  const kb = keyOf(b);
  return (ka > kb ? 1 : 0) - (ka < kb ? 1 : 0);
}

/** Weakest first — the order the margin and the beyond band are read in. */
function byScoreAscending(a: ScoredPair, b: ScoredPair): number {
  const delta = pairScore(a) - pairScore(b);
  return delta !== 0 ? delta : byKey(a, b);
}

/** Strongest first — the order the below cut is read in. */
function byScoreDescending(a: ScoredPair, b: ScoredPair): number {
  const delta = pairScore(b) - pairScore(a);
  return delta !== 0 ? delta : byKey(a, b);
}

/**
 * The `pairsPerRun` weakest pairs at or above `threshold` — the margin of the
 * decision.
 *
 * One-sided, and the asymmetry is the point. The gate can only remove, and a
 * pair below the threshold is already not a match, so a verdict about it cannot
 * change the clustering. Spending half the budget there is spending it on
 * no-ops: on Amazon-Google the two-sided rule removed 455 pairs below the
 * operator's cut and left the result byte-identical.
 *
 * Distance to the threshold, not membership in a band: the band depends on the
 * score distribution, which is per dataset and which the caller does not know.
 */
export function selectBoundaryPairs(
  pairs: readonly ScoredPair[],
  threshold: number,
  pairsPerRun: number,
): ScoredPair[] {
  if (pairsPerRun <= 0) return [];
  const accepted = pairs.filter((pair) => pairScore(pair) >= threshold);
  return [...accepted].sort(byScoreAscending).slice(0, pairsPerRun);
}

/**
 * The `pairsPerRun` strongest pairs strictly below `threshold` — the other half
 * of the boundary.
 *
 * Closest to the cut first, mirroring `selectBoundaryPairs`: a pair far below
 * the threshold is a clear non-match and reading it would change nothing.
 */
export function selectBelowBoundaryPairs(
  pairs: readonly ScoredPair[],
  threshold: number,
  pairsPerRun: number,
): ScoredPair[] {
  if (pairsPerRun <= 0) return [];
  const below = pairs.filter((pair) => pairScore(pair) < threshold);
  return [...below].sort(byScoreDescending).slice(0, pairsPerRun);
}

/**
 * The `beyondPairs` pairs that come right after the margin, in the same
 * ascending order.
 *
 * The margin is the weakest `pairsPerRun` pairs above the threshold; this band
 * continues the same sweep into stronger pairs without widening the margin's
 * rejection rule.
 */
export function selectBeyondBoundaryPairs(
  pairs: readonly ScoredPair[],
  threshold: number,
  marginPairs: number,
  beyondPairs: number,
): ScoredPair[] {
  if (beyondPairs <= 0) return [];
  const above = pairs.filter((pair) => pairScore(pair) >= threshold);
  const start = Math.max(0, marginPairs);
  return [...above].sort(byScoreAscending).slice(start, start + beyondPairs);
}

// ═══════════════════════════════════════════════════════════════
// Applying verdicts
// ═══════════════════════════════════════════════════════════════

/** A pair and what the model said about it. */
export interface GateVerdict {
  readonly key: string;
  readonly score: number;
  /**
   * Which side of the threshold the verdict answers for.
   *
   * Absent means `above`: the original one-sided gate, where an accepted
   * verdict keeps the pair and a rejected one drops it. `below` is the
   * recall half — a rejected or neutral verdict leaves the pair cut, and an
   * accepted verdict lifts it over the boundary. `beyond` is the band past the
   * margin, where a rejection only counts below `beyondRejectBelow` and an
   * unsure one is kept as `uncertain`.
   */
  readonly side?: 'above' | 'below' | 'beyond';
  /** Present only on a neutral verdict — why the model did not answer. */
  readonly cause?: NeutralCause;
}

/**
 * Lift a confirmed below-threshold pair over the decision boundary.
 *
 * The weight is raised to the promotion floor (one bit, 2/3 probability) and
 * the probability follows; a pair whose own weight already clears the floor
 * keeps it. `gateThreshold` is a floor of its own: a caller that asked the
 * model for more confidence must still see the promoted pair above the cut it
 * is answering for.
 */
function promotePair(pair: ScoredPair, gateThreshold: number): ScoredPair {
  const probability = Math.max(PROMOTED_PROBABILITY, Math.min(gateThreshold, 1));
  const bits =
    probability < 1
      ? Math.max(PROMOTED_WEIGHT_BITS, Math.log2(probability / (1 - probability)))
      : PROMOTED_WEIGHT_BITS;
  return {
    ...pair,
    score: probability,
    probability,
    ...(pair.weight === undefined ? {} : { weight: Math.max(pair.weight, bits) }),
  };
}

/** A verdict this module produced; neutral ones always carry a cause. */
interface CountedVerdict extends GateVerdict {
  readonly cause?: NeutralCause;
}

/**
 * Apply verdicts to the ranking.
 *
 * `gate` drops pairs the model rejected and leaves every survivor's score
 * untouched, so the ordering the Fellegi-Sunter model produced survives the
 * gate. `replace` writes the model's score into the pair; it is kept for
 * ablation, not recommended — it discards the calibration and the measured
 * gain it appears to produce is re-thresholding in disguise.
 *
 * A pair with no verdict — outside the boundary, or skipped for budget — is
 * returned unchanged in both modes.
 *
 * A neutral verdict (exactly `GATE_THRESHOLD`, the scorer's abstention) is kept
 * even when `gateThreshold` is set higher: the model did not reject the pair, it
 * failed to answer, and an unanswered pair must not silently lose recall.
 *
 * A beyond-margin pair is dropped only when its verdict is below
 * `beyondRejectBelow`; a verdict in `[beyondRejectBelow, gateThreshold)` is a
 * rejection the model was not sure of, and the pair is kept as scored.
 *
 * A below-threshold pair is lifted only when its verdict reaches
 * `promotionThreshold`; a confirmation in `[gateThreshold, promotionThreshold)`
 * leaves it cut, because those confirmations measured mostly false.
 *
 * An above-margin rejection a second opinion recovered is kept at its base
 * score: the conflict-framed re-ask overruled the first verdict, and the gate
 * never rewrites a survivor's score.
 *
 * A calibrated policy can overrule either side: a rejection whose base lies in
 * a stratum the audit does not trust is kept exactly as scored, and an
 * acceptance whose verdict lies in a stratum the audit does not trust is
 * dropped like a rejection. The policy is a lookup — no score changes.
 */
export function applyGate(
  pairs: readonly ScoredPair[],
  verdicts: readonly GateVerdict[],
  mode: GateMode = 'gate',
  gateThreshold: number = GATE_THRESHOLD,
  beyondRejectBelow: number = gateThreshold,
  promotionThreshold: number = Math.max(gateThreshold, DEFAULT_PROMOTION_THRESHOLD),
  secondOpinions: readonly GateSecondOpinion[] = [],
  policy?: GatePolicy,
  reviewerOpinions: readonly GateReviewerOpinion[] = [],
): ScoredPair[] {
  const byKey = new Map<string, number>();
  const sideOf = new Map<string, 'above' | 'below' | 'beyond' | undefined>();
  for (const verdict of verdicts) {
    byKey.set(verdict.key, verdict.score);
    sideOf.set(verdict.key, verdict.side);
  }
  const recovered = new Set<string>();
  for (const opinion of secondOpinions) {
    if (opinion.recovered) recovered.add(opinion.key);
  }
  for (const opinion of reviewerOpinions) {
    if (opinion.recovered) recovered.add(opinion.key);
  }

  const out: ScoredPair[] = [];
  for (const pair of pairs) {
    const verdict = byKey.get(keyOf(pair));
    if (verdict === undefined) {
      out.push(pair);
      continue;
    }
    if (mode === 'replace') {
      out.push({ ...pair, score: verdict, probability: verdict });
      continue;
    }
    const side = sideOf.get(keyOf(pair));
    if (side === 'below') {
      // The below half of the boundary: the pair is already cut, so only a
      // confident confirmation changes anything — it lifts the pair over the
      // boundary.
      if (verdict >= promotionThreshold && verdict !== GATE_THRESHOLD) {
        out.push(promotePair(pair, gateThreshold));
      } else {
        out.push(pair);
      }
      continue;
    }
    if (verdict === GATE_THRESHOLD) {
      out.push(pair);
      continue;
    }
    if (verdict >= gateThreshold) {
      // A calibrated policy may overrule an acceptance the audit does not
      // trust; the pair is then dropped like a rejection.
      if (acceptancePolicyOverrules(policy, verdict)) continue;
      out.push(pair);
      continue;
    }
    // A second opinion that overruled an above-margin rejection keeps the
    // pair; the gate leaves the survivor's score as the base scorer ranked it.
    if (side !== 'beyond' && recovered.has(keyOf(pair))) {
      out.push(pair);
      continue;
    }
    // A calibrated policy that does not trust rejections in this base stratum
    // keeps the pair as the base scorer ranked it.
    if (side !== 'beyond' && rejectionPolicyOverrules(policy, pairScore(pair))) {
      out.push(pair);
      continue;
    }
    // A rejection beyond the margin counts only when the model was sure.
    if (side === 'beyond' && verdict >= beyondRejectBelow) out.push(pair);
  }
  return out;
}

// ═══════════════════════════════════════════════════════════════
// Attribution — a failure is not an abstention
// ═══════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════
// The run
// ═══════════════════════════════════════════════════════════════

function emptyReport(config: BoundaryGateConfig, threshold: number): BoundaryGateReport {
  return {
    mode: config.mode ?? 'gate',
    threshold,
    pairsPerRun: config.pairsPerRun ?? DEFAULT_PAIRS_PER_RUN,
    evaluated: 0,
    accepted: 0,
    rejected: 0,
    belowPairs: config.belowPairs ?? 0,
    belowEvaluated: 0,
    promoted: 0,
    promotionThreshold:
      config.promotionThreshold ??
      Math.max(config.gateThreshold ?? GATE_THRESHOLD, DEFAULT_PROMOTION_THRESHOLD),
    beyondPairs: config.beyondPairs ?? 0,
    beyondEvaluated: 0,
    uncertain: 0,
    neutral: 0,
    secondOpinionEvaluated: 0,
    secondOpinionRecovered: 0,
    secondOpinionThreshold: config.secondOpinionThreshold ?? config.gateThreshold ?? GATE_THRESHOLD,
    secondOpinionBaseFloor: config.secondOpinionBaseFloor ?? DEFAULT_SECOND_OPINION_BASE_FLOOR,
    secondOpinionUnparseable: 0,
    secondOpinionCircuitOpen: 0,
    secondOpinionRequestFailed: 0,
    secondOpinionDeclined: 0,
    reviewerEvaluated: 0,
    reviewerRecovered: 0,
    reviewerThreshold: config.reviewerThreshold ?? config.gateThreshold ?? GATE_THRESHOLD,
    reviewerBaseFloor: config.reviewerBaseFloor ?? DEFAULT_REVIEWER_BASE_FLOOR,
    reviewerUnparseable: 0,
    reviewerCircuitOpen: 0,
    reviewerRequestFailed: 0,
    reviewerDeclined: 0,
    policyOverruledRejections: 0,
    policyOverruledAcceptances: 0,
    unparseable: 0,
    circuitOpen: 0,
    requestFailed: 0,
    declined: 0,
    promptTokens: 0,
    completionTokens: 0,
    costUSD: 0,
    stoppedForBudget: false,
  };
}

/**
 * The record pools a gate reads.
 *
 * Deduplication has one pool and both ids index it. Linkage has two, and each
 * side's ids are pool-local — the scorer indexes records with `records[id]`, so
 * the right pool is appended and its ids rebased before prompting, then mapped
 * back. That rebase is the one piece of arithmetic the benchmark used to measure
 * every linkage number, so it lives here rather than in each caller.
 */
export interface GatePools {
  readonly left: readonly Record<string, unknown>[];
  /** Omitted for dedupe, where the right side is the left side. */
  readonly right?: readonly Record<string, unknown>[];
}

/**
 * Read the boundary and apply the verdicts.
 *
 * The run is fail-open by construction: a provider error stops the loop and the
 * pairs that were not read keep their lexical scores. A gate that can abort a
 * pipeline is not worth the precision it buys.
 */
export async function runBoundaryGate(
  pairs: readonly ScoredPair[],
  pools: GatePools,
  config: BoundaryGateConfig,
  threshold: number,
  logger?: ILogger,
): Promise<BoundaryGateOutcome> {
  const mode = config.mode ?? 'gate';
  const gateThreshold = config.gateThreshold ?? GATE_THRESHOLD;
  const beyondRejectBelow = config.beyondRejectBelow ?? gateThreshold;
  const promotionThreshold =
    config.promotionThreshold ?? Math.max(gateThreshold, DEFAULT_PROMOTION_THRESHOLD);
  const secondOpinion = config.secondOpinion === true;
  const secondOpinionThreshold = config.secondOpinionThreshold ?? gateThreshold;
  const secondOpinionBaseFloor = config.secondOpinionBaseFloor ?? DEFAULT_SECOND_OPINION_BASE_FLOOR;
  const reviewer = config.reviewer === true;
  const reviewerThreshold = config.reviewerThreshold ?? gateThreshold;
  const reviewerBaseFloor = config.reviewerBaseFloor ?? DEFAULT_REVIEWER_BASE_FLOOR;
  const reviewerProvider: LLMProviderKind = config.reviewerProvider ?? 'zhipu';
  const reviewerApiKey = config.reviewerApiKey ?? '';
  const pairsPerRun = config.pairsPerRun ?? DEFAULT_PAIRS_PER_RUN;
  const pairsPerPrompt = config.pairsPerPrompt ?? 1;
  const empty = emptyReport(config, threshold);

  if (!config.apiKey) {
    throw new LLMError('BoundaryGateConfig.apiKey is required for boundary gating');
  }
  if (
    config.promptStyle === 'anchored' &&
    (config.identityCard === undefined || config.identityCard.trim().length === 0)
  ) {
    throw new LLMError(
      "BoundaryGateConfig.identityCard is required for the 'anchored' prompt style",
    );
  }
  if (!Number.isInteger(pairsPerPrompt) || pairsPerPrompt < 1) {
    throw new LLMError(
      `BoundaryGateConfig.pairsPerPrompt must be a positive integer, got ${pairsPerPrompt}`,
    );
  }
  // A rejection confidence above the confirmation threshold would reject pairs
  // the gate accepts, so the value is rejected rather than clamped: a typo
  // must not silently change which side of the cut a pair lands on.
  if (
    !Number.isFinite(beyondRejectBelow) ||
    beyondRejectBelow < 0 ||
    beyondRejectBelow > gateThreshold
  ) {
    throw new LLMError(
      `BoundaryGateConfig.beyondRejectBelow must lie in [0, gateThreshold=${gateThreshold}], got ${beyondRejectBelow}`,
    );
  }
  // A promotion threshold below the confirmation threshold would lift pairs the
  // gate itself rejects, and above 1 would lift nothing: reject both rather
  // than clamp, for the same reason as `beyondRejectBelow`.
  if (
    !Number.isFinite(promotionThreshold) ||
    promotionThreshold < gateThreshold ||
    promotionThreshold > 1
  ) {
    throw new LLMError(
      `BoundaryGateConfig.promotionThreshold must lie in [gateThreshold=${gateThreshold}, 1], got ${promotionThreshold}`,
    );
  }
  // A second-opinion threshold outside [0, 1] would either reject every re-ask
  // or recover every one: reject the typo rather than clamp it.
  if (
    !Number.isFinite(secondOpinionThreshold) ||
    secondOpinionThreshold < 0 ||
    secondOpinionThreshold > 1
  ) {
    throw new LLMError(
      `BoundaryGateConfig.secondOpinionThreshold must lie in [0, 1], got ${secondOpinionThreshold}`,
    );
  }
  // A floor outside [0, 1] would either skip every rejection or re-ask pairs
  // outside the above side: reject the typo rather than clamp it.
  if (
    !Number.isFinite(secondOpinionBaseFloor) ||
    secondOpinionBaseFloor < 0 ||
    secondOpinionBaseFloor > 1
  ) {
    throw new LLMError(
      `BoundaryGateConfig.secondOpinionBaseFloor must lie in [0, 1], got ${secondOpinionBaseFloor}`,
    );
  }
  // The reviewer's threshold and floor carry the same [0, 1] contract as the
  // second opinion's: a value outside it is a typo, not a clamping request.
  if (!Number.isFinite(reviewerThreshold) || reviewerThreshold < 0 || reviewerThreshold > 1) {
    throw new LLMError(
      `BoundaryGateConfig.reviewerThreshold must lie in [0, 1], got ${reviewerThreshold}`,
    );
  }
  if (!Number.isFinite(reviewerBaseFloor) || reviewerBaseFloor < 0 || reviewerBaseFloor > 1) {
    throw new LLMError(
      `BoundaryGateConfig.reviewerBaseFloor must lie in [0, 1], got ${reviewerBaseFloor}`,
    );
  }
  // An enabled reviewer without its own key would silently authenticate the
  // other vendor with the first pass's key (or send an empty bearer token).
  if (reviewer && reviewerApiKey.length === 0) {
    throw new LLMError('BoundaryGateConfig.reviewerApiKey is required when reviewer is enabled');
  }
  // Independence is the point of the arm: the same provider is the
  // conflict-framed second opinion under another name, not a second vendor.
  if (reviewer && reviewerProvider === (config.provider ?? 'deepseek')) {
    throw new LLMError(
      `BoundaryGateConfig.reviewerProvider must differ from the first pass (${reviewerProvider})`,
    );
  }
  if (pairsPerRun <= 0) {
    return { pairs, report: empty, verdicts: [], secondOpinions: [], reviewerOpinions: [] };
  }

  const selectedAbove = selectBoundaryPairs(pairs, threshold, pairsPerRun);
  const belowRequested = config.belowPairs ?? 0;
  const selectedBelow =
    belowRequested > 0 ? selectBelowBoundaryPairs(pairs, threshold, belowRequested) : [];
  const beyondRequested = config.beyondPairs ?? 0;
  const selectedBeyond =
    beyondRequested > 0
      ? selectBeyondBoundaryPairs(pairs, threshold, pairsPerRun, beyondRequested)
      : [];
  // The margin first, then the below cut, then the beyond band: a tight budget
  // buys precision, then recall, and only then the band where rejections are a
  // coin flip.
  const selected = [...selectedAbove, ...selectedBelow, ...selectedBeyond];
  if (selected.length === 0) {
    return { pairs, report: empty, verdicts: [], secondOpinions: [], reviewerOpinions: [] };
  }
  const sideOfKey = new Map<string, 'below' | 'beyond'>();
  for (const pair of selectedBelow) sideOfKey.set(keyOf(pair), 'below');
  for (const pair of selectedBeyond) sideOfKey.set(keyOf(pair), 'beyond');

  const right = pools.right;
  const offset = right === undefined ? 0 : pools.left.length;
  const promptRecords = right === undefined ? pools.left : [...pools.left, ...right];
  // Right-hand ids are shifted into the appended pool; the shift is undone on
  // the way back so verdicts land on the caller's own id space.
  const promptPairs =
    offset === 0 ? selected : selected.map((pair) => ({ ...pair, rightId: pair.rightId + offset }));

  const verdicts: CountedVerdict[] = [];
  let promptTokens = 0;
  let completionTokens = 0;
  let costUSD = 0;
  let evaluated = 0;
  let stoppedForBudget = false;

  const scorerConfig = {
    apiKey: config.apiKey,
    // The cap is per pair: a prompt carrying several pairs may write one
    // entry per pair, so its ceiling scales with the group size instead of
    // truncating a batched JSON array back to a single-pair budget.
    maxTokens: (config.maxTokensPerPair ?? DEFAULT_MAX_TOKENS_PER_PAIR) * pairsPerPrompt,
    ...(config.provider === undefined ? {} : { provider: config.provider }),
    ...(config.model === undefined ? {} : { model: config.model }),
    ...(config.apiBaseUrl === undefined ? {} : { apiBaseUrl: config.apiBaseUrl }),
    ...(config.maxRetries === undefined ? {} : { maxRetries: config.maxRetries }),
    ...(config.retryBaseMs === undefined ? {} : { retryBaseMs: config.retryBaseMs }),
    ...(config.circuitBreakerThreshold === undefined
      ? {}
      : { circuitBreakerThreshold: config.circuitBreakerThreshold }),
    ...(config.pairsPerPrompt === undefined ? {} : { pairsPerPrompt: config.pairsPerPrompt }),
    ...(config.promptStyle === undefined ? {} : { promptStyle: config.promptStyle }),
    ...(config.identityCard === undefined ? {} : { identityCard: config.identityCard }),
  };

  for (let start = 0; start < promptPairs.length; start += REQUESTS_PER_BATCH) {
    if (config.tokenBudget !== undefined && promptTokens + completionTokens >= config.tokenBudget) {
      stoppedForBudget = true;
      break;
    }

    const batch = promptPairs.slice(start, start + REQUESTS_PER_BATCH);
    let results: LLMScorerResult[];
    try {
      results = await scoreWithLLM(batch, promptRecords, scorerConfig, logger);
    } catch (err: unknown) {
      // A misconfigured provider or a missing key throws before the first
      // request; stopping here leaves every unread pair at its lexical score.
      logger?.warn('Boundary gate stopped on a provider error', {
        operation: 'runBoundaryGate',
        readSoFar: evaluated,
        // `String` rather than a type test: the gate only reaches this for
        // errors it did not construct, and a log field need not be typed.
        cause: String(err),
      });
      break;
    }

    for (const result of results) {
      const key = `${result.leftId}:${result.rightId - offset}`;
      const neutral = result.llmScore === GATE_THRESHOLD;
      verdicts.push({
        key,
        score: result.llmScore,
        side: sideOfKey.get(key) ?? 'above',
        // Only a neutral verdict carries a cause: the scorer states it, and a
        // parsed 0.5 with no stated cause is the model's own decline. A
        // deciding verdict has no failure to explain.
        ...(neutral ? { cause: result.neutralCause ?? 'declined' } : {}),
      });
      if (result.cost !== undefined) {
        promptTokens += result.cost.promptTokens;
        completionTokens += result.cost.completionTokens;
        costUSD += result.cost.costUSD;
      }
    }
    evaluated += results.length;
  }

  // Calibrated policy: a table fitted from labelled audit rows says whether
  // the model's decision in a stratum is more often wrong than right. The
  // tally walks the pairs the run actually read (a pair left unread by the
  // budget has no decision to overrule), and `applyGate` decides with the same
  // table.
  const policy = config.policy;
  let policyOverruledRejections = 0;
  let policyOverruledAcceptances = 0;
  if (policy !== undefined) {
    const verdictByKey = new Map(verdicts.map((verdict) => [verdict.key, verdict]));
    for (const pair of promptPairs) {
      // `promptPairs` carry right ids shifted into the appended pool; the
      // verdict keys are in the caller's id space.
      const verdict = verdictByKey.get(`${pair.leftId}:${pair.rightId - offset}`);
      if (verdict === undefined) continue;
      if (verdict.side !== 'above' || verdict.score === GATE_THRESHOLD) continue;
      if (verdict.score < gateThreshold) {
        if (rejectionPolicyOverrules(policy, pairScore(pair))) policyOverruledRejections++;
      } else if (acceptancePolicyOverrules(policy, verdict.score)) {
        policyOverruledAcceptances++;
      }
    }
  }

  // Independent reviewer: the same conflict-framed question asked of another
  // vendor's model. It runs before the same-model second opinion because it
  // is the cheaper, independent read where both are enabled: a rejection it
  // recovers is kept and the paid re-ask is not spent on it.
  const rejectedAbove = new Set(
    verdicts
      .filter((v) => v.side === 'above' && v.score !== GATE_THRESHOLD && v.score < gateThreshold)
      .map((v) => v.key),
  );
  const promptKey = (pair: ScoredPair): string => `${pair.leftId}:${pair.rightId - offset}`;
  const toReviewBy = (floor: number, skip: ReadonlySet<string> = new Set()): ScoredPair[] =>
    promptPairs.filter(
      (pair) =>
        rejectedAbove.has(promptKey(pair)) &&
        !skip.has(promptKey(pair)) &&
        !rejectionPolicyOverrules(policy, pairScore(pair)) &&
        pairScore(pair) >= floor,
    );
  const reviewerOpinions: GateReviewerOpinion[] = [];
  if (reviewer) {
    const toReview = toReviewBy(reviewerBaseFloor);
    const reviewerScorerConfig = {
      apiKey: reviewerApiKey,
      provider: reviewerProvider,
      promptStyle: 'conflict' as const,
      maxTokens: scorerConfig.maxTokens,
      ...(config.reviewerModel === undefined ? {} : { model: config.reviewerModel }),
      ...(config.reviewerBaseUrl === undefined ? {} : { apiBaseUrl: config.reviewerBaseUrl }),
      ...(config.maxRetries === undefined ? {} : { maxRetries: config.maxRetries }),
      ...(config.retryBaseMs === undefined ? {} : { retryBaseMs: config.retryBaseMs }),
      ...(config.circuitBreakerThreshold === undefined
        ? {}
        : { circuitBreakerThreshold: config.circuitBreakerThreshold }),
      ...(config.pairsPerPrompt === undefined ? {} : { pairsPerPrompt: config.pairsPerPrompt }),
    };
    for (let start = 0; start < toReview.length; start += REQUESTS_PER_BATCH) {
      if (
        config.tokenBudget !== undefined &&
        promptTokens + completionTokens >= config.tokenBudget
      ) {
        stoppedForBudget = true;
        break;
      }
      const batch = toReview.slice(start, start + REQUESTS_PER_BATCH);
      // Provider failures come back per request as neutral verdicts (which
      // leave the rejection standing); a configuration error would have
      // thrown in the first pass, so there is no separate fail-open path.
      const results = await scoreWithLLM(batch, promptRecords, reviewerScorerConfig, logger);
      for (const result of results) {
        const score = result.llmScore;
        const neutral = score === GATE_THRESHOLD;
        reviewerOpinions.push({
          key: `${result.leftId}:${result.rightId - offset}`,
          score,
          // A neutral review abstains: the first rejection stands.
          recovered: score !== GATE_THRESHOLD && score >= reviewerThreshold,
          ...(neutral ? { cause: result.neutralCause ?? 'declined' } : {}),
        });
        if (result.cost !== undefined) {
          promptTokens += result.cost.promptTokens;
          completionTokens += result.cost.completionTokens;
          costUSD += result.cost.costUSD;
        }
      }
    }
  }
  const reviewerRecovered = new Set(
    reviewerOpinions.filter((opinion) => opinion.recovered).map((opinion) => opinion.key),
  );

  // Second opinion: re-ask only the above-margin rejections, with the
  // conflict-framed prompt. It reads a different question, not more of the
  // same one: the audit put the remaining error in confident rejections of
  // strong lexical matches, where the similarity framing itself is what is
  // confidently wrong. A neutral or low re-ask leaves the rejection standing.
  const secondOpinions: GateSecondOpinion[] = [];
  if (secondOpinion) {
    const toReview = toReviewBy(secondOpinionBaseFloor, reviewerRecovered);
    for (let start = 0; start < toReview.length; start += REQUESTS_PER_BATCH) {
      if (
        config.tokenBudget !== undefined &&
        promptTokens + completionTokens >= config.tokenBudget
      ) {
        stoppedForBudget = true;
        break;
      }
      const batch = toReview.slice(start, start + REQUESTS_PER_BATCH);
      // The scorer already neutralises provider failures per request (a failed
      // re-ask returns a neutral verdict, which leaves the rejection standing)
      // and a configuration error would have thrown in the first pass, so
      // there is no separate fail-open path to guard here.
      const results = await scoreWithLLM(
        batch,
        promptRecords,
        { ...scorerConfig, promptStyle: 'conflict' },
        logger,
      );
      for (const result of results) {
        const score = result.llmScore;
        const neutral = score === GATE_THRESHOLD;
        secondOpinions.push({
          key: `${result.leftId}:${result.rightId - offset}`,
          score,
          // A neutral re-ask abstains: the first rejection stands.
          recovered: score !== GATE_THRESHOLD && score >= secondOpinionThreshold,
          ...(neutral ? { cause: result.neutralCause ?? 'declined' } : {}),
        });
        if (result.cost !== undefined) {
          promptTokens += result.cost.promptTokens;
          completionTokens += result.cost.completionTokens;
          costUSD += result.cost.costUSD;
        }
      }
    }
  }

  const report = { ...empty, evaluated, promptTokens, completionTokens, costUSD, stoppedForBudget };
  const withVerdicts = applyGate(
    pairs,
    verdicts,
    mode,
    gateThreshold,
    beyondRejectBelow,
    promotionThreshold,
    secondOpinions,
    policy,
    reviewerOpinions,
  );
  const counts = countVerdicts(verdicts, gateThreshold, beyondRejectBelow, promotionThreshold);
  const secondOpinionCauses = countOpinionCauses(secondOpinions);
  const reviewerCauses = countOpinionCauses(reviewerOpinions);
  const complete: BoundaryGateReport = {
    ...report,
    ...counts,
    secondOpinionEvaluated: secondOpinions.length,
    secondOpinionRecovered: secondOpinions.filter((o) => o.recovered).length,
    secondOpinionUnparseable: secondOpinionCauses.unparseable,
    secondOpinionCircuitOpen: secondOpinionCauses.circuitOpen,
    secondOpinionRequestFailed: secondOpinionCauses.requestFailed,
    secondOpinionDeclined: secondOpinionCauses.declined,
    reviewerEvaluated: reviewerOpinions.length,
    reviewerRecovered: reviewerRecovered.size,
    reviewerUnparseable: reviewerCauses.unparseable,
    reviewerCircuitOpen: reviewerCauses.circuitOpen,
    reviewerRequestFailed: reviewerCauses.requestFailed,
    reviewerDeclined: reviewerCauses.declined,
    policyOverruledRejections,
    policyOverruledAcceptances,
  };

  logger?.info('Boundary gate complete', {
    operation: 'runBoundaryGate',
    mode,
    evaluated: complete.evaluated,
    accepted: complete.accepted,
    rejected: complete.rejected,
    neutral: complete.neutral,
    secondOpinionEvaluated: complete.secondOpinionEvaluated,
    secondOpinionRecovered: complete.secondOpinionRecovered,
    secondOpinionBaseFloor: complete.secondOpinionBaseFloor,
    secondOpinionNeutral: {
      unparseable: complete.secondOpinionUnparseable,
      circuitOpen: complete.secondOpinionCircuitOpen,
      requestFailed: complete.secondOpinionRequestFailed,
      declined: complete.secondOpinionDeclined,
    },
    reviewerEvaluated: complete.reviewerEvaluated,
    reviewerRecovered: complete.reviewerRecovered,
    reviewerBaseFloor: complete.reviewerBaseFloor,
    reviewerNeutral: {
      unparseable: complete.reviewerUnparseable,
      circuitOpen: complete.reviewerCircuitOpen,
      requestFailed: complete.reviewerRequestFailed,
      declined: complete.reviewerDeclined,
    },
    policyOverruledRejections: complete.policyOverruledRejections,
    policyOverruledAcceptances: complete.policyOverruledAcceptances,
    promptTokens: complete.promptTokens,
    completionTokens: complete.completionTokens,
    stoppedForBudget,
  });

  return { pairs: withVerdicts, report: complete, verdicts, secondOpinions, reviewerOpinions };
}

/** Tally verdicts into the report's decision and failure columns. */
function countVerdicts(
  verdicts: readonly CountedVerdict[],
  gateThreshold: number,
  beyondRejectBelow: number,
  promotionThreshold: number,
): Pick<
  BoundaryGateReport,
  | 'accepted'
  | 'rejected'
  | 'belowEvaluated'
  | 'promoted'
  | 'beyondEvaluated'
  | 'uncertain'
  | 'neutral'
  | 'unparseable'
  | 'circuitOpen'
  | 'requestFailed'
  | 'declined'
> {
  let accepted = 0;
  let rejected = 0;
  let belowEvaluated = 0;
  let promoted = 0;
  let beyondEvaluated = 0;
  let uncertain = 0;
  let neutral = 0;
  let unparseable = 0;
  let circuitOpen = 0;
  let requestFailed = 0;
  let declined = 0;

  for (const verdict of verdicts) {
    if (verdict.side === 'below') belowEvaluated++;
    if (verdict.side === 'beyond') beyondEvaluated++;
    if (verdict.score === GATE_THRESHOLD) {
      neutral++;
      const cause = verdict.cause;
      if (cause === 'unparseable') unparseable++;
      else if (cause === 'circuitOpen') circuitOpen++;
      else if (cause === 'requestFailed') requestFailed++;
      else declined++;
    } else if (verdict.score >= gateThreshold) {
      accepted++;
      // Only a below-side confirmation that reached the promotion threshold
      // was lifted: the tally must mirror `applyGate`, not the confidence of
      // a promotion that did not happen.
      if (verdict.side === 'below' && verdict.score >= promotionThreshold) promoted++;
    } else if (verdict.side === 'beyond' && verdict.score >= beyondRejectBelow) {
      // A rejection beyond the margin the model was not sure of: the pair was
      // kept, so it is neither a rejection nor a confirmation.
      uncertain++;
    } else rejected++;
  }

  return {
    accepted,
    rejected,
    belowEvaluated,
    promoted,
    beyondEvaluated,
    uncertain,
    neutral,
    unparseable,
    circuitOpen,
    requestFailed,
    declined,
  };
}

/**
 * Tally the neutral answers of one re-ask stage by cause.
 *
 * A re-ask that did not decide abstained: the scorer returns the neutral
 * 0.5 with a cause, and without this split a provider failure and a declined
 * read collapse into the same `evaluated - recovered` arithmetic.
 */
function countOpinionCauses(
  opinions: readonly { readonly score: number; readonly cause?: NeutralCause }[],
): { unparseable: number; circuitOpen: number; requestFailed: number; declined: number } {
  let unparseable = 0;
  let circuitOpen = 0;
  let requestFailed = 0;
  let declined = 0;
  for (const opinion of opinions) {
    if (opinion.score !== GATE_THRESHOLD) continue;
    const cause = opinion.cause;
    if (cause === 'unparseable') unparseable++;
    else if (cause === 'circuitOpen') circuitOpen++;
    else if (cause === 'requestFailed') requestFailed++;
    else declined++;
  }
  return { unparseable, circuitOpen, requestFailed, declined };
}
