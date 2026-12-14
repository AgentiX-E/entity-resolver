/**
 * Answer several documents in one call.
 *
 * The contract is the expensive part of an extraction request and it is the same
 * for every document in a run: rules, output shape and field list cost a few
 * hundred tokens before the document contributes its own seventy-five. Sending
 * that block once per document is what puts the per-document price at ~566
 * tokens; sending it once per *batch* is the only lever that attacks the
 * constant without deleting it.
 *
 * This is a decorator rather than a pipeline feature. The pipeline does not know
 * how many documents are in flight, and it should not: it takes a provider, and a
 * provider that coalesces concurrent requests is still a provider. Verification,
 * grounding and merging stay exactly where they were, because the adapter hands
 * each document back its own reply in the shape the single-document path already
 * parses.
 *
 * Two rules make it safe to wrap around anything:
 *
 * - requests are merged only when they share a system turn and a schema, which is
 *   the same condition a prefix cache needs, so a batch is never a request the
 *   user would not have paid for;
 * - a batch of one is the request it was given, byte for byte, and a batch whose
 *   reply cannot be mapped back is re-sent one document per call. The worst case
 *   is one wasted call, never a lost document.
 */

import type { LLMProvider, LLMRequest, LLMResponse, LLMUsage } from './providers.js';

export interface BatchProviderOptions {
  /** The provider that actually answers. */
  readonly provider: LLMProvider;
  /** Documents merged into one call. Default 4; below 2 the decorator is inert. */
  readonly maxBatch?: number;
  /**
   * How long a partial batch waits for company, in milliseconds. Default 0 —
   * enough to collect the requests a `Promise.all` files in the same tick, and no
   * longer than a caller would notice.
   */
  readonly flushMs?: number;
}

export interface BatchingProvider extends LLMProvider {
  /** Requests waiting for a batch to form. */
  readonly pending: number;
}

interface Queued {
  readonly request: LLMRequest;
  readonly resolve: (reply: LLMResponse) => void;
  readonly reject: (error: unknown) => void;
}

/** Told to the model once per batched call, after the contract it shares. */
const BATCH_INSTRUCTION = [
  'You are given several documents in one request, each under its own DOCUMENT heading.',
  'Answer with {"documents":[{"document":<number>,"fields":{...}}]} and nothing else: one entry per document, in the order given.',
  'Every value must be quoted from the document it belongs to. Never carry a value from one document into another.',
].join(' ');

/** Group requests by the part of the call that must not differ. */
function contractKey(request: LLMRequest): string {
  return `${request.system}\u0000${JSON.stringify(request.jsonSchema ?? null)}`;
}

/**
 * Split one bill across the documents that shared it.
 *
 * The prompt is mostly the contract each document received a share of, so an
 * even split is the honest attribution; a weighted one would claim a precision
 * about a cost the provider reports as a single number. The remainder lands on
 * the first entries so the parts add up to the total exactly — a bill that does
 * not reconcile is worse than a bill that is arbitrary.
 */
