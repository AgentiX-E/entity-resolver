// Two-stage `topk` blocking — preparation and validation of the rerank stage.
//
// A `topk` pass with a `rerank` spec keeps a wider lexical pool per record and
// fuses that ranking with a sentence-embedding cosine over the pool (reciprocal
// rank fusion, Cormack et al. 2009). This module owns the text preparation:
// which texts are sent, the budget check before the first provider call, and
// the per-record vectors the synchronous blocking pass reads.
//
// The provider is injected exactly as it is for the `embedding_cosine`
// comparison, and the cache shares the same key space, so a text already paid
// for by a comparison is never paid for twice in one run.

import { ValidationError } from '../errors/hierarchy.js';
import type { IEmbeddingProvider } from '../interfaces/IEmbeddingProvider.js';
import {
  DEFAULT_EMBEDDING_BATCH,
  DEFAULT_EMBEDDING_MAX_TEXTS,
  embeddingCacheKey,
  embeddingSourceText,
} from '../matching/embedding-cosine.js';
import type { EmbeddingRunOptions } from '../matching/embedding-cosine.js';
import type { TopKRerankOptions } from './topk.js';
import type { BlockingPass } from './types.js';
import { DEFAULT_RRF_K, DEFAULT_TOP_K } from './types.js';

/** What one preparation cost, for reporting and tests. */
export interface BlockingRerankStats {
  /** Distinct text-field lists prepared, in configuration order. */
  readonly fieldSets: readonly (readonly string[])[];
  /** Distinct non-blank texts across those lists. */
  readonly texts: number;
  /** Texts sent to the provider (the billed quantity). */
  readonly embedded: number;
  /** Texts served from the caller's cache instead of the provider. */
  readonly cacheHits: number;
  /** Vector width reported by the provider. */
  readonly dimensions: number;
}

/** Cosine similarity between two record indices of one prepared text. */
export interface RerankVectors {
  /** Similarity in [-1, 1]; a blank or zero-norm record scores 0. */
  cosine(left: number, right: number): number;
}

/** Prepared vectors and the cost of preparing them. */
export interface PreparedBlockingRerank {
  readonly stats: BlockingRerankStats;
  /** Vectors for the given text fields; throws for a list never prepared. */
  vectorsFor(fields: readonly string[]): RerankVectors;
}

/** Cache-key field name for a rerank text-field list; distinct from comparison fields. */
function rerankFieldKey(fields: readonly string[]): string {
  return `\u0001rerank:${fields.join('\u0001')}`;
}

/** A validated `rerank` spec: defaults resolved, invariants checked. */
interface RerankSpec {
  readonly textFields: readonly string[];
  readonly pool: number;
  readonly rrfK: number;
}

/**
 * Validate one pass's `rerank` spec.
 *
 * Returns `undefined` when the pass has no rerank. Every invariant a reranking
 * needs to be a defined total order is checked here rather than at scoring
 * time: only a `topk` pass has a pool, the text fields must name at least one
 * distinct field, and the pool must be at least the cut so the rerank can
 * actually move a record.
 */
function validateRerankSpec(pass: BlockingPass): RerankSpec | undefined {
  const spec = pass.rerank;
  if (spec === undefined) return undefined;
  const label = `[${pass.fields.join(', ')}]`;
  if (pass.strategy !== 'topk') {
    throw new ValidationError(
      `Blocking pass ${label} declares a rerank, but only a topk pass has a ranked pool to rerank.`,
      { operation: 'prepareBlockingRerank', details: { strategy: pass.strategy ?? 'composite' } },
    );
  }
  if (spec.textFields.length === 0) {
    throw new ValidationError(`Blocking pass ${label} declares an empty rerank text field list.`, {
      operation: 'prepareBlockingRerank',
    });
  }
  const seen = new Set<string>();
  for (const field of spec.textFields) {
    if (field.trim() === '') {
      throw new ValidationError(`Blocking pass ${label} has an empty rerank text field name.`, {
        operation: 'prepareBlockingRerank',
      });
    }
    if (seen.has(field)) {
      throw new ValidationError(
        `Blocking pass ${label} lists rerank text field "${field}" twice.`,
        { operation: 'prepareBlockingRerank', details: { field } },
      );
    }
    seen.add(field);
  }
  const topK = Math.floor(pass.topK ?? DEFAULT_TOP_K);
  if (!Number.isInteger(spec.pool) || spec.pool < topK || spec.pool <= 0) {
    throw new ValidationError(
      `Blocking pass ${label} rerank pool must be an integer >= topK (${topK}), got ${String(spec.pool)}.`,
      { operation: 'prepareBlockingRerank', details: { pool: spec.pool, topK } },
    );
  }
  const rrfK = spec.rrfK ?? DEFAULT_RRF_K;
  if (!(Number.isFinite(rrfK) && rrfK > 0)) {
    throw new ValidationError(
      `Blocking pass ${label} rerank rrfK must be a finite number > 0, got ${String(spec.rrfK)}.`,
      { operation: 'prepareBlockingRerank', details: { rrfK } },
    );
  }
  return { textFields: [...spec.textFields], pool: spec.pool, rrfK };
}

