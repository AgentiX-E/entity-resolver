/**
 * Evidence grounding.
 *
 * A model that returns a plausible value without support in the source is
 * hallucinating, regardless of how confident it claims to be. Every accepted
 * value therefore carries an `evidence` string that must occur in the source
 * text; this module verifies that and converts the local match into global
 * character offsets.
 *
 * Matching is whitespace-insensitive and case-insensitive, and it tolerates
 * full-width/half-width variation, because OCR and PDF text layers both
 * introduce those differences. It is never fuzzy at the character level: a
 * paraphrase is not evidence.
 */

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
 * All whitespace is removed rather than collapsed: line breaks in a PDF text
 * layer and in a model response rarely agree, and a one-space difference must
 * not turn a true quote into a hallucination.
 */
function normalizeWithMap(source: string): NormalizedText {
  const chars: string[] = [];
  const origin: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (/\s/.test(ch)) continue;
    const folded = ch.normalize('NFKC').toLowerCase();
    for (const piece of folded) {
      chars.push(piece);
      origin.push(i);
    }
  }
  return { text: chars.join(''), origin };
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
  const normalizedNeedle = normalizeWithMap(needle).text.trim();
  if (normalizedNeedle.length === 0) return { status: 'empty', charStart: -1, charEnd: -1 };

  const index = normalizedSource.text.indexOf(normalizedNeedle);
  if (index < 0) return UNALIGNED;

  // The needle was found at `index`, so every offset up to its end exists in
  // the origin map; asserting it is honest, an extra guard would be dead code.
  const start = normalizedSource.origin[index]!;
  const lastOrigin = normalizedSource.origin[index + normalizedNeedle.length - 1]!;
  return { status: 'ok', charStart: start, charEnd: lastOrigin + 1 };
}

/**
 * Verify that a value occurs at the reported evidence offsets.
 *
 * Guards against a model that returns correct evidence for a different value.
 */
export function evidenceSupportsValue(source: string, evidence: string, value: string): boolean {
  const alignment = alignEvidence(source, evidence);
  if (alignment.status !== 'ok') return false;
  const span = source.slice(alignment.charStart, alignment.charEnd);
  const foldedSpan = span.normalize('NFKC').toLowerCase();
  const foldedValue = value.normalize('NFKC').toLowerCase();
  if (/^\d+$/.test(foldedValue) && foldedValue.length < 6) {
    // A short numeric fragment must be the complete number in the evidence,
    // otherwise "138" would be accepted for "+86 138 0013 8000".
    return groupedDigits(span) === foldedValue;
  }
  const minimumLength = /^[\x00-\x7F]+$/.test(foldedValue) ? 2 : 1;
  if (foldedValue.length >= minimumLength && foldedSpan.includes(foldedValue)) return true;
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
  for (const part of span.match(/\d+|\D+/g) ?? []) {
    if (/^\d+$/.test(part)) out += part;
    else if (!GROUPING_ONLY.test(part)) out += '|';
  }
  return out;
}
