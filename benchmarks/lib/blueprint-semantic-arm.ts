/**
 * Blueprint-style semantic execution arm.
 *
 * The rule-distillation design call produces a one-sentence identity card.
 * This arm executes that card: the `candidates` pairs closest to the fixed
 * 0.5 base-score boundary, on both sides and selected without labels, are
 * re-decided by a model anchored on the identity card; the anchored verdict
 * replaces the base probability for those pairs only and every other pair
 * keeps its base probability. Cost is bounded by `tokenBudget`.
 *
 * The paper executes the card with a local model; here the same
 * provider-agnostic gate is used with the `'anchored'` prompt style, so the
 * execution arm stays inside the product's LLM abstraction and can be switched
 * off per call.
 */

export interface BlueprintSemanticArmOptions {
  readonly apiKey: string;
  readonly provider?: 'deepseek' | 'zhipu';
  readonly model?: string;
  readonly baseUrl?: string;
  /** Total boundary candidates read, split evenly above and below the cut. */
  readonly candidates?: number;
  /** Hard ceiling on prompt + completion tokens for the whole run. */
  readonly tokenBudget?: number;
  /** Completion token cap per pair. */
  readonly maxTokensPerPair?: number;
  /** Pairs per request (default 1). */
  readonly pairsPerPrompt?: number;
  /** Retries per request on a transient failure. */
  readonly maxRetries?: number;
  /** Base backoff in ms. */
  readonly retryBaseMs?: number;
}

/** What the semantic execution arm evaluated and spent. */
export interface BlueprintSemanticArmReading {
  readonly identityCard: string;
  readonly promptStyle: 'anchored';
  readonly provider: string;
  readonly model: string;
  /** Total boundary candidates requested (above + below the cut). */
  readonly candidates: number;
  /** Candidates the model actually answered. */
  readonly evaluated: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
  readonly stoppedForBudget: boolean;
}

