/**
 * CJK glyph/stroke similarity — the visual signal.
 *
 * Dataline's third matching signal treats how a character looks as evidence
 * independent of how it sounds: OCR misreads (`陈` read as `阵`), missed or
 * extra strokes (`侯`/`候`, `王`/`玉`) and the classic same-stroke pairs
 * (`未`/`末`, `己`/`已`) all survive a phonetic comparison and fail a surface
 * token comparison, while their stroke decompositions stay close. The table
 * in `cjk-stroke-dictionary.ts` gives every CJK Unified Ideograph its stroke
 * sequence; this module turns it into two deterministic measurements:
 *
 * - {@link cjkStrokeSimilarity}: character-level normalised Levenshtein
 *   similarity of stroke sequences, averaged over the shorter string aligned
 *   at its best offset in the longer one. Equal strokes score 1, disjoint
 *   stroke sequences score near 0, and a string without Hanzi scores 0.
 * - {@link strokeBlockingText}: a token-blocking expansion that emits each
 *   Hanzi character's stroke sequence and every single-stroke deletion of it,
 *   so a pair whose characters differ by one stroke shares a key without the
 *   records sharing any character or pinyin syllable.
 *
 * The dictionary is embedded data (no runtime I/O), matching
 * `cjk-dictionaries.ts` and Dataline's `include_str!` pattern.
 */
import { traditionalToSimplified } from './cjk.js';
import { CJK_STROKE_BLOCK_START, CJK_STROKE_SEQUENCES } from './cjk-stroke-dictionary.js';

/**
 * Stroke sequence of one Hanzi character as lower-case letters indexing
 * `CJK_STROKE_ALPHABET`, or `undefined` when the input is not a single code
 * point with an entry in the U+4E00..U+9FFF table.
 */
export function strokeSequence(ch: string): string | undefined {
  const chars = Array.from(ch);
  if (chars.length !== 1) return undefined;
  const code = chars[0]!.codePointAt(0)!;
  const index = code - CJK_STROKE_BLOCK_START;
  if (index < 0 || index >= CJK_STROKE_SEQUENCES.length) return undefined;
  const sequence = CJK_STROKE_SEQUENCES[index]!;
  return sequence === '' ? undefined : sequence;
}

/** Levenshtein edit distance between two stroke strings. */
function strokeEditDistance(a: string, b: string): number {
  let previous: number[] = [];
  for (let j = 0; j <= b.length; j++) previous.push(j);
  for (let i = 1; i <= a.length; i++) {
    const current: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
      current.push(Math.min(previous[j]! + 1, current[j - 1]! + 1, substitution));
    }
    previous = current;
  }
  return previous[b.length]!;
}

/**
 * Visual similarity of two stroke sequences in [0, 1]: 1 when the sequences
 * match (including two different characters that share a sequence, such as
 * `未`/`末`), `1 - distance / longest` otherwise. Both sequences are
 * non-empty, so the longest length is at least 1.
 */
function sequenceSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  return 1 - strokeEditDistance(a, b) / longest;
}

/** Stroke sequences of the Hanzi characters of `raw`, after script folding. */
function hanziSequences(raw: string): string[] {
  const folded = traditionalToSimplified(raw.normalize('NFKC'));
  const sequences: string[] = [];
  for (const ch of folded) {
    const sequence = strokeSequence(ch);
    if (sequence !== undefined) sequences.push(sequence);
  }
  return sequences;
}

/**
 * Visual similarity of two names or words in [0, 1].
 *
 * Returns 1 for identical non-empty values, 0 when either side has no Hanzi
 * with a stroke entry. Both sides are compatibility-normalised and folded
 * Traditional → Simplified first, then compared character by character on
 * their stroke sequences: equal lengths compare position by position, and
 * different lengths slide the shorter string over the longer one and keep the
 * best average (divided by the longer length, so a missing character still
 * costs). Punctuation, whitespace and non-Hanzi characters are ignored.
 */
export function cjkStrokeSimilarity(a: unknown, b: unknown): number {
  if (a === null || a === undefined || b === null || b === undefined) return 0;
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textA = String(a);
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textB = String(b);
  if (textA !== '' && textA === textB) return 1;
  const rawA = textA.trim();
  const rawB = textB.trim();
  if (rawA === '' || rawB === '') return 0;
  if (rawA === rawB) return 1;

  const sequencesA = hanziSequences(rawA);
  const sequencesB = hanziSequences(rawB);
  if (sequencesA.length === 0 || sequencesB.length === 0) return 0;

  const [shorter, longer] =
    sequencesA.length <= sequencesB.length ? [sequencesA, sequencesB] : [sequencesB, sequencesA];
  let best = 0;
  for (let offset = 0; offset <= longer.length - shorter.length; offset++) {
    let sum = 0;
    for (let i = 0; i < shorter.length; i++) {
      sum += sequenceSimilarity(shorter[i]!, longer[offset + i]!);
    }
    const score = sum / longer.length;
    if (score > best) best = score;
  }
  return best;
}

/** Prefix that keeps stroke-sequence tokens apart from ordinary word tokens. */
const STROKE_TOKEN_PREFIX = 'hz';

/**
 * Lower-cased, Traditional → Simplified text plus the stroke blocking tokens
 * of every Hanzi character in it.
 *
 * Each Hanzi character emits `hz` + its stroke sequence and, when it has more
 * than one stroke, `hz` + the sequence with each single stroke removed. A
 * pair whose characters differ by exactly one added or missing stroke shares
 * a token (`侯` vs `候` meet on `侯`'s sequence), and a pair with identical
 * strokes shares the full token (`未` vs `末`); text without Hanzi is returned
 * folded and otherwise unchanged. The original text stays in the output so
 * ordinary bigram tokens still index alongside the stroke tokens.
 */
export function strokeBlockingText(value: string): string {
  const folded = traditionalToSimplified(value.normalize('NFKC').toLowerCase());
  const extras = new Set<string>();
  for (const ch of folded) {
    const sequence = strokeSequence(ch);
    if (sequence === undefined) continue;
    extras.add(`${STROKE_TOKEN_PREFIX}${sequence}`);
    if (sequence.length === 1) continue;
    for (let i = 0; i < sequence.length; i++) {
      extras.add(`${STROKE_TOKEN_PREFIX}${sequence.slice(0, i)}${sequence.slice(i + 1)}`);
    }
  }
  if (extras.size === 0) return folded;
  return `${folded} ${[...extras].join(' ')}`;
}
