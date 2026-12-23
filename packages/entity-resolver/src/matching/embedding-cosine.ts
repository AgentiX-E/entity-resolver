/**
 * Embedding cosine comparison — semantic similarity from an injected provider.
 *
 * Some similarity is lexical and some is semantic: "Canon PowerShot SD500
 * silver" and "Canon SD500 PowerShot digital camera" share a product identity
 * that a token cosine only partly sees, because one side adds words the other
 * never wrote. A sentence embedding puts both strings near each other in a
 * space trained on meaning, and the cosine of the two vectors is the measure
 * that the record-linkage literature (and every product-matching leaderboard
 * that names a PLM) relies on.
 *
 * Like `idf_cosine`, this is a corpus-fitted comparison: a scorer in the
 * registry is handed two values and nothing else, whereas this one needs the
 * vectors for the records the run was given. But where `idf_cosine` fits its
 * weights from the corpus itself, the vectors here come from a model — so the
 * provider is injected, never read from the environment or imported by name,
 * and the module stays vendor-neutral. A run that names `embedding_cosine`
 * without a provider fails loudly rather than scoring every pair zero.
 *
 * Cost is part of the contract: texts are deduplicated per (field, text),
 * cached across runs when the caller supplies a cache, blanks are never sent,
 * and the count of texts that would be sent to the provider is checked against
 * `maxTexts` *before* the first call, so an oversized corpus aborts instead of
 * spending tokens silently.
 */
import { ValidationError } from '../errors/hierarchy.js';
import type { IEmbeddingProvider } from '../interfaces/IEmbeddingProvider.js';
import type { ComparisonSpec } from './comparison.js';

/** Name of the embedding-backed cosine comparison. */
export const EMBEDDING_COSINE = 'embedding_cosine';

/**
 * Default ceiling on distinct texts embedded in one run.
 *
 * One run of the WDC Products grid compares ~2,000 offers per field; the cap
 * leaves room for a second field and for a corpus a few times larger while
 * still stopping a runaway call on a million-row table before it bills.
 */
export const DEFAULT_EMBEDDING_MAX_TEXTS = 4096;

/** Default number of texts handed to one `provider.embed` call. */
export const DEFAULT_EMBEDDING_BATCH = 64;

/** Whether a comparison names the embedding-fitted cosine. */
export function requiresEmbedding(scorerName: string): boolean {
  return scorerName === EMBEDDING_COSINE;
}

/**
 * Run options for an embedding-fitted comparison.
 *
 * The provider is a contract, not a vendor: `TransformersEmbeddingProvider`
 * (local ONNX) and `ApiEmbeddingProvider` (any OpenAI-compatible endpoint)
 * both satisfy it, and tests inject a deterministic double.
 */
export interface EmbeddingRunOptions {
  /** Embedding model adapter. */
  readonly provider: IEmbeddingProvider;
  /**
   * Hard cap on distinct texts sent to the provider in this run. Checked
   * before the first call; exceeding it throws instead of spending. Default:
   * {@link DEFAULT_EMBEDDING_MAX_TEXTS}.
   */
  readonly maxTexts?: number;
  /**
   * Optional cross-run cache of raw vectors, keyed by provider name, field and
   * text (see {@link embeddingCacheKey}). Shared across datasets or repeated
   * runs it turns every text already paid for into a hit.
   */
  readonly cache?: Map<string, Float32Array>;
  /** Texts per `provider.embed` call. Default: {@link DEFAULT_EMBEDDING_BATCH}. */
  readonly batchSize?: number;
}

/** A prepared embedding: the raw vector and its L2 norm. */
export interface EmbeddingVector {
  readonly values: Float32Array;
  readonly norm: number;
}

/** What one preparation cost, for reporting and tests. */
export interface EmbeddingPreparationStats {
  /** Fields the run prepared vectors for, in configuration order. */
  readonly fields: readonly string[];
  /** Distinct non-blank texts seen across those fields. */
  readonly texts: number;
  /** Texts sent to the provider (the billed quantity). */
  readonly embedded: number;
  /** Texts served from the caller's cache instead of the provider. */
  readonly cacheHits: number;
  /** Vector width reported by the provider. */
  readonly dimensions: number;
}

