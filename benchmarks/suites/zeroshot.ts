/**
 * The zero-shot baseline: one prompt, one call, no pipeline.
 *
 * The leaderboard already compares the shipped pipeline against *no model at
 * all*. That measures the model's contribution and says nothing about the
 * pipeline's: a document, a schema and one instruction are enough to get JSON
 * back, and if that scored the same the scaffolding would be pure cost.
 *
 * So this is the cheapest opponent that could possibly work — the thing someone
 * writes in an afternoon — and it is deliberately *not* handicapped. It gets JSON
 * mode, the same field descriptions the pipeline's chunks receive, the same
 * corpus, and the same scorer. The only thing it does not get is the pipeline.
 *
 * It returns the shape `runExtractionMode` expects (`{ fields, cost }`) so the
 * comparison shares the runner, the token accounting and the per-document rows
 * instead of growing a second harness that could drift from the first.
 */
import type { LLMProvider } from '../../packages/entity-resolver-core/dist/llm/providers.js';

/** One field the baseline is asked for, as the harness declares it. */
interface FieldSpecLike {
  readonly name: string;
  readonly description: string;
}

/** Exactly what the scorer reads: a list of values per field, or nothing. */
interface FieldResult {
  readonly status: 'ok' | 'missing';
  readonly value?: readonly string[];
  readonly missingReason?: string;
}

export interface ZeroShotOptions {
  readonly fields: readonly FieldSpecLike[];
  readonly provider?: LLMProvider;
  readonly onModelResponse?: (event: { content: string; finishReason?: string }) => void;
  readonly maxChars?: number;
}

export interface ZeroShotResult {
  readonly fields: Record<string, FieldResult>;
  readonly cost: { calls: number; promptTokens: number; completionTokens: number };
}

const SYSTEM = [
  'You extract structured fields from business documents.',
  'Reply with a single JSON object and nothing else: each key is a field name,',
  'each value is an array of strings copied exactly as they appear in the document.',
  'Omit a field when the document does not state it. Never invent a value.',
].join(' ');

/** The instruction the pipeline's schema layer sends, reused verbatim. */
function renderFields(fields: readonly FieldSpecLike[]): string {
  return fields.map((field) => `- ${field.name}: ${field.description}`).join('\n');
}

/**
 * Parse the reply into the harness's field shape.
 *
 * A model that answers with a bare string, a nested object or prose around the
 * JSON has not produced an extraction; the field is reported missing with the
 * reason rather than repaired into something the scorer would accept. Repairing
 * would make the baseline look better than the thing it stands for.
 */
export function parseZeroShotReply(
  content: string,
  fields: readonly FieldSpecLike[],
): Record<string, FieldResult> {
  const out: Record<string, FieldResult> = {};
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    for (const field of fields)
      out[field.name] = { status: 'missing', missingReason: 'invalid_json' };
    return out;
  }
  const record =
    typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};

  for (const field of fields) {
    const raw = record[field.name];
    const values = (Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [])
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    out[field.name] =
      values.length > 0
        ? { status: 'ok', value: values }
        : { status: 'missing', missingReason: 'absent' };
  }
  return out;
}

/** Run the baseline over one document. */
export async function zeroShotExtract(
  text: string,
  options: ZeroShotOptions,
): Promise<ZeroShotResult> {
  const provider = options.provider;
  if (provider === undefined) {
    throw new Error('the zero-shot baseline needs a provider');
  }
  const document = options.maxChars === undefined ? text : text.slice(0, options.maxChars);
  const response = await provider.complete({
    system: SYSTEM,
    user: `Fields:\n${renderFields(options.fields)}\n\nDocument:\n${document}`,
    temperature: 0,
    // One answer for the whole document: the baseline never chunks, which is the
    // point. The cap is the pipeline's per-chunk budget doubled, so the
    // comparison cannot favour it through truncation.
    maxTokens: 1600,
  });
  options.onModelResponse?.({ content: response.content, finishReason: response.finishReason });

  return {
    fields: parseZeroShotReply(response.content, options.fields),
    cost: {
      calls: 1,
      promptTokens: response.usage.promptTokens,
      completionTokens: response.usage.completionTokens,
    },
  };
}