/** Validate a provider's declared width, mirroring `prepareEmbeddingScorer`. */
function assertProviderWidth(provider: IEmbeddingProvider): void {
  if (!Number.isInteger(provider.dimensions) || provider.dimensions <= 0) {
    throw new ValidationError(
      `Embedding provider "${provider.name}" reports an invalid dimension: ${String(provider.dimensions)}`,
      { operation: 'prepareBlockingRerank', details: { provider: provider.name } },
    );
  }
}

/** Per-record vectors and their L2 norms for one prepared text-field list. */
interface VectorTable {
  readonly vectors: readonly (Float32Array | undefined)[];
  readonly norms: Float64Array;
}

/**
 * Tables handed out with each prepared handle, read by the SQL backend so it
 * pushes the same cosine into the engine instead of recomputing vectors.
 */
const preparedTables = new WeakMap<PreparedBlockingRerank, Map<string, VectorTable>>();

/** Cosine over one prepared table, clamped to the declared range. */
class TableVectors implements RerankVectors {
  constructor(private readonly table: VectorTable) {}

  cosine(left: number, right: number): number {
    const a = this.table.vectors[left];
    const b = this.table.vectors[right];
    if (a === undefined || b === undefined) return 0;
    const na = this.table.norms[left]!;
    const nb = this.table.norms[right]!;
    if (na === 0 || nb === 0) return 0;
    let dot = 0;
    for (let i = 0; i < a.length; i++) dot += a[i]! * b[i]!;
    return Math.min(1, Math.max(-1, dot / (na * nb)));
  }
}

/**
 * Prepare the vectors every reranking `topk` pass needs.
 *
 * Returns `undefined` when no pass declares a rerank, so callers can invoke it
 * unconditionally. Throws when a pass declares one and no provider is given,
 * when a spec is malformed, when a provider misbehaves, or when the run would
 * exceed its text budget — the budget is checked before the provider is
 * initialised or called, so a rejected run spends nothing.
 */
