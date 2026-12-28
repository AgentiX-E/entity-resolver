/**
 * Shared zero-config pairwise board scoring used by the external pair boards.
 *
 * Every external board hands in labelled entity pairs projected onto the flat
 * comparison schema; the scoring chain is the shipped one: auto-configure on
 * the projected records, comparison vectors against the corpus scorer, an
 * unlabelled `trainFromLevels` fit with a deterministic uniform chance sample
 * for `u`, then the aggregate match weight per pair. Two readings are reported:
 * the best operating point on the weights and the probability at a fixed 0.5
 * cut.
 */
import { bestOperatingPoint, computeMetrics, pairKey } from '../lib/metrics.js';
import { buildGateAudit, renderGateAuditMarkdown, type GateAudit } from '../lib/gate-audit.js';
import { loadGatePolicyFromAudit } from '../lib/gate-policy.js';
import {
  applyRuleDistillation,
  RULE_BLENDS,
  type RuleBlend,
  type RuleDistillArmOptions,
  type RuleDistillArmReading,
} from '../lib/rule-distill-arm.js';
import {
  applyBlueprintSemantic,
  type BlueprintSemanticArmOptions,
  type BlueprintSemanticArmReading,
} from '../lib/blueprint-semantic-arm.js';
import type { GatePolicy } from '../../packages/entity-resolver/dist/index.js';

/** One projected labelled pair. */
export interface PairwiseInput {
  readonly left: Record<string, unknown>;
  readonly right: Record<string, unknown>;
  readonly positive: boolean;
}

export interface PairwiseBoardReading {
  readonly pairs: number;
  readonly positives: number;
  readonly bestF1: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly bestThresholdBits: number;
  readonly f1AtHalf: number;
  readonly precisionAtHalf: number;
  readonly recallAtHalf: number;
  readonly lambda: number;
  readonly comparisons: readonly string[];
  readonly wallMs: number;
  /** Present only when the bounded LLM gate was requested (`--gate=1`). */
  readonly gate?: PairwiseGateReading;
  /** Present only when the rule-distillation arm was requested (`--rule-distill=1`). */
  readonly ruleDistill?: PairwiseRuleDistillReading;
  /** Present only when the identity-card anchored arm was requested. */
  readonly blueprintSemantic?: PairwiseBlueprintSemanticReading;
}

/**
 * The rule-distilled policy reading: one design call over pseudonymized
 * samples, then zero-token deterministic evaluation of the returned rules.
 */
/** Metrics of one rule blend from a single design call. */
export interface PairwiseRuleBlendReading {
  readonly bestF1: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly f1AtHalf: number;
  readonly precisionAtHalf: number;
  readonly recallAtHalf: number;
}

export interface PairwiseRuleDistillReading extends RuleDistillArmReading {
  readonly bestF1: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly f1AtHalf: number;
  readonly precisionAtHalf: number;
  readonly recallAtHalf: number;
  /**
   * Every blend (override, monotone, logodds) scored from the same design
   * call at zero extra cost, so the report shows the full fusion trade-off.
   */
  readonly blends: Readonly<Record<RuleBlend, PairwiseRuleBlendReading>>;
}

/** The identity-card anchored semantic execution reading on the pair scores. */
export interface PairwiseBlueprintSemanticReading extends BlueprintSemanticArmReading {
  readonly bestF1: number;
  readonly bestPrecision: number;
  readonly bestRecall: number;
  readonly f1AtHalf: number;
  readonly precisionAtHalf: number;
  readonly recallAtHalf: number;
}

/**
 * Opt-in bounded LLM gate on the pairwise score list.
 *
 * The selection is label-free: the boundary is drawn around the fixed 0.5
 * probability cut, never around the best-F1 cut. Choosing the cut with the
 * labels and then spending tokens around it would report a model that was
 * handed the answer. Cost is bounded by `tokenBudget` and `pairsPerRun`; a
 * provider error stops the loop and leaves every unread pair at its lexical
 * score (the shipped gate is fail-open).
 */
