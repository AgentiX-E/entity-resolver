/**
 * SQL-based comparison for entity-resolver.
 *
 * Hybrid architecture, decided per scorer by one question: can this measure be
 * written as a single SQL expression that means the same thing it means in
 * JavaScript?
 * - Yes (equality, relative numeric difference, date distance): rendered in
 *   SQL, scored entirely by the engine.
 * - No (everything else the registry implements): the expression returns the
 *   sentinel and the caller patches the real score in from the registry through
 *   {@link patchUdfVectors}. A name the registry does not implement is refused.
 *
 * Substituting an approximate expression is not an option. A length ratio is
 * not a token sort, and equality is not "some metrics we could not render": a
 * config that names one measure and gets another produces confident, wrong
 * probabilities, which is worse than refusing to run.
 *
 * Design: the CASE expression finds the first comparison level whose threshold
 * the score reaches, producing a ComparisonVector.
 */

import { ScoringError } from '../errors/hierarchy.js';
import {
  MISSING_LEVEL,
  classifyComparisonLevel,
  isMissingComparisonValue,
  resolveLevelThreshold,
} from './comparison.js';
import type { ComparisonSpec, ComparisonVector } from './comparison.js';
import type { SqlRow } from '../interfaces/ISqlBackend.js';
import { getFieldString } from '../types/core.js';
import { getScorers } from './scorers/registry.js';
import { comparisonKey } from './comparison.js';

// ══════════════════════════════════════════════════════════════
// Scorer → SQL expression mapping
// ══════════════════════════════════════════════════════════════

/**
 * The score a SQL expression carries until a JS scorer replaces it.
 *
 * Outside the comparison levels' range, so a row that never gets patched cannot
 * be mistaken for a match: the CASE falls through to `not_match` and the score
 * reads as -1 rather than as evidence.
 */
const JS_SCORE_SENTINEL = '-1.0';

/**
 * Scorers whose measure survives translation into one SQL expression.
 *
 * Each entry is the measure itself, not an approximation of it: string equality,
 * relative numeric agreement, and date distance in years. The camelCase spellings
 * are the names this builder has always accepted; the snake_case ones are the
 * registry's, and a config that reached the JS pipeline would use those.
 */
const SQL_EXPRESSIONS: Readonly<Record<string, (l: string, r: string) => string>> = Object.freeze({
  exact: (l, r) => `CASE WHEN COALESCE(${l}, '') = COALESCE(${r}, '') THEN 1.0 ELSE 0.0 END`,
  booleanMatch: (l, r) => `CASE WHEN COALESCE(${l}, '') = COALESCE(${r}, '') THEN 1.0 ELSE 0.0 END`,
  boolean_match: (l, r) =>
    `CASE WHEN COALESCE(${l}, '') = COALESCE(${r}, '') THEN 1.0 ELSE 0.0 END`,

  numericDiff: (l, r) => relativeNumericAgreement(l, r),
  numeric_diff: (l, r) => relativeNumericAgreement(l, r),

  dateDiff: (l, r) => dateAgreement(l, r),
  date_diff: (l, r) => dateAgreement(l, r),
});

/** `1 - |a - b| / max(|a|, |b|, 1)`, mirroring `numericDiffScorer`. */
function relativeNumericAgreement(l: string, r: string): string {
  return `
        CASE
          WHEN ${l} IS NULL OR ${r} IS NULL THEN 0.0
          WHEN TRY_CAST(${l} AS DOUBLE) IS NULL OR TRY_CAST(${r} AS DOUBLE) IS NULL THEN 0.0
          ELSE 1.0 - ABS(TRY_CAST(${l} AS DOUBLE) - TRY_CAST(${r} AS DOUBLE))
               / GREATEST(ABS(TRY_CAST(${l} AS DOUBLE)), ABS(TRY_CAST(${r} AS DOUBLE)), 1.0)
        END`;
}

