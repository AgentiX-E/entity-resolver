/**
 * TGTM Directory company-matching board.
 *
 * The TGTM Directory (edition 2026-10, CC0-1.0,
 * https://thegtmdirectory.com/data/company-matching) publishes 1,700 labelled
 * company pairs drawn from SEC filer names: 1,600 test pairs across five groups
 * (brand vs legal name, renamed company, alias, look-alike name, random pair;
 * 800 positive, 800 negative) plus 100 recent-rename positives reported
 * separately. Every published method is a binary same-company decision, so the
 * leaderboard's headline figure is accuracy over the 1,600 test pairs, with
 * recent-rename recall and without-alias accuracy as secondary readings.
 *
 * Protocol:
 * - Both sides are projected onto the four published columns (`name`,
 *   `domain`, `city`, `region`) with no hand-picked comparisons: `autoConfigure`
 *   runs on the projected records and chooses the comparison set itself (it
 *   drops `domain`, which is never populated on both sides of a pair).
 * - The Fellegi-Sunter fit is unsupervised (`trainFromLevels`) with a
 *   deterministic uniform chance sample for u, the same chain as the other
 *   pair-wise boards. Zero labels, zero tokens.
 * - Two readings are reported on the 1,600-pair test universe:
 *   `bestAccuracy` is the best operating point over the ranked weights (the
 *   convention of our other boards), and `atHalf` is the label-free fixed 0.5
 *   probability cut. Recent-rename recall and without-alias accuracy are
 *   taken at the best operating point, matching the published secondary
 *   columns.
 * - The official methods are embedded as a snapshot so a report can place the
 *   reading on the published leaderboard without a network call.
 */
import fs from 'node:fs';
import path from 'node:path';
import { mulberry32, type PairwiseGateOptions } from './pairwise-board.js';
import { buildGateAudit, renderGateAuditMarkdown, type GateAudit } from '../lib/gate-audit.js';
import {
  applyRuleDistillation,
  type RuleDistillArmOptions,
  type RuleDistillArmReading,
} from '../lib/rule-distill-arm.js';
import {
  applyBlueprintSemantic,
  type BlueprintSemanticArmOptions,
  type BlueprintSemanticArmReading,
} from '../lib/blueprint-semantic-arm.js';

/** Published pairs file (pinned by checksum in the dataset recipe). */
export const TGTM_PAIRS_URL =
  'https://thegtmdirectory.com/data/company-matching/company-matching-pairs.json';
export const TGTM_PAIRS_SHA256 = '625bab807348193ab0b14fed3d0be7cabf58790778d62fdf9a5f90381f052887';
export const TGTM_EDITION = '2026-10';

/** Official test groups (1,600 pairs); recent renames are accounted separately. */
export const TGTM_GROUPS = [
  'brand vs legal name',
  'renamed company',
  'alias',
  'look-alike name',
  'random pair',
] as const;
export const TGTM_RECENT_GROUP = 'recent rename';

/** One pair exactly as published. Empty strings mark missing attributes. */
export interface TgtmRawPair {
  readonly pair_id: string;
  readonly group: string;
  readonly record_a_name: string;
  readonly record_a_domain: string;
  readonly record_a_city: string;
  readonly record_a_region: string;
  readonly record_b_name: string;
  readonly record_b_domain: string;
  readonly record_b_city: string;
  readonly record_b_region: string;
  readonly same_company: boolean;
  readonly source_a_url: string;
  readonly source_b_url: string;
}

export interface TgtmDatasetFile {
  readonly licence: string;
  readonly pairs: readonly TgtmRawPair[];
}

/** A pair projected onto the record schema handed to the pipeline. */
export interface TgtmPairInput {
  readonly left: {
    readonly name: string;
    readonly domain: string;
    readonly city: string;
    readonly region: string;
  };
  readonly right: {
    readonly name: string;
    readonly domain: string;
    readonly city: string;
    readonly region: string;
  };
  readonly positive: boolean;
  readonly group: string;
}

/** Project the published pairs onto the four record columns. */
export function tgtmPairInputs(pairs: readonly TgtmRawPair[]): TgtmPairInput[] {
  return pairs.map((pair) => ({
    left: {
      name: pair.record_a_name,
      domain: pair.record_a_domain,
      city: pair.record_a_city,
      region: pair.record_a_region,
    },
    right: {
      name: pair.record_b_name,
      domain: pair.record_b_domain,
      city: pair.record_b_city,
      region: pair.record_b_region,
    },
    positive: pair.same_company === true,
    group: pair.group,
  }));
}

/** One row of the published TGTM leaderboard, in cost-per-1,000-pairs USD. */
export interface TgtmPublishedMethod {
  readonly name: string;
  readonly family: string;
  readonly accuracy: number;
  readonly precision: number;
  readonly recall: number;
  readonly costPer1000USD: number;
  readonly ranked: boolean;
}

/**
 * Snapshot of the published TGTM leaderboard (edition 2026-10), ordered by
 * accuracy. `DeepSeek V4.1 Flash` is published but unranked upstream because
 * its unusable-response rate (7.8%) exceeded the board's 2% limit.
 */