export interface PairwiseGateOptions {
  readonly apiKey: string;
  readonly provider?: string;
  readonly model?: string;
  readonly apiBaseUrl?: string;
  readonly pairsPerRun?: number;
  /** Pairs read just below the threshold, closest to the cut first (default 0). */
  readonly belowPairs?: number;
  /** Pairs read in the band beyond the margin (default 0). */
  readonly beyondPairs?: number;
  /** Rejection confidence below which a beyond-margin pair is rejected (default: threshold). */
  readonly beyondRejectBelow?: number;
  /** Verdict at or above which a below-threshold pair is lifted (default: the gate threshold). */
  readonly promotionThreshold?: number;
  /** Pairs per prompt (default 1: one pair per request). */
  readonly pairsPerPrompt?: number;
  /** Re-ask above-margin rejections with the conflict-framed prompt (default false). */
  readonly secondOpinion?: boolean;
  /** Score a second opinion needs to overrule a rejection (0-1; default the cut). */
  readonly secondOpinionThreshold?: number;
  /** Only re-ask rejections whose base score is at or above this floor (0-1; default 0). */
  readonly secondOpinionBaseFloor?: number;
  /** Re-ask above-margin rejections with an independent reviewer from another vendor (default false). */
  readonly reviewer?: boolean;
  /** Provider of the independent reviewer (default 'zhipu'). */
  readonly reviewerProvider?: string;
  /** Model of the independent reviewer (default the provider's chat model). */
  readonly reviewerModel?: string;
  /** API key for the reviewer's provider (resolved from the environment by the flag reader). */
  readonly reviewerApiKey?: string;
  /** Base URL override for the reviewer's provider. */
  readonly reviewerBaseUrl?: string;
  /** Score the reviewer needs to overrule a rejection (0-1; default the cut). */
  readonly reviewerThreshold?: number;
  /** Only review rejections whose base score is at or above this floor (0-1; default 0.9). */
  readonly reviewerBaseFloor?: number;
  /** Attach the labelled per-pair audit to the reading (default false). */
  readonly audit?: boolean;
  /** Calibrated policy fitted from a labelled audit (default none). */
  readonly policy?: GatePolicy;
  readonly tokenBudget?: number;
  readonly maxTokensPerPair?: number;
  /** Score threshold the boundary is drawn around (default 0.5, label-free). */
  readonly threshold?: number;
}

/** What the gate spent and what the gated ranking reads. */
export interface PairwiseGateReading {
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
  readonly reviewerEvaluated: number;
  readonly reviewerRecovered: number;
  /** Score the independent reviewer needed to overrule an above-margin rejection. */
  readonly reviewerThreshold: number;
  /** Base score an above-margin rejection needed before the independent reviewer read it. */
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
  readonly gatedPairs: number;
  readonly gatedBestF1: number;
  readonly gatedBestPrecision: number;
  readonly gatedBestRecall: number;
  readonly gatedF1AtHalf: number;
  readonly gatedPrecisionAtHalf: number;
  readonly gatedRecallAtHalf: number;
  /** Present only when the run asked for the audit (`--gate-audit=true`). */
  readonly audit?: GateAudit;
}

/**
 * Build the optional gate configuration from CLI flags and the environment.
 *
 * `--gate` is a real switch: `--gate=0`, `--gate=false` and `--gate=no` disable
 * the gate instead of silently spending tokens because the flag was present.
 * Numeric limits are validated before a single request is made, so a typo
 * stops the run rather than turning into `NaN` inside the budget arithmetic.
 */
