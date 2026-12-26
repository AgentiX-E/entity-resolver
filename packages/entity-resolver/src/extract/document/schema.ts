import { isWhitespaceChar } from './text-scan.js';
/**
 * Schema generation and validation.
 *
 * A single source of truth: {@link FieldSpec} produces the JSON Schema sent to
 * the model, and the same schema is used to validate the response locally.
 * The model is asked for `{value, evidence, confidence}` per field, which makes
 * hallucination detectable: an evidence string that does not occur in the
 * source is rejected by {@link alignEvidence}, not trusted.
 *
 * The validator is intentionally small and dependency-free. It implements only
 * the subset of JSON Schema 2020-12 that this pipeline emits, and it fails
 * closed: unknown properties are errors, not warnings.
 */

import type { FieldSpec, FieldType } from './types.js';

export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly issues: readonly ValidationIssue[];
}

/** One accepted field entry parsed from a model response. */
export interface PayloadField {
  readonly name: string;
  readonly value: string | number | boolean | readonly string[] | null;
  /**
   * Verbatim source spans supporting the value.
   *
   * One span per value is the honest shape for a multi-valued field: two phone
   * numbers in different sections cannot both appear inside a single quote, and
   * requiring that made correct answers unverifiable.
   */
  readonly evidence: readonly string[];
  readonly confidence: number | null;
}

/** JSON type for a field value. */
export function jsonTypeOf(type: FieldType): 'string' | 'number' {
  return type === 'number' ? 'number' : 'string';
}

/** Options for {@link buildExtractionSchema}. */
export interface ExtractionSchemaOptions {
  /**
   * Require a verbatim quote per value. Default true.
   *
   * When false the entry is `{value}` alone, which is the schema for a contract
   * that asks for values without receipts. The schema travels with the request
   * and is also the local validator's reference, so advertising `evidence` as
   * required while the prompt asks for values alone would describe a contract
   * the model cannot satisfy.
   */
  readonly askEvidence?: boolean;
}

/** Build the JSON Schema for a document extraction call. */
export function buildExtractionSchema(
  fields: readonly FieldSpec[],
  schemaVersion = '1.0.0',
  options: ExtractionSchemaOptions = {},
): Record<string, unknown> {
  const askEvidence = options.askEvidence ?? true;
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const field of fields) {
    let valueSchema: Record<string, unknown>;
    if (field.multi) {
      valueSchema = {
        type: 'array',
        items: field.enumValues
          ? { type: 'string', enum: [...field.enumValues] }
          : { type: jsonTypeOf(field.type) },
      };
    } else if (field.enumValues) {
      valueSchema = { type: 'string', enum: [...field.enumValues] };
    } else {
      valueSchema = { type: jsonTypeOf(field.type) };
    }

    properties[field.name] = {
      type: 'object',
      description: field.description,
      properties: {
        value: { ...valueSchema, description: field.description },
        ...(askEvidence
          ? {
              evidence: {
                type: ['string', 'array'],
                items: { type: 'string' },
                description:
                  'Verbatim substring(s) of the source text that support the value — one per value when several are returned.',
              },
            }
          : {}),
        confidence: { type: 'number', minimum: 0, maximum: 1 },
      },
      required: askEvidence ? ['value', 'evidence'] : ['value'],
      additionalProperties: false,
    };
    if (field.required) required.push(field.name);
  }

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'EntityExtractionResult',
    description: `Schema-driven entity extraction (schema_version=${schemaVersion})`,
    type: 'object',
    properties: {
      fields: {
        type: 'object',
        properties,
        required,
        additionalProperties: false,
      },
    },
    required: ['fields'],
    additionalProperties: false,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse a model response into a JSON object.
 *
 * Handles fenced code blocks and leading/trailing prose, both of which are
 * common with weaker models. Returns null when no object can be recovered.
 */
/** Return the content of the first fenced block, or null when there is none. */
function extractFencedBlock(raw: string): string | null {
  const open = raw.toLowerCase().indexOf('```');
  if (open < 0) return null;
  let start = open + 3;
  if (raw.slice(start, start + 4).toLowerCase() === 'json') start += 4;
  while (start < raw.length && isWhitespaceChar(raw[start]!)) start++;
  const close = raw.indexOf('```', start);
  if (close < 0) return null;
  return raw.slice(start, close);
}

export function parseJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const fenced = extractFencedBlock(trimmed);
  const candidate = (fenced ?? trimmed).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(candidate.slice(start, end + 1));
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The field entry keys the schema accepts. A helper entry inside a per-field
 * list is merged only if it carries no others, so an unknown key still fails
 * validation rather than disappearing during the merge.
 */