export const TGTM_PUBLISHED_METHODS: readonly TgtmPublishedMethod[] = [
  {
    name: 'GPT-6.1 Sol',
    family: 'Frontier LLM',
    accuracy: 0.9637,
    precision: 0.9934,
    recall: 0.9337,
    costPer1000USD: 0.326049,
    ranked: true,
  },
  {
    name: 'Gemini 4 Argon',
    family: 'Frontier LLM',
    accuracy: 0.9569,
    precision: 0.9946,
    recall: 0.9187,
    costPer1000USD: 0.252004,
    ranked: true,
  },
  {
    name: 'Claude Opus 5.5',
    family: 'Frontier LLM',
    accuracy: 0.9413,
    precision: 0.9986,
    recall: 0.8838,
    costPer1000USD: 1.038302,
    ranked: true,
  },
  {
    name: 'GPT-6 Luna',
    family: 'Small LLM',
    accuracy: 0.9012,
    precision: 0.9938,
    recall: 0.8075,
    costPer1000USD: 0.028975,
    ranked: true,
  },
  {
    name: 'Grok 4.7',
    family: 'Frontier LLM',
    accuracy: 0.8875,
    precision: 0.9984,
    recall: 0.7762,
    costPer1000USD: 1.133176,
    ranked: true,
  },
  {
    name: 'Claude Haiku 5.5',
    family: 'Small LLM',
    accuracy: 0.8706,
    precision: 0.9917,
    recall: 0.7475,
    costPer1000USD: 0.034109,
    ranked: true,
  },
  {
    name: 'Voyage rerank-3-lite',
    family: 'Reranker',
    accuracy: 0.8681,
    precision: 0.8436,
    recall: 0.9038,
    costPer1000USD: 0.000376,
    ranked: true,
  },
  {
    name: 'Gemini 3.5 Flash-Lite',
    family: 'Small LLM',
    accuracy: 0.865,
    precision: 0.9983,
    recall: 0.7312,
    costPer1000USD: 0.051474,
    ranked: true,
  },
  {
    name: 'Voyage rerank-3',
    family: 'Reranker',
    accuracy: 0.8644,
    precision: 0.8851,
    recall: 0.8375,
    costPer1000USD: 0.000939,
    ranked: true,
  },
  {
    name: 'Jev 1.14',
    family: 'Jev',
    accuracy: 0.8475,
    precision: 0.929,
    recall: 0.7525,
    costPer1000USD: 0.014388,
    ranked: true,
  },
  {
    name: 'Logistic regression',
    family: 'Classic ML',
    accuracy: 0.8469,
    precision: 0.8675,
    recall: 0.8187,
    costPer1000USD: 0,
    ranked: true,
  },
  {
    name: 'DeepSeek V4.1 Flash',
    family: 'Open model',
    accuracy: 0.8462,
    precision: 0.9014,
    recall: 0.7775,
    costPer1000USD: 0.127489,
    ranked: false,
  },
  {
    name: 'Voyage 4',
    family: 'Embedding',
    accuracy: 0.8375,
    precision: 0.823,
    recall: 0.86,
    costPer1000USD: 0.000432,
    ranked: true,
  },
  {
    name: 'gemini-embedding-2',
    family: 'Embedding',
    accuracy: 0.8206,
    precision: 0.7931,
    recall: 0.8675,
    costPer1000USD: 0.001372,
    ranked: true,
  },
  {
    name: 'OpenAI text-embedding-3-large',
    family: 'Embedding',
    accuracy: 0.8125,
    precision: 0.7914,
    recall: 0.8488,
    costPer1000USD: 0.000935,
    ranked: true,
  },
  {
    name: 'Voyage 4 lite',
    family: 'Embedding',
    accuracy: 0.8031,
    precision: 0.8005,
    recall: 0.8075,
    costPer1000USD: 0.000144,
    ranked: true,
  },
  {
    name: 'OpenAI text-embedding-3-small',
    family: 'Embedding',
    accuracy: 0.7881,
    precision: 0.7921,
    recall: 0.7812,
    costPer1000USD: 0.000144,
    ranked: true,
  },
  {
    name: 'Token-set similarity',
    family: 'String similarity',
    accuracy: 0.7725,
    precision: 0.9192,
    recall: 0.5975,
    costPer1000USD: 0,
    ranked: true,
  },
  {
    name: 'Jaro-Winkler similarity',
    family: 'String similarity',
    accuracy: 0.7094,
    precision: 0.8798,
    recall: 0.485,
    costPer1000USD: 0,
    ranked: true,
  },
  {
    name: 'Exact name match',
    family: 'Rule',
    accuracy: 0.7006,
    precision: 0.9938,
    recall: 0.4037,
    costPer1000USD: 0,
    ranked: true,
  },
  {
    name: 'Domain match',
    family: 'Rule',
    accuracy: 0.6544,
    precision: 0.9524,
    recall: 0.325,
    costPer1000USD: 0,
    ranked: true,
  },
];

/** One scored pair: its un-saturated match weight in bits and probability. */
export interface TgtmScoredPair {
  readonly weight: number;
  readonly probability: number;
  readonly positive: boolean;
  readonly group: string;
  /**
   * True when the bounded gate rejected the pair. The row stays in the
   * universe so the accuracy denominator does not move; it predicts negative
   * at every cut.
   */
  readonly gatedOut?: boolean;
}

/** Binary confusion readings at one cut. */
export interface TgtmConfusion {
  readonly accuracy: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly truePositives: number;
  readonly falsePositives: number;
  readonly falseNegatives: number;
  readonly trueNegatives: number;
}

/** Board readings at the best accuracy cut. */
export interface TgtmSummary {
  readonly bestAccuracy: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly bestF1: number;
  readonly atHalf: TgtmConfusion;
  readonly recentRenameRecall: number;
  readonly withoutAliasAccuracy: number;
  readonly groupAccuracy: Readonly<Record<string, number>>;
  readonly groupPairs: Readonly<Record<string, number>>;
}

function confusionAtCut(rows: readonly TgtmScoredPair[], cut: number): TgtmConfusion {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const row of rows) {
    const predicted = row.gatedOut !== true && row.weight >= cut;
    if (predicted && row.positive) tp++;
    else if (predicted && !row.positive) fp++;
    else if (!predicted && row.positive) fn++;
    else tn++;
  }
  const predictedPositives = tp + fp;
  const actualPositives = tp + fn;
  return {
    accuracy: (tp + tn) / Math.max(1, rows.length),
    precision: predictedPositives === 0 ? 0 : tp / predictedPositives,
    recall: actualPositives === 0 ? 0 : tp / actualPositives,
    f1: 2 * tp === 0 ? 0 : (2 * tp) / (2 * tp + fp + fn),
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    trueNegatives: tn,
  };
}

