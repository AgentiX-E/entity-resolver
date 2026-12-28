import { designRetryTemperature, withDesignRetry } from './design-retry.js';
/**
 * Blueprint-style blocking design arm.
 *
 * The design call (one hosted request over form-preserving pseudonymized
 * records, the same call `rule-distill-arm` makes) returns the full policy
 * tuple: identity card, identity rules, blocking-key functions (`blockingKeys`)
 * and shape-based entity-type classifiers (`entityTypes`). This arm executes
 * the blocking keys on a blocking board with zero further tokens: every record
 * of both tables is keyed deterministically, the cross-table candidate set is
 * derived as the union of records sharing a key, and pair completeness and
 * reduction ratio are measured against the labelled positives. Published
 * blockers are reported as reference, not recomputed.
 */

import { performance } from 'node:perf_hooks';

export interface BlueprintBlockingArmOptions {
  readonly apiKey: string;
  readonly provider?: 'deepseek' | 'zhipu';
  readonly model?: string;
  readonly baseUrl?: string;
  readonly maxRecords?: number;
  readonly seed?: number;
  readonly maxTokens?: number;
  readonly fields?: readonly string[];
  readonly maxValueChars?: number;
  readonly maxPayloadChars?: number;
  /** Records per table sampled for the design call (default 200). */
  readonly designRecordsPerSide?: number;
}

/**
 * Annotation columns of the blocking tables that must never reach the design
 * call or execute as blocking keys. `cluster_id` is the dataset's cluster
 * assignment: every labelled positive of WDC Block small shares it, so a key
 * on it would read the ground truth. `id` is a row identifier.
 */
export const BLOCKING_EXCLUDED_FIELDS: readonly string[] = [
  'id',
  'cluster_id',
  'label',
  'ltable_id',
  'rtable_id',
  'pair_id',
];

export interface BlueprintBlockingArmReading {
  readonly provider: string;
  readonly model: string;
  /** Content fields sent to the design call (annotation columns excluded). */
  readonly designFields: readonly string[];
  /** Blocking keys the design returned on excluded fields; never executed. */
  readonly ignoredBlockingKeys: readonly {
    readonly field: string;
    readonly mode: string;
    readonly width?: number;
  }[];
  readonly identityCard: string;
  readonly rules: number;
  readonly entityTypes: number;
  readonly blockingKeys: readonly {
    readonly field: string;
    readonly mode: string;
    readonly width?: number;
  }[];
  readonly designRecords: number;
  readonly designPairs: number;
  readonly replacedValues: number;
  readonly leakFree: true;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly costUSD: number;
  readonly payloadCharacters: number;
  readonly droppedDesignRecords: number;
  readonly droppedDesignPairs: number;
  readonly leftRecords: number;
  readonly rightRecords: number;
  readonly universePairs: number;
  readonly candidates: number;
  readonly reductionRatio: number;
  readonly positivePairs: number;
  readonly positiveHits: number;
  readonly pairCompleteness: number;
  readonly blockingMs: number;
}

export interface BlueprintBlockingArmOutcome {
  readonly reading: BlueprintBlockingArmReading;
}

export interface BlockingKeyEvaluation {
  readonly candidates: number;
  readonly reductionRatio: number;
  readonly positiveHits: number;
  readonly pairCompleteness: number;
}

let cachedCore: Promise<any> | undefined;

/** Load the built product once; benchmark arms call the shipped functions. */
function loadCore(): Promise<any> {
  cachedCore ??= import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  ) as Promise<any>;
  return cachedCore;
}

/**
 * Deterministic evenly spaced sample of at most `limit` records. No RNG, so
 * two runs over the same table send the same design sample.
 */
export function strideSample<T>(items: readonly T[], limit: number): T[] {
  if (limit < 1) throw new Error('strideSample: limit must be a positive integer');
  if (items.length <= limit) return [...items];
  const out: T[] = [];
  const stride = items.length / limit;
  for (let index = 0; index < limit; index++) {
    out.push(items[Math.floor(index * stride)]!);
  }
  return out;
}

/** Sorted union of field names across the sample (the design allowlist). */
function sampleContentFields(sample: readonly Record<string, unknown>[]): string[] {
  const names = new Set<string>();
  for (const record of sample) for (const field of Object.keys(record)) names.add(field);
  return [...names].sort();
}

function recordId(record: Record<string, unknown>, index: number): string {
  const id = record.id;
  if (typeof id === 'string' && id.length > 0) return id;
  if (typeof id === 'number' && Number.isFinite(id)) return String(id);
  return String(index);
}