/** One minus the day distance over a year, floored at zero. */
function dateAgreement(l: string, r: string): string {
  return `
        CASE
          WHEN ${l} IS NULL OR ${r} IS NULL THEN 0.0
          WHEN TRY_CAST(${l} AS DATE) IS NULL OR TRY_CAST(${r} AS DATE) IS NULL THEN 0.0
          ELSE 1.0 - LEAST(
            CAST(ABS(DATEDIFF('day', TRY_CAST(${l} AS DATE), TRY_CAST(${r} AS DATE))) AS DOUBLE)
              / 365.0, 1.0)
        END`;
}

/** Scorer names the registry implements, i.e. names with a JavaScript score. */
function isRegisteredScorer(name: string): boolean {
  return Object.hasOwn(getScorers(), name);
}

/** The registry spelling of a camelCase name, when one exists. */
function registrySpelling(name: string): string | undefined {
  const snake = name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
  return snake !== name && isRegisteredScorer(snake) ? snake : undefined;
}

/**
 * Resolve a scorer name to the one the registry knows.
 *
 * This builder predates the registry's snake_case names and callers still pass
 * `tokenSort` or `numericDiff`. Those are the same measure under a different
 * spelling, so they resolve rather than fail; anything else is returned as
 * given and refused later if it names nothing.
 */
export function resolveScorerName(name: string): string {
  if (isRegisteredScorer(name)) return name;
  return registrySpelling(name) ?? name;
}

/**
 * Generate a SQL expression for a scorer.
 *
 * Returns the sentinel for scorers the engine cannot evaluate; the caller must
 * then patch in the registry's score. Anything else is refused, because the
 * only alternative is a number that claims to be a measure it is not.
 */
function scorerToSql(scorerName: string, field: string): string {
  const l = `l."${field}"`;
  const r = `r."${field}"`;

  const expression = SQL_EXPRESSIONS[scorerName];
  if (expression !== undefined) return expression(l, r);

  const resolved = resolveScorerName(scorerName);

  if (resolved === 'idf_cosine') {
    // Supported by the pipeline, which materialises the token vectors the
    // expression needs. This builder has no corpus, and exact equality here
    // would silently mean something else.
    throw new ScoringError(
      'Scorer "idf_cosine" needs corpus statistics: use runSqlLinkage/runSqlPipeline, ' +
        'which build them, rather than buildComparisonQuery',
    );
  }

  if (resolved === 'embedding_cosine') {
    // Same contract as idf_cosine: the pipeline materialises the embeddings
    // through an injected provider; a builder with no provider (and no
    // vectors) cannot evaluate a cosine.
    throw new ScoringError(
      'Scorer "embedding_cosine" needs embeddings: use runSqlLinkage/runSqlPipeline, ' +
        'which prepare them through an embedding provider, rather than buildComparisonQuery',
    );
  }

  if (isRegisteredScorer(resolved)) return JS_SCORE_SENTINEL;

  throw new ScoringError(
    `Unknown scorer: "${scorerName}". Available: ${Object.keys(getScorers()).join(', ')}`,
  );
}

// ══════════════════════════════════════════════════════════════
// CASE expression builder
// ══════════════════════════════════════════════════════════════

/**
 * Build a SQL CASE expression that maps raw scores to comparison levels.
 *
 * For each field:score, finds the first level where score >= threshold.
 * Falls back to 'not_match' if no level matches.
 *
 * Example output for field "name" with jaro_winkler:
 *   CASE
 *     WHEN (score_expr) >= 0.99 THEN 'exact_match'
 *     WHEN (score_expr) >= 0.85 THEN 'strong_match'
 *     ELSE 'not_match'
 *   END as "name__level"
 */
function buildLevelCase(field: string, scoreExpr: string, spec: ComparisonSpec): string {
  const levels = spec.levels;
  const key = comparisonKey(spec);
  if (levels.length === 0) {
    return `'not_match' as "${key}__level"`;
  }

  const missingExpr =
    `(l."${field}" IS NULL OR trim(CAST(l."${field}" AS VARCHAR)) = '' ` +
    `OR r."${field}" IS NULL OR trim(CAST(r."${field}" AS VARCHAR)) = '')`;
  const explicitNull = levels.find((level) => level.isNull === true);
  const missingTarget = explicitNull ? explicitNull.label : MISSING_LEVEL;
  const branches = [`    WHEN ${missingExpr} THEN '${missingTarget}'`];
  for (const level of levels) {
    if (level.isNull === true) continue;
    if (level.isExact === true || spec.scorerName === 'exact') {
      branches.push(`    WHEN (l."${field}" = r."${field}") THEN '${level.label}'`);
    } else {
      branches.push(
        `    WHEN (${scoreExpr}) >= ${resolveLevelThreshold(level)} THEN '${level.label}'`,
      );
    }
  }

  return `CASE\n${branches.join('\n')}\n    ELSE 'not_match'\n  END as "${key}__level"`;
}

