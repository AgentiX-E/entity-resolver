/**
 * TypeCoercion — Converts extracted string values to their target types.
 *
 * After pattern matching, values are often in string form (the matched text).
 * TypeCoercion converts them to the target type specified by the schema:
 *   string → number (parseInt/parseFloat, strip formatting)
 *   string → boolean (match against truth tables)
 *   string → Date (parse ISO 8601 and common formats)
 *   string → string (passthrough with whitespace trim)
 *   string → enum (exact match against allowed values)
 *
 * Coercion failures are returned as null — the caller should fall back
 * to ONNX NER or LLM extraction for failed coercions.
 */

import { daysInMonth } from './calendar-days.js';

/**
 * True for a numeric date whose day exceeds its month's real length — the
 * cases JS `Date` silently rolls forward (30 February becomes 1 March).
 *
 * `coerceDate()` is the schema gate that decides whether a value is trusted
 * from the cheap pattern tier or handed to the ONNX/LLM fallback. JS accepts
 * several numeric shapes beyond strict ISO and rolls impossible days in every
 * one of them, so the guard has to cover all of them or a fabricated date
 * slips past the gate and disagrees with the strict date normalizer:
 *   - year-first:   `YYYY-M-D`, `YYYY/M/D`, `YYYY.M.D` (month/day 1-2 digits,
 *                   optionally followed by a `T`/whitespace time suffix);
 *   - month-first:  `M/D/YYYY`, `M.D.YYYY` (US order);
 *   - two-digit year: `M-D-YY`, `M/D/YY`, `YY-M-D` (V8's 00-68/69-99 century
 *                   rule; reconstructed and read back to detect the roll).
 *
 * Non-numeric forms (e.g. `March 15, 2024`) are left to `new Date()` unchanged
 * so previously accepted month-name formats are not regressed. `new Date()`
 * rejects such forms outright when they are impossible, so no roll is possible
 * there.
 */
function hasRolledCalendarDay(str: string): boolean {
  let year: number;
  let month: number;
  let day: number;

  // Year-first: the first group is a four-digit year.
  const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(str);
  if (yearFirst) {
    year = Number(yearFirst[1]);
    month = Number(yearFirst[2]);
    day = Number(yearFirst[3]);
  } else {
    // US month-first: the last group is a four-digit year.
    const monthFirst = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T\s].*)?$/.exec(str);
    if (!monthFirst) {
      // Neither four-digit shape matched. A two-digit-year numeric date is
      // still a shape `Date()` accepts and rolls, so validate it before the
      // value passes the gate; non-numeric forms are left to `Date()` below.
      return hasRolledTwoDigitYear(str);
    }
    month = Number(monthFirst[1]);
    day = Number(monthFirst[2]);
    year = Number(monthFirst[3]);
  }

  // For year 0 JS applies the 1900 offset; reject it rather than interpret it.
  if (year < 1) return true;
  // A zero or out-of-range month cannot be a real date; daysInMonth is
  // undefined there, so reject explicitly rather than comparing against it.
  if (month < 1 || month > 12) return true;
  return day > daysInMonth(year, month);
}

/**
 * Fail-closed guard for numeric dates with a two-digit year (`M-D-YY`,
 * `YY-M-D`), which the four-digit patterns above do not match. JS accepts
 * these and silently rolls an impossible day into a date the document never
 * stated (02-30-24 -> 1 March 2024, 99-02-30 -> 2 March 1999).
 *
 * Which end is the year is ambiguous from the shape alone, and V8's century
 * inference for non-ISO input is not the familiar 00-68/69-99 rule (e.g. `68`
 * becomes 1968). Rather than hard-code a mapping that can drift, let the
 * parser decide the century, then read the written two-digit year back from
 * `getFullYear() % 100` — this equals the source token for every two-digit
 * input (00 -> 2000 % 100 = 0, 68 -> 1968 % 100 = 68). Matching that value
 * against the first and last fields identifies `YY-M-D` vs `M-D-YY`. Rebuild
 * with an explicit local constructor and read it back: a different year/month/
 * day means the written date never existed. Parsing only the date part (not a
 * `T`/space time suffix) keeps this independent of time zones.
 */
