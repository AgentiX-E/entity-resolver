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

  const start = normalizedSource.origin[index];
  const lastIndex = index + normalizedNeedle.length - 1;
  const lastOrigin = normalizedSource.origin[lastIndex];
  if (start === undefined || lastOrigin === undefined) return UNALIGNED;
  return { status: 'ok', charStart: start, charEnd: lastOrigin + 1 };
}

/**
 * Verify that a value occurs at the reported evidence offsets.
 *
 * Guards against a model that returns correct evidence for a different value.
 */
export function evidenceSupportsValue(
  source: string,
  evidence: string,
  value: string,
): boolean {
  const alignment = alignEvidence(source, evidence);
  if (alignment.status !== 'ok') return false;
  const span = source.slice(alignment.charStart, alignment.charEnd);
  const foldedSpan = span.normalize('NFKC').toLowerCase();
  const foldedValue = value.normalize('NFKC').toLowerCase();
  if (/^\d+$/.test(foldedValue) && foldedValue.length < 6) {
    // A short numeric fragment must be the complete number in the evidence,
    // otherwise "138" would be accepted for "+86 138 0013 8000".
    return span.replace(/\D/g, '') === foldedValue;
  }
  const minimumLength = /^[\x00-\x7F]+$/.test(foldedValue) ? 2 : 1;
  if (foldedValue.length >= minimumLength && foldedSpan.includes(foldedValue)) return true;
  // Values are frequently normalized by the model (e.g. "+86 138" -> "138").
  const digitsSpan = span.replace(/\D/g, '');
  const digitsValue = value.replace(/\D/g, '');
  return digitsValue.length >= 6 && digitsSpan.includes(digitsValue);
}
