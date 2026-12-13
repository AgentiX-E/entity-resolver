/**
 * The merge step of LLM reranking, kept pure.
 *
 * The benchmark calls a model and then has to answer one question: what did the
 * verdicts change? Keeping that arithmetic out of the calling code means the
 * answer can be tested without a key, a network, or a model that behaves.
 */

/** A pair and the score the lexical matcher gave it. */
export interface RankedPair {
  readonly key: string;
  readonly score: number;
}

/** What the model said about one pair. */
export interface LlmVerdict {
  readonly key: string;
  readonly score: number;
}

/**
 * `gate` keeps a pair only if the model confirms it; `replace` takes the
 * model's score as the pair's score.
 */
export type RerankMode = 'gate' | 'replace';

/** A verdict at or above this is a confirmation. */
export const GATE_THRESHOLD = 0.5;

/**
 * Apply verdicts to a ranking.
 *
 * The two modes answer different questions and are not interchangeable:
 * `gate` asks "does the model agree this pair belongs at all", which fixes
 * precision without disturbing the ranking of what survives; `replace` asks the
 * model to rank, which throws away the calibrated score and puts a different
 * scale on the same axis.
 */
export function applyRerank(
  base: readonly RankedPair[],
  verdicts: readonly LlmVerdict[],
  mode: RerankMode,
  gateThreshold: number = GATE_THRESHOLD,
): RankedPair[] {
  const byKey = new Map<string, number>();
  for (const verdict of verdicts) byKey.set(verdict.key, verdict.score);

  const out: RankedPair[] = [];
  for (const pair of base) {
    const verdict = byKey.get(pair.key);
    if (verdict === undefined) {
      out.push(pair);
      continue;
    }
    if (mode === 'replace') {
      out.push({ key: pair.key, score: verdict });
      continue;
    }
    if (verdict >= gateThreshold) out.push(pair);
  }
  return out;
}

/** What one reranking run cost and decided. */
export interface RerankUsage {
  readonly pairs: number;
  readonly accepted: number;
  readonly rejected: number;
  readonly neutral: number;
  /** Why a verdict was neutral, so a broken run cannot read as a shy model. */
  readonly unparseable: number;
  readonly circuitOpen: number;
  readonly requestFailed: number;
  readonly declined: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
}

/** A verdict plus whatever the provider reported for it. */
export interface UsageEntry {
  readonly llmScore: number;
  readonly reasoning?: string;
  readonly cost?: {
    readonly promptTokens: number;
    readonly completionTokens: number;
    readonly costUSD: number;
  };
}

/** Which failure a neutral score stands for, read from the scorer's reason. */
function neutralCause(
  reasoning: string | undefined,
): 'unparseable' | 'circuitOpen' | 'requestFailed' | 'declined' {
  if (reasoning === undefined) return 'declined';
  if (reasoning.includes('failed to parse')) return 'unparseable';
  if (reasoning.includes('circuit breaker')) return 'circuitOpen';
  if (reasoning.startsWith('LLM error')) return 'requestFailed';
  return 'declined';
}

/**
 * Add up a run.
 *
 * 0.5 is the scorer's neutral answer — what it returns when the reply was
 * unparseable, the circuit breaker opened, or the model declined to commit.
 * Those are counted separately: folding them into "rejected" would report a
 * decision the model never made as a precision gain.
 */
export function summariseUsage(entries: readonly UsageEntry[]): RerankUsage {
  let accepted = 0;
  let rejected = 0;
  let neutral = 0;
  let unparseable = 0;
  let circuitOpen = 0;
  let requestFailed = 0;
  let declined = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let costUSD = 0;

  for (const entry of entries) {
    if (entry.llmScore === GATE_THRESHOLD) {
      neutral++;
      const cause = neutralCause(entry.reasoning);
      if (cause === 'unparseable') unparseable++;
      else if (cause === 'circuitOpen') circuitOpen++;
      else if (cause === 'requestFailed') requestFailed++;
      else declined++;
    } else if (entry.llmScore > GATE_THRESHOLD) accepted++;
    else rejected++;

    if (entry.cost !== undefined) {
      promptTokens += entry.cost.promptTokens;
      completionTokens += entry.cost.completionTokens;
      costUSD += entry.cost.costUSD;
    }
  }

  return {
    pairs: entries.length,
    accepted,
    rejected,
    neutral,
    unparseable,
    circuitOpen,
    requestFailed,
    declined,
    promptTokens,
    completionTokens,
    costUSD,
  };
}
