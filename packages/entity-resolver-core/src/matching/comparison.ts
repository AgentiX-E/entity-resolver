// ComparisonSpec and ComparisonVector — Splink-compatible comparison system.
// Enables multi-level per-field comparison with configurable thresholds.

import type { FieldMetadata } from '../types/core.js';
import { ValidationError } from '../errors/hierarchy.js';
import { getScorer } from './scorers/registry.js';
import type { IdfCosineScorer } from './corpus-stats.js';
import { requiresCorpus } from './corpus-stats.js';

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
  /** Scorer name (from registry). */
  readonly scorerName: string;
  /** Ordered comparison levels (first match wins). */
  readonly levels: readonly ComparisonLevel[];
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
 */
export function generateComparisonVectors(
  recordA: Record<string, unknown>,
  recordB: Record<string, unknown>,
  specs: readonly ComparisonSpec[],
  fieldMetadata: Map<string, FieldMetadata>,
  corpus?: IdfCosineScorer,
): ComparisonVector[] {
  const vectors: ComparisonVector[] = [];

  for (const spec of specs) {
    const meta = fieldMetadata.get(spec.field) ?? {
      name: spec.field,
      semanticType: 'string',
      cardinality: 0,
      isNumeric: false,
    };

    let rawScore: number;
    if (requiresCorpus(spec.scorerName)) {
      if (corpus === undefined) {
        throw new ValidationError(
          `Comparison "${spec.field}" uses ${spec.scorerName}, which needs corpus statistics, ` +
            `but the pipeline did not build any.`,
          { operation: 'generateComparisonVectors', details: { field: spec.field } },
        );
      }
      rawScore = corpus.score(spec.field, recordA[spec.field], recordB[spec.field]);
    } else {
      rawScore = getScorer(spec.scorerName).score(recordA[spec.field], recordB[spec.field], meta);
    }

    // Find the first level where the score meets the threshold.
    // Supports both `label` (new API) and `name` (legacy configs).
    let matchedLevel = 'not_match';
    for (const level of spec.levels) {
      const levelName = level.label;
      if (rawScore >= resolveLevelThreshold(level)) {
        matchedLevel = levelName;
        break;
      }
    }

    vectors.push({
      field: spec.field,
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