const ENTRY_KEYS: ReadonlySet<string> = new Set(['value', 'evidence', 'confidence']);

function isEntryRecord(value: unknown): value is Record<string, unknown> {
  return isPlainObject(value) && Object.keys(value).every((key) => ENTRY_KEYS.has(key));
}

/**
 * Some models answer a field with a list of `{value, evidence}` entries — one
 * per value — instead of a single entry whose `value` is the list. The data is
 * complete and each quote is paired with its value, so rejecting the whole
 * answer as a schema violation throws away correct fields on a format choice.
 * Merge such a list into the contract's single entry; leave anything that does
 * not match the entry shape untouched so validation reports it.
 */
function mergeEntryList(
  list: readonly unknown[],
  field: FieldSpec,
): Record<string, unknown> | null {
  if (list.length === 0) return { value: field.multi ? [] : null };
  if (!list.every(isEntryRecord)) return null;
  const values: unknown[] = [];
  const evidence: string[] = [];
  let confidence: number | undefined;
  for (const item of list) {
    const value = item.value;
    if (value !== null && value !== undefined) {
      if (Array.isArray(value)) {
        for (const part of value as readonly unknown[]) values.push(part);
      } else {
        values.push(value);
      }
    }
    const quote = item.evidence;
    if (typeof quote === 'string') {
      if (quote.length > 0) evidence.push(quote);
    } else if (Array.isArray(quote)) {
      for (const span of quote) {
        if (typeof span === 'string' && span.length > 0) evidence.push(span);
      }
    }
    const level = item.confidence;
    if (typeof level === 'number' && Number.isFinite(level)) {
      confidence = confidence === undefined ? level : Math.min(confidence, level);
    }
  }
  let value: unknown;
  if (field.multi) {
    value = values;
  } else {
    const present = values.filter((item) => item !== null && item !== undefined);
    if (present.length > 1) return null;
    value = present[0] ?? null;
  }
  const merged: Record<string, unknown> = { value };
  if (evidence.length > 0) merged.evidence = evidence;
  if (confidence !== undefined) merged.confidence = confidence;
  return merged;
}

function normalizeFieldsPayload(payload: unknown, fields: readonly FieldSpec[]): unknown {
  if (!isPlainObject(payload)) return payload;
  const fieldsPayload = payload.fields;
  if (!isPlainObject(fieldsPayload)) return payload;
  let changed = false;
  const normalized: Record<string, unknown> = {};
  for (const [name, entry] of Object.entries(fieldsPayload)) {
    const field = fields.find((item) => item.name === name);
    if (field !== undefined && Array.isArray(entry)) {
      const merged = mergeEntryList(entry, field);
      if (merged !== null) {
        normalized[name] = merged;
        changed = true;
        continue;
      }
    }
    normalized[name] = entry;
  }
  return changed ? { ...payload, fields: normalized } : payload;
}