// ══════════════════════════════════════════════════════════════
// SQL comparison query generator
// ══════════════════════════════════════════════════════════════

/** Configuration for SQL-based comparison. */
export interface SqlComparisonConfig {
  /** Comparison specs (same as JS pipeline). */
  readonly comparisons: readonly ComparisonSpec[];
  /** Table name for candidate pairs. Default: '__er_candidates'. */
  readonly candidatesTable?: string;
  /** Table name for records. Default: '__er_records'. */
  readonly recordsTable?: string;
}

/**
 * Generate a SQL query that performs all comparisons on candidate pairs.
 *
 * The query joins candidate pairs with their source records, computes
 * similarity scores for each field, and assigns comparison levels.
 *
 * The output rows have columns: left_id, right_id, field_name__score, field_name__level
 */
export function buildComparisonQuery(config: SqlComparisonConfig): string {
  const recordsTable = config.recordsTable ?? '__er_records';
  const candidatesTable = config.candidatesTable ?? '__er_candidates';

  if (config.comparisons.length === 0) {
    return `SELECT left_id, right_id FROM ${candidatesTable}`;
  }

  const selects: string[] = ['c.left_id', 'c.right_id'];

  for (const spec of config.comparisons) {
    const scoreExpr = scorerToSql(spec.scorerName, spec.field);
    selects.push(`${scoreExpr} as "${comparisonKey(spec)}__score"`);
    selects.push(buildLevelCase(spec.field, scoreExpr, spec));
  }

  const selectClause = selects.join(',\n  ');
  const joinClause = `
    FROM ${candidatesTable} c
    INNER JOIN ${recordsTable} l ON c.left_id = l.__row_id__
    INNER JOIN ${recordsTable} r ON c.right_id = r.__row_id__
  `;

  return `SELECT\n  ${selectClause}${joinClause}`;
}

/** Comparison vectors of one candidate pair, keeping the pair identity. */
export interface PairComparisonVectors {
  readonly leftId: number;
  readonly rightId: number;
  readonly vectors: ComparisonVector[];
}

/**
 * Canonical key for a candidate pair, used to align SQL results with candidates.
 *
 * SQL engines are free to return join results in any order (hash joins, parallel
 * scans), so results must be matched by pair identity rather than row position.
 */
export function pairKey(leftId: number, rightId: number): string {
  return `${String(leftId)}:${String(rightId)}`;
}

/**
 * Parse SQL comparison query results into comparison vectors keyed by pair.
 *
 * Prefer this over {@link parseComparisonRows} whenever the parsed vectors are
 * later zipped with a candidate list: the database does not guarantee row order.
 */
export function parseComparisonRowsWithIds(
  rows: SqlRow[],
  comparisons: readonly ComparisonSpec[],
): PairComparisonVectors[] {
  const result: PairComparisonVectors[] = [];

  for (const row of rows) {
    const vectors: ComparisonVector[] = [];
    for (const spec of comparisons) {
      const key = comparisonKey(spec);
      const scoreKey = `${key}__score`;
      const levelKey = `${key}__level`;
      const score = Number(row[scoreKey] ?? 0);
      const level = getFieldString(row, levelKey) || 'not_match';
      vectors.push({
        field: key,
        level,
        score: Number.isFinite(score) ? score : 0,
        scorer: spec.scorerName,
      });
    }
    result.push({
      leftId: Number(row.left_id),
      rightId: Number(row.right_id),
      vectors,
    });
  }

  return result;
}

