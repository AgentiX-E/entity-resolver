// Per-pair LLM decision protocol on the pair-wise boards.
//
// The published WDC Products leaderboard (WizWand) and the decision-model
// literature (arXiv:2610.34626) score a board by asking the model about one
// labelled pair at a time. This arm runs that protocol through the product's
// own per-pair scorer (`scoreWithLLM`), so the benchmark measures the shipped
// path: one prompt per pair, `{"score": 0..1}` answer, threshold at 0.5, a
// neutral answer counted as "no match". It is the protocol-level counterpart
// of the two-round arm, which pays for candidate lists instead of pairs, and
// its cost per pair makes the accuracy-per-dollar comparison direct.
import { performance } from 'node:perf_hooks';
import { designRetryTemperature, withDesignRetry } from './design-retry.js';
import {
  anchoredIndices,
  contentRecord,
  ROUNDS_BM25_FIELDS,
  strideIndices,
} from './blueprint-rounds-arm.js';
import { strideSample } from './blueprint-blocking-arm.js';
import type { RoundsDatasetKind } from './blueprint-rounds-arm.js';

const HERE = new URL('.', import.meta.url).pathname;

/** Prompt framing of the per-pair protocol. */
export type PairwisePromptStyle =
  'similarity' | 'conflict' | 'anchored' | 'rule-guided' | 'rule-guided-card';

export const PAIRWISE_PROMPT_STYLES: readonly PairwisePromptStyle[] = [
  'similarity',
  'conflict',
  'anchored',
  'rule-guided',
  'rule-guided-card',
];

/** Default ceiling on pairs scored in one run (the largest board has 4,500). */
export const PAIRWISE_DEFAULT_MAX_PAIRS = 5_000;

/** Thresholds reported in the sweep, on the model's 0..1 score. */
export const PAIRWISE_SWEEP_THRESHOLDS: readonly number[] = [0.1, 0.3, 0.5, 0.7, 0.9];

export interface PairwiseDecisionArmOptions {
  readonly apiKey: string;
  readonly dataset?: RoundsDatasetKind;
  readonly provider?: 'deepseek' | 'zhipu';
  readonly model?: string;
  readonly baseUrl?: string;
  /** Prompt framing (default `similarity`, the zero-shot question). */
  readonly promptStyle?: PairwisePromptStyle;
  /** Records kept per side (default: every record of both tables). */
  readonly recordsPerSide?: number;
  /** Keep every record a labelled pair names in the slice (default off). */
  readonly includeLabelledRecords?: boolean;
  /** Cap on labelled pairs scored (default 5,000); the sample keeps the ratio. */
  readonly maxPairs?: number;
  /** Hard ceiling on the estimated USD spend of the whole run. */
  readonly maxCostUSD?: number;
  /** Concurrent requests (default 12). */
  readonly concurrency?: number;
  /** Completion token cap per pair (default 200). */
  readonly maxTokens?: number;
  /** Design-call seed and caps for the `anchored` style (defaults as in the arm). */
  readonly seed?: number;
  readonly designMaxTokens?: number;
  readonly designMaxValueChars?: number;
  /** Score both record orders and average them (see `LLMScorerConfig.bidirectional`). */
  readonly bidirectional?: boolean;
  /** Chain-of-thought switch forwarded to the scorer (DeepSeek reasoning models). */
  readonly thinking?: 'enabled' | 'disabled';
  /** Append the cross-lingual note to the pair prompt (see `LLMScorerConfig.crossLingual`). */
  readonly crossLingual?: boolean;
  /**
   * Frozen identity card for the `anchored` and `rule-guided-card` styles.
   *
   * When present the arm skips the design call and reuses this exact card, so
   * two cells differ only by board, not by a card draw (the i160 finding that
   * anchored's variance is card sampling). `designCostUSD` is then zero.
   */
  readonly identityCard?: string;
}

export interface PairwiseConfusion {
  readonly tp: number;
  readonly fp: number;
  readonly fn: number;
  readonly tn: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
}

export interface PairwiseThresholdPoint extends PairwiseConfusion {
  readonly threshold: number;
}

/** One labelled pair mapped onto the board's numeric record indexes. */
export interface PairwiseScoredPair {
  readonly left: number;
  readonly right: number;
  readonly positive: boolean;
}

/**
 * One stored per-pair verdict, in scored order.
 *
 * The report keeps the numeric score, the label and whether the reply was
 * neutral so a threshold chosen on a separate validation split can be applied
 * to the test scores without another LLM call (`pairwise-calibration.ts`).
 */
