/**
 * The single tokenisation rule shared by every comparison path.
 *
 * A comparison only means the same thing on the JavaScript backend and in the
 * SQL pushdown if both split text into the same tokens. The rule is: lowercase,
 * treat every run of non-alphanumeric characters as one separator, then split.
 *
 * Unicode classes, not `[a-z0-9]`: an ASCII rule turns every CJK title into a
 * single token per punctuation block, and a title that tokenises to nothing
 * reports "no evidence" for a pair the engine simply refused to read.
 *
 * Diacritics are folded: `Müller` and `Muller` are the same name written by two
 * catalogues, and the bibliographic corpora prove it — one side carries 470
 * accented characters, the other none. `strip_accents` on the SQL side is the
 * same rule (NFKD, drop combining marks), and a parity test pins the two
 * against each other.
 */

/** Runs of characters that are neither letters nor digits. */
const SEPARATOR = /[^\p{L}\p{N}]+/gu;

/** Combining marks left behind by NFKD decomposition (the accent of "ü"). */
const COMBINING = /\p{M}+/gu;

/**
 * Tokenise a field value for comparison.
 *
 * Identical values must produce identical tokens on every backend, so this
 * deliberately does no language-specific stemming: "speakers" and "speaker"
 * stay distinct tokens, and a corpus-fitted measure is what decides how much
 * that costs.
 *
 * @param value — any field value; `null`/`undefined` and blank strings yield
 *   no tokens rather than a token for the empty string.
 */
export function comparisonTokens(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- converting an unknown field value to text is this function's entire job
  const text = String(value)
    .normalize('NFKD')
    .replace(COMBINING, '')
    .toLowerCase()
    .replace(SEPARATOR, ' ')
    .trim();
  return text === '' ? [] : text.split(' ');
}