/** A prepared scorer and what preparing it cost. */
export interface PreparedEmbedding {
  readonly scorer: EmbeddingCosineScorer;
  readonly stats: EmbeddingPreparationStats;
}

/**
 * Cache key for a vector.
 *
 * The provider name is part of the key because two providers can embed the
 * same text into the same width and mean different things by it; the field is
 * part of the key because a future provider may prefix the field's role to the
 * text, so the same string under two fields is not assumed to share a vector.
 */
export function embeddingCacheKey(providerName: string, field: string, text: string): string {
  return `${providerName}\u0000${field}\u0000${text}`;
}

/**
 * Canonical text for embedding and lookup.
 *
 * Values are trimmed on both paths so that two records differing only in
 * surrounding whitespace share one vector rather than buying two. Blank values
 * carry no evidence and are never embedded.
 */
function embeddingText(value: unknown): string {
  if (value === null || value === undefined) return '';
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- record values are scalars; text is what gets embedded
  return String(value).trim();
}

/** Validate a provider's declared width. */
function assertWidth(provider: IEmbeddingProvider): void {
  if (!Number.isInteger(provider.dimensions) || provider.dimensions <= 0) {
    throw new ValidationError(
      `Embedding provider "${provider.name}" reports an invalid dimension: ${String(provider.dimensions)}`,
      { operation: 'prepareEmbeddingScorer', details: { provider: provider.name } },
    );
  }
}

/** Turn raw values into a vector, refusing a width the provider did not declare. */
function toVector(values: Float32Array, provider: IEmbeddingProvider): EmbeddingVector {
  if (values.length !== provider.dimensions) {
    throw new ValidationError(
      `Embedding provider "${provider.name}" returned a ${values.length}-dimensional vector ` +
        `for a ${provider.dimensions}-dimensional model`,
      {
        operation: 'prepareEmbeddingScorer',
        details: { received: values.length, expected: provider.dimensions },
      },
    );
  }
  let squared = 0;
  for (const value of values) squared += value * value;
  return { values, norm: Math.sqrt(squared) };
}

/**
 * Cosine similarity over prepared vectors.
 *
 * Scores are in [-1, 1]: unrelated text embedding models place unrelated
 * strings near orthogonal, so a negative cosine is a real answer rather than
 * an error. A blank or absent value scores 0 — absence is not agreement — and
 * a field that was never prepared throws, because a silent 0 would report "no
 * evidence" for a configuration mistake.
 */
export class EmbeddingCosineScorer {
  private readonly fieldSet: ReadonlySet<string>;

  constructor(
    private readonly providerName: string,
    /** Fields the run prepared vectors for. */
    readonly fields: readonly string[],
    private readonly vectors: ReadonlyMap<string, EmbeddingVector>,
  ) {
    this.fieldSet = new Set(fields);
  }

  /**
   * Cosine similarity of two field values' embeddings.
   *
   * @throws ValidationError if the field was never prepared.
   */
  score(field: string, left: unknown, right: unknown): number {
    this.assertPrepared(field);
    const a = this.vectorOf(field, left);
    const b = this.vectorOf(field, right);
    if (a === undefined || b === undefined || a.norm === 0 || b.norm === 0) return 0;

    let dot = 0;
    for (const [index, value] of a.values.entries()) dot += value * b.values[index]!;
    // Floating point can push a perfect match a few ulps past 1 and a
    // reflection a few below -1; clamping keeps the declared range true.
    return Math.min(1, Math.max(-1, dot / (a.norm * b.norm)));
  }

  /**
   * Prepared vector for a field value, or `undefined` when the value was blank
   * (and therefore never embedded).
   */
  vectorOf(field: string, value: unknown): EmbeddingVector | undefined {
    this.assertPrepared(field);
    return this.vectors.get(embeddingCacheKey(this.providerName, field, embeddingText(value)));
  }