export interface PairwiseScoreRow {
  readonly score: number;
  readonly positive: boolean;
  readonly neutral: boolean;
  /** Verdict of the original record order, present only when both orders were scored. */
  readonly forwardScore?: number;
  /** Verdict of the swapped record order, present only when both orders were scored. */
  readonly swappedScore?: number;
}

export interface PairwiseDecisionReading {
  readonly protocol: 'pairwise';
  readonly provider: string;
  readonly model: string;
  readonly dataset: RoundsDatasetKind;
  readonly promptStyle: PairwisePromptStyle;
  readonly identityCard?: string;
  /** Whether the card was drawn by a design call or supplied frozen. */
  readonly identityCardSource?: 'design' | 'frozen';
  readonly bidirectional: boolean;
  readonly crossLingual: boolean;
  readonly thinking?: 'enabled' | 'disabled';
  readonly maxTokens: number;
  readonly labelledPairs: number;
  readonly evaluatedPairs: number;
  readonly sampledPairs: number;
  readonly skippedPairs: number;
  readonly truncated: boolean;
  readonly positives: number;
  readonly negatives: number;
  readonly calls: number;
  readonly neutral: {
    readonly unparseable: number;
    readonly circuitOpen: number;
    readonly requestFailed: number;
    readonly declined: number;
  };
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
  readonly designCostUSD: number;
  readonly estimatedCostUSD: number;
  readonly stoppedForBudget: boolean;
  readonly threshold: number;
  readonly confusion: PairwiseConfusion;
  readonly sweep: readonly PairwiseThresholdPoint[];
  readonly scores: readonly PairwiseScoreRow[];
  readonly costPerThousandPairs: number;
  readonly generatedAt: string;
  readonly wallMs: number;
}

export interface PairwiseDecisionOutcome {
  readonly reading: PairwiseDecisionReading;
}

function loadCore(): Promise<any> {
  return import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  ) as Promise<any>;
}

/**
 * Deterministic stratified sample of labelled pairs.
 *
 * A plain stride over the pair list would follow the file order, and the WDC
 * pair files list positives before negatives: a stride sample would then keep
 * a different positive ratio than the board. Sampling each class with its own
 * stride keeps the board's ratio (rounded to the nearest pair) and is fully
 * reproducible from the input order.
 */
export function stratifiedPairSample<T extends { readonly positive: boolean }>(
  pairs: readonly T[],
  maxPairs: number,
): T[] {
  if (!Number.isInteger(maxPairs) || maxPairs < 1) {
    throw new Error('pairwise arm: maxPairs must be a positive integer');
  }
  if (pairs.length <= maxPairs) return [...pairs];
  const positives = pairs.filter((pair) => pair.positive);
  const negatives = pairs.filter((pair) => !pair.positive);
  const positiveRatio = pairs.length === 0 ? 0 : positives.length / pairs.length;
  const positiveCount = Math.min(positives.length, Math.round(maxPairs * positiveRatio));
  const negativeCount = Math.min(negatives.length, maxPairs - positiveCount);
  const keptPositives =
    positiveCount === 0
      ? []
      : strideIndices(positives.length, positiveCount).map((i) => positives[i]!);
  const keptNegatives =
    negativeCount === 0
      ? []
      : strideIndices(negatives.length, negativeCount).map((i) => negatives[i]!);
  const positiveSet = new Set(keptPositives);
  const negativeSet = new Set(keptNegatives);
  // Restore the input order so the sample is a subsequence of the board.
  return pairs.filter((pair) => (pair.positive ? positiveSet : negativeSet).has(pair));
}

/**
 * Confusion of one set of verdicts at `threshold`.
 *
 * A neutral verdict (unparseable, circuit-open, failed request, declined) is
 * counted as "no match": the same fail-closed reading as an unparseable list in
 * the two-round arm, so a broken answer can never manufacture a match.
 */
export function confusionAt<T extends PairwiseScoreRow>(
  pairs: readonly T[],
  threshold: number,
): PairwiseConfusion {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const pair of pairs) {
    const predicted = !pair.neutral && pair.score >= threshold;
    if (pair.positive) {
      if (predicted) tp++;
      else fn++;
    } else if (predicted) fp++;
    else tn++;
  }
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { tp, fp, fn, tn, precision, recall, f1 };
}