/**
 * Parse SQL comparison query results into ComparisonVector arrays.
 *
 * Each row produces one ComparisonVector per field (for EM estimation).
 *
 * The returned array follows the database's row order, which is not guaranteed
 * to match the candidate order. Use {@link parseComparisonRowsWithIds} when the
 * vectors must be correlated with specific pairs.
 */
export function parseComparisonRows(
  rows: SqlRow[],
  comparisons: readonly ComparisonSpec[],
): ComparisonVector[][] {
  return parseComparisonRowsWithIds(rows, comparisons).map((parsed) => parsed.vectors);
}

// ══════════════════════════════════════════════════════════════
// UDF registration helpers
// ══════════════════════════════════════════════════════════════

/**
 * String scorers that backends also expose as UDFs.
 *
 * These are the ones a backend can register once and then call from SQL without
 * a round trip. They are a subset of {@link requiresUdf}: every other registry
 * scorer is patched in-process from the same scorer functions.
 */
export const SQL_UDF_SCORERS = ['levenshtein', 'jaro', 'jaro_winkler', 'dice', 'soundex'] as const;

/**
 * Check whether a scorer's score has to come from JavaScript.
 *
 * True for every scorer the registry implements that has no faithful SQL
 * expression — not just the string scorers that also ship as backend UDFs.
 * Callers use this to decide what to patch; a scorer this returns false for is
 * either rendered entirely in SQL or refused.
 */
export function requiresUdf(scorerName: string): boolean {
  if (SQL_EXPRESSIONS[scorerName] !== undefined) return false;
  return isRegisteredScorer(resolveScorerName(scorerName));
}

/** Check if a scorer name has native SQL support (no UDF needed). */
export function isSqlNative(scorerName: string): boolean {
  return SQL_EXPRESSIONS[scorerName] !== undefined;
}

// ══════════════════════════════════════════════════════════════
// Hybrid: patch UDF scorers with JS/WASM values
// ══════════════════════════════════════════════════════════════

/** A callback that computes a similarity score for a pair of field values. */
export type ScorerFn = (a: unknown, b: unknown) => number;

/**
 * Patch comparison vectors whose score came back as the sentinel.
 *
 * For each comparison spec the engine could not evaluate, re-compute the score
 * from the registry function and re-derive its level from that score.
 *
 * @param rows — SQL comparison result rows (parsed into vectors)
 * @param comparisons — comparison specifications
 * @param records — source records with __row_id__
 * @param scorers — Map of scorerName → ScorerFn for scorers needing a patch
 */
export function patchUdfVectors(
  rows: ComparisonVector[][],
  candidates: { leftId: number; rightId: number }[],
  comparisons: readonly ComparisonSpec[],
  records: readonly Record<string, unknown>[],
  scorers: Map<string, ScorerFn>,
): void {
  // Find which comparison indices need patching
  const patchIndices: { idx: number; scorerName: string; field: string }[] = [];
  for (let i = 0; i < comparisons.length; i++) {
    const spec = comparisons[i]!;
    if (requiresUdf(spec.scorerName)) {
      const fn = scorers.get(spec.scorerName);
      if (fn) {
        patchIndices.push({ idx: i, scorerName: spec.scorerName, field: spec.field });
      }
    }
  }

  if (patchIndices.length === 0) return;

  // Patch each row
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    const vectors = rows[rowIdx]!;
    const pair = candidates[rowIdx]!;
    const recA = records[pair.leftId]!;
    const recB = records[pair.rightId]!;

    for (const { idx, scorerName, field } of patchIndices) {
      const fn = scorers.get(scorerName);
      if (!fn) continue;

      const spec = comparisons[idx]!;
      const valueA = recA[field];
      const valueB = recB[field];
      const missing = isMissingComparisonValue(valueA) || isMissingComparisonValue(valueB);
      const rawScore = missing ? 0 : fn(valueA, valueB);
      const level = classifyComparisonLevel(spec, valueA, valueB, rawScore);
      vectors[idx] = {
        field: comparisonKey(spec),
        level,
        score: rawScore,
        scorer: scorerName,
      };
    }
  }
}