export function gateOptionsFromFlags(
  readFlag: (name: string) => string | undefined = cliFlag,
  env: Readonly<Record<string, string | undefined>> = process.env,
): PairwiseGateOptions | undefined {
  const rawGate = readFlag('gate');
  if (rawGate === undefined) return undefined;
  const normalizedGate = rawGate.trim().toLowerCase();
  if (normalizedGate === '0' || normalizedGate === 'false' || normalizedGate === 'no') {
    return undefined;
  }
  if (normalizedGate !== '1' && normalizedGate !== 'true' && normalizedGate !== 'yes') {
    throw new Error(`--gate must be true/false, got "${rawGate}"`);
  }
  const apiKey = env['DEEPSEEK_API_KEY'];
  if (apiKey === undefined || apiKey.length === 0) {
    throw new Error(
      'DEEPSEEK_API_KEY is required with --gate=1: a gated run without a model measures nothing',
    );
  }
  const positiveIntegerFlag = (name: string): number | undefined => {
    const raw = readFlag(name);
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error(`--${name} must be a positive integer, got "${raw}"`);
    }
    return value;
  };
  const threshold = (() => {
    const raw = readFlag('gate-threshold');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`--gate-threshold must be a number between 0 and 1, got "${raw}"`);
    }
    return value;
  })();
  const textFlag = (name: string): string | undefined => {
    const raw = readFlag(name);
    if (raw === undefined) return undefined;
    const value = raw.trim();
    if (value.length === 0) throw new Error(`--${name} must not be empty`);
    return value;
  };
  const pairsPerRun = positiveIntegerFlag('gate-pairs');
  const belowPairs = (() => {
    const raw = readFlag('gate-below');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`--gate-below must be a non-negative integer, got "${raw}"`);
    }
    return value;
  })();
  const tokenBudget = positiveIntegerFlag('gate-budget');
  const maxTokensPerPair = positiveIntegerFlag('gate-max-tokens');
  const beyondPairs = (() => {
    const raw = readFlag('gate-beyond');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`--gate-beyond must be a non-negative integer, got "${raw}"`);
    }
    return value;
  })();
  const beyondRejectBelow = (() => {
    const raw = readFlag('gate-beyond-reject-below');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`--gate-beyond-reject-below must be a number between 0 and 1, got "${raw}"`);
    }
    return value;
  })();
  const promotionThreshold = (() => {
    const raw = readFlag('gate-promotion-threshold');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`--gate-promotion-threshold must be a number between 0 and 1, got "${raw}"`);
    }
    return value;
  })();
  const pairsPerPrompt = positiveIntegerFlag('gate-batch');
  const secondOpinion = (() => {
    const raw = readFlag('gate-second-opinion');
    if (raw === undefined) return undefined;
    const normalized = raw.trim().toLowerCase();
    if (normalized === '1' || normalized === 'true' || normalized === 'yes') return true;
    if (normalized === '0' || normalized === 'false' || normalized === 'no') return false;
    throw new Error(`--gate-second-opinion must be true/false, got "${raw}"`);
  })();
  const secondOpinionThreshold = (() => {
    const raw = readFlag('gate-second-opinion-threshold');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(
        `--gate-second-opinion-threshold must be a number between 0 and 1, got "${raw}"`,
      );
    }
    return value;
  })();
  const secondOpinionBaseFloor = (() => {
    const raw = readFlag('gate-second-opinion-floor');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`--gate-second-opinion-floor must be a number between 0 and 1, got "${raw}"`);
    }
    return value;
  })();
  const reviewer = (() => {
    const raw = readFlag('gate-reviewer');
    if (raw === undefined) return undefined;
    const normalized = raw.trim().toLowerCase();
    if (normalized === '1' || normalized === 'true' || normalized === 'yes') return true;
    if (normalized === '0' || normalized === 'false' || normalized === 'no') return false;
    throw new Error(`--gate-reviewer must be true/false, got "${raw}"`);
  })();
  const reviewerThreshold = (() => {
    const raw = readFlag('gate-reviewer-threshold');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`--gate-reviewer-threshold must be a number between 0 and 1, got "${raw}"`);
    }
    return value;
  })();
  const reviewerBaseFloor = (() => {
    const raw = readFlag('gate-reviewer-floor');
    if (raw === undefined) return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new Error(`--gate-reviewer-floor must be a number between 0 and 1, got "${raw}"`);
    }
    return value;
  })();
  const reviewerProvider = textFlag('gate-reviewer-provider');
  const reviewerModel = textFlag('gate-reviewer-model');
  const reviewerBaseUrl = textFlag('gate-reviewer-base-url');
  // The reviewer authenticates with its own vendor's key; it never borrows
  // the first pass's key. Only hosted providers with a conventional key
  // variable are accepted, so a typo in the provider name fails before any
  // request instead of sending an unauthenticated one.
  const reviewerApiKey = (() => {
    if (reviewer !== true) return undefined;
    const provider = reviewerProvider ?? 'zhipu';
    const keyEnv: Readonly<Record<string, string>> = {
      zhipu: 'ZHIPU_API_KEY',
      deepseek: 'DEEPSEEK_API_KEY',
      openai: 'OPENAI_API_KEY',
      anthropic: 'ANTHROPIC_API_KEY',
    };
    const envName = keyEnv[provider];
    if (envName === undefined) {
      throw new Error(
        `--gate-reviewer-provider=${provider} has no key variable; use zhipu, deepseek, openai or anthropic`,
      );
    }
    const key = env[envName];
    if (key === undefined || key.length === 0) {
      throw new Error(
        `${envName} is required with --gate-reviewer=1 (reviewer provider ${provider})`,
      );
    }
    return key;
  })();
  const audit = (() => {
    const raw = readFlag('gate-audit');
    if (raw === undefined) return undefined;
    const normalized = raw.trim().toLowerCase();
    if (normalized === '1' || normalized === 'true' || normalized === 'yes') return true;
    if (normalized === '0' || normalized === 'false' || normalized === 'no') return false;
    throw new Error(`--gate-audit must be true/false, got "${raw}"`);
  })();
  const provider = textFlag('gate-provider');
  const model = textFlag('gate-model');
  const apiBaseUrl = textFlag('gate-base-url');
  const policyPath = textFlag('gate-policy');
  const policyRule = textFlag('gate-policy-rule');
  const policyCorrection = textFlag('gate-policy-correction');
  if (policyRule !== undefined && policyPath === undefined) {
    throw new Error('--gate-policy-rule requires --gate-policy=<report>');
  }
  if (policyCorrection !== undefined && policyPath === undefined) {
    throw new Error('--gate-policy-correction requires --gate-policy=<report>');
  }
  if (policyRule !== undefined && policyRule !== 'risk' && policyRule !== 'floor') {
    throw new Error(`--gate-policy-rule must be "risk" or "floor", got "${policyRule}"`);
  }
  if (
    policyCorrection !== undefined &&
    policyCorrection !== 'bonferroni' &&
    policyCorrection !== 'holm' &&
    policyCorrection !== 'ebh'
  ) {
    throw new Error(
      `--gate-policy-correction must be "bonferroni", "holm" or "ebh", got "${policyCorrection}"`,
    );
  }
  const policy =
    policyPath === undefined
      ? undefined
      : loadGatePolicyFromAudit(policyPath, {
          ...(policyRule === undefined ? {} : { acceptanceRule: policyRule }),
          ...(policyCorrection === undefined ? {} : { correction: policyCorrection }),
        });
  return {
    apiKey,
    ...(provider === undefined ? {} : { provider }),
    ...(model === undefined ? {} : { model }),
    ...(apiBaseUrl === undefined ? {} : { apiBaseUrl }),
    ...(pairsPerRun === undefined ? {} : { pairsPerRun }),
    ...(belowPairs === undefined ? {} : { belowPairs }),
    ...(beyondPairs === undefined ? {} : { beyondPairs }),
    ...(beyondRejectBelow === undefined ? {} : { beyondRejectBelow }),
    ...(promotionThreshold === undefined ? {} : { promotionThreshold }),
    ...(pairsPerPrompt === undefined ? {} : { pairsPerPrompt }),
    ...(secondOpinion === undefined ? {} : { secondOpinion }),
    ...(secondOpinionThreshold === undefined ? {} : { secondOpinionThreshold }),
    ...(secondOpinionBaseFloor === undefined ? {} : { secondOpinionBaseFloor }),
    ...(reviewer === undefined ? {} : { reviewer }),
    ...(reviewerProvider === undefined ? {} : { reviewerProvider }),
    ...(reviewerModel === undefined ? {} : { reviewerModel }),
    ...(reviewerApiKey === undefined ? {} : { reviewerApiKey }),
    ...(reviewerBaseUrl === undefined ? {} : { reviewerBaseUrl }),
    ...(reviewerThreshold === undefined ? {} : { reviewerThreshold }),
    ...(reviewerBaseFloor === undefined ? {} : { reviewerBaseFloor }),
    ...(audit === undefined ? {} : { audit }),
    ...(policy === undefined ? {} : { policy }),
    ...(tokenBudget === undefined ? {} : { tokenBudget }),
    ...(maxTokensPerPair === undefined ? {} : { maxTokensPerPair }),
    ...(threshold === undefined ? {} : { threshold }),
  };
}