/**
 * Execute blocking-key functions over two tables and measure the candidate
 * set. Every left record unions the right records sharing any of its keys,
 * so a pair seen through two keys is counted once. Positives are the labelled
 * (leftId, rightId) pairs; a positive is hit when it appears in the union of
 * its left record.
 */
export async function evaluateBlockingKeys(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  positives: readonly { readonly leftId: string; readonly rightId: string }[],
  blockingKeys: readonly {
    readonly field: string;
    readonly mode: string;
    readonly width?: number;
  }[],
): Promise<BlockingKeyEvaluation> {
  const core = await loadCore();
  const policy = { blockingKeys };
  const index = new Map<string, number[]>();
  for (let position = 0; position < right.length; position++) {
    for (const key of core.blockingKeysFor(right[position] as any, policy) as string[]) {
      const bucket = index.get(key);
      if (bucket === undefined) index.set(key, [position]);
      else bucket.push(position);
    }
  }
  const positivesByLeft = new Map<string, Set<string>>();
  for (const positive of positives) {
    const bucket = positivesByLeft.get(positive.leftId);
    if (bucket === undefined) positivesByLeft.set(positive.leftId, new Set([positive.rightId]));
    else bucket.add(positive.rightId);
  }
  let candidates = 0;
  let positiveHits = 0;
  for (let position = 0; position < left.length; position++) {
    const record = left[position]!;
    const seen = new Set<number>();
    for (const key of core.blockingKeysFor(record as any, policy) as string[]) {
      for (const match of index.get(key) ?? []) seen.add(match);
    }
    candidates += seen.size;
    const truth = positivesByLeft.get(recordId(record, position));
    if (truth === undefined) continue;
    for (const match of seen) {
      if (truth.has(recordId(right[match]!, match))) positiveHits += 1;
    }
  }
  const universe = left.length * right.length;
  return {
    candidates,
    reductionRatio: universe === 0 ? 0 : 1 - candidates / universe,
    positiveHits,
    pairCompleteness: positives.length === 0 ? 0 : positiveHits / positives.length,
  };
}

/**
 * Run the design call once on a deterministic sample of both tables and
 * evaluate the returned blocking keys with zero further tokens.
 */