/**
 * Best accuracy cut on the 1,600-pair test universe.
 *
 * Predictions accept `weight >= cut` in bits; the search walks every distinct
 * test weight plus the two degenerate cuts (reject-all at `Infinity`, accept-all
 * at `-Infinity`). Ties keep the highest cut because the walk starts at
 * `Infinity` and only a strictly better accuracy replaces it.
 */
export function bestTgtmCut(scored: readonly TgtmScoredPair[]): number {
  const test = scored.filter((row) => row.group !== TGTM_RECENT_GROUP);
  if (test.length === 0) return Infinity;
  const weights = [...new Set(test.map((row) => row.weight))].sort((a, b) => b - a);
  const candidates = [Infinity, ...weights, -Infinity];
  let bestCut = Infinity;
  let bestAccuracy = -1;
  for (const cut of candidates) {
    const { accuracy } = confusionAtCut(test, cut);
    if (accuracy > bestAccuracy) {
      bestAccuracy = accuracy;
      bestCut = cut;
    }
  }
  return bestCut;
}

/** Summarise the scored pairs at a given cut (bits). */
export function summariseTgtmScoring(scored: readonly TgtmScoredPair[], cut: number): TgtmSummary {
  const test = scored.filter((row) => row.group !== TGTM_RECENT_GROUP);
  const recent = scored.filter((row) => row.group === TGTM_RECENT_GROUP);
  const best = confusionAtCut(test, cut);
  const atHalf = confusionAtCut(test, 0);
  const groupAccuracy: Record<string, number> = {};
  const groupPairs: Record<string, number> = {};
  for (const group of TGTM_GROUPS) {
    const rows = test.filter((row) => row.group === group);
    groupPairs[group] = rows.length;
    groupAccuracy[group] = rows.length === 0 ? 0 : confusionAtCut(rows, cut).accuracy;
  }
  return {
    bestAccuracy: best.accuracy,
    bestPrecision: best.precision,
    bestRecall: best.recall,
    bestF1: best.f1,
    atHalf,
    recentRenameRecall:
      recent.length === 0
        ? 0
        : recent.filter((row) => row.gatedOut !== true && row.weight >= cut).length / recent.length,
    withoutAliasAccuracy: confusionAtCut(
      test.filter((row) => row.group !== 'alias'),
      cut,
    ).accuracy,
    groupAccuracy,
    groupPairs,
  };
}

/** Position on the published leaderboard: 1 + ranked methods strictly above. */
export function publishedRank(
  accuracy: number,
  methods: readonly TgtmPublishedMethod[] = TGTM_PUBLISHED_METHODS,
): number {
  let above = 0;
  for (const method of methods) {
    if (method.ranked && method.accuracy > accuracy) above++;
  }
  return above + 1;
}

/**
 * Apply the bounded gate's verdicts to the scored rows.
 *
 * A rejected pair is marked `gatedOut` rather than dropped so the test
 * universe keeps its 1,600 pairs and the accuracy denominator is unchanged.
 */
/**
 * Weight and probability a confirmed below-cut pair is promoted to.
 * Mirrors `PROMOTED_WEIGHT_BITS` / `PROMOTED_PROBABILITY` in the shipped gate
 * (one bit = 2/3 probability, the smallest weight past the 0.5 cut); a bench
 * test asserts the two stay equal.
 */
export const TGTM_PROMOTED_WEIGHT_BITS = 1;
export const TGTM_PROMOTED_PROBABILITY = 2 / 3;

export function gateTgtmScoredRows(
  scored: readonly TgtmScoredPair[],
  surviving: ReadonlySet<number>,
  promoted: ReadonlySet<number> = new Set(),
): TgtmScoredPair[] {
  return scored.map((row, index) => {
    if (!surviving.has(index)) return { ...row, gatedOut: true };
    if (promoted.has(index)) {
      return {
        ...row,
        weight: Math.max(row.weight, TGTM_PROMOTED_WEIGHT_BITS),
        probability: Math.max(row.probability, TGTM_PROMOTED_PROBABILITY),
      };
    }
    return row;
  });
}

/** What the bounded gate spent and what the gated ranking reads. */
export interface TgtmGateReading {
  readonly threshold: number;
  readonly pairsPerRun: number;
  readonly evaluated: number;
  readonly accepted: number;
  readonly rejected: number;
  readonly belowPairs: number;
  readonly belowEvaluated: number;
  readonly promoted: number;
  /** Verdict a below-threshold pair needed to be lifted. */
  readonly promotionThreshold: number;
  readonly beyondPairs: number;
  readonly beyondEvaluated: number;
  readonly uncertain: number;
  readonly neutral: number;
  readonly secondOpinionEvaluated: number;
  readonly secondOpinionRecovered: number;
  /** Score a second opinion needed to overrule an above-margin rejection. */
  readonly secondOpinionThreshold: number;
  /** Base score an above-margin rejection needed to be re-asked. */
  readonly secondOpinionBaseFloor: number;
  /** Above-margin rejections sent to the independent reviewer (0 when off). */
  readonly reviewerEvaluated: number;
  /** Rejections the independent reviewer overruled and kept (0 when off). */
  readonly reviewerRecovered: number;
  /** Score the independent reviewer needed to overrule a rejection. */
  readonly reviewerThreshold: number;
  /** Base score a rejection needed before the independent reviewer read it. */
  readonly reviewerBaseFloor: number;
  /** Neutral re-asks by cause (the stage abstained). */
  readonly secondOpinionUnparseable: number;
  readonly secondOpinionCircuitOpen: number;
  readonly secondOpinionRequestFailed: number;
  readonly secondOpinionDeclined: number;
  /** Neutral reviewer answers by cause (the stage abstained). */
  readonly reviewerUnparseable: number;
  readonly reviewerCircuitOpen: number;
  readonly reviewerRequestFailed: number;
  readonly reviewerDeclined: number;
  /** Above-margin rejections the calibrated policy kept instead. */
  readonly policyOverruledRejections: number;
  /** Acceptances the calibrated policy dropped instead. */
  readonly policyOverruledAcceptances: number;
  readonly unparseable: number;
  readonly circuitOpen: number;
  readonly requestFailed: number;
  readonly declined: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
  readonly stoppedForBudget: boolean;
  readonly gatedCut: number;
  readonly gatedBestAccuracy: number;
  readonly gatedBestPrecision: number;
  readonly gatedBestRecall: number;
  readonly gatedBestF1: number;
  readonly gatedAtHalf: TgtmConfusion;
  readonly gatedRecentRenameRecall: number;
  readonly gatedRank: number;
  /** Present only when the run asked for the audit (`--gate-audit=true`). */
  readonly audit?: GateAudit;
}

