/**
 * Shipped semantic-view comparison: calibrated cosine ladders and builders.
 *
 * A semantic view is one `embedding_cosine` comparison placed beside the
 * lexical comparisons of a configuration. Its thresholds are not universal:
 * the cosine of two short titles lives on a lower, narrower range than the
 * cosine of two composed `title + description` texts, because long shared
 * boilerplate pulls unrelated offers up. Shipping two calibrated ladders with
 * the builders keeps the product configuration and the benchmark study on the
 * same numbers — the measured composite variant is the one a caller adds with
 * one call, instead of a ladder copied from a document that can drift.
 *
 * Measured on the WDC Products pair-wise grid (local ONNX encoder, zero
 * tokens; see BENCHMARKS.md): the single-field title ladder improves 8/9 cells
 * by +0.0039 mean F1, the composed `title + description` ladder improves 9/9
 * by +0.0150. The thresholds are pooled quantiles of the cosine distribution
 * so every level keeps enough pairs for EM to estimate a weight from.
 */
import type { ComparisonSpec, ComparisonLevel } from './comparison.js';
import { comparisonKey } from './comparison.js';
import { ValidationError } from '../errors/hierarchy.js';
import { EMBEDDING_COSINE, validateComparisonTextFields } from './embedding-cosine.js';

/** A calibrated level whose cut is always present (unlike a generic level). */
export type CalibratedSemanticLevel = ComparisonLevel & { readonly threshold: number };

/** Calibrated cosine ladder for a single-field semantic view (a title alone). */
export const TITLE_SEMANTIC_LEVELS: readonly CalibratedSemanticLevel[] = [
  { label: 'very_strong', threshold: 0.9 },
  { label: 'strong', threshold: 0.75 },
  { label: 'moderate', threshold: 0.6 },
  { label: 'weak', threshold: 0.45 },
  { label: 'distant', threshold: 0.3 },
];

/**
 * Calibrated cosine ladder for a composed multi-field text.
 *
 * Composing `title + description` (or any other textFields list) raises the
 * cosine of every pair; these lower cuts sit at pooled high quantiles of that
 * distribution, so the levels still split the candidate pairs instead of
 * collapsing them into one bucket.
 */
export const COMPOSED_SEMANTIC_LEVELS: readonly CalibratedSemanticLevel[] = [
  { label: 'very_strong', threshold: 0.93 },
  { label: 'strong', threshold: 0.88 },
  { label: 'moderate', threshold: 0.82 },
  { label: 'weak', threshold: 0.72 },
  { label: 'distant', threshold: 0.55 },
];

/** Options for {@link semanticComparisonSpec} and {@link withSemanticView}. */
export interface SemanticViewOptions {
  /** Field whose value the semantic view reads (its default single text). */
  readonly field: string;
  /**
   * Extra fields composed after `field`, in order.
   *
   * Their trimmed, non-blank values are joined with single spaces into the
   * text that is embedded, which is the measured composite view when
   * `extraFields` is `['description']`. Defaults to none (the field alone).
   */
  readonly extraFields?: readonly string[];
  /** Comparison name; defaults to `${field}_semantic`. */
  readonly name?: string;
  /** Explicit level ladder; defaults to the calibrated ladder for the text width. */
  readonly levels?: readonly ComparisonLevel[];
}

/** Anything with a comparison list — a `PipelineConfig` or a settings draft. */
export interface SemanticViewHost {
  readonly comparisons: readonly ComparisonSpec[];
}

/**
 * Options for {@link withCompositeSemanticView}: the measured defaults
 * (`title` + `description`) may be renamed or given an explicit ladder.
 */
export interface CompositeSemanticViewOptions {
  /** Base field whose value leads the composed text (default `'title'`). */
  readonly field?: string;
  /** Companion fields appended after the base field (default `['description']`). */
  readonly extraFields?: readonly string[];
  /** Comparison name; defaults to `${field}_semantic`. */
  readonly name?: string;
  /** Explicit level ladder; defaults to the composed calibrated ladder. */
  readonly levels?: readonly ComparisonLevel[];
}

/** The calibrated ladder matching a text width (one field vs several). */
export function semanticViewLevels(
  textFields: readonly string[],
): readonly CalibratedSemanticLevel[] {
  return textFields.length > 1 ? COMPOSED_SEMANTIC_LEVELS : TITLE_SEMANTIC_LEVELS;
}

/** Runtime array guard that leaves the declared type intact for typed callers. */
function isArray(value: unknown): boolean {
  return Array.isArray(value);
}