export async function prepareBlockingRerank(
  records: readonly Record<string, unknown>[],
  passes: readonly BlockingPass[],
  options: EmbeddingRunOptions | undefined,
): Promise<PreparedBlockingRerank | undefined> {
  const fieldSets: string[][] = [];
  const seenSets = new Set<string>();
  for (const pass of passes) {
    const spec = validateRerankSpec(pass);
    if (spec === undefined) continue;
    const key = rerankFieldKey(spec.textFields);
    if (seenSets.has(key)) continue;
    seenSets.add(key);
    fieldSets.push([...spec.textFields]);
  }
  if (fieldSets.length === 0) return undefined;
  if (options === undefined) {
    throw new ValidationError(
      'A blocking pass declares a rerank, which needs embeddings, but no embedding provider ' +
        'was supplied. Pass { embedding: { provider } } to the pipeline.',
      { operation: 'prepareBlockingRerank', details: { fieldSets } },
    );
  }

  const { provider } = options;
  assertProviderWidth(provider);
  const maxTexts = options.maxTexts ?? DEFAULT_EMBEDDING_MAX_TEXTS;
  const batchSize = options.batchSize ?? DEFAULT_EMBEDDING_BATCH;
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new ValidationError(
      `Embedding batchSize must be a positive integer, got ${String(options.batchSize)}`,
      { operation: 'prepareBlockingRerank' },
    );
  }
  const cache = options.cache;

  // Collect keys per record for every field list, deduplicating texts within a
  // list and resolving cached vectors on the way. The order is deterministic
  // (field-list order, then record order), so the provider sees one stable
  // batch sequence.
  const keysBySet = new Map<string, (string | undefined)[]>();
  const resolved = new Map<string, Float32Array>();
  const pending: { key: string; text: string }[] = [];
  let texts = 0;
  let cacheHits = 0;
  for (const fields of fieldSets) {
    const fieldKey = rerankFieldKey(fields);
    const keys: (string | undefined)[] = new Array<string | undefined>(records.length);
    const localSeen = new Set<string>();
    for (let i = 0; i < records.length; i++) {
      const text = embeddingSourceText(records[i]!, fields);
      if (text === '') {
        keys[i] = undefined;
        continue;
      }
      const key = embeddingCacheKey(provider.name, fieldKey, text);
      keys[i] = key;
      if (localSeen.has(key)) continue;
      localSeen.add(key);
      texts++;
      const cached = cache?.get(key);
      if (cached !== undefined) {
        if (cached.length !== provider.dimensions) {
          throw new ValidationError(
            `Cached embedding for "${text.slice(0, 40)}" is ${cached.length}-dimensional, ` +
              `but provider "${provider.name}" declares ${provider.dimensions}`,
            { operation: 'prepareBlockingRerank' },
          );
        }
        resolved.set(key, cached);
        cacheHits++;
      } else {
        pending.push({ key, text });
      }
    }
    keysBySet.set(fieldKey, keys);
  }

  if (pending.length > maxTexts) {
    throw new ValidationError(
      `Embedding budget exceeded: ${pending.length} distinct texts need embedding but maxTexts ` +
        `is ${maxTexts}. Raise maxTexts, reuse a cache, or narrow the rerank text fields.`,
      { operation: 'prepareBlockingRerank', details: { pending: pending.length, maxTexts } },
    );
  }

  if (pending.length > 0) {
    await provider.initialize();
    for (let start = 0; start < pending.length; start += batchSize) {
      const batch = pending.slice(start, start + batchSize);
      const produced = await provider.embed(batch.map((entry) => entry.text));
      if (produced.length !== batch.length) {
        throw new ValidationError(
          `Embedding provider "${provider.name}" returned ${produced.length} vectors for ` +
            `${batch.length} texts`,
          {
            operation: 'prepareBlockingRerank',
            details: { returned: produced.length, requested: batch.length },
          },
        );
      }
      for (let i = 0; i < batch.length; i++) {
        const entry = batch[i]!;
        const values = produced[i]!;
        if (values.length !== provider.dimensions) {
          throw new ValidationError(
            `Embedding provider "${provider.name}" returned a ${values.length}-dimensional ` +
              `vector for a ${provider.dimensions}-dimensional model`,
            { operation: 'prepareBlockingRerank' },
          );
        }
        resolved.set(entry.key, values);
        cache?.set(entry.key, values);
      }
    }
  }

  const tables = new Map<string, VectorTable>();
  for (const fields of fieldSets) {
    const fieldKey = rerankFieldKey(fields);
    const keys = keysBySet.get(fieldKey)!;
    const vectors: (Float32Array | undefined)[] = new Array<Float32Array | undefined>(
      records.length,
    );
    const norms = new Float64Array(records.length);
    for (let i = 0; i < records.length; i++) {
      const key = keys[i];
      if (key === undefined) continue;
      const values = resolved.get(key)!;
      vectors[i] = values;
      let squared = 0;
      for (const value of values) squared += value * value;
      norms[i] = Math.sqrt(squared);
    }
    tables.set(fieldKey, { vectors, norms });
  }

  const built = new Map<string, RerankVectors>();
  const handle: PreparedBlockingRerank = {
    stats: {
      fieldSets,
      texts,
      embedded: pending.length,
      cacheHits,
      dimensions: provider.dimensions,
    },
    vectorsFor(fields: readonly string[]): RerankVectors {
      const fieldKey = rerankFieldKey(fields);
      const existing = built.get(fieldKey);
      if (existing !== undefined) return existing;
      const table = tables.get(fieldKey);
      if (table === undefined) {
        throw new ValidationError(
          `No rerank vectors were prepared for fields [${fields.join(', ')}].`,
          { operation: 'prepareBlockingRerank', details: { fields: [...fields] } },
        );
      }
      const vectors = new TableVectors(table);
      built.set(fieldKey, vectors);
      return vectors;
    },
  };
  preparedTables.set(handle, tables);
  return handle;
}

/** A non-blank record's prepared vector for one rerank text-field list. */
export interface RerankVectorRow {
  readonly record: number;
  readonly vector: Float32Array;
  readonly norm: number;
}

/**
 * Rows of one prepared rerank vector table, in ascending record order.
 *
 * @internal
 */
export function blockingRerankRows(
  prepared: PreparedBlockingRerank,
  fields: readonly string[],
): RerankVectorRow[] {
  const table = preparedTables.get(prepared)?.get(rerankFieldKey(fields));
  if (table === undefined) {
    throw new ValidationError(
      `No rerank vectors were prepared for fields [${fields.join(', ')}].`,
      { operation: 'prepareBlockingRerank', details: { fields: [...fields] } },
    );
  }
  const rows: RerankVectorRow[] = [];
  for (let record = 0; record < table.vectors.length; record++) {
    const vector = table.vectors[record];
    if (vector === undefined) continue;
    rows.push({ record, vector, norm: table.norms[record]! });
  }
  return rows;
}

/**
 * Resolve the synchronous rerank options of one `topk` pass.
 *
 * Called by the blocker for every pass. A pass without a rerank returns
 * `undefined`; a pass with one but no prepared vectors is a wiring error and
 * fails loudly rather than silently dropping the second stage.
 */
export function resolveTopKRerank(
  pass: BlockingPass,
  prepared: PreparedBlockingRerank | undefined,
): TopKRerankOptions | undefined {
  const spec = validateRerankSpec(pass);
  if (spec === undefined) return undefined;
  if (prepared === undefined) {
    throw new ValidationError(
      'A blocking pass declares a rerank, but no rerank vectors were prepared. ' +
        'Pass the prepared rerank to standardBlocking.',
      { operation: 'standardBlocking', details: { fields: [...pass.fields] } },
    );
  }
  const vectors = prepared.vectorsFor(spec.textFields);
  return {
    pool: spec.pool,
    rrfK: spec.rrfK,
    similarity: (left, right) => vectors.cosine(left, right),
  };
}