/** The rule-distilled policy reading (one design call, zero-token execution). */
export interface TgtmRuleDistillReading extends RuleDistillArmReading {
  readonly bestAccuracy: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly bestF1: number;
  readonly atHalf: TgtmConfusion;
  readonly recentRenameRecall: number;
  readonly withoutAliasAccuracy: number;
  readonly rank: number;
}

/** The identity-card anchored semantic execution reading. */
export interface TgtmBlueprintSemanticReading extends BlueprintSemanticArmReading {
  readonly bestAccuracy: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly bestF1: number;
  readonly atHalf: TgtmConfusion;
  readonly recentRenameRecall: number;
  readonly withoutAliasAccuracy: number;
  readonly rank: number;
}

export interface TgtmBoardReport {
  readonly datasetUrl: string;
  readonly edition: string;
  readonly pairs: number;
  readonly testPairs: number;
  readonly recentRenamePairs: number;
  readonly positives: number;
  readonly summary: TgtmSummary;
  readonly comparisons: readonly string[];
  readonly lambda: number;
  readonly wallMs: number;
  readonly methods: readonly TgtmPublishedMethod[];
  /** Present only when the bounded LLM gate was requested (`--gate=1`). */
  readonly gate?: TgtmGateReading;
  /** Present only when the rule-distillation arm was requested (`--rule-distill=1`). */
  readonly ruleDistill?: TgtmRuleDistillReading;
  /** Present only when the semantic execution arm was requested (`--blueprint-semantic=1`). */
  readonly blueprintSemantic?: TgtmBlueprintSemanticReading;
}