/** Run the per-pair protocol on one board slice. */
export async function runPairwiseDecisionArm(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  labelledPairs: readonly {
    readonly leftId: string;
    readonly rightId: string;
    readonly positive: boolean;
  }[],
  options: PairwiseDecisionArmOptions,
): Promise<PairwiseDecisionOutcome> {
  if (options.apiKey.length === 0) throw new Error('pairwise arm: apiKey is required');
  const core = await loadCore();
  const providerKind = options.provider ?? 'deepseek';
  const model = options.model ?? (providerKind === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  const promptStyle = options.promptStyle ?? 'similarity';
  if (!PAIRWISE_PROMPT_STYLES.includes(promptStyle)) {
    throw new Error(`pairwise arm: promptStyle must be ${PAIRWISE_PROMPT_STYLES.join(', ')}`);
  }
  const dataset = options.dataset ?? 'wdc-block-s';
  const maxPairs = options.maxPairs ?? PAIRWISE_DEFAULT_MAX_PAIRS;
  const concurrency = options.concurrency ?? 12;
  const maxTokens = options.maxTokens ?? 200;
  const maxCostUSD = options.maxCostUSD;
  if (maxCostUSD !== undefined && (!Number.isFinite(maxCostUSD) || maxCostUSD <= 0)) {
    throw new Error('pairwise arm: maxCostUSD must be a positive number');
  }
  for (const [name, value] of [
    ['concurrency', concurrency],
    ['maxTokens', maxTokens],
    ['maxPairs', maxPairs],
  ] as const) {
    if (!Number.isInteger(value) || value < 1) {
      throw new Error(`pairwise arm: ${name} must be a positive integer`);
    }
  }
  const started = performance.now();
  const generatedAt = new Date().toISOString();

  // 1. Corpus slice and numeric record indexes (left first, then right).
  const leftLimit = options.recordsPerSide ?? left.length;
  const rightLimit = options.recordsPerSide ?? right.length;
  const leftPositions = options.includeLabelledRecords
    ? anchoredIndices(left, leftLimit, new Set(labelledPairs.map((pair) => pair.leftId)))
    : strideIndices(left.length, leftLimit);
  const rightPositions = options.includeLabelledRecords
    ? anchoredIndices(right, rightLimit, new Set(labelledPairs.map((pair) => pair.rightId)))
    : strideIndices(right.length, rightLimit);
  const records: Record<string, string>[] = [];
  const indexByKey = new Map<string, number>();
  for (const position of leftPositions) {
    const row = left[position]!;
    const id = String(row.id ?? position);
    indexByKey.set(`A:${id}`, records.length);
    records.push(contentRecord(row));
  }
  for (const position of rightPositions) {
    const row = right[position]!;
    const id = String(row.id ?? position);
    indexByKey.set(`B:${id}`, records.length);
    records.push(contentRecord(row));
  }

  // 2. Labelled pairs inside the slice, then the deterministic stratified sample.
  const inSlice: (PairwiseScoredPair & { readonly positive: boolean })[] = [];
  let skippedPairs = 0;
  for (const pair of labelledPairs) {
    const leftIndex = indexByKey.get(`A:${pair.leftId}`);
    const rightIndex = indexByKey.get(`B:${pair.rightId}`);
    if (leftIndex === undefined || rightIndex === undefined) {
      skippedPairs++;
      continue;
    }
    inSlice.push({ left: leftIndex, right: rightIndex, positive: pair.positive });
  }
  const sampled = stratifiedPairSample(inSlice, maxPairs);
  const positives = sampled.filter((pair) => pair.positive).length;

  // 3. Identity card: a frozen card replaces the design call; otherwise the
  // anchored style pays one design call for a fresh card.
  let identityCard: string | undefined;
  let identityCardSource: 'design' | 'frozen' | undefined;
  let designCostUSD = 0;
  if (promptStyle === 'anchored' || promptStyle === 'rule-guided-card') {
    if (options.identityCard !== undefined) {
      if (options.identityCard.trim().length === 0) {
        throw new Error('pairwise arm: identityCard must be a non-empty string');
      }
      identityCard = options.identityCard;
      identityCardSource = 'frozen';
    } else {
      identityCardSource = 'design';
      const provider = core.createLLMProvider({
        kind: providerKind,
        model,
        apiKey: options.apiKey,
        ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
      });
      const designSample = strideSample(records, Math.min(records.length, 400));
      const rulePolicy = (await withDesignRetry((attempt) =>
        core.distillRulePolicy(provider, {
          temperature: designRetryTemperature(attempt),
          records: designSample,
          fields: [...ROUNDS_BM25_FIELDS],
          seed: options.seed ?? 20261228,
          maxTokens: options.designMaxTokens ?? 3000,
          maxValueChars: options.designMaxValueChars ?? 80,
          cardStyle: 'structured',
        }),
      )) as any;
      identityCard = rulePolicy.policy.identityCard as string;
      designCostUSD = core.estimateCostUsd(
        rulePolicy.usage,
        core.PROVIDER_PRESETS[providerKind].pricing,
      ) as number;
    }
  }

  // 4. Pre-run estimate: refuse a dispatch that could not fit its own cap.
  const fieldsPerRecord =
    records.length === 0
      ? 0
      : records.reduce((sum, record) => sum + Object.keys(record).length, 0) / records.length;
  const estimate = core.estimateLLMCost(sampled.length, fieldsPerRecord, providerKind, model) as {
    estimatedCostUSD: number;
  };
  const estimatedCostUSD = estimate.estimatedCostUSD + designCostUSD;
  if (maxCostUSD !== undefined && estimatedCostUSD > maxCostUSD) {
    throw new Error(
      `pairwise arm: estimated cost $${estimatedCostUSD.toFixed(4)} exceeds the $${maxCostUSD} cap; ` +
        'lower --blueprint-rounds-records-per-side or raise --blueprint-rounds-max-cost-usd',
    );
  }

  // 5. Score the pairs through the product's per-pair path, in budget-checked chunks.
  core.resetCircuitBreaker();
  const bidirectional = options.bidirectional === true;
  const crossLingual = options.crossLingual === true;
  const scored: (PairwiseScoredPair & {
    readonly score: number;
    readonly neutral: boolean;
    readonly forwardScore?: number;
    readonly swappedScore?: number;
  })[] = [];
  const neutral = { unparseable: 0, circuitOpen: 0, requestFailed: 0, declined: 0 };
  let calls = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let costUSD = 0;
  let stoppedForBudget = false;
  const chunkSize = Math.max(1, concurrency) * 5;
  for (let offset = 0; offset < sampled.length; offset += chunkSize) {
    if (maxCostUSD !== undefined && costUSD + designCostUSD >= maxCostUSD) {
      stoppedForBudget = true;
      break;
    }
    const chunk = sampled.slice(offset, offset + chunkSize);
    const results = (await core.scoreWithLLM(
      chunk.map((pair) => ({
        leftId: pair.left,
        rightId: pair.right,
        score: 0.5,
        probability: 0.5,
      })),
      records,
      {
        apiKey: options.apiKey,
        provider: providerKind,
        model,
        ...(options.baseUrl === undefined ? {} : { apiBaseUrl: options.baseUrl }),
        promptStyle,
        ...(identityCard === undefined ? {} : { identityCard }),
        ...(bidirectional ? { bidirectional: true } : {}),
        ...(crossLingual ? { crossLingual: true } : {}),
        ...(options.thinking === undefined ? {} : { thinking: options.thinking }),
        maxTokens,
        batchSize: concurrency,
        pairsPerPrompt: 1,
        maxRetries: core.providerRetryPolicy(providerKind).maxRetries,
        retryBaseMs: core.providerRetryPolicy(providerKind).retryBaseMs,
        maxRetryDelayMs: core.providerRetryPolicy(providerKind).maxRetryDelayMs,
        minIntervalMs: core.providerRetryPolicy(providerKind).minIntervalMs,
        circuitBreakerThreshold: Number.MAX_SAFE_INTEGER,
      },
    )) as {
      leftId: number;
      rightId: number;
      llmScore: number;
      neutralCause?: 'unparseable' | 'circuitOpen' | 'requestFailed' | 'declined';
      cost?: { promptTokens: number; completionTokens: number; costUSD: number };
      forwardScore?: number;
      swappedScore?: number;
    }[];
    const byKey = new Map(chunk.map((pair) => [`${pair.left}:${pair.right}`, pair] as const));
    for (const result of results) {
      // A bidirectional verdict is two HTTP requests (forward and swapped).
      calls += bidirectional ? 2 : 1;
      if (result.cost !== undefined) {
        promptTokens += result.cost.promptTokens;
        completionTokens += result.cost.completionTokens;
        costUSD += result.cost.costUSD;
      }
      if (result.neutralCause !== undefined) neutral[result.neutralCause]++;
      const pair = byKey.get(`${result.leftId}:${result.rightId}`);
      if (pair === undefined) continue;
      scored.push({
        left: pair.left,
        right: pair.right,
        positive: pair.positive,
        score: result.llmScore,
        neutral: result.neutralCause !== undefined,
        ...(result.forwardScore === undefined ? {} : { forwardScore: result.forwardScore }),
        ...(result.swappedScore === undefined ? {} : { swappedScore: result.swappedScore }),
      });
    }
  }

  const threshold = 0.5;
  const confusion = confusionAt(scored, threshold);
  const sweep = PAIRWISE_SWEEP_THRESHOLDS.map((point) => ({
    threshold: point,
    ...confusionAt(scored, point),
  }));
  const reading: PairwiseDecisionReading = {
    protocol: 'pairwise',
    provider: providerKind,
    model,
    dataset,
    promptStyle,
    ...(identityCard === undefined ? {} : { identityCard }),
    ...(identityCardSource === undefined ? {} : { identityCardSource }),
    bidirectional,
    crossLingual,
    ...(options.thinking === undefined ? {} : { thinking: options.thinking }),
    maxTokens,
    labelledPairs: labelledPairs.length,
    evaluatedPairs: inSlice.length,
    sampledPairs: sampled.length,
    skippedPairs,
    truncated: sampled.length < inSlice.length,
    positives,
    negatives: sampled.length - positives,
    calls,
    neutral,
    promptTokens,
    completionTokens,
    costUSD,
    designCostUSD,
    estimatedCostUSD,
    stoppedForBudget,
    threshold,
    confusion,
    sweep,
    scores: scored.map((pair) => ({
      score: pair.score,
      positive: pair.positive,
      neutral: pair.neutral,
      ...(pair.forwardScore === undefined ? {} : { forwardScore: pair.forwardScore }),
      ...(pair.swappedScore === undefined ? {} : { swappedScore: pair.swappedScore }),
    })),
    costPerThousandPairs:
      scored.length === 0 ? 0 : ((costUSD + designCostUSD) / scored.length) * 1000,
    generatedAt,
    wallMs: Math.round(performance.now() - started),
  };
  return { reading };
}

/** Render the pairwise reading as the report's Markdown. */
export function renderPairwiseDecisionMarkdown(reading: PairwiseDecisionReading): string {
  const pct = (value: number): string => (value * 100).toFixed(2);
  const lines: string[] = [
    `# Per-pair LLM decision — ${reading.dataset} (${reading.provider} / ${reading.model})`,
    '',
    `- Protocol: one prompt per labelled pair, \`{"score": 0..1}\`, threshold ${reading.threshold}, a neutral answer counted as no match`,
    `- Prompt style: ${reading.promptStyle}${reading.identityCard === undefined ? '' : reading.identityCardSource === 'frozen' ? ' (frozen identity card, no design call)' : ' (identity card from the design call)'}`,
    ...(reading.crossLingual
      ? [
          '- Cross-lingual note: on — the prompt states that a language difference is neither a conflict nor evidence of a match',
        ]
      : []),
    ...(reading.bidirectional
      ? [
          '- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`',
        ]
      : []),
    `- Labelled pairs: ${reading.labelledPairs} (in slice ${reading.evaluatedPairs}, scored ${reading.sampledPairs}${reading.truncated ? ', sampled' : ''}, skipped ${reading.skippedPairs}); positives ${reading.positives}, negatives ${reading.negatives}`,
    `- Calls: ${reading.calls}; neutral: unparseable ${reading.neutral.unparseable}, circuit-open ${reading.neutral.circuitOpen}, request-failed ${reading.neutral.requestFailed}, declined ${reading.neutral.declined}`,
    `- Tokens: ${reading.promptTokens} prompt + ${reading.completionTokens} completion; cost $${reading.costUSD.toFixed(6)} + design $${reading.designCostUSD.toFixed(6)}; $${reading.costPerThousandPairs.toFixed(4)} per 1,000 pairs`,
    `- Budget: estimated $${reading.estimatedCostUSD.toFixed(6)}; stopped for budget: ${reading.stoppedForBudget}`,
    `- Per-pair scores stored for threshold calibration: ${reading.scores.length}`,
    '',
    '| Reading | Precision | Recall | F1 | TP | FP | FN | TN |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    `| threshold ${reading.threshold} | ${pct(reading.confusion.precision)} | ${pct(reading.confusion.recall)} | ${pct(reading.confusion.f1)} | ${reading.confusion.tp} | ${reading.confusion.fp} | ${reading.confusion.fn} | ${reading.confusion.tn} |`,
    '',
    '| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |',
    '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...reading.sweep.map(
      (point) =>
        `| ${point.threshold} | ${pct(point.precision)} | ${pct(point.recall)} | ${pct(point.f1)} | ${point.tp} | ${point.fp} | ${point.fn} | ${point.tn} |`,
    ),
    '',
    `Wall: ${reading.wallMs} ms; generated ${reading.generatedAt}.`,
    '',
  ];
  return lines.join('\n');
}