  private assertPrepared(field: string): void {
    if (!this.fieldSet.has(field)) {
      throw new ValidationError(
        `Comparison "${field}" uses ${EMBEDDING_COSINE}, but no embeddings were prepared for it. ` +
          `Embeddings are prepared for the fields named by embedding comparisons.`,
        { operation: 'EmbeddingCosineScorer.score', details: { field } },
      );
    }
  }
}

/**
 * Prepare the vectors an embedding-fitted configuration needs.
 *
 * Returns `undefined` when no comparison names `embedding_cosine`, so callers
 * can invoke it unconditionally; throws when a comparison needs embeddings and
 * no provider was given, when a provider misbehaves, or when the run would
 * exceed its text budget.
 *
 * The budget is checked against the texts that are *not* already cached, before
 * the provider is initialised or called: a failed check therefore spends
 * nothing, and a retry with a larger `maxTexts` or a warm cache succeeds.
 */
export async function prepareEmbeddingScorer(
  records: readonly Record<string, unknown>[],
  comparisons: readonly ComparisonSpec[],
  options: EmbeddingRunOptions | undefined,
): Promise<PreparedEmbedding | undefined> {
  const fields = [
    ...new Set(comparisons.filter((c) => requiresEmbedding(c.scorerName)).map((c) => c.field)),
  ];
  if (fields.length === 0) return undefined;
  if (options === undefined) {
    throw new ValidationError(
      `Comparison uses ${EMBEDDING_COSINE}, which needs embeddings, but no embedding provider ` +
        `was supplied. Pass { embedding: { provider } } to the pipeline.`,
      { operation: 'prepareEmbeddingScorer', details: { fields } },
    );
  }

  const { provider } = options;
  assertWidth(provider);
  const maxTexts = options.maxTexts ?? DEFAULT_EMBEDDING_MAX_TEXTS;
  const batchSize = options.batchSize ?? DEFAULT_EMBEDDING_BATCH;
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new ValidationError(
      `Embedding batchSize must be a positive integer, got ${String(batchSize)}`,
      { operation: 'prepareEmbeddingScorer' },
    );
  }
  const cache = options.cache;

  // Deduplicate in configuration order so the provider sees a deterministic
  // list and the cache keys a run inserts do not depend on Map iteration.
  const entries: { field: string; text: string; key: string }[] = [];
  const seen = new Set<string>();
  for (const field of fields) {
    for (const record of records) {
      const text = embeddingText(record[field]);
      if (text === '') continue;
      const key = embeddingCacheKey(provider.name, field, text);
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({ field, text, key });
    }
  }

  const vectors = new Map<string, EmbeddingVector>();
  const pending: { field: string; text: string; key: string }[] = [];
  let cacheHits = 0;
  for (const entry of entries) {
    const cached = cache?.get(entry.key);
    if (cached !== undefined) {
      vectors.set(entry.key, toVector(cached, provider));
      cacheHits++;
    } else {
      pending.push(entry);
    }
  }

  if (pending.length > maxTexts) {
    throw new ValidationError(
      `Embedding budget exceeded: ${pending.length} distinct texts need embedding but maxTexts ` +
        `is ${maxTexts}. Raise maxTexts, reuse a cache, or narrow the embedding comparisons.`,
      {
        operation: 'prepareEmbeddingScorer',
        details: { pending: pending.length, maxTexts },
      },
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
            operation: 'prepareEmbeddingScorer',
            details: { returned: produced.length, requested: batch.length },
          },
        );
      }
      for (let i = 0; i < batch.length; i++) {
        const entry = batch[i]!;
        const values = produced[i]!;
        vectors.set(entry.key, toVector(values, provider));
        cache?.set(entry.key, values);
      }
    }
  }

  return {
    scorer: new EmbeddingCosineScorer(provider.name, fields, vectors),
    stats: {
      fields,
      texts: entries.length,
      embedded: pending.length,
      cacheHits,
      dimensions: provider.dimensions,
    },
  };
}
