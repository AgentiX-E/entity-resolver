// ComparisonSpec and ComparisonVector — Splink-compatible comparison system.
// Enables multi-level per-field comparison with configurable thresholds.

import type { FieldMetadata } from '../types/core.js';
import { ValidationError } from '../errors/hierarchy.js';
import { getScorer } from './scorers/registry.js';
import type { IdfCosineScorer } from './corpus-stats.js';
import { requiresCorpus } from './corpus-stats.js';
import type { EmbeddingCosineScorer } from './embedding-cosine.js';
import { requiresEmbedding, validateComparisonTextFields } from './embedding-cosine.js';

/** A single comparison level with a threshold. */
export interface ComparisonLevel {
  /** Label for diagnostics (e.g., "exact_match", "levenshtein<2"). */
  readonly label: string;
  /**
   * Score threshold for this level: values >= threshold are assigned to it.
   *
   * Absent for `isExact`/`isNull` levels, which test the raw values instead, and
   * defaulted to {@link DEFAULT_LEVEL_THRESHOLD} when a plain level omits it —
   * configs are JSON at runtime, so "required" only ever meant "typed in the
   * good path and missing in the one that ships".
   */
  readonly threshold?: number;
  /**
   * SQL pushdown hint: compare with native equality instead of a similarity
   * function. Set by auto-configuration for identifier-like fields.
   */
  readonly isExact?: boolean;
  /** SQL pushdown hint: treat missing values as this level. */
  readonly isNull?: boolean;
}

/** Configuration for comparing a single field. */
export interface ComparisonSpec {
  /** The field being compared. */
  readonly field: string;
  /**
   * Optional comparison identity.
   *
   * Defaults to the field name. Set it when two comparisons read the same
   * field with different scorers — a lexical and a semantic view of the title,
   * for instance — so their parameter keys and level columns cannot collide.
   */
  readonly name?: string;
  /** Scorer name (from registry). */
  readonly scorerName: string;
  /**
   * Source fields for a text-fitted comparison (`embedding_cosine`).
   *
   * Their trimmed, non-blank values are joined with single spaces in the given
   * order and that composed text is what the encoder sees, so a semantic view
   * can cover a title and its description at once without depending on a
   * derived `title_desc` column in the caller's data. Defaults to `[field]`.
   * Only valid on embedding-fitted comparisons: a lexical scorer reads one
   * field by construction, and accepting the option there would silently
   * ignore it.
   */
  readonly textFields?: readonly string[];
  /** Ordered comparison levels (first match wins). */
  readonly levels: readonly ComparisonLevel[];
}

/**
 * Identity of a comparison in parameter maps, level columns and diagnostics.
 *
 * The field is the data source; the key is the comparison's name in every
 * learned parameter map (`m`/`u`), which is what allows two comparisons to
 * read one field without overwriting each other's weights.
 */
export function comparisonKey(spec: { readonly field: string; readonly name?: string }): string {
  return spec.name ?? spec.field;
}

/**
 * Threshold applied to a level that does not declare one.
 *
 * Configs are plain JSON at runtime, so a level can arrive without a usable
 * threshold. Defaulting here keeps the in-memory matcher and the SQL pushdown
 * in agreement — otherwise `undefined` reaches the SQL generator and DuckDB
 * reports `Referenced column "undefined" not found`.
 */
export const DEFAULT_LEVEL_THRESHOLD = 0.7;

/** Reserved comparison-level label for a field missing on at least one side. */
export const MISSING_LEVEL = 'missing';

/**
 * True when a field value is absent or blank.
 *
 * The SQL side treats NULL and a blank string after trimming as missing; the
 * JavaScript side must agree or the two engines invent different categories
 * for the same record pair.
 */
export function isMissingComparisonValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  return typeof value === 'string' && value.trim() === '';
}

/**
 * Resolve the level label a comparison produces for a pair of values.
 *
 * Missing values are their own outcome: when a spec declares an `isNull` level
 * it wins, otherwise the pair lands on the reserved `missing` label. Treating
 * absence as `not_match` diluted the weight of a genuine disagreement with the
 * weight of unobserved data. Exact levels test raw equality and threshold
 * levels test the supplied score, the same order the SQL pushdown emits.
 */
export function classifyComparisonLevel(
  spec: ComparisonSpec,
  valueA: unknown,
  valueB: unknown,
  rawScore: number,
): string {
  if (isMissingComparisonValue(valueA) || isMissingComparisonValue(valueB)) {
    const nullLevel = spec.levels.find((level) => level.isNull === true);
    return nullLevel ? nullLevel.label : MISSING_LEVEL;
  }
  for (const level of spec.levels) {
    if (level.isNull === true) continue;
    if (level.isExact === true) {
      if (comparisonText(valueA) === comparisonText(valueB)) return level.label;
      continue;
    }
    if (rawScore >= resolveLevelThreshold(level)) return level.label;
  }
  return 'not_match';
}

/** Render a scalar comparison value the same way the SQL equality test does. */
function comparisonText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  return JSON.stringify(value);
}

/** Resolve a level's threshold, defaulting when it is absent or unusable. */
export function resolveLevelThreshold(level: { readonly threshold?: number }): number {
  const { threshold } = level;
  return typeof threshold === 'number' && Number.isFinite(threshold)
    ? threshold
    : DEFAULT_LEVEL_THRESHOLD;
}