function split(total: number, count: number): number[] {
  const base = Math.floor(total / count);
  const remainder = total - base * count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

function splitUsage(usage: LLMUsage, count: number): LLMUsage[] {
  const prompt = split(usage.promptTokens, count);
  const completion = split(usage.completionTokens, count);
  const hit = usage.cacheHitTokens === undefined ? undefined : split(usage.cacheHitTokens, count);
  const miss =
    usage.cacheMissTokens === undefined ? undefined : split(usage.cacheMissTokens, count);
  return Array.from({ length: count }, (_, index) => ({
    promptTokens: prompt[index]!,
    completionTokens: completion[index]!,
    ...(hit === undefined ? {} : { cacheHitTokens: hit[index]! }),
    ...(miss === undefined ? {} : { cacheMissTokens: miss[index]! }),
  }));
}

/**
 * Read a batched reply back into one reply per document.
 *
 * Returns null when the reply does not hold exactly one entry per document: a
 * short reply is a batch that lost a document, and guessing which one survived
 * would attribute one document's values to another.
 */
function splitReply(content: string, count: number): string[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  if (Array.isArray(parsed)) return splitEntries(parsed, count);
  const listed = (parsed as { documents?: unknown } | null)?.documents;
  if (Array.isArray(listed)) return splitEntries(listed, count);
  return null;
}

/** Place each entry where its number says it belongs, or refuse the reply. */
function splitEntries(entries: readonly unknown[], count: number): string[] | null {
  if (entries.length !== count) return null;

  // Index by the number the model was asked to write when every entry carries
  // one; fall back to position when they do not, which is what a model that
  // ignored the shape but kept the order produces.
  const numbered = entries.every(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      Number.isInteger((entry as { document?: unknown }).document),
  );
  const ordered: unknown[] = Array.from({ length: count }, () => undefined);
  entries.forEach((entry, index) => {
    const target = numbered ? (entry as { document: number }).document - 1 : index;
    if (target >= 0 && target < count) ordered[target] = entry;
  });
  if (ordered.some((entry) => entry === undefined)) return null;

  return ordered.map((entry) => {
    const record = entry as { fields?: unknown };
    // The single-document path reads `{fields:{...}}`, so the entry is rewrapped
    // rather than passed through: a batched entry with a different envelope
    // would fail validation for a reason that has nothing to do with the model.
    const fields = record.fields === undefined ? entry : record.fields;
    return JSON.stringify({ fields });
  });
}

/**
 * The schema for a batched reply.
 *
 * The request carries the single-document schema, and a provider in JSON mode
 * reads it as the shape it should enforce. Sending that schema beside an
 * instruction to answer per document asks for two different objects in one
 * breath, so the batched call gets a schema that describes what it asked for:
 * an array of the documents it was given, under one key.
 */
function batchSchema(
  schema: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (schema === undefined) return undefined;
  return {
    type: 'object',
    properties: {
      documents: {
        type: 'array',
        description: 'One entry per document, in the order the documents were given.',
        items: {
          type: 'object',
          properties: {
            document: { type: 'integer', description: 'The number in the DOCUMENT heading.' },
            fields: {
              type: 'object',
              properties: (schema as { properties?: Record<string, unknown> }).properties ?? {},
            },
          },
          required: ['document', 'fields'],
        },
      },
    },
    required: ['documents'],
  };
}

function mergeRequest(group: readonly Queued[]): LLMRequest {
  const system = `${group[0]!.request.system}\n${BATCH_INSTRUCTION}`;
  const user = group
    .map((entry, index) => `DOCUMENT ${index + 1}\n${entry.request.user}`)
    .join('\n\n');
  const caps = group
    .map((entry) => entry.request.maxTokens)
    .filter((cap): cap is number => cap !== undefined);
  const temperatures = group
    .map((entry) => entry.request.temperature)
    .filter((value): value is number => value !== undefined);
  // Spread rather than assign: an optional property that is present and
  // undefined is not the same request as one that is absent, and the repository
  // compiles with `exactOptionalPropertyTypes`.
  const declared = group[0]!.request.jsonSchema;
  const jsonSchema = declared === undefined ? undefined : batchSchema(declared);
  return {
    system,
    user,
    ...(jsonSchema === undefined ? {} : { jsonSchema }),
    ...(caps.length === 0 ? {} : { maxTokens: Math.max(...caps) }),
    ...(temperatures.length === 0 ? {} : { temperature: temperatures[0]! }),
  };
}

/**
 * Wrap a provider so that concurrent calls under one contract share a call.
 *
 * The decorator is inert while requests arrive one at a time: a lone request is
 * the request it was given, so wrapping a provider cannot change what a
 * single-document pipeline sends.
 */
export function createBatchingProvider(options: BatchProviderOptions): BatchingProvider {
  const inner = options.provider;
  const maxBatch = options.maxBatch ?? 4;
  const flushMs = options.flushMs ?? 0;
  const queue: Queued[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const drain = (): Queued[][] => {
    const groups = new Map<string, Queued[]>();
    for (const entry of queue.splice(0, queue.length)) {
      const key = contractKey(entry.request);
      const group = groups.get(key);
      if (group === undefined) groups.set(key, [entry]);
      else group.push(entry);
    }
    return [...groups.values()];
  };

  const answerIndividually = async (group: readonly Queued[]): Promise<void> => {
    await Promise.all(
      group.map(async (entry) => {
        try {
          entry.resolve(await inner.complete(entry.request));
        } catch (error) {
          entry.reject(error);
        }
      }),
    );
  };

  const answerTogether = async (group: Queued[]): Promise<void> => {
    let reply: LLMResponse;
    try {
      reply = await inner.complete(mergeRequest(group));
    } catch (error) {
      for (const entry of group) entry.reject(error);
      return;
    }
    const split = splitReply(reply.content, group.length);
    if (split === null) {
      await answerIndividually(group);
      return;
    }
    const usage = splitUsage(reply.usage, group.length);
    group.forEach((entry, index) => {
      entry.resolve({
        content: split[index]!,
        usage: usage[index]!,
        model: reply.model,
        ...(reply.finishReason === undefined ? {} : { finishReason: reply.finishReason }),
      });
    });
  };

  const flush = (): void => {
    // `clearTimeout` on an unset handle is a no-op, so the pending timer is
    // cleared unconditionally: a flush that has nothing to clear is not a branch
    // worth keeping.
    clearTimeout(timer);
    timer = undefined;
    // Per group, not across all queued requests: a batch may only hold requests
    // that share a contract, and chunking the flattened queue would mix them.
    for (const group of drain()) {
      for (let index = 0; index < group.length; index += maxBatch) {
        const chunk = group.slice(index, index + maxBatch);
        if (chunk.length === 1) void answerIndividually(chunk);
        else void answerTogether(chunk);
      }
    }
  };

  return {
    id: maxBatch > 1 ? `${inner.id}+batch${maxBatch}` : inner.id,
    model: inner.model,
    get pending(): number {
      return queue.length;
    },
    complete(request: LLMRequest): Promise<LLMResponse> {
      if (maxBatch < 2) return inner.complete(request);
      return new Promise<LLMResponse>((resolve, reject) => {
        queue.push({ request, resolve, reject });
        if (queue.length >= maxBatch) flush();
        else timer ??= setTimeout(flush, flushMs);
      });
    },
  };
}