export async function runBlueprintBlockingArm(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  positives: readonly { readonly leftId: string; readonly rightId: string }[],
  options: BlueprintBlockingArmOptions,
): Promise<BlueprintBlockingArmOutcome> {
  if (options.apiKey.length === 0) throw new Error('blueprint blocking arm: apiKey is required');
  const core = await loadCore();
  const providerKind = options.provider ?? 'deepseek';
  const model = options.model ?? (providerKind === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  const perSide = options.designRecordsPerSide ?? 200;
  if (!Number.isInteger(perSide) || perSide < 1) {
    throw new Error('blueprint blocking arm: designRecordsPerSide must be a positive integer');
  }
  const sample = [...strideSample(left, perSide), ...strideSample(right, perSide)];
  const designFields = (options.fields ?? sampleContentFields(sample)).filter(
    (field) => !BLOCKING_EXCLUDED_FIELDS.includes(field),
  );
  if (designFields.length === 0) {
    throw new Error(
      'blueprint blocking arm: no content fields left after excluding annotation columns',
    );
  }
  const provider = core.createLLMProvider({
    kind: providerKind,
    model,
    apiKey: options.apiKey,
    ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
  });
  const result = (await withDesignRetry((attempt) =>
    core.distillRulePolicy(provider, {
      temperature: designRetryTemperature(attempt),
      records: sample,
      ...(options.maxRecords === undefined ? {} : { maxRecords: options.maxRecords }),
      ...(options.seed === undefined ? {} : { seed: options.seed }),
      ...(options.maxTokens === undefined ? {} : { maxTokens: options.maxTokens }),
      fields: designFields,
      ...(options.maxValueChars === undefined ? {} : { maxValueChars: options.maxValueChars }),
      ...(options.maxPayloadChars === undefined
        ? {}
        : { maxPayloadChars: options.maxPayloadChars }),
    }),
  )) as any;
  const returnedKeys = (result.policy.blockingKeys ?? []) as readonly {
    readonly field: string;
    readonly mode: string;
    readonly width?: number;
  }[];
  const blockingKeys = returnedKeys.filter((key) => !BLOCKING_EXCLUDED_FIELDS.includes(key.field));
  const ignoredBlockingKeys = returnedKeys.filter((key) =>
    BLOCKING_EXCLUDED_FIELDS.includes(key.field),
  );
  const started = performance.now();
  const evaluation = await evaluateBlockingKeys(left, right, positives, blockingKeys);
  const blockingMs = performance.now() - started;
  const pricing = core.PROVIDER_PRESETS[providerKind].pricing;
  const reading: BlueprintBlockingArmReading = {
    provider: providerKind,
    model,
    designFields,
    ignoredBlockingKeys: ignoredBlockingKeys.map((key) => ({
      field: key.field,
      mode: key.mode,
      ...(key.width === undefined ? {} : { width: key.width }),
    })),
    identityCard: result.policy.identityCard,
    rules: result.policy.rules.length,
    entityTypes: result.policy.entityTypes?.length ?? 0,
    blockingKeys: blockingKeys.map((key) => ({
      field: key.field,
      mode: key.mode,
      ...(key.width === undefined ? {} : { width: key.width }),
    })),
    designRecords: result.pseudonymization.records,
    designPairs: result.pseudonymization.pairs,
    replacedValues: result.pseudonymization.replacedValues,
    leakFree: true,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    costUSD: core.estimateCostUsd(result.usage, pricing) as number,
    payloadCharacters: result.projection.payloadCharacters,
    droppedDesignRecords: result.projection.droppedRecords,
    droppedDesignPairs: result.projection.droppedPairs,
    leftRecords: left.length,
    rightRecords: right.length,
    universePairs: left.length * right.length,
    candidates: evaluation.candidates,
    reductionRatio: evaluation.reductionRatio,
    positivePairs: positives.length,
    positiveHits: evaluation.positiveHits,
    pairCompleteness: evaluation.pairCompleteness,
    blockingMs,
  };
  return { reading };
}

/** Render the blocking-design reading as Markdown. */
export function renderBlueprintBlockingMarkdown(reading: BlueprintBlockingArmReading): string {
  const lines: string[] = [];
  lines.push('# Blueprint blocking design — WDC Block small');
  lines.push('');
  lines.push(
    `One design call (${reading.provider}/${reading.model}, ${reading.promptTokens} prompt + ${reading.completionTokens} completion tokens, $${reading.costUSD.toFixed(6)}) over ` +
      `${reading.designRecords} pseudonymized records (${reading.replacedValues} values replaced, payload ${reading.payloadCharacters} chars, dropped ${reading.droppedDesignRecords} records / ${reading.droppedDesignPairs} pairs).`,
  );
  lines.push('');
  lines.push(`Identity card: ${reading.identityCard}`);
  lines.push('');
  lines.push(
    `Policy tuple: ${reading.rules} identity rule(s), ${reading.entityTypes} entity type(s), ${reading.blockingKeys.length} blocking key(s). ` +
      `Design fields: ${reading.designFields.join(', ')} (annotation columns excluded).`,
  );
  if (reading.ignoredBlockingKeys.length > 0) {
    lines.push('');
    lines.push(
      `Ignored keys on excluded annotation fields (never executed): ${reading.ignoredBlockingKeys
        .map((key) => `${key.field}:${key.mode}`)
        .join(', ')}.`,
    );
  }
  lines.push('');
  if (reading.blockingKeys.length === 0) {
    lines.push(
      'The design returned no blocking keys, so execution produces an empty candidate set.',
    );
  } else {
    lines.push('| # | Field | Mode | Width |');
    lines.push('| ---: | --- | --- | ---: |');
    reading.blockingKeys.forEach((key, index) => {
      lines.push(
        `| ${index + 1} | \`${key.field}\` | ${key.mode} | ${key.width === undefined ? '—' : String(key.width)} |`,
      );
    });
  }
  lines.push('');
  lines.push(
    `Execution (zero tokens): ${reading.leftRecords.toLocaleString('en-US')} × ${reading.rightRecords.toLocaleString('en-US')} = ${reading.universePairs.toLocaleString('en-US')} pairs; ` +
      `**${reading.candidates.toLocaleString('en-US')}** candidates, reduction ratio **${reading.reductionRatio.toFixed(4)}**, ` +
      `pair completeness **${reading.pairCompleteness.toFixed(4)}** (${reading.positiveHits} of ${reading.positivePairs} positives), ` +
      `blocking ${reading.blockingMs.toFixed(1)} ms.`,
  );
  lines.push('');
  lines.push(
    'Published reference rows (nearest-neighbour blockers with k tuned for 99.5% recall on the validation split, Table 4 of the SC-Block paper, not recomputed): BM25 (k=50) recall 0.9686 at 250,000 candidates; BM25-3 (k=50) 0.9417 at 250,000; SC-Block (large dev, k=14) 0.9350 at 70,000; SC-Block (medium dev, k=50) 0.9260 at 250,000; SC-Block (small dev, k=50) 0.7175 at 250,000.',
  );
  lines.push('');
  return lines.join('\n');
}
