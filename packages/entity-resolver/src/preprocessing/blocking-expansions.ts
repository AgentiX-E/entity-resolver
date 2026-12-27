/**
 * Blocking-key expansions for script and boundary variants.
 *
 * `pinyinBlockingText` bridges Hanzi and Latin spellings of a name for token
 * blocking: every Hanzi run is expanded to its primary pinyin syllables plus
 * one concatenated syllable token, so `杨慧` yields `yang`, `hui` and
 * `yanghui` and shares a token with both `Yang Hui` and `YangHui`. Other
 * scripts pass through unchanged.
 *
 * `compactBoundaryText` bridges boundary variants around numeric codes: it
 * keeps the lower-cased text and appends the concatenation of every adjacent
 * word window (two or three words) that contains a digit, so `RA NAM 3` also
 * emits `nam3` and `ranam3` and shares `ranam3` with `Ranam 3`. Digit-free
 * text is returned unchanged, so the expansion adds keys only where a code
 * can lose its word boundaries.
 */
import { traditionalToSimplified } from './cjk.js';
import { pinyinReadings } from './pinyin.js';

/** One letter or digit, the characters that delimit Hanzi runs. */
const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;

/** Runs of letters and digits (the words a boundary-free window joins). */
const WORD = /[\p{L}\p{N}]+/gu;

/**
 * Lower-case text with every Hanzi run expanded to its pinyin syllables and
 * one concatenated syllable token.
 *
 * Traditional characters are folded to Simplified first so both spellings
 * produce the same tokens. A Hanzi run keeps its syllables separated (the
 * tokenizer turns each syllable into a token) and also emits the run without
 * separators (a token that meets a concatenated romanisation such as
 * `YangHui`). Punctuation and spacing around the run are preserved, and
 * text with no known Hanzi is returned lower-cased and NFKC-normalised.
 */
export function pinyinBlockingText(value: string): string {
  const folded = traditionalToSimplified(value.normalize('NFKC').toLowerCase());
  const chars = Array.from(folded);
  let out = '';
  let i = 0;
  while (i < chars.length) {
    if (pinyinReadings(chars[i]!) === undefined) {
      out += chars[i]!;
      i++;
      continue;
    }
    const syllables: string[] = [];
    while (i < chars.length) {
      const readings = pinyinReadings(chars[i]!);
      if (readings === undefined) break;
      syllables.push(readings[0]!);
      i++;
    }
    if (out.length > 0 && LETTER_OR_NUMBER.test(out[out.length - 1]!)) out += ' ';
    out += `${syllables.join(' ')} ${syllables.join('')}`;
    if (i < chars.length && LETTER_OR_NUMBER.test(chars[i]!)) out += ' ';
  }
  return out;
}

/**
 * Lower-case text plus the compact concatenations of adjacent word windows
 * (length two or three) that contain a digit.
 *
 * The original text is kept verbatim so normal word tokens still cover the
 * record; the appended windows are extra tokens that match a spelling with
 * different word boundaries (`RA NAM 3` vs `Ranam 3`). Windows are
 * de-duplicated and only windows containing a digit are emitted, so ordinary
 * multi-word names add no token.
 */
export function compactBoundaryText(value: string): string {
  const folded = value.normalize('NFKC').toLowerCase();
  const words = folded.match(WORD) ?? [];
  const extras = new Set<string>();
  for (let length = 2; length <= 3; length++) {
    for (let i = 0; i + length <= words.length; i++) {
      const window = words.slice(i, i + length);
      if (!window.some((word) => /\d/.test(word))) continue;
      extras.add(window.join(''));
    }
  }
  if (extras.size === 0) return folded;
  return `${folded} ${[...extras].join(' ')}`;
}