/** Format the neutral causes of one re-ask stage for the report sentence. */
function neutralCauseSuffix(total: number, counts: readonly [string, number][]): string {
  if (total === 0) return '';
  const parts = counts
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${count} ${label}`);
  return ` (${total} neutral: ${parts.join(', ')})`;
}

/** Render the board as Markdown. */
export function renderTgtmMarkdown(report: TgtmBoardReport): string {
  const s = report.summary;
  const lines = [
    '# TGTM Directory company-matching board',
    '',
    `Source: ${report.datasetUrl} (edition ${report.edition}, CC0-1.0). ` +
      `Pairs: ${report.pairs} (${report.testPairs} test pairs + ${report.recentRenamePairs} recent renames); ` +
      `${report.positives} test positives.`,
    '',
    'Zero-configuration projection of the four published columns onto the shipped pipeline: ' +
      `comparisons ${report.comparisons.join(', ')}; EM prior lambda ${report.lambda.toFixed(4)}; ` +
      `${report.wallMs} ms.`,
    '',
    '| Reading | Accuracy | Precision | Recall | F1 |',
    '| --- | ---: | ---: | ---: | ---: |',
    `| Best operating point | ${s.bestAccuracy.toFixed(4)} | ${s.bestPrecision.toFixed(4)} | ${s.bestRecall.toFixed(4)} | ${s.bestF1.toFixed(4)} |`,
    `| Fixed 0.5 probability cut | ${s.atHalf.accuracy.toFixed(4)} | ${s.atHalf.precision.toFixed(4)} | ${s.atHalf.recall.toFixed(4)} | ${s.atHalf.f1.toFixed(4)} |`,
    '',
    `Recent-rename recall ${s.recentRenameRecall.toFixed(4)}; without-alias accuracy ${s.withoutAliasAccuracy.toFixed(4)}; ` +
      `published rank ${publishedRank(s.bestAccuracy)} of ${report.methods.filter((m) => m.ranked).length + 1} (best operating point).`,
    '',
    '| Group (test universe) | Pairs | Accuracy |',
    '| --- | ---: | ---: |',
    ...TGTM_GROUPS.map((group) => {
      const pairs = s.groupPairs[group] ?? 0;
      const accuracy = s.groupAccuracy[group] ?? 0;
      return `| ${group} | ${pairs} | ${pairs === 0 ? '—' : accuracy.toFixed(4)} |`;
    }),
    '',
    ...(report.gate === undefined
      ? []
      : [
          '## Bounded LLM gate (fixed 0.5 probability boundary, label-free)',
          '',
          '| Reading | Accuracy | Precision | Recall | F1 |',
          '| --- | ---: | ---: | ---: | ---: |',
          `| Gated best operating point | ${report.gate.gatedBestAccuracy.toFixed(4)} | ${report.gate.gatedBestPrecision.toFixed(4)} | ${report.gate.gatedBestRecall.toFixed(4)} | ${report.gate.gatedBestF1.toFixed(4)} |`,
          `| Gated 0.5 probability cut | ${report.gate.gatedAtHalf.accuracy.toFixed(4)} | ${report.gate.gatedAtHalf.precision.toFixed(4)} | ${report.gate.gatedAtHalf.recall.toFixed(4)} | ${report.gate.gatedAtHalf.f1.toFixed(4)} |`,
          '',
          `Gate: ${report.gate.evaluated} of ${report.gate.pairsPerRun + report.gate.belowPairs + report.gate.beyondPairs} boundary pairs evaluated ` +
            `(${report.gate.accepted} accepted, ${report.gate.rejected} rejected, ${report.gate.neutral} neutral` +
            (report.gate.belowPairs > 0
              ? `; ${report.gate.belowEvaluated} below-cut read, ${report.gate.promoted} promoted`
              : '') +
            (report.gate.beyondPairs > 0
              ? `; ${report.gate.beyondEvaluated} beyond-margin read, ${report.gate.uncertain} kept on an unsure rejection`
              : '') +
            (report.gate.secondOpinionEvaluated > 0
              ? `; ${report.gate.secondOpinionEvaluated} rejected above-cut pairs re-asked with the conflict prompt, ${report.gate.secondOpinionRecovered} recovered at verdict >= ${report.gate.secondOpinionThreshold}` +
                neutralCauseSuffix(
                  report.gate.secondOpinionUnparseable +
                    report.gate.secondOpinionCircuitOpen +
                    report.gate.secondOpinionRequestFailed +
                    report.gate.secondOpinionDeclined,
                  [
                    ['unparseable', report.gate.secondOpinionUnparseable],
                    ['circuit open', report.gate.secondOpinionCircuitOpen],
                    ['failed', report.gate.secondOpinionRequestFailed],
                    ['declined', report.gate.secondOpinionDeclined],
                  ],
                )
              : '') +
            (report.gate.reviewerEvaluated > 0
              ? `; ${report.gate.reviewerEvaluated} rejected above-cut pairs reviewed by an independent model, ${report.gate.reviewerRecovered} recovered at verdict >= ${report.gate.reviewerThreshold}` +
                neutralCauseSuffix(
                  report.gate.reviewerUnparseable +
                    report.gate.reviewerCircuitOpen +
                    report.gate.reviewerRequestFailed +
                    report.gate.reviewerDeclined,
                  [
                    ['unparseable', report.gate.reviewerUnparseable],
                    ['circuit open', report.gate.reviewerCircuitOpen],
                    ['failed', report.gate.reviewerRequestFailed],
                    ['declined', report.gate.reviewerDeclined],
                  ],
                )
              : '') +
            (report.gate.policyOverruledRejections > 0 || report.gate.policyOverruledAcceptances > 0
              ? `; the calibrated policy overruled ${report.gate.policyOverruledRejections} rejection(s) and ${report.gate.policyOverruledAcceptances} acceptance(s)`
              : '') +
            `); ` +
            `${report.gate.promptTokens} prompt + ${report.gate.completionTokens} completion tokens = ` +
            `$${report.gate.costUSD.toFixed(6)}; stopped for budget: ${report.gate.stoppedForBudget ? 'yes' : 'no'}; ` +
            `gated rank ${report.gate.gatedRank} of ${report.methods.filter((m) => m.ranked).length + 1}.`,
          '',
          ...(report.gate.audit === undefined
            ? []
            : [
                '### Gate audit (labelled populations)',
                '',
                ...renderGateAuditMarkdown(report.gate.audit),
                '',
              ]),
        ]),
    ...(report.ruleDistill === undefined
      ? []
      : [
          '## Rule distillation (one design call, zero-token execution)',
          '',
          `Identity card: ${report.ruleDistill.identityCard}`,
          '',
          `Design: ${report.ruleDistill.designRecords} pseudonymized records + ${report.ruleDistill.designPairs} near-duplicate pairs, ` +
            `${report.ruleDistill.replacedValues} values replaced (leak-free); policy: ${report.ruleDistill.rules} rule(s) over ` +
            `${report.ruleDistill.conditions} condition(s); ${report.ruleDistill.firedPairs} pairs decided by a rule ` +
            `(${report.ruleDistill.firedMatch} match / ${report.ruleDistill.firedNoMatch} no_match), ` +
            `${report.ruleDistill.passedPairs} passed to the base score.`,
          '',
          '| Rule-distilled reading | Accuracy | Precision | Recall | F1 |',
          '| --- | ---: | ---: | ---: | ---: |',
          `| Best operating point | ${report.ruleDistill.bestAccuracy.toFixed(4)} | ${report.ruleDistill.bestPrecision.toFixed(4)} | ${report.ruleDistill.bestRecall.toFixed(4)} | ${report.ruleDistill.bestF1.toFixed(4)} |`,
          `| Fixed 0.5 probability cut | ${report.ruleDistill.atHalf.accuracy.toFixed(4)} | ${report.ruleDistill.atHalf.precision.toFixed(4)} | ${report.ruleDistill.atHalf.recall.toFixed(4)} | ${report.ruleDistill.atHalf.f1.toFixed(4)} |`,
          '',
          ...report.ruleDistill.ruleLines.map(
            (line, index) => `- ${line} — ${report.ruleDistill?.ruleHits[index] ?? 0} pair(s)`,
          ),
          '',
          `Design cost: ${report.ruleDistill.promptTokens} prompt + ${report.ruleDistill.completionTokens} completion tokens = ` +
            `$${report.ruleDistill.costUSD.toFixed(6)} for ${report.pairs} pairs (inference tokens: 0); ` +
            `rank ${report.ruleDistill.rank} of ${report.methods.filter((m) => m.ranked).length + 1}; ` +
            `recent-rename recall ${report.ruleDistill.recentRenameRecall.toFixed(4)}, without-alias accuracy ${report.ruleDistill.withoutAliasAccuracy.toFixed(4)}.`,
          '',
        ]),
    ...(report.blueprintSemantic === undefined
      ? []
      : [
          '## Blueprint semantic execution (identity-card anchored boundary)',
          '',
          `Identity card: ${report.blueprintSemantic.identityCard}`,
          '',
          `Execution: ${report.blueprintSemantic.evaluated} of ${report.blueprintSemantic.candidates} boundary candidates evaluated ` +
            `by ${report.blueprintSemantic.provider}/${report.blueprintSemantic.model} with the anchored prompt; ` +
            `the returned score replaces the base probability for those pairs only.`,
          '',
          '| Semantic-arm reading | Accuracy | Precision | Recall | F1 |',
          '| --- | ---: | ---: | ---: | ---: |',
          `| Best operating point | ${report.blueprintSemantic.bestAccuracy.toFixed(4)} | ${report.blueprintSemantic.bestPrecision.toFixed(4)} | ${report.blueprintSemantic.bestRecall.toFixed(4)} | ${report.blueprintSemantic.bestF1.toFixed(4)} |`,
          `| Fixed 0.5 probability cut | ${report.blueprintSemantic.atHalf.accuracy.toFixed(4)} | ${report.blueprintSemantic.atHalf.precision.toFixed(4)} | ${report.blueprintSemantic.atHalf.recall.toFixed(4)} | ${report.blueprintSemantic.atHalf.f1.toFixed(4)} |`,
          '',
          `Execution cost: ${report.blueprintSemantic.promptTokens} prompt + ${report.blueprintSemantic.completionTokens} completion tokens = ` +
            `$${report.blueprintSemantic.costUSD.toFixed(6)}; stopped for budget: ${report.blueprintSemantic.stoppedForBudget ? 'yes' : 'no'}; ` +
            `rank ${report.blueprintSemantic.rank} of ${report.methods.filter((m) => m.ranked).length + 1}; ` +
            `recent-rename recall ${report.blueprintSemantic.recentRenameRecall.toFixed(4)}, without-alias accuracy ${report.blueprintSemantic.withoutAliasAccuracy.toFixed(4)}.`,
          '',
        ]),
    '## Published TGTM methods (edition ' + report.edition + ')',
    '',
    '| Method | Family | Accuracy | Precision | Recall | Cost / 1k (USD) | Ranked |',
    '| --- | --- | ---: | ---: | ---: | ---: | --- |',
    ...report.methods.map(
      (m) =>
        `| ${m.name} | ${m.family} | ${m.accuracy.toFixed(4)} | ${m.precision.toFixed(4)} | ${m.recall.toFixed(4)} | ${m.costPer1000USD.toFixed(6)} | ${m.ranked ? 'yes' : 'no'} |`,
    ),
    '',
  ];
  return lines.join('\n');
}

/** Resolve the dataset directory the prepare script downloads into. */
export function tgtmDatasetRoot(): string {
  const url = new URL('../datasets/tgtm-company', import.meta.url).href;
  return decodeURIComponent(url.replace(/^file:\/\//, ''));
}

/** Run the zero-config company-matching board on the downloaded pairs. */
export async function runTgtmCompanyBoard(
  datasetRoot: string = tgtmDatasetRoot(),
  options: {
    readonly gate?: PairwiseGateOptions;
    readonly ruleDistill?: RuleDistillArmOptions;
    readonly blueprintSemantic?: BlueprintSemanticArmOptions;
  } = {},
): Promise<TgtmBoardReport> {
  const pairsPath = path.join(datasetRoot, 'company-matching-pairs.json');
  if (!fs.existsSync(pairsPath)) {
    throw new Error(
      `TGTM pairs not found at ${pairsPath}; run python3 benchmarks/datasets/tgtm-company/prepare.py`,
    );
  }
  const dataset = JSON.parse(fs.readFileSync(pairsPath, 'utf-8')) as TgtmDatasetFile;
  const inputs = tgtmPairInputs(dataset.pairs);

  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as any;
  const started = performance.now();
  const left = inputs.map((pair) => ({ ...pair.left }));
  const right = inputs.map((pair) => ({ ...pair.right }));
  core.preprocessRecords(left);
  core.preprocessRecords(right);
  const all = [...left, ...right];
  const { config } = core.autoConfigure(all);
  const corpus = core.buildCorpusScorer(all, config.comparisons);
  const vectors = inputs.map((_, i) =>
    core.generateComparisonVectors(left[i], right[i], config.comparisons, new Map(), corpus),
  );
  const rand = mulberry32(20261226);
  const chanceVectors: unknown[][] = [];
  for (let i = 0; i < 20_000; i++) {
    const li = Math.floor(rand() * left.length);
    const ri = Math.floor(rand() * right.length);
    chanceVectors.push(
      core.generateComparisonVectors(left[li], right[ri], config.comparisons, new Map(), corpus),
    );
  }
  const trained = core.trainFromLevels(
    core.levelRowsFromVectors(vectors, config.comparisons),
    config.comparisons,
    { randomRows: core.levelRowsFromVectors(chanceVectors, config.comparisons) },
  );
  if (trained === undefined) throw new Error('TGTM board: Fellegi-Sunter fit returned no model');
  const parameters = trained.parameters;
  const scored: TgtmScoredPair[] = inputs.map((pair, i) => {
    const mw = core.computeAggregateMatchWeight(vectors[i], parameters);
    return {
      weight: mw.totalWeight,
      probability: mw.probability,
      positive: pair.positive,
      group: pair.group,
    };
  });
  const cut = bestTgtmCut(scored);
  const summary = summariseTgtmScoring(scored, cut);
  const recentRenamePairs = scored.filter((row) => row.group === TGTM_RECENT_GROUP).length;
  let ruleDistill: TgtmRuleDistillReading | undefined;
  if (options.ruleDistill !== undefined) {
    const outcome = await applyRuleDistillation(
      left,
      right,
      scored.map((row) => row.probability),
      options.ruleDistill,
    );
    const rows: TgtmScoredPair[] = scored.map((row, index) => {
      const evaluated = outcome.evaluations[index]!;
      if (evaluated.verdict === 'pass') return { ...row, probability: evaluated.probability };
      // A fired rule returns a probability, not bits; logit recovers the same
      // ordering the board's best-cut search walks.
      const probability = Math.min(1 - 1e-12, Math.max(1e-12, evaluated.probability));
      return {
        ...row,
        probability: evaluated.probability,
        weight: Math.log2(probability / (1 - probability)),
      };
    });
    const rdCut = bestTgtmCut(rows);
    const rdSummary = summariseTgtmScoring(rows, rdCut);
    ruleDistill = {
      ...outcome.reading,
      bestAccuracy: rdSummary.bestAccuracy,
      bestPrecision: rdSummary.bestPrecision,
      bestRecall: rdSummary.bestRecall,
      bestF1: rdSummary.bestF1,
      atHalf: rdSummary.atHalf,
      recentRenameRecall: rdSummary.recentRenameRecall,
      withoutAliasAccuracy: rdSummary.withoutAliasAccuracy,
      rank: publishedRank(rdSummary.bestAccuracy),
    };
  }
  let blueprintSemantic: TgtmBlueprintSemanticReading | undefined;
  if (options.blueprintSemantic !== undefined) {
    if (ruleDistill === undefined) {
      throw new Error(
        'TGTM blueprint semantic execution needs the identity card of --rule-distill=1 on the same run',
      );
    }
    const outcome = await applyBlueprintSemantic(
      left,
      right,
      scored.map((row) => row.probability),
      ruleDistill.identityCard,
      options.blueprintSemantic,
    );
    const rows: TgtmScoredPair[] = scored.map((row, index) => {
      const probability = outcome.probabilities[index]!;
      if (probability === row.probability) return row;
      const clamped = Math.min(1 - 1e-12, Math.max(1e-12, probability));
      return {
        ...row,
        probability,
        weight: Math.log2(clamped / (1 - clamped)),
      };
    });
    const semanticCut = bestTgtmCut(rows);
    const semanticSummary = summariseTgtmScoring(rows, semanticCut);
    blueprintSemantic = {
      ...outcome.reading,
      bestAccuracy: semanticSummary.bestAccuracy,
      bestPrecision: semanticSummary.bestPrecision,
      bestRecall: semanticSummary.bestRecall,
      bestF1: semanticSummary.bestF1,
      atHalf: semanticSummary.atHalf,
      recentRenameRecall: semanticSummary.recentRenameRecall,
      withoutAliasAccuracy: semanticSummary.withoutAliasAccuracy,
      rank: publishedRank(semanticSummary.bestAccuracy),
    };
  }
  let gate: TgtmGateReading | undefined;
  if (options.gate !== undefined) {
    const gateOptions = options.gate;
    const threshold = gateOptions.threshold ?? 0.5;
    const outcome = await core.runBoundaryGate(
      scored.map((row, index) => ({
        leftId: index,
        rightId: index,
        score: row.probability,
        probability: row.probability,
        weight: row.weight,
      })),
      { left, right },
      {
        apiKey: gateOptions.apiKey,
        mode: 'gate',
        ...(gateOptions.provider === undefined ? {} : { provider: gateOptions.provider }),
        ...(gateOptions.model === undefined ? {} : { model: gateOptions.model }),
        ...(gateOptions.apiBaseUrl === undefined ? {} : { apiBaseUrl: gateOptions.apiBaseUrl }),
        ...(gateOptions.pairsPerRun === undefined ? {} : { pairsPerRun: gateOptions.pairsPerRun }),
        ...(gateOptions.belowPairs === undefined ? {} : { belowPairs: gateOptions.belowPairs }),
        ...(gateOptions.beyondPairs === undefined ? {} : { beyondPairs: gateOptions.beyondPairs }),
        ...(gateOptions.beyondRejectBelow === undefined
          ? {}
          : { beyondRejectBelow: gateOptions.beyondRejectBelow }),
        ...(gateOptions.promotionThreshold === undefined
          ? {}
          : { promotionThreshold: gateOptions.promotionThreshold }),
        ...(gateOptions.pairsPerPrompt === undefined
          ? {}
          : { pairsPerPrompt: gateOptions.pairsPerPrompt }),
        ...(gateOptions.secondOpinion === undefined
          ? {}
          : { secondOpinion: gateOptions.secondOpinion }),
        ...(gateOptions.secondOpinionThreshold === undefined
          ? {}
          : { secondOpinionThreshold: gateOptions.secondOpinionThreshold }),
        ...(gateOptions.secondOpinionBaseFloor === undefined
          ? {}
          : { secondOpinionBaseFloor: gateOptions.secondOpinionBaseFloor }),
        ...(gateOptions.reviewer === undefined ? {} : { reviewer: gateOptions.reviewer }),
        ...(gateOptions.reviewerProvider === undefined
          ? {}
          : { reviewerProvider: gateOptions.reviewerProvider }),
        ...(gateOptions.reviewerModel === undefined
          ? {}
          : { reviewerModel: gateOptions.reviewerModel }),
        ...(gateOptions.reviewerApiKey === undefined
          ? {}
          : { reviewerApiKey: gateOptions.reviewerApiKey }),
        ...(gateOptions.reviewerBaseUrl === undefined
          ? {}
          : { reviewerBaseUrl: gateOptions.reviewerBaseUrl }),
        ...(gateOptions.reviewerThreshold === undefined
          ? {}
          : { reviewerThreshold: gateOptions.reviewerThreshold }),
        ...(gateOptions.reviewerBaseFloor === undefined
          ? {}
          : { reviewerBaseFloor: gateOptions.reviewerBaseFloor }),
        ...(gateOptions.policy === undefined ? {} : { policy: gateOptions.policy }),
        ...(gateOptions.tokenBudget === undefined ? {} : { tokenBudget: gateOptions.tokenBudget }),
        ...(gateOptions.maxTokensPerPair === undefined
          ? {}
          : { maxTokensPerPair: gateOptions.maxTokensPerPair }),
      },
      threshold,
    );
    const surviving = new Set<number>();
    const promoted = new Set<number>();
    for (const pair of outcome.pairs as readonly { leftId: number; weight?: number }[]) {
      surviving.add(pair.leftId);
      const original = scored[pair.leftId];
      // The gate only rewrites a below-cut row's weight when it promotes it.
      if (original !== undefined && pair.weight !== undefined && pair.weight > original.weight) {
        promoted.add(pair.leftId);
      }
    }
    const gatedRows = gateTgtmScoredRows(scored, surviving, promoted);
    const gatedCut = bestTgtmCut(gatedRows);
    const gatedSummary = summariseTgtmScoring(gatedRows, gatedCut);
    const report = outcome.report;
    gate = {
      threshold,
      pairsPerRun: report.pairsPerRun,
      evaluated: report.evaluated,
      accepted: report.accepted,
      rejected: report.rejected,
      belowPairs: report.belowPairs,
      belowEvaluated: report.belowEvaluated,
      promoted: report.promoted,
      promotionThreshold: report.promotionThreshold,
      beyondPairs: report.beyondPairs,
      beyondEvaluated: report.beyondEvaluated,
      uncertain: report.uncertain,
      neutral: report.neutral,
      secondOpinionEvaluated: report.secondOpinionEvaluated,
      secondOpinionRecovered: report.secondOpinionRecovered,
      secondOpinionThreshold: report.secondOpinionThreshold,
      secondOpinionBaseFloor: report.secondOpinionBaseFloor,
      secondOpinionUnparseable: report.secondOpinionUnparseable,
      secondOpinionCircuitOpen: report.secondOpinionCircuitOpen,
      secondOpinionRequestFailed: report.secondOpinionRequestFailed,
      secondOpinionDeclined: report.secondOpinionDeclined,
      reviewerEvaluated: report.reviewerEvaluated,
      reviewerRecovered: report.reviewerRecovered,
      reviewerThreshold: report.reviewerThreshold,
      reviewerBaseFloor: report.reviewerBaseFloor,
      reviewerUnparseable: report.reviewerUnparseable,
      reviewerCircuitOpen: report.reviewerCircuitOpen,
      reviewerRequestFailed: report.reviewerRequestFailed,
      reviewerDeclined: report.reviewerDeclined,
      policyOverruledRejections: report.policyOverruledRejections,
      policyOverruledAcceptances: report.policyOverruledAcceptances,
      unparseable: report.unparseable,
      circuitOpen: report.circuitOpen,
      requestFailed: report.requestFailed,
      declined: report.declined,
      promptTokens: report.promptTokens,
      completionTokens: report.completionTokens,
      costUSD: report.costUSD,
      stoppedForBudget: report.stoppedForBudget,
      gatedCut,
      gatedBestAccuracy: gatedSummary.bestAccuracy,
      gatedBestPrecision: gatedSummary.bestPrecision,
      gatedBestRecall: gatedSummary.bestRecall,
      gatedBestF1: gatedSummary.bestF1,
      gatedAtHalf: gatedSummary.atHalf,
      gatedRecentRenameRecall: gatedSummary.recentRenameRecall,
      gatedRank: publishedRank(gatedSummary.bestAccuracy),
      ...(gateOptions.audit === true
        ? {
            audit: buildGateAudit({
              base: scored.map((row) => row.probability),
              positives: scored.map((row) => row.positive),
              threshold,
              gateThreshold: core.GATE_THRESHOLD as number,
              beyondRejectBelow: gateOptions.beyondRejectBelow ?? (core.GATE_THRESHOLD as number),
              promotionThreshold: report.promotionThreshold,
              secondOpinionThreshold: report.secondOpinionThreshold,
              secondOpinions: outcome.secondOpinions as readonly {
                key: string;
                score: number;
                recovered: boolean;
                cause?: string;
              }[],
              reviewerThreshold: report.reviewerThreshold,
              reviewerOpinions: outcome.reviewerOpinions as readonly {
                key: string;
                score: number;
                recovered: boolean;
                cause?: string;
              }[],
              verdicts: outcome.verdicts as readonly {
                key: string;
                score: number;
                side?: 'above' | 'below' | 'beyond';
                cause?: string;
              }[],
            }),
          }
        : {}),
    };
  }
  return {
    datasetUrl: TGTM_PAIRS_URL,
    edition: TGTM_EDITION,
    pairs: scored.length,
    testPairs: scored.length - recentRenamePairs,
    recentRenamePairs,
    positives: scored.filter((row) => row.group !== TGTM_RECENT_GROUP && row.positive).length,
    summary,
    comparisons: config.comparisons.map(
      (comparison: { field: string; name?: string; scorerName: string }) =>
        `${comparison.name ?? comparison.field}:${comparison.scorerName}`,
    ),
    lambda: parameters.lambda,
    wallMs: Math.round(performance.now() - started),
    methods: TGTM_PUBLISHED_METHODS,
    ...(gate === undefined ? {} : { gate }),
    ...(ruleDistill === undefined ? {} : { ruleDistill }),
    ...(blueprintSemantic === undefined ? {} : { blueprintSemantic }),
  };
}

/** Write the JSON and Markdown report next to the other benchmark outputs. */
export async function runAndWriteTgtmCompanySuite(
  datasetRoot: string = tgtmDatasetRoot(),
  options: {
    readonly gate?: PairwiseGateOptions;
    readonly ruleDistill?: RuleDistillArmOptions;
    readonly blueprintSemantic?: BlueprintSemanticArmOptions;
  } = {},
): Promise<TgtmBoardReport> {
  const report = await runTgtmCompanyBoard(datasetRoot, options);
  const outDir = decodeURIComponent(new URL('../output/', import.meta.url).pathname);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, 'tgtm-company-report.json'),
    `${JSON.stringify(report, null, 2)}\n`,
    'utf-8',
  );
  fs.writeFileSync(
    path.join(outDir, 'tgtm-company-report.md'),
    renderTgtmMarkdown(report),
    'utf-8',
  );
  return report;
}