/**
 * A comparison vector — the comparison result for a single field
 * between two records.
 */
export interface ComparisonVector {
  /** Field name. */
  readonly field: string;
  /** The comparison level that matched (first level whose threshold was met). */
  readonly level: string;
  /** The raw similarity score. */
  readonly score: number;
  /** The scorer used. */
  readonly scorer: string;
}

/**
 * Generate comparison vectors for a pair of records given comparison specs.
 * For each spec, compares the two records' field values and assigns
 * the first matching level.
 *
 * @param corpus — corpus-fitted scorer, required by any spec that names a
 *   corpus scorer (`idf_cosine`). Statistics are built once per run from the
 *   records the pipeline was given; a spec that needs them and does not get
 *   them fails here rather than scoring every pair as "no evidence".
 * @param embedding — embedding-fitted scorer, required by any spec that names
 *   `embedding_cosine`. Prepared once per run from the records the pipeline
 *   was given through an injected provider; a spec that needs one and does not
 *   get it fails here for the same reason.
 */
export function generateComparisonVectors(
  recordA: Record<string, unknown>,
  recordB: Record<string, unknown>,
  specs: readonly ComparisonSpec[],
  fieldMetadata: Map<string, FieldMetadata>,
  corpus?: IdfCosineScorer,
  embedding?: EmbeddingCosineScorer,
): ComparisonVector[] {
  const vectors: ComparisonVector[] = [];

  for (const spec of specs) {
    const meta = fieldMetadata.get(spec.field) ?? {
      name: spec.field,
      semanticType: 'string',
      cardinality: 0,
      isNumeric: false,
    };
    validateComparisonTextFields(spec);

    let valueA = recordA[spec.field];
    let valueB = recordB[spec.field];
    let rawScore: number;
    if (requiresEmbedding(spec.scorerName)) {
      if (embedding === undefined) {
        throw new ValidationError(
          `Comparison "${comparisonKey(spec)}" uses ${spec.scorerName}, which needs embeddings, ` +
            `but the pipeline did not prepare any.`,
          { operation: 'generateComparisonVectors', details: { field: spec.field } },
        );
      }
      // The encoder reads the composed text (a single field unless the spec
      // names `textFields`), and absence is decided on that same text: a
      // record with a title and no description still has an observation.
      valueA = embedding.textOf(spec.field, recordA);
      valueB = embedding.textOf(spec.field, recordB);
      rawScore =
        isMissingComparisonValue(valueA) || isMissingComparisonValue(valueB)
          ? 0
          : embedding.score(spec.field, valueA, valueB);
    } else {
      const missing = isMissingComparisonValue(valueA) || isMissingComparisonValue(valueB);
      if (missing) {
        rawScore = 0;
      } else if (requiresCorpus(spec.scorerName)) {
        if (corpus === undefined) {
          throw new ValidationError(
            `Comparison "${comparisonKey(spec)}" uses ${spec.scorerName}, which needs corpus statistics, ` +
              `but the pipeline did not build any.`,
            { operation: 'generateComparisonVectors', details: { field: spec.field } },
          );
        }
        rawScore = corpus.score(spec.field, valueA, valueB);
      } else {
        rawScore = getScorer(spec.scorerName).score(valueA, valueB, meta);
      }
    }

    // Missing is a distinct outcome; isExact levels test raw equality; every
    // other level matches the first threshold the score reaches.
    const matchedLevel = classifyComparisonLevel(spec, valueA, valueB, rawScore);

    vectors.push({
      field: comparisonKey(spec),
      level: matchedLevel,
      score: rawScore,
      scorer: spec.scorerName,
    });
  }

  return vectors;
}

/** Common comparison level presets. */
export const COMPARISON_LEVELS = {
  EXACT_MATCH: { label: 'exact_match', threshold: 0.99 },
  STRONG_MATCH: { label: 'strong_match', threshold: 0.85 },
  MODERATE_MATCH: { label: 'moderate_match', threshold: 0.7 },
  WEAK_MATCH: { label: 'weak_match', threshold: 0.5 },
} as const satisfies Record<string, ComparisonLevel>;

/** Generate a standard Splink-style ComparisonSpec for a name field. */
export function nameComparisonSpec(field: string): ComparisonSpec {
  return {
    field,
    scorerName: 'jaro_winkler',
    levels: [
      COMPARISON_LEVELS.EXACT_MATCH,
      COMPARISON_LEVELS.STRONG_MATCH,
      COMPARISON_LEVELS.MODERATE_MATCH,
      COMPARISON_LEVELS.WEAK_MATCH,
    ],
  };
}

/** Generate a standard Splink-style ComparisonSpec for an email field. */
export function emailComparisonSpec(field: string): ComparisonSpec {
  return {
    field,
    scorerName: 'exact',
    levels: [COMPARISON_LEVELS.EXACT_MATCH],
  };
}

/** Generate a standard Splink-style ComparisonSpec for a date field. */
export function dateComparisonSpec(field: string): ComparisonSpec {
  return {
    field,
    scorerName: 'date_diff',
    levels: [
      COMPARISON_LEVELS.EXACT_MATCH,
      { label: 'within_30_days', threshold: 0.92 },
      COMPARISON_LEVELS.STRONG_MATCH,
    ],
  };
}