function hasRolledTwoDigitYear(str: string): boolean {
  const match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(str);
  if (!match) return false;
  const first = Number(match[1]);
  const middle = Number(match[2]);
  const last = Number(match[3]);
  const cut = str.search(/[T\s]/);
  const dateOnly = cut === -1 ? str : str.slice(0, cut);
  const parsed = new Date(dateOnly);
  if (Number.isNaN(parsed.getTime())) return true;
  const inferredYear = parsed.getFullYear();
  const inferredTwoDigits = inferredYear % 100;
  let year: number;
  let month: number;
  let day: number;
  // V8 derives the year of a two-digit numeric date from one of the two outer
  // fields, so `inferredTwoDigits` equals `first` (YY-M-D) or `last` (M-D-YY).
  // An exhaustive probe over every parsable 1-2-digit combination confirmed
  // there is no third case; no dead fallback branch is kept.
  if (first === inferredTwoDigits) {
    year = inferredYear;
    month = middle;
    day = last;
  } else {
    year = inferredYear;
    month = first;
    day = middle;
  }
  if (month < 1 || month > 12) return true;
  const rebuilt = new Date(year, month - 1, day);
  return (
    rebuilt.getFullYear() !== year || rebuilt.getMonth() !== month - 1 || rebuilt.getDate() !== day
  );
}

export type CoercionTarget =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'date'
  | 'time'
  | 'datetime'
  | 'email'
  | 'phone'
  | 'url';

export interface CoercionResult {
  /** The coerced value in its target type, or null if coercion failed */
  value: unknown;
  /** Whether the coercion was successful */
  success: boolean;
  /** The original raw value */
  rawValue: unknown;
  /** Target type attempted */
  targetType: CoercionTarget;
}

/**
 * Coerce a value to a target type.
 *
 * @param value - The raw extracted value (from PatternMatch.value)
 * @param targetType - The desired output type
 * @returns CoercionResult with success flag
 */
export function coerce(value: unknown, targetType: CoercionTarget): CoercionResult {
  const rawValue = value;

  if (value === null || value === undefined) {
    return { value: null, success: false, rawValue, targetType };
  }

  switch (targetType) {
    case 'string':
    case 'email':
    case 'phone':
    case 'url':
      return coerceString(value, targetType);

    case 'number':
      return coerceNumber(value);

    case 'integer':
      return coerceInteger(value);

    case 'boolean':
      return coerceBoolean(value);

    case 'date':
    case 'datetime':
      return coerceDate(value);

    case 'time':
      return coerceTime(value);

    default:
      // Unknown target type — pass through as string
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- type coercion: intentionally converts unknown to string
      return { value: String(value), success: true, rawValue, targetType };
  }
}

function coerceString(value: unknown, _type: CoercionTarget): CoercionResult {
  const str = String(value).trim();
  if (str.length === 0) {
    return { value: null, success: false, rawValue: value, targetType: _type };
  }
  return { value: str, success: true, rawValue: value, targetType: _type };
}

/**
 * True when every comma in a numeric string is a well-formed thousands
 * separator: each comma sits between runs of exactly three digits, with a
 * 1-3 digit head group (`1,234`, `12,345,678`). The pattern layer matches the
 * same `\d+(?:[,\s]\d{3})*` grammar, so a comma that does not form such a group
 * is not a separator the document stated — `1,2,3` is three values or a
 * malformed token, never the single value 123. The schema gate must fail closed
 * on it and let the ONNX/LLM tier decide, rather than trusting a number the
 * source never asserted.
 *
 * Only commas are checked. Space grouping (`1 234`) and underscores are left
 * to the existing strip logic so previously accepted shapes do not regress.
 * The sign, currency symbol and trailing percent are removed before the check
 * because they decorate the same digit run (`-$1,234.50%`).
 */
function hasValidCommaGrouping(str: string): boolean {
  const body = str
    .replace(/^[+-]\s*/, '')
    .replace(/\p{Sc}/gu, '')
    .replace(/[_\s]/g, '')
    .replace(/%$/, '');
  if (!body.includes(',')) return true;
  // Split the integer part from any decimal/exponent tail; grouping applies
  // only left of the decimal point (`1,234.56` is valid, `1,23,456.7` is not).
  const integerPart = body.split(/[.eE]/)[0]!;
  return /^\d{1,3}(?:,\d{3})+$/.test(integerPart);
}

function coerceNumber(value: unknown): CoercionResult {
  if (typeof value === 'number' && !isNaN(value)) {
    return { value, success: true, rawValue: value, targetType: 'number' };
  }

  const str = String(value).trim();
  // Reject malformed comma grouping before stripping separators. Stripping
  // every comma would turn `1,2,3` into the fabricated value 123 and let it
  // pass the gate (a fact the document never stated).
  if (!hasValidCommaGrouping(str)) {
    return { value: null, success: false, rawValue: value, targetType: 'number' };
  }

  // Strip formatting: commas, spaces, currency symbols, percentage signs
  const cleaned = str
    .replace(/[,_\s]/g, '')
    .replace(/[%]/g, '')
    .replace(/\p{Sc}/gu, '');

  // parseFloat accepts a valid numeric prefix and ignores trailing junk
  // ("123abc" -> 123, "3.14.15" -> 3.14). coerce() is the schema gate whose
  // failure hands a value to the ONNX/LLM fallback, so a partial match would
  // make the gate trust a value the source never stated. Require the cleaned
  // string to be a complete numeric literal (sign, decimal, exponent).
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(cleaned)) {
    return { value: null, success: false, rawValue: value, targetType: 'number' };
  }

  // The regex above guarantees a complete numeric literal, so Number() cannot
  // yield NaN here (no redundant isNaN branch — that was a dead path).
  const num = Number(cleaned);

  // Handle percentage
  if (str.includes('%')) {
    return { value: num / 100, success: true, rawValue: value, targetType: 'number' };
  }

  return { value: num, success: true, rawValue: value, targetType: 'number' };
}