/** Validate a payload against the emitted schema subset. */
export function validateExtractionPayload(
  payload: unknown,
  fields: readonly FieldSpec[],
): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (!isPlainObject(payload)) {
    return { valid: false, issues: [{ path: '$', message: 'payload is not an object' }] };
  }
  for (const key of Object.keys(payload)) {
    if (key !== 'fields') {
      issues.push({ path: `$.${key}`, message: 'unexpected top-level property' });
    }
  }
  const normalized = normalizeFieldsPayload(payload, fields);
  const fieldsPayload = isPlainObject(normalized) ? normalized.fields : undefined;
  if (!isPlainObject(fieldsPayload)) {
    issues.push({ path: '$.fields', message: 'missing fields object' });
    return { valid: false, issues };
  }

  const byName = new Map(fields.map((field) => [field.name, field]));
  for (const key of Object.keys(fieldsPayload)) {
    if (!byName.has(key)) {
      issues.push({ path: `$.fields.${key}`, message: 'unknown field' });
    }
  }

  for (const field of fields) {
    const entry = fieldsPayload[field.name];
    if (entry === undefined || entry === null) {
      if (field.required) {
        issues.push({ path: `$.fields.${field.name}`, message: 'required field missing' });
      }
      continue;
    }
    if (!isPlainObject(entry)) {
      issues.push({ path: `$.fields.${field.name}`, message: 'field entry is not an object' });
      continue;
    }
    for (const key of Object.keys(entry)) {
      if (!['value', 'evidence', 'confidence'].includes(key)) {
        issues.push({
          path: `$.fields.${field.name}.${key}`,
          message: 'unexpected property',
        });
      }
    }
    validateValue(entry.value, field, issues);
    const evidence = entry.evidence;
    if (evidence !== undefined && typeof evidence !== 'string') {
      // A list of quotes is accepted when every item is a string: one quote per
      // value is what makes a value that occurs in two places verifiable.
      const allStrings =
        Array.isArray(evidence) && evidence.every((item) => typeof item === 'string');
      if (!allStrings) {
        issues.push({
          path: `$.fields.${field.name}.evidence`,
          message: 'evidence must be a string or a list of strings',
        });
      }
    }
    const confidence = entry.confidence;
    if (confidence !== undefined) {
      if (typeof confidence !== 'number' || Number.isNaN(confidence)) {
        issues.push({
          path: `$.fields.${field.name}.confidence`,
          message: 'confidence must be a number',
        });
      } else if (confidence < 0 || confidence > 1) {
        issues.push({
          path: `$.fields.${field.name}.confidence`,
          message: 'confidence must be within [0, 1]',
        });
      }
    }
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Validate a field value.
 *
 * Types are checked leniently across the string/number boundary: models
 * routinely quote numeric fields and unquote string fields, and rejecting
 * those answers trades real accuracy for a schema purity that the caller can
 * restore with deterministic coercion. Enums and containers are strict.
 */
function validateValue(value: unknown, field: FieldSpec, issues: ValidationIssue[]): void {
  const path = `$.fields.${field.name}.value`;
  if (value === null || value === undefined) return;

  const expected = jsonTypeOf(field.type);

  if (field.multi) {
    if (!Array.isArray(value)) {
      // One value for a multi-valued field is a re-encoding, not a wrong
      // answer: the reader wraps it into a one-element list. Rejecting it
      // discarded 46 of 144 answers on the extraction benchmark and reported
      // them as schema failures, which read as model errors when the data was
      // correct. Only the item type is enforced.
      if (!isCoercible(value, expected)) {
        issues.push({ path, message: `expected a ${expected}` });
      }
      return;
    }
    for (const item of value) {
      if (!isCoercible(item, expected)) {
        issues.push({ path, message: `expected array items of type ${expected}` });
        return;
      }
      if (field.enumValues && !field.enumValues.includes(String(item))) {
        issues.push({ path, message: 'value not in enum' });
        return;
      }
    }
    return;
  }

  if (!isCoercible(value, expected)) {
    issues.push({ path, message: `expected a ${expected}` });
    return;
  }
  if (field.enumValues && !field.enumValues.includes(asComparableString(value))) {
    issues.push({ path, message: 'value not in enum' });
  }
}

/** String form used for enum comparison; composites are never valid enum members. */
function asComparableString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function isCoercible(value: unknown, expected: 'string' | 'number'): boolean {
  // Structure is validated here; semantic parseability is validated by the
  // verifier, which reports `invalid` instead of `invalid_schema`.
  if (expected === 'number') {
    if (typeof value === 'number') return Number.isFinite(value);
    return typeof value === 'string';
  }
  if (typeof value === 'string') return true;
  return typeof value === 'number' || typeof value === 'boolean';
}

/**
 * Extract field entries from a validated payload.
 *
 * Unvalidated input must not be passed here; callers run
 * {@link validateExtractionPayload} first so schema violations are reported
 * rather than coerced.
 */
export function readPayloadFields(
  payload: Record<string, unknown>,
  fields: readonly FieldSpec[],
): PayloadField[] {
  const normalized = normalizeFieldsPayload(payload, fields);
  const fieldsPayload = isPlainObject(normalized) ? normalized.fields : undefined;
  if (!isPlainObject(fieldsPayload)) return [];
  const out: PayloadField[] = [];
  for (const field of fields) {
    const entry = fieldsPayload[field.name];
    if (!isPlainObject(entry)) continue;
    const value = entry.value;
    const evidence = entry.evidence;
    const confidence = entry.confidence;
    let typed: PayloadField['value'] = null;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      // A multi-valued field answered with a single value is read as a
      // one-element list; `validateValue` accepts that shape for the same
      // reason.
      typed = field.multi ? [String(value)] : value;
    } else if (Array.isArray(value)) {
      typed = value.filter((item): item is string => typeof item === 'string');
    }
    out.push({
      name: field.name,
      value: typed,
      evidence:
        typeof evidence === 'string'
          ? evidence.length > 0
            ? [evidence]
            : []
          : Array.isArray(evidence)
            ? evidence.filter((item): item is string => typeof item === 'string' && item.length > 0)
            : [],
      confidence: typeof confidence === 'number' ? confidence : null,
    });
  }
  return out;
}
