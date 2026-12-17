/**
 * The single tokenisation rule shared by every comparison path.
 *
 * A comparison only means the same thing on the JavaScript backend and in the
 * SQL pushdown if both split text into the same tokens. The rule is: fold
 * compatibility forms, strip diacritics, lowercase, fold Traditional Chinese to
 * Simplified, then split into letter/digit runs — with CJK runs turned into
 * overlapping bigrams.
 *
 * Unicode classes, not `[a-z0-9]`: an ASCII rule turns every CJK title into a
 * single token per punctuation block, and a title that tokenises to nothing
 * reports "no evidence" for a pair the engine simply refused to read. Bigrams
 * are what let `星辰科技` share evidence with `北京星辰科技有限公司` (a company
 * alias) and what make a one-character typo degrade smoothly instead of
 * collapsing to zero.
 *
 * Diacritics are folded: `Müller` and `Muller` are the same name written by two
 * catalogues, and the bibliographic corpora prove it — one side carries 470
 * accented characters, the other none. `strip_accents` on the SQL side is the
 * same rule (NFKD, drop combining marks), and a parity test pins the two
 * against each other.
 */
import { isCJK, traditionalToSimplified } from '../preprocessing/cjk.js';
import { hasKana } from '../preprocessing/romanization.js';

/** Combining marks left behind by NFKD decomposition (the accent of "ü"). */
const COMBINING = /\p{M}+/gu;

/** Precomposed Hangul syllables: NFKD would split them into Jamo. */
const HANGUL_SYLLABLE = /^[\uAC00-\uD7A3]$/u;

/** One letter or number (excluding the CJK ranges handled separately). */
const LETTER_OR_NUMBER = /^[\p{L}\p{N}]$/u;

/**
 * Fold compatibility forms, strip diacritics and lowercase, keeping Hangul
 * syllables composed.
 *
 * Global NFKD turns `한국` into Jamo because Hangul decomposition is canonical,
 * while the SQL tokenizer (and RE2's `\p{Hangul}` run) sees composed
 * syllables. Folding per code point after NFKC keeps every script aligned:
 * fullwidth ASCII becomes ASCII, Latin accents lose their marks, and Hangul
 * stays one run on both engines.
 */
export function foldComparisonText(text: string): string {
  // Kana voiced marks (だくてん / はんだくてん) are combining marks in NFKD:
  // stripping them turned が into か and ぱ into は, so `がっこう` and
  // `かっこう` tokenised identically. A text that contains kana skips mark
  // stripping entirely — the same rule the SQL macro applies — which keeps the
  // voicing distinction and stays aligned across backends.
  const kanaPresent = hasKana(text);
  let folded = '';
  for (const ch of text.normalize('NFKC')) {
    folded +=
      kanaPresent || HANGUL_SYLLABLE.test(ch) ? ch : ch.normalize('NFKD').replace(COMBINING, '');
  }
  return traditionalToSimplified(folded.toLowerCase());
}

/**
 * Tokenise a field value for comparison.
 *
 * Identical values must produce identical tokens on every backend, so this
 * deliberately does no language-specific stemming: "speakers" and "speaker"
 * stay distinct tokens, and a corpus-fitted measure is what decides how much
 * that costs.
 *
 * Order is deterministic but token-based scorers treat tokens as a set; the
 * SQL tokenizer returns the same tokens in a different order.
 *
 * @param value — any field value; `null`/`undefined` and blank strings yield
 *   no tokens rather than a token for the empty string.
 */
export function comparisonTokens(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- converting an unknown field value to text is this function's entire job
  const text = foldComparisonText(String(value));

  const chars = Array.from(text);
  const tokens: string[] = [];
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i]!;
    if (isCJK(ch)) {
      let end = i;
      while (end < chars.length && isCJK(chars[end]!)) end++;
      const run = chars.slice(i, end);
      if (run.length === 1) {
        tokens.push(run[0]!);
      } else {
        for (let j = 0; j < run.length - 1; j++) {
          tokens.push(`${run[j]!}${run[j + 1]!}`);
        }
      }
      i = end;
    } else if (LETTER_OR_NUMBER.test(ch)) {
      let end = i;
      while (end < chars.length && !isCJK(chars[end]!) && LETTER_OR_NUMBER.test(chars[end]!)) {
        end++;
      }
      tokens.push(chars.slice(i, end).join(''));
      i = end;
    } else {
      i++;
    }
  }
  return tokens;
}