function coerceInteger(value: unknown): CoercionResult {
  if (typeof value === 'number' && !isNaN(value) && Number.isInteger(value)) {
    return { value, success: true, rawValue: value, targetType: 'integer' };
  }

  const result = coerceNumber(value);
  if (!result.success || result.value === null) {
    return { value: null, success: false, rawValue: value, targetType: 'integer' };
  }

  const num = result.value as number;
  if (!Number.isInteger(num)) {
    return { value: Math.round(num), success: true, rawValue: value, targetType: 'integer' };
  }

  return { value: num, success: true, rawValue: value, targetType: 'integer' };
}

function coerceBoolean(value: unknown): CoercionResult {
  if (typeof value === 'boolean') {
    return { value, success: true, rawValue: value, targetType: 'boolean' };
  }

  const str = String(value).trim().toLowerCase();

  // English
  if (['true', 'yes', 'y', 'on', '1'].includes(str)) {
    return { value: true, success: true, rawValue: value, targetType: 'boolean' };
  }
  if (['false', 'no', 'n', 'off', '0'].includes(str)) {
    return { value: false, success: true, rawValue: value, targetType: 'boolean' };
  }

  // Chinese
  if (['是', '对', '真', '有', '开', '✓', '✔', '✅'].includes(str)) {
    return { value: true, success: true, rawValue: value, targetType: 'boolean' };
  }
  if (['否', '不', '错', '假', '无', '没', '关', '✗', '✘', '❌'].includes(str)) {
    return { value: false, success: true, rawValue: value, targetType: 'boolean' };
  }

  return { value: null, success: false, rawValue: value, targetType: 'boolean' };
}

function coerceDate(value: unknown): CoercionResult {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return { value, success: true, rawValue: value, targetType: 'date' };
  }

  const str = String(value).trim();
  // Handle null/empty
  if (str.length === 0) {
    return { value: null, success: false, rawValue: value, targetType: 'date' };
  }

  // Reject an impossible calendar day before JS Date rolls it into the next
  // month (2024-02-30 -> 2024-03-01). A failed coercion lets the caller hand
  // the value to the ONNX/LLM fallback instead of trusting a fabricated date.
  if (hasRolledCalendarDay(str)) {
    return { value: null, success: false, rawValue: value, targetType: 'date' };
  }

  const parsed = new Date(str);

  // Reject NaN dates
  if (isNaN(parsed.getTime())) {
    return { value: null, success: false, rawValue: value, targetType: 'date' };
  }

  return { value: parsed, success: true, rawValue: value, targetType: 'date' };
}

function coerceTime(value: unknown): CoercionResult {
  // Time values are already formatted as "HH:MM:SS" strings by the time matcher
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
      const [h, m, s] = trimmed.split(':').map(Number);
      if (
        h !== undefined &&
        m !== undefined &&
        s !== undefined &&
        h >= 0 &&
        h <= 23 &&
        m >= 0 &&
        m <= 59 &&
        s >= 0 &&
        s <= 59
      ) {
        return { value: trimmed, success: true, rawValue: value, targetType: 'time' };
      }
      return { value: null, success: false, rawValue: value, targetType: 'time' };
    }
  }

  // Try to parse as HH:MM
  if (typeof value === 'string' && /^\d{1,2}:\d{2}$/.test(value.trim())) {
    const [h, m] = value.trim().split(':').map(Number);
    if (h !== undefined && m !== undefined && h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      const normalized = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
      return { value: normalized, success: true, rawValue: value, targetType: 'time' };
    }
  }

  return { value: null, success: false, rawValue: value, targetType: 'time' };
}

/**
 * Coerce multiple field values at once.
 * Returns a map of field → CoercionResult.
 */
export function coerceAll(
  fields: Record<string, unknown>,
  fieldTypes: Record<string, CoercionTarget>,
): Map<string, CoercionResult> {
  const results = new Map<string, CoercionResult>();
  for (const [field, value] of Object.entries(fields)) {
    const targetType = fieldTypes[field] ?? 'string';
    results.set(field, coerce(value, targetType));
  }
  return results;
}