export interface BlueprintSemanticArmOutcome {
  readonly reading: BlueprintSemanticArmReading;
  readonly probabilities: readonly number[];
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
 * Parse the `--blueprint-semantic*` flags. Absent or false returns undefined;
 * the provider's key variable is required before any request is made.
 */
export function blueprintSemanticOptionsFromFlags(
  readFlag: (name: string) => string | undefined = defaultCliFlag,
  env: Readonly<Record<string, string | undefined>> = process.env,
): BlueprintSemanticArmOptions | undefined {
  const raw = readFlag('blueprint-semantic');
  if (raw === undefined) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === '0' || normalized === 'false' || normalized === 'no') return undefined;
  if (normalized !== '1' && normalized !== 'true' && normalized !== 'yes') {
    throw new Error(`--blueprint-semantic must be true/false, got "${raw}"`);
  }
  const provider = readFlag('blueprint-semantic-provider') ?? 'deepseek';
  if (provider !== 'deepseek' && provider !== 'zhipu') {
    throw new Error(`--blueprint-semantic-provider must be deepseek or zhipu, got "${provider}"`);
  }
  const keyEnv = provider === 'deepseek' ? 'DEEPSEEK_API_KEY' : 'ZHIPU_API_KEY';
  const apiKey = env[keyEnv];
  if (apiKey === undefined || apiKey.length === 0) {
    throw new Error(`${keyEnv} is required with --blueprint-semantic=1 (provider ${provider})`);
  }
  const model =
    readFlag('blueprint-semantic-model') ??
    (provider === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  const baseUrl = readFlag('blueprint-semantic-base-url');
  const candidates = positiveInteger(readFlag, 'blueprint-semantic-candidates');
  const tokenBudget = positiveInteger(readFlag, 'blueprint-semantic-token-budget');
  const maxTokensPerPair = positiveInteger(readFlag, 'blueprint-semantic-max-tokens-per-pair');
  return {
    apiKey,
    provider,
    model,
    ...(baseUrl === undefined ? {} : { baseUrl }),
    ...(candidates === undefined ? {} : { candidates }),
    ...(tokenBudget === undefined ? {} : { tokenBudget }),
    ...(maxTokensPerPair === undefined ? {} : { maxTokensPerPair }),
  };
}

/**
 * Run the anchored semantic execution arm on a pair-wise board: select the
 * boundary candidates without labels, ask the model to apply the identity card,
 * and write those verdicts over the base probabilities.
 */
export async function applyBlueprintSemantic(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  baseProbabilities: readonly number[],
  identityCard: string,
  options: BlueprintSemanticArmOptions,
): Promise<BlueprintSemanticArmOutcome> {
  if (left.length !== right.length || left.length !== baseProbabilities.length) {
    throw new Error('blueprint semantic arm: left, right and baseProbabilities must align');
  }
  if (identityCard.trim().length === 0) {
    throw new Error('blueprint semantic arm: a non-empty identity card is required');
  }
  if (options.apiKey.length === 0) {
    throw new Error('blueprint semantic arm: apiKey is required');
  }
  const candidates = options.candidates ?? 160;
  const tokenBudget = options.tokenBudget ?? 200_000;
  const maxTokensPerPair = options.maxTokensPerPair ?? 400;
  for (const [name, value] of [
    ['candidates', candidates],
    ['tokenBudget', tokenBudget],
    ['maxTokensPerPair', maxTokensPerPair],
  ] as const) {
    if (!Number.isInteger(value) || value < 1) {
      throw new Error(`blueprint semantic arm: ${name} must be a positive integer`);
    }
  }
  const core = (await import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  )) as any;
  const providerKind = options.provider ?? 'deepseek';
  const model = options.model ?? (providerKind === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  const above = Math.ceil(candidates / 2);
  const below = candidates - above;
  const scored = baseProbabilities.map((probability, index) => ({
    leftId: index,
    rightId: index,
    score: probability,
    probability,
  }));
  const outcome = await core.runBoundaryGate(
    scored,
    { left, right },
    {
      apiKey: options.apiKey,
      provider: providerKind,
      model,
      mode: 'replace',
      promptStyle: 'anchored',
      identityCard,
      pairsPerRun: above,
      belowPairs: below,
      tokenBudget,
      maxTokensPerPair,
      ...(options.baseUrl === undefined ? {} : { apiBaseUrl: options.baseUrl }),
      ...(options.pairsPerPrompt === undefined ? {} : { pairsPerPrompt: options.pairsPerPrompt }),
      ...(options.maxRetries === undefined ? {} : { maxRetries: options.maxRetries }),
      ...(options.retryBaseMs === undefined ? {} : { retryBaseMs: options.retryBaseMs }),
    },
    0.5,
  );
  const rewritten = new Map<number, number>();
  for (const pair of outcome.pairs as readonly {
    leftId: number;
    score: number;
    probability?: number;
  }[]) {
    rewritten.set(pair.leftId, pair.probability ?? pair.score);
  }
  const probabilities = baseProbabilities.map(
    (probability, index) => rewritten.get(index) ?? probability,
  );
  const report = outcome.report as {
    evaluated: number;
    promptTokens: number;
    completionTokens: number;
    costUSD: number;
    stoppedForBudget: boolean;
  };
  const pricing = core.PROVIDER_PRESETS[providerKind].pricing;
  const reading: BlueprintSemanticArmReading = {
    identityCard,
    promptStyle: 'anchored',
    provider: providerKind,
    model,
    candidates,
    evaluated: report.evaluated,
    promptTokens: report.promptTokens,
    completionTokens: report.completionTokens,
    costUSD:
      report.costUSD > 0
        ? report.costUSD
        : (core.estimateCostUsd(
            { promptTokens: report.promptTokens, completionTokens: report.completionTokens },
            pricing,
          ) as number),
    stoppedForBudget: report.stoppedForBudget,
  };
  return { reading, probabilities };
}
