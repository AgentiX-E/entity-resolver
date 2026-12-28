import { designRetryTemperature, withDesignRetry } from './design-retry.js';
/**
 * Blueprint-style rule-distillation arm for the pair-wise boards.
 *
 * One hosted design call sees form-preserving pseudonymized records (never
 * real values) and a set of unlabeled lexically close pairs; it returns a
 * deterministic rule policy over the shipped comparators and the base score.
 * Execution is local: every pair is evaluated with zero further tokens. The
 * arm reports the policy, its hit counts and the design call's usage and cost
 * so a board can place the reading next to the base and gated readings.
 */

/** How a fired rule combines its verdict with the base probability. */
export type RuleBlend = 'override' | 'monotone' | 'logodds';

/** Every supported rule blend, in report order. */
export const RULE_BLENDS: readonly RuleBlend[] = ['override', 'monotone', 'logodds'];

export interface RuleDistillArmOptions {
  readonly apiKey: string;
  readonly provider?: 'deepseek' | 'zhipu';
  readonly model?: string;
  readonly baseUrl?: string;
  readonly maxRecords?: number;
  readonly maxPairs?: number;
  readonly seed?: number;
  readonly maxTokens?: number;
  /** Allowlist of fields sent to the design call (comma-separated on the CLI). */
  readonly fields?: readonly string[];
  /** Per-string cap of the design payload, in code points. */
  readonly maxValueChars?: number;
  /** Serialized payload budget of the design call, in characters. */
  readonly maxPayloadChars?: number;
  /**
   * Blend of the reported reading: `override` replaces the base probability
   * with the rule confidence, `monotone` only moves it in the verdict
   * direction, `logodds` adds the verdict's log-likelihood ratio to the base
   * log-odds. Every blend is evaluated from the same design call and returned
   * in `outcome.blends` so a report can compare all three at zero extra cost.
   */
  readonly blend?: RuleBlend;
}

/** Everything the design call spent and did, independent of the board metric. */
export interface RuleDistillArmReading {
  readonly provider: string;
  readonly model: string;
  readonly designRecords: number;
  readonly designPairs: number;
  readonly replacedValues: number;
  readonly leakFree: true;
  readonly rules: number;
  readonly conditions: number;
  readonly ruleLines: readonly string[];
  readonly identityCard: string;
  /** The distilled policy itself, persisted so a report can be replayed offline. */
  readonly policy?: RuleDistillArmOutcome['policy'];
  readonly firedPairs: number;
  readonly firedMatch: number;
  readonly firedNoMatch: number;
  readonly passedPairs: number;
  readonly ruleHits: readonly number[];
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
  /** Blend that produced this reading's probabilities. */
  readonly blend: RuleBlend;
  /** Serialized payload characters sent to the design call (when reported). */
  readonly payloadCharacters?: number;
  /** Records dropped to respect the payload budget (when reported). */
  readonly droppedDesignRecords?: number;
  /** Pairs dropped to respect the payload budget (when reported). */
  readonly droppedDesignPairs?: number;
}

export interface RuleDistillArmEvaluation {
  readonly probability: number;
  readonly firedRule: number | null;
  readonly verdict: string;
}

export interface RuleDistillArmOutcome {
  readonly reading: RuleDistillArmReading;
  readonly probabilities: readonly number[];
  readonly evaluations: readonly RuleDistillArmEvaluation[];
  /** All three blends evaluated from the same policy, keyed by blend name. */
  readonly blends: Readonly<
    Record<
      RuleBlend,
      {
        readonly probabilities: readonly number[];
        readonly evaluations: readonly RuleDistillArmEvaluation[];
      }
    >
  >;
  readonly policy: {
    readonly identityCard: string;
    readonly rules: readonly {
      readonly when: readonly {
        readonly field: string;
        readonly comparator: string;
        readonly operator: string;
        readonly threshold: number;
      }[];
      readonly verdict: string;
      readonly confidence: number;
    }[];
    readonly defaultVerdict: string;
    readonly defaultConfidence: number;
  };
}

function defaultCliFlag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found?.slice(prefix.length);
}

