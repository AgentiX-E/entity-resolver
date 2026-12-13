/**
 * Corpus-fitted token similarity.
 *
 * Some measures cannot be computed from one pair of values. A token's
 * informativeness depends on how often the corpus uses it: "canon" separates
 * two product listings, "and" separates nothing. Inverse document frequency
 * (IDF) is the classic way to say that, and the IDF-weighted cosine of two
 * token vectors is the measure that the entity-resolution literature calls
 * SoftTFIDF's backbone (Cohen, Ravikumar & Fienberg, 2003) and that every
 * unsupervised product matcher uses as a baseline.
 *
 * The weighting is why this lives beside the stateless scorers instead of in
 * the registry: a scorer in the registry can be handed two values and nothing
 * else, and this one needs the corpus. The pipeline owns that corpus — it is
 * the records it was given — builds the statistics once, and hands them to the
 * comparison layer. `idf_cosine` is therefore named in a config like any other
 * scorer but is resolved from corpus statistics, never from the registry.
 */
import { ValidationError } from '../errors/hierarchy.js';
import { comparisonTokens } from './tokenize.js';

/** Scorer names whose score depends on corpus statistics, not on the pair alone. */
export const CORPUS_SCORERS: readonly string[] = ['idf_cosine'];

/** Whether a scorer needs corpus statistics before it can score a pair. */
export function requiresCorpus(scorerName: string): boolean {
  return CORPUS_SCORERS.includes(scorerName);
}

/** Name of the IDF-weighted cosine scorer. */
export const IDF_COSINE = 'idf_cosine';

/** Token statistics for one field. */
export interface FieldTokenStatistics {
  /** Records that contribute at least one token to this field. */
  readonly documentCount: number;
  /** Token → number of records containing it. */
  readonly documentFrequency: ReadonlyMap<string, number>;
}

/** Token statistics for every field that needs them, keyed by field name. */
export type CorpusStatistics = ReadonlyMap<string, FieldTokenStatistics>;

/**
 * Smoothed inverse document frequency.
 *
 * `ln((N + 1) / (df + 0.5))`: the half-count keeps a token that appears in
 * every record from weighing exactly nothing (it would then be invisible, not
 * merely uninformative), and the `N + 1` keeps the value positive for the
 * single-record corpus where `df = N`. A token in half the corpus scores
 * `ln(2) ≈ 0.69`; a token in one record of ten thousand scores `≈ 9.9`.
 *
 * The absolute scale does not matter to a cosine — it cancels — but the
 * ordering does, and the ordering is the entire point.
 */
export function inverseDocumentFrequency(documentFrequency: number, documentCount: number): number {
  return Math.log((documentCount + 1) / (documentFrequency + 0.5));
}

/** Read a field value as text for tokenisation. */
function fieldText(record: Record<string, unknown>, field: string): string {
  const value = record[field];
  if (value === null || value === undefined) return '';
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- field values are scalars; text is what gets tokenised
  return String(value);
}

/**
 * Build token statistics for the named fields.
 *
 * The corpus is the records the pipeline was handed — both pools for linkage,
 * the single pool for deduplication. Statistics are therefore batch-scoped: a
 * later batch with a different vocabulary re-weights its own tokens. That is
 * the honest definition for an unsupervised run (there is no external training
 * corpus to inherit), and it is what makes the measure deterministic for a
 * given input.
 *
 * @param records — corpus records, already preprocessed.
 * @param fields — fields to profile; a field with no non-blank values still
 *   gets an entry, so a config that names it fails on its own terms rather
 *   than on a missing key.
 */
export function buildCorpusStatistics(
  records: readonly Record<string, unknown>[],
  fields: readonly string[],
): CorpusStatistics {
  const statistics = new Map<string, FieldTokenStatistics>();

  for (const field of fields) {
    const documentFrequency = new Map<string, number>();
    let documentCount = 0;

    for (const record of records) {
      const tokens = new Set(comparisonTokens(fieldText(record, field)));
      if (tokens.size === 0) continue;
      documentCount++;
      for (const token of tokens)
        documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }

    statistics.set(field, { documentCount, documentFrequency });
  }

  return statistics;
}

/** A record's token vector: IDF weight per distinct token, and its L2 norm. */
interface TokenVector {
  readonly weights: ReadonlyMap<string, number>;
  readonly norm: number;
}

/**
 * IDF-weighted cosine similarity against a fixed corpus.
 *
 * One instance serves one pipeline run: it holds the corpus statistics and a
 * vector cache, so a value that appears in a thousand candidate pairs is
 * tokenised and weighted once. The cache is keyed by the field's raw text and
 * is bounded by the number of distinct values in the corpus, not by the number
 * of pairs.
 */
export class IdfCosineScorer {
  private readonly vectors = new Map<string, TokenVector>();

  constructor(private readonly statistics: CorpusStatistics) {}

  /**
   * Cosine similarity of two field values' IDF-weighted token vectors.
   *
   * A value scoring 1.0 shares exactly the same tokens, weighted identically;
   * a shared rare token moves the score much further than a shared common one.
   * Values with no tokens score 0 — absence is not agreement.
   *
   * @throws ValidationError if the field was never profiled, because a silent
   *   0 would report "no evidence" for a configuration mistake.
   */
  score(field: string, left: unknown, right: unknown): number {
    const stats = this.statistics.get(field);
    if (stats === undefined) {
      throw new ValidationError(
        `Comparison "${field}" uses ${IDF_COSINE}, but no corpus statistics were built for it. ` +
          `Corpus statistics are built from the fields named by corpus-fitted comparisons.`,
        { operation: 'IdfCosineScorer.score', details: { field } },
      );
    }

    const a = this.vector(field, left, stats);
    const b = this.vector(field, right, stats);
    if (a.norm === 0 || b.norm === 0) return 0;

    // Walk the smaller vector: the dot product is symmetric and the sum only
    // visits shared tokens.
    const [small, large] = a.weights.size <= b.weights.size ? [a, b] : [b, a];
    let dotProduct = 0;
    for (const [token, weight] of small.weights) {
      const other = large.weights.get(token);
      if (other !== undefined) dotProduct += weight * other;
    }

    // Floating point can push a perfect match a few ulps past 1; the clamp is
    // branch-free so the invariant costs nothing to keep true.
    return Math.min(1, dotProduct / (a.norm * b.norm));
  }

  /** Token vector for a value, cached per field and text. */
  private vector(field: string, value: unknown, stats: FieldTokenStatistics): TokenVector {
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- cache key over the raw scalar value
    const key = `${field}\u0000${value === null || value === undefined ? '' : String(value)}`;
    const cached = this.vectors.get(key);
    if (cached !== undefined) return cached;

    const weights = new Map<string, number>();
    let squaredSum = 0;
    for (const token of new Set(comparisonTokens(value))) {
      const weight = inverseDocumentFrequency(
        stats.documentFrequency.get(token) ?? 0,
        stats.documentCount,
      );
      weights.set(token, weight);
      squaredSum += weight * weight;
    }

    const vector: TokenVector = { weights, norm: Math.sqrt(squaredSum) };
    this.vectors.set(key, vector);
    return vector;
  }
}