/** Deterministic 32-bit PRNG for the chance-pair sample. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Score labelled pairs with the shipped zero-config Fellegi-Sunter pipeline.
 */
/**
 * Rewrite the probability of already-scored pairs for a downstream arm.
 * The base match weight is dropped on purpose: `bestOperatingPoint` ranks on
 * `weight` when present, so keeping the base weight would sweep the base
 * order while `computeMetrics` reads the rewritten probability, and the same
 * 0.5 cut could then beat the reported best cut.
 */
export function rewriteScores<
  T extends { readonly weight?: number; readonly score?: number; readonly probability?: number },
>(
  pairs: readonly T[],
  probabilities: readonly number[],
): (Omit<T, 'weight'> & { score: number; probability: number })[] {
  if (pairs.length !== probabilities.length) {
    throw new Error('rewriteScores: pairs and probabilities must align');
  }
  return pairs.map((pair, index) => {
    const { weight: _weight, ...rest } = pair;
    return { ...rest, score: probabilities[index]!, probability: probabilities[index]! };
  });
}

export async function scorePairwisePairs(
  pairs: readonly PairwiseInput[],
  options: {
    readonly randomPairs?: number;
    readonly seed?: number;
    readonly gate?: PairwiseGateOptions;
    /** Rule-distillation arm (one hosted design call, local execution). */
    readonly ruleDistill?: RuleDistillArmOptions;
    /** Identity-card anchored semantic execution over the boundary candidates. */
    readonly blueprintSemantic?: {
      readonly options: BlueprintSemanticArmOptions;
      readonly identityCard: string;
    };
  } = {},
): Promise<PairwiseBoardReading> {
  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as any;
  const started = performance.now();
  const left = pairs.map((pair) => structuredClone(pair.left));
  const right = pairs.map((pair) => structuredClone(pair.right));
  core.preprocessRecords(left);
  core.preprocessRecords(right);
  const all = [...left, ...right];
  const { config } = core.autoConfigure(all);
  const corpus = core.buildCorpusScorer(all, config.comparisons);
  const vectors = pairs.map((_, i) =>
    core.generateComparisonVectors(left[i]!, right[i]!, config.comparisons, new Map(), corpus),
  );

  // Uniform random pairs for the chance-agreement distribution u: the pairs
  // arrive already paired, so a chance pair draws two independent records
  // from the two sides rather than reusing a labelled row.
  const rand = mulberry32(options.seed ?? 20261226);
  const chanceTarget = Math.min(options.randomPairs ?? 20_000, left.length * right.length);
  const chanceVectors: unknown[][] = [];
  for (let i = 0; i < chanceTarget; i++) {
    const li = Math.floor(rand() * left.length);
    const ri = Math.floor(rand() * right.length);
    chanceVectors.push(
      core.generateComparisonVectors(left[li]!, right[ri]!, config.comparisons, new Map(), corpus),
    );
  }

  const rows = core.levelRowsFromVectors(vectors, config.comparisons);
  const chanceRows =
    chanceTarget >= 2 ? core.levelRowsFromVectors(chanceVectors, config.comparisons) : [];
  const trained = core.trainFromLevels(rows, config.comparisons, {
    ...(chanceRows.length >= 2 ? { randomRows: chanceRows } : {}),
  });
  const comparisonKeys = config.comparisons.flatMap(
    (spec: { field: string; levels: readonly { label: string }[] }) => [
      ...spec.levels.map((level) => `${spec.field}:${level.label}`),
      `${spec.field}:*`,
    ],
  );
  const params = trained?.parameters ?? core.createDefaultParameters(comparisonKeys);

  const scored = pairs.map((pair, i) => {
    const mw = core.computeAggregateMatchWeight(vectors[i]!, params);
    return {
      leftId: i,
      rightId: i,
      score: mw.probability,
      probability: mw.probability,
      weight: mw.totalWeight,
      positive: pair.positive,
    };
  });
  const ids = pairs.map((_, i) => String(i));
  const positives = new Set(
    scored.filter((p) => p.positive).map((p) => pairKey(ids[p.leftId]!, ids[p.rightId]!)),
  );
  const best = bestOperatingPoint(scored, positives, ids, ids, 0.5);
  const atHalf = computeMetrics(scored, positives, ids, ids, 0.5);
  // The rule arm is independent of the gate: both read the base scores and
  // neither feeds the other, so requesting both reports two readings side by
  // side rather than composing them.
  let ruleDistill: PairwiseRuleDistillReading | undefined;
  if (options.ruleDistill !== undefined) {
    const outcome = await applyRuleDistillation(
      left,
      right,
      scored.map((pair) => pair.probability),
      options.ruleDistill,
    );
    const blends = Object.fromEntries(
      RULE_BLENDS.map((mode) => {
        const blendScored = rewriteScores(scored, outcome.blends[mode].probabilities);
        const blendBest = bestOperatingPoint(blendScored, positives, ids, ids, 0.5);
        const blendHalf = computeMetrics(blendScored, positives, ids, ids, 0.5);
        const reading: PairwiseRuleBlendReading = {
          bestF1: blendBest.metrics.f1,
          bestPrecision: blendBest.metrics.precision,
          bestRecall: blendBest.metrics.recall,
          f1AtHalf: blendHalf.f1,
          precisionAtHalf: blendHalf.precision,
          recallAtHalf: blendHalf.recall,
        };
        return [mode, reading] as const;
      }),
    ) as Record<RuleBlend, PairwiseRuleBlendReading>;
    const primary = blends[outcome.reading.blend];
    ruleDistill = {
      ...outcome.reading,
      bestF1: primary.bestF1,
      bestPrecision: primary.bestPrecision,
      bestRecall: primary.bestRecall,
      f1AtHalf: primary.f1AtHalf,
      precisionAtHalf: primary.precisionAtHalf,
      recallAtHalf: primary.recallAtHalf,
      blends,
    };
  }
  let blueprintSemantic: PairwiseBlueprintSemanticReading | undefined;
  if (options.blueprintSemantic !== undefined) {
    const semantic = options.blueprintSemantic;
    const outcome = await applyBlueprintSemantic(
      left,
      right,
      scored.map((pair) => pair.probability),
      semantic.identityCard,
      semantic.options,
    );
    const semanticScored = rewriteScores(scored, outcome.probabilities);
    const semanticBest = bestOperatingPoint(semanticScored, positives, ids, ids, 0.5);
    const semanticHalf = computeMetrics(semanticScored, positives, ids, ids, 0.5);
    blueprintSemantic = {
      ...outcome.reading,
      bestF1: semanticBest.metrics.f1,
      bestPrecision: semanticBest.metrics.precision,
      bestRecall: semanticBest.metrics.recall,
      f1AtHalf: semanticHalf.f1,
      precisionAtHalf: semanticHalf.precision,
      recallAtHalf: semanticHalf.recall,
    };
  }
  let gate: PairwiseGateReading | undefined;
  if (options.gate !== undefined) {
    const gateOptions = options.gate;
    const threshold = gateOptions.threshold ?? 0.5;
    const outcome = await core.runBoundaryGate(
      scored.map((pair) => ({
        leftId: pair.leftId,
        rightId: pair.rightId,
        score: pair.probability,
        probability: pair.probability,
        weight: pair.weight,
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
    const after = new Map<number, { score: number; probability?: number; weight?: number }>();
    for (const pair of outcome.pairs as readonly {
      leftId: number;
      score: number;
      probability?: number;
      weight?: number;
    }[]) {
      after.set(pair.leftId, pair);
    }
    // The gate's survivors carry the gate's scores: a promoted pair has its
    // probability and weight lifted, so reusing the original row would hide
    // the promotion from both readings.
    const gated = scored
      .filter((pair) => after.has(pair.leftId))
      .map((pair) => {
        const kept = after.get(pair.leftId)!;
        return {
          ...pair,
          score: kept.score,
          probability: kept.probability ?? kept.score,
          ...(kept.weight === undefined ? {} : { weight: kept.weight }),
        };
      });
    const gatedBest = bestOperatingPoint(gated, positives, ids, ids, 0.5);
    const gatedHalf = computeMetrics(gated, positives, ids, ids, 0.5);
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
      gatedPairs: gated.length,
      gatedBestF1: gatedBest.metrics.f1,
      gatedBestPrecision: gatedBest.metrics.precision,
      gatedBestRecall: gatedBest.metrics.recall,
      gatedF1AtHalf: gatedHalf.f1,
      gatedPrecisionAtHalf: gatedHalf.precision,
      gatedRecallAtHalf: gatedHalf.recall,
      ...(gateOptions.audit === true
        ? {
            audit: buildGateAudit({
              base: scored.map((pair) => pair.probability),
              positives: scored.map((pair) => pair.positive),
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
    pairs: pairs.length,
    positives: positives.size,
    bestF1: best.metrics.f1,
    bestPrecision: best.metrics.precision,
    bestRecall: best.metrics.recall,
    bestThresholdBits: best.threshold,
    f1AtHalf: atHalf.f1,
    precisionAtHalf: atHalf.precision,
    recallAtHalf: atHalf.recall,
    lambda: params.lambda,
    comparisons: config.comparisons.map(
      (c: { field: string; scorerName: string }) => `${c.field}:${c.scorerName}`,
    ),
    wallMs: Math.round(performance.now() - started),
    ...(gate === undefined ? {} : { gate }),
    ...(ruleDistill === undefined ? {} : { ruleDistill }),
    ...(blueprintSemantic === undefined ? {} : { blueprintSemantic }),
  };
}

/** One published reference row rendered under a board's table. */
export interface BoardBaseline {
  readonly name: string;
  readonly f1: number;
  readonly usesLLM: boolean;
  readonly stack: string;
}

/** Format the neutral causes of one re-ask stage for the report sentence. */
function neutralCauseSuffix(total: number, counts: readonly [string, number][]): string {
  if (total === 0) return '';
  const parts = counts
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${count} ${label}`);
  return ` (${total} neutral: ${parts.join(', ')})`;
}

/** Render a pairwise board report as Markdown. */
export function renderPairwiseMarkdown(
  title: string,
  reading: PairwiseBoardReading & { readonly sample: string },
  baselines: readonly BoardBaseline[],
  baselineHeading = 'Published baseline',
): string {
  const lines = [
    `# ${title} — zero-config pairwise board`,
    '',
    `Sample: ${reading.sample}. Pairs: ${reading.pairs} (${reading.positives} positive).`,
    '',
    '| Reading | F1 | Precision | Recall |',
    '| --- | ---: | ---: | ---: |',
    `| Best operating point (weight bits) | ${reading.bestF1.toFixed(4)} | ${reading.bestPrecision.toFixed(4)} | ${reading.bestRecall.toFixed(4)} |`,
    `| Fixed 0.5 probability cut | ${reading.f1AtHalf.toFixed(4)} | ${reading.precisionAtHalf.toFixed(4)} | ${reading.recallAtHalf.toFixed(4)} |`,
    '',
    `EM prior lambda ${reading.lambda.toFixed(4)}; comparisons: ${reading.comparisons.join(', ')}.`,
  ];
  if (baselines.length > 0) {
    lines.push(
      '',
      `| ${baselineHeading} | F1 | LLM | Stack |`,
      '| --- | ---: | --- | --- |',
      ...baselines.map(
        (row) =>
          `| ${row.name} | ${row.f1.toFixed(4)} | ${row.usesLLM ? 'yes' : 'no'} | ${row.stack} |`,
      ),
    );
  }
  if (reading.gate !== undefined) {
    const gate = reading.gate;
    const requested = gate.pairsPerRun + gate.belowPairs + gate.beyondPairs;
    const belowNote =
      gate.belowPairs > 0
        ? `; ${gate.belowEvaluated} below-cut pairs read and ${gate.promoted} promoted at verdict >= ${gate.promotionThreshold}`
        : '';
    const beyondNote =
      gate.beyondPairs > 0
        ? `; ${gate.beyondEvaluated} beyond-margin pairs read (${gate.uncertain} kept on an unsure rejection)`
        : '';
    const secondOpinionNeutral =
      gate.secondOpinionUnparseable +
      gate.secondOpinionCircuitOpen +
      gate.secondOpinionRequestFailed +
      gate.secondOpinionDeclined;
    const reviewerNeutral =
      gate.reviewerUnparseable +
      gate.reviewerCircuitOpen +
      gate.reviewerRequestFailed +
      gate.reviewerDeclined;
    const secondOpinionNote =
      gate.secondOpinionEvaluated > 0
        ? `; ${gate.secondOpinionEvaluated} rejected above-cut pairs re-asked with the conflict prompt and ${gate.secondOpinionRecovered} recovered at verdict >= ${gate.secondOpinionThreshold}` +
          neutralCauseSuffix(secondOpinionNeutral, [
            ['unparseable', gate.secondOpinionUnparseable],
            ['circuit open', gate.secondOpinionCircuitOpen],
            ['failed', gate.secondOpinionRequestFailed],
            ['declined', gate.secondOpinionDeclined],
          ])
        : '';
    const reviewerNote =
      gate.reviewerEvaluated > 0
        ? `; ${gate.reviewerEvaluated} rejected above-cut pairs reviewed by an independent model and ${gate.reviewerRecovered} recovered at verdict >= ${gate.reviewerThreshold}` +
          neutralCauseSuffix(reviewerNeutral, [
            ['unparseable', gate.reviewerUnparseable],
            ['circuit open', gate.reviewerCircuitOpen],
            ['failed', gate.reviewerRequestFailed],
            ['declined', gate.reviewerDeclined],
          ])
        : '';
    const policyNote =
      gate.policyOverruledRejections > 0 || gate.policyOverruledAcceptances > 0
        ? `; the calibrated policy overruled ${gate.policyOverruledRejections} rejection(s) and ${gate.policyOverruledAcceptances} acceptance(s)`
        : '';
    lines.push(
      '',
      '### Bounded LLM gate (opt-in, label-free boundary)',
      '',
      `Boundary drawn at the fixed ${gate.threshold} probability cut; ${gate.evaluated} of ${requested} requested pairs read: ${gate.accepted} accepted, ${gate.rejected} rejected, ${gate.neutral} neutral (${gate.unparseable} unparseable, ${gate.circuitOpen} circuit open, ${gate.requestFailed} failed, ${gate.declined} declined)${belowNote}${beyondNote}${secondOpinionNote}${reviewerNote}${policyNote}${gate.stoppedForBudget ? '; stopped at the token budget' : ''}.`,
      '',
      '| Gated reading | F1 | Precision | Recall |',
      '| --- | ---: | ---: | ---: |',
      `| Best operating point (weight bits) | ${gate.gatedBestF1.toFixed(4)} | ${gate.gatedBestPrecision.toFixed(4)} | ${gate.gatedBestRecall.toFixed(4)} |`,
      `| Fixed 0.5 probability cut | ${gate.gatedF1AtHalf.toFixed(4)} | ${gate.gatedPrecisionAtHalf.toFixed(4)} | ${gate.gatedRecallAtHalf.toFixed(4)} |`,
      '',
      `Gate cost: ${gate.promptTokens} prompt + ${gate.completionTokens} completion tokens = $${gate.costUSD.toFixed(6)} for ${reading.pairs} pairs (${gate.gatedPairs} pairs after the gate).`,
    );
    if (gate.audit !== undefined) {
      lines.push(
        '',
        '#### Gate audit (labelled populations)',
        '',
        ...renderGateAuditMarkdown(gate.audit),
      );
    }
  }
  if (reading.ruleDistill !== undefined) {
    const arm = reading.ruleDistill;
    lines.push(
      '',
      '### Rule distillation (one design call, zero-token execution)',
      '',
      `Identity card: ${arm.identityCard}`,
      '',
      `Design: ${arm.designRecords} pseudonymized records + ${arm.designPairs} near-duplicate pairs, ${arm.replacedValues} values replaced (leak-free); policy: ${arm.rules} rule(s) over ${arm.conditions} condition(s); ${arm.firedPairs} pairs decided by a rule (${arm.firedMatch} match / ${arm.firedNoMatch} no_match), ${arm.passedPairs} passed to the base score.`,
      '',
      '| Rule-distilled reading | F1 | Precision | Recall |',
      '| --- | ---: | ---: | ---: |',
      `| Best operating point | ${arm.bestF1.toFixed(4)} | ${arm.bestPrecision.toFixed(4)} | ${arm.bestRecall.toFixed(4)} |`,
      `| Fixed 0.5 probability cut | ${arm.f1AtHalf.toFixed(4)} | ${arm.precisionAtHalf.toFixed(4)} | ${arm.recallAtHalf.toFixed(4)} |`,
      '',
      '| Blend | Best F1 | Best P | Best R | 0.5-cut F1 | 0.5-cut P | 0.5-cut R |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...RULE_BLENDS.map((mode) => {
        const reading = arm.blends[mode];
        return `| ${mode} | ${reading.bestF1.toFixed(4)} | ${reading.bestPrecision.toFixed(4)} | ${reading.bestRecall.toFixed(4)} | ${reading.f1AtHalf.toFixed(4)} | ${reading.precisionAtHalf.toFixed(4)} | ${reading.recallAtHalf.toFixed(4)} |`;
      }),
      '',
      `Reported blend: ${arm.blend}.`,
      '',
      ...arm.ruleLines.map((line, index) => `- ${line} — ${arm.ruleHits[index] ?? 0} pair(s)`),
      '',
      `Design cost: ${arm.promptTokens} prompt + ${arm.completionTokens} completion tokens = $${arm.costUSD.toFixed(6)} for ${reading.pairs} pairs (inference tokens: 0).`,
    );
  }
  if (reading.blueprintSemantic !== undefined) {
    const arm = reading.blueprintSemantic;
    lines.push(
      '',
      '### Identity-card anchored semantic execution',
      '',
      `Identity card: ${arm.identityCard}`,
      '',
      `Execution: ${arm.evaluated} of ${arm.candidates} boundary candidates evaluated by ${arm.provider}/${arm.model} with the anchored prompt; cost ${arm.promptTokens} prompt + ${arm.completionTokens} completion tokens = $${arm.costUSD.toFixed(6)}; stopped for budget: ${arm.stoppedForBudget ? 'yes' : 'no'}.`,
      '',
      '| Anchored reading | F1 | Precision | Recall |',
      '| --- | ---: | ---: | ---: |',
      `| Best operating point | ${arm.bestF1.toFixed(4)} | ${arm.bestPrecision.toFixed(4)} | ${arm.bestRecall.toFixed(4)} |`,
      `| Fixed 0.5 probability cut | ${arm.f1AtHalf.toFixed(4)} | ${arm.precisionAtHalf.toFixed(4)} | ${arm.recallAtHalf.toFixed(4)} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}

/** Read a `--name=value` CLI flag. */
export function cliFlag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}