function positiveInteger(
  readFlag: (name: string) => string | undefined,
  name: string,
): number | undefined {
  const raw = readFlag(name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`--${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

/**
 * Parse the `--rule-distill*` flags. Absent or false returns undefined; the
 * provider's own key variable is required before any request is made.
 */
export function ruleDistillOptionsFromFlags(
  readFlag: (name: string) => string | undefined = defaultCliFlag,
  env: Readonly<Record<string, string | undefined>> = process.env,
): RuleDistillArmOptions | undefined {
  const raw = readFlag('rule-distill');
  if (raw === undefined) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === '0' || normalized === 'false' || normalized === 'no') return undefined;
  if (normalized !== '1' && normalized !== 'true' && normalized !== 'yes') {
    throw new Error(`--rule-distill must be true/false, got "${raw}"`);
  }
  const provider = readFlag('rule-distill-provider') ?? 'deepseek';
  if (provider !== 'deepseek' && provider !== 'zhipu') {
    throw new Error(`--rule-distill-provider must be deepseek or zhipu, got "${provider}"`);
  }
  const keyEnv = provider === 'deepseek' ? 'DEEPSEEK_API_KEY' : 'ZHIPU_API_KEY';
  const apiKey = env[keyEnv];
  if (apiKey === undefined || apiKey.length === 0) {
    throw new Error(`${keyEnv} is required with --rule-distill=1 (provider ${provider})`);
  }
  const model =
    readFlag('rule-distill-model') ?? (provider === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  const baseUrl = readFlag('rule-distill-base-url');
  const maxRecords = positiveInteger(readFlag, 'rule-distill-records');
  const maxPairs = positiveInteger(readFlag, 'rule-distill-pairs');
  const maxTokens = positiveInteger(readFlag, 'rule-distill-max-tokens');
  const maxValueChars = positiveInteger(readFlag, 'rule-distill-max-value-chars');
  const maxPayloadChars = positiveInteger(readFlag, 'rule-distill-max-payload-chars');
  const fieldsRaw = readFlag('rule-distill-fields');
  let fields: string[] | undefined;
  if (fieldsRaw !== undefined) {
    fields = fieldsRaw.split(',').map((field) => field.trim());
    if (fields.length === 0 || fields.some((field) => field.length === 0)) {
      throw new Error(`--rule-distill-fields must list at least one field, got "${fieldsRaw}"`);
    }
  }
  const blendRaw = readFlag('rule-distill-blend');
  let blend: RuleBlend | undefined;
  if (blendRaw !== undefined) {
    const normalizedBlend = blendRaw.trim().toLowerCase();
    if (!RULE_BLENDS.includes(normalizedBlend as RuleBlend)) {
      throw new Error(
        `--rule-distill-blend must be override, monotone or logodds, got "${blendRaw}"`,
      );
    }
    blend = normalizedBlend as RuleBlend;
  }
  const seedRaw = readFlag('rule-distill-seed');
  const seed = (() => {
    if (seedRaw === undefined) return undefined;
    const value = Number(seedRaw);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`--rule-distill-seed must be a non-negative integer, got "${seedRaw}"`);
    }
    return value;
  })();
  return {
    apiKey,
    provider,
    model,
    ...(baseUrl === undefined ? {} : { baseUrl }),
    ...(maxRecords === undefined ? {} : { maxRecords }),
    ...(maxPairs === undefined ? {} : { maxPairs }),
    ...(seed === undefined ? {} : { seed }),
    ...(maxTokens === undefined ? {} : { maxTokens }),
    ...(fields === undefined ? {} : { fields }),
    ...(maxValueChars === undefined ? {} : { maxValueChars }),
    ...(maxPayloadChars === undefined ? {} : { maxPayloadChars }),
    ...(blend === undefined ? {} : { blend }),
  };
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  const random = seededRandom(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

/** Word-token Jaccard of two records' values; used to pick near-duplicate evidence. */
function lexicalSimilarity(left: Record<string, unknown>, right: Record<string, unknown>): number {
  const tokens = (record: Record<string, unknown>): Set<string> => {
    const set = new Set<string>();
    for (const value of Object.values(record)) {
      for (const match of JSON.stringify(value)
        .toLowerCase()
        .matchAll(/[\p{L}\p{N}]+/gu)) {
        set.add(match[0]);
      }
    }
    return set;
  };
  const a = tokens(left);
  const b = tokens(right);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared++;
  return shared / (a.size + b.size - shared);
}

/**
 * Pick unlabeled lexically close pairs from the board's pair list. Only the
 * records enter the similarity; the label is never read.
 */
export function selectNearDuplicatePairs(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  limit: number,
  seed: number,
): { left: Record<string, unknown>; right: Record<string, unknown> }[] {
  const indices = left.map((_, index) => index);
  const pool = indices.length > 2000 ? shuffled(indices, seed).slice(0, 2000) : indices;
  const scored = pool
    .map((index) => ({
      index,
      similarity: lexicalSimilarity(left[index]!, right[index]!),
    }))
    .sort((a, b) => b.similarity - a.similarity || a.index - b.index)
    .slice(0, limit);
  return scored.map(({ index }) => ({ left: left[index]!, right: right[index]! }));
}

function formatRule(rule: RuleDistillArmOutcome['policy']['rules'][number]): string {
  const when = rule.when
    .map(
      (condition) =>
        `${condition.field} ${condition.comparator} ${condition.operator} ${condition.threshold}`,
    )
    .join(' AND ');
  return `${when} -> ${rule.verdict} (${rule.confidence})`;
}

/**
 * Run the design call on unlabeled board inputs, evaluate the returned policy
 * on every pair against its base probability, and report what it spent.
 */
export async function applyRuleDistillation(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  baseProbabilities: readonly number[],
  options: RuleDistillArmOptions,
): Promise<RuleDistillArmOutcome> {
  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as any;
  const providerKind = options.provider ?? 'deepseek';
  const model = options.model ?? (providerKind === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  const seed = options.seed ?? 20261228;
  const maxRecords = options.maxRecords ?? 400;
  const maxPairs = options.maxPairs ?? 100;
  const provider = core.createLLMProvider({
    kind: providerKind,
    model,
    apiKey: options.apiKey,
    ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
  });
  const unique = new Map<string, Record<string, unknown>>();
  for (const record of [...left, ...right]) {
    const key = JSON.stringify(record);
    if (!unique.has(key)) unique.set(key, record);
  }
  const records = shuffled([...unique.values()], seed);
  const pairs = selectNearDuplicatePairs(left, right, maxPairs, seed);
  const result = (await withDesignRetry((attempt) =>
    core.distillRulePolicy(provider, {
      temperature: designRetryTemperature(attempt),
      records,
      pairs,
      maxRecords,
      maxPairs,
      seed,
      ...(options.maxTokens === undefined ? {} : { maxTokens: options.maxTokens }),
      ...(options.fields === undefined ? {} : { fields: options.fields }),
      ...(options.maxValueChars === undefined ? {} : { maxValueChars: options.maxValueChars }),
      ...(options.maxPayloadChars === undefined
        ? {}
        : { maxPayloadChars: options.maxPayloadChars }),
    }),
  )) as any;
  const policy = result.policy as RuleDistillArmOutcome['policy'];
  const blend: RuleBlend = options.blend ?? 'logodds';
  const collected: Record<
    RuleBlend,
    { probabilities: number[]; evaluations: RuleDistillArmEvaluation[] }
  > = {
    override: { probabilities: [], evaluations: [] },
    monotone: { probabilities: [], evaluations: [] },
    logodds: { probabilities: [], evaluations: [] },
  };
  for (let index = 0; index < left.length; index++) {
    for (const mode of RULE_BLENDS) {
      const evaluated = core.evaluateRulePolicy(
        policy,
        left[index],
        right[index],
        baseProbabilities[index],
        { blend: mode },
      ) as RuleDistillArmEvaluation;
      collected[mode].probabilities.push(evaluated.probability);
      collected[mode].evaluations.push(evaluated);
    }
  }
  const probabilities = collected[blend].probabilities;
  const evaluations = collected[blend].evaluations;
  const ruleHits = policy.rules.map(() => 0);
  let firedPairs = 0;
  let firedMatch = 0;
  let firedNoMatch = 0;
  let passedPairs = 0;
  for (const evaluated of evaluations) {
    if (evaluated.verdict === 'pass') {
      passedPairs++;
    } else if (evaluated.firedRule === null) {
      firedPairs++;
      if (evaluated.verdict === 'match') firedMatch++;
      else firedNoMatch++;
    } else {
      firedPairs++;
      ruleHits[evaluated.firedRule] = (ruleHits[evaluated.firedRule] ?? 0) + 1;
      if (evaluated.verdict === 'match') firedMatch++;
      else firedNoMatch++;
    }
  }
  const pricing = core.PROVIDER_PRESETS[providerKind].pricing;
  const reading: RuleDistillArmReading = {
    provider: providerKind,
    model,
    designRecords: result.pseudonymization.records,
    designPairs: result.pseudonymization.pairs,
    replacedValues: result.pseudonymization.replacedValues,
    leakFree: true,
    rules: policy.rules.length,
    conditions: policy.rules.reduce((sum, rule) => sum + rule.when.length, 0),
    ruleLines: policy.rules.map(formatRule),
    identityCard: policy.identityCard,
    policy,
    firedPairs,
    firedMatch,
    firedNoMatch,
    passedPairs,
    ruleHits,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    costUSD: core.estimateCostUsd(result.usage, pricing) as number,
    blend,
    payloadCharacters: result.projection.payloadCharacters as number,
    droppedDesignRecords: result.projection.droppedRecords as number,
    droppedDesignPairs: result.projection.droppedPairs as number,
  };
  return {
    reading,
    probabilities,
    evaluations,
    blends: {
      override: collected.override,
      monotone: collected.monotone,
      logodds: collected.logodds,
    },
    policy,
  };
}