/**
 * Build the semantic-view `ComparisonSpec` for a field and optional companions.
 *
 * The comparison is named so it sits beside the lexical view of the same
 * field (`title` and `title_semantic` key separate EM parameters and level
 * columns); the text width selects the calibrated ladder unless the caller
 * names one. Invalid field lists are rejected here, before the run reaches
 * the provider, by the same validator the pipeline applies.
 */
export function semanticComparisonSpec(options: SemanticViewOptions): ComparisonSpec {
  const field = options.field;
  if (typeof field !== 'string' || field.trim() === '') {
    throw new ValidationError('semanticComparisonSpec: field must be a non-empty string', {
      operation: 'semanticComparisonSpec',
    });
  }
  const name = options.name ?? `${field}_semantic`;
  if (typeof name !== 'string' || name.trim() === '') {
    throw new ValidationError('semanticComparisonSpec: name must be a non-empty string', {
      operation: 'semanticComparisonSpec',
      details: { field },
    });
  }
  const extras: readonly string[] = options.extraFields ?? [];
  if (!isArray(extras)) {
    throw new ValidationError('semanticComparisonSpec: extraFields must be an array', {
      operation: 'semanticComparisonSpec',
      details: { field },
    });
  }
  for (const extra of extras) {
    if (typeof extra !== 'string' || extra.trim() === '') {
      throw new ValidationError(
        'semanticComparisonSpec: extraFields must be non-blank field names',
        {
          operation: 'semanticComparisonSpec',
          details: { field },
        },
      );
    }
  }
  const textFields = extras.length > 0 ? [field, ...extras] : undefined;
  if (textFields !== undefined && new Set(textFields).size !== textFields.length) {
    throw new ValidationError(`semanticComparisonSpec: duplicate text field in "${name}"`, {
      operation: 'semanticComparisonSpec',
      details: { field, textFields },
    });
  }
  const levels: readonly ComparisonLevel[] =
    options.levels ?? semanticViewLevels(textFields ?? [field]);
  if (!isArray(levels) || levels.length === 0) {
    throw new ValidationError('semanticComparisonSpec: levels must be a non-empty array', {
      operation: 'semanticComparisonSpec',
      details: { field },
    });
  }
  const spec: ComparisonSpec = {
    field,
    name,
    scorerName: EMBEDDING_COSINE,
    ...(textFields === undefined ? {} : { textFields }),
    levels: [...levels],
  };
  validateComparisonTextFields(spec);
  return spec;
}

/**
 * Return a copy of a configuration with the semantic view appended.
 *
 * The input is not mutated. A configuration that already holds a comparison
 * under the same key is rejected rather than silently duplicated: two specs
 * under one name would share EM parameters and level columns and overwrite
 * each other's evidence.
 */
export function withSemanticView<T extends SemanticViewHost>(
  config: T,
  options: SemanticViewOptions,
): T {
  const host: unknown = config;
  if (
    host === null ||
    host === undefined ||
    typeof host !== 'object' ||
    !isArray((host as SemanticViewHost).comparisons)
  ) {
    throw new ValidationError('withSemanticView: config must carry a comparisons array', {
      operation: 'withSemanticView',
    });
  }
  const comparisons = (host as SemanticViewHost).comparisons;
  const spec = semanticComparisonSpec(options);
  const key = comparisonKey(spec);
  if (comparisons.some((comparison) => comparisonKey(comparison) === key)) {
    throw new ValidationError(`withSemanticView: config already has a comparison named "${key}"`, {
      operation: 'withSemanticView',
      details: { comparison: key },
    });
  }
  return { ...config, comparisons: [...comparisons, spec] };
}

/**
 * The measured composite semantic view, as the default semantic preset.
 *
 * `title` plus `description` is the view that won all nine multi-class and all
 * nine pair-wise WDC Products cells in the study (see BENCHMARKS.md): a
 * semantic comparison built on the composed text and the composed ladder. This
 * wrapper names those defaults once so a caller who wants the shipped semantic
 * view does not have to retype them. Other fields and ladders stay available
 * through `withSemanticView`; this helper only supplies the measured defaults.
 */
export function withCompositeSemanticView<T extends SemanticViewHost>(
  config: T,
  options: CompositeSemanticViewOptions = {},
): T {
  const host: unknown = options;
  if (host === null || host === undefined || typeof host !== 'object' || Array.isArray(host)) {
    throw new ValidationError('withCompositeSemanticView: options must be an object', {
      operation: 'withCompositeSemanticView',
    });
  }
  const field = options.field ?? 'title';
  const extraFields = options.extraFields ?? ['description'];
  return withSemanticView(config, {
    field,
    extraFields,
    ...(options.name === undefined ? {} : { name: options.name }),
    ...(options.levels === undefined ? {} : { levels: options.levels }),
  });
}
