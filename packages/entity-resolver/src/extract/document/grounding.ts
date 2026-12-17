/**
 * Evidence grounding.
 *
 * A model that returns a plausible value without support in the source is
 * hallucinating, regardless of how confident it claims to be. Every accepted
 * value therefore carries an `evidence` string that must occur in the source
 * text; this module verifies that and converts the local match into global
 * character offsets.
 *
 * Matching is insensitive to case, width, whitespace and the separator
 * punctuation that groups a value's parts — the same class
 * {@link canonicalForm} erases, because the scorer and the grounder must agree
 * on what "the same value" means. It is never fuzzy at the character level: a
 * paraphrase is not evidence, and a wrong digit is a wrong answer.
 */

import { canonicalForm, isValueSeparator } from './normalize.js';

export type AlignmentStatus = 'ok' | 'unaligned' | 'empty';

export interface Alignment {
  readonly status: AlignmentStatus;
  readonly charStart: number;
  readonly charEnd: number;
}

const UNALIGNED: Alignment = { status: 'unaligned', charStart: -1, charEnd: -1 };

interface NormalizedText {
  readonly text: string;
  /** For each normalized char, the index of the source char it came from. */
  readonly origin: readonly number[];
}

/**
 * Normalize text for evidence matching while retaining an index map back to
 * the original string.
 *
 * Separators are removed rather than collapsed, and they are removed on both
 * sides of the comparison. Line breaks in a PDF text layer, a comma a model
 * added between two address lines and a missing space are all spellings of the
 * same separation; a one-character difference must not turn a true quote into a
 * hallucination.
 */
function normalizeWithMap(source: string): NormalizedText {
  const chars: string[] = [];
  const origin: number[] = [];
  for (let i = 0; i < source.length; i++) {
    // Fold first, then classify: a full-width `．` is a separator, and it only
    // becomes one after NFKC. Classifying the raw character would keep it in
    // the index while the needle's `.` was erased, which turned a full-width
    // address into an unaligned one.
    const folded = source[i]!.normalize('NFKC').toLowerCase();
    for (const piece of folded) {
      if (isValueSeparator(piece)) continue;
      chars.push(piece);
      origin.push(i);
    }
  }
  return { text: chars.join(''), origin };
}

/**
 * True when a multi-word value was assembled out of one address-like token.
 *
 * Separator erasure makes `York Transport Forum` a substring of
 * `yorktransportforum.org`. The first is a name the document never wrote; the
 * second is an e-mail domain. A value with internal whitespace must therefore
 * be anchored in a span that also has a separator, unless the span sits inside
 * an e-mail address or URL token.
 */
function isTokenSynthesis(source: string, start: number, end: number, value: string): boolean {
  if (!/\s/.test(value.trim())) return false;
  if (/\s/.test(source.slice(start, end))) return false;
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = source.indexOf('\n', end);
  if (lineEnd < 0) lineEnd = source.length;
  let tokenStart = start;
  while (tokenStart > lineStart && !/\s/.test(source[tokenStart - 1]!)) tokenStart--;
  let tokenEnd = end;
  while (tokenEnd < lineEnd && !/\s/.test(source[tokenEnd]!)) tokenEnd++;
  const token = source.slice(tokenStart, tokenEnd).replace(/[),.;:]+$/, '');
  return /[@/]/.test(token) || /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(token);
}

/**
 * Align an evidence string against the document text.
 *
 * Returns `ok` with global offsets when the evidence occurs in the source and
 * `unaligned` otherwise. An empty evidence string yields `empty` so callers can
 * distinguish "model returned nothing" from "model returned something false".
 */
export function alignEvidence(source: string, evidence: string | null): Alignment {
  if (evidence === null) return { status: 'empty', charStart: -1, charEnd: -1 };
  const needle = evidence.trim();
  if (needle.length === 0) return { status: 'empty', charStart: -1, charEnd: -1 };

  const exact = source.indexOf(needle);
  if (exact >= 0) {
    return { status: 'ok', charStart: exact, charEnd: exact + needle.length };
  }

  const normalizedSource = normalizeWithMap(source);
  const normalizedNeedle = normalizeWithMap(needle).text;
  if (normalizedNeedle.length === 0) return { status: 'empty', charStart: -1, charEnd: -1 };

  const index = normalizedSource.text.indexOf(normalizedNeedle);
  if (index < 0) return UNALIGNED;

  // The needle was found at `index`, so every offset up to its end exists in
  // the origin map; asserting it is honest, an extra guard would be dead code.
  const start = normalizedSource.origin[index]!;
  const lastOrigin = normalizedSource.origin[index + normalizedNeedle.length - 1]!;
  const end = lastOrigin + 1;
  if (isTokenSynthesis(source, start, end, needle)) return UNALIGNED;
  return { status: 'ok', charStart: start, charEnd: end };
}

/**
 * Verify that a value occurs at the reported evidence offsets.
 *
 * Guards against a model that returns correct evidence for a different value.
 * The comparison uses the identity form, so a span and a value that differ only
 * in how their parts are separated agree, while a span that lacks a character
 * the value has does not.
 */
export function evidenceSupportsValue(source: string, evidence: string, value: string): boolean {
  const alignment = alignEvidence(source, evidence);
  if (alignment.status !== 'ok') return false;
  if (isTokenSynthesis(source, alignment.charStart, alignment.charEnd, value)) return false;
  const span = source.slice(alignment.charStart, alignment.charEnd);
  const foldedValue = canonicalForm(value);
  if (foldedValue.length === 0) return false;
  if (/^\d+$/.test(foldedValue) && foldedValue.length < 6) {
    // A short numeric fragment must be the complete number in the evidence,
    // otherwise "138" would be accepted for "+86 138 0013 8000".
    return groupedDigits(span) === foldedValue;
  }
  const minimumLength = /^[\x00-\x7F]+$/.test(foldedValue) ? 2 : 1;
  if (foldedValue.length >= minimumLength && canonicalForm(span).includes(foldedValue)) return true;
  // Values are frequently normalized by the model (e.g. "+86 138" -> "138").
  // The digits may only be joined across grouping punctuation: deleting a mask
  // or a word between two digit groups would otherwise manufacture a number.
  // `138****1234` is not `1381234`, and accepting it turned a masked field into
  // a confident value the document never contained.
  const digitsValue = value.replace(/\D/g, '');
  if (digitsValue.length < 6) return false;
  return groupedDigits(span).includes(digitsValue);
}

/** Characters that only group the digits of one number, never separate two. */
const GROUPING_ONLY = /^[\s\u3000+\-–—.·()/\\]*$/;

/**
 * Digits of a span, joined across grouping punctuation only.
 *
 * Separators that separate groups of one number — spaces, dashes, dots,
 * slashes, parentheses, a leading plus — are erased; anything else (a mask, a
 * letter, a currency symbol) ends the run and is kept as a barrier, so a value
 * cannot be assembled from digits that the text kept apart.
 */
function groupedDigits(span: string): string {
  let out = '';
  // `split` on a capturing group always yields an array, empty string included;
  // an empty part tests as grouping-only and contributes nothing. The previous
  // form handled a `null` from `match` that no caller could produce.
  for (const part of span.split(/(\d+)/)) {
    if (/^\d+$/.test(part)) out += part;
    else if (!GROUPING_ONLY.test(part)) out += '|';
  }
  return out;
}
