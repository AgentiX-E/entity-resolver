/**
 * Pinyin matching for Chinese entity resolution.
 *
 * Two records can name the same person or company in scripts that share no
 * characters: `张伟`, `張偉`, `Zhang Wei` and `Wei Zhang` are one identity
 * written in four ways. The S/T table handles the first pair; this module
 * handles the phonetic bridge.
 *
 * Readings come from the embedded GB2312 table in `cjk-dictionaries.ts`
 * (pypinyin default readings, with alternative readings for polyphonic
 * characters). A Hanzi character contributes its reading(s) as units; Latin and
 * digit runs contribute the word itself. Two forms are compared both as a
 * concatenated key (`hangzhouxingchenkeji` matches `Hangzhou Xingchen Keji`)
 * and as an order-insensitive unit set (`Zhang Wei` matches `张伟` and
 * `Wei Zhang`), and the higher of the two is the score.
 */
import { PINYIN_DATA } from './cjk-dictionaries.js';
import { levenshteinSimilarity } from 'strsimkit';
import { hasHangul, hasKana, transliterateKanaHangulFolded } from './romanization.js';

/** Maximum reading combinations enumerated per string. */
const MAX_FORMS = 8;

/** A letter or digit (anything that belongs in a phonetic word). */
const LETTER_OR_NUMBER = /^[\p{L}\p{N}]$/u;

/** Character -> ordered readings, primary reading first. */
const PINYIN_READINGS: ReadonlyMap<string, readonly string[]> = (() => {
  const table = new Map<string, readonly string[]>();
  for (const entry of PINYIN_DATA.trim().split(/\s+/)) {
    const char = entry.slice(0, 1);
    const readings = entry
      .slice(1)
      .split('/')
      .map((reading) => reading.toLowerCase());
    table.set(char, readings);
  }
  return table;
})();

/**
 * Readings for one character, primary first, or `undefined` when the
 * character is not in the table.
 */
export function pinyinReadings(char: string): readonly string[] | undefined {
  return PINYIN_READINGS.get(char);
}

/**
 * Split a string into phonetic units.
 *
 * Each Hanzi character yields its reading alternatives; each run of letters or
 * digits without a table entry (Latin, Cyrillic, digits, rare ideographs) stays
 * one word unit. Punctuation and whitespace are separators.
 */
function pinyinUnits(normalized: string): string[][] {
  const units: string[][] = [];
  let word = '';
  const flush = (): void => {
    if (word !== '') {
      units.push([word]);
      word = '';
    }
  };
  for (const char of normalized) {
    const readings = PINYIN_READINGS.get(char);
    if (readings !== undefined) {
      flush();
      units.push([...readings]);
    } else if (LETTER_OR_NUMBER.test(char)) {
      word += char;
    } else {
      flush();
    }
  }
  flush();
  return units;
}

/**
 * Enumerate concatenated keys for a unit sequence, bounded by {@link MAX_FORMS}.
 * The primary reading of every unit is always the first form.
 */
function pinyinForms(units: readonly string[][]): string[][] {
  const forms: string[][] = [];
  const build = (index: number, acc: string[]): void => {
    if (index === units.length) {
      forms.push([...acc]);
      return;
    }
    for (const reading of units[index]!) {
      if (forms.length >= MAX_FORMS) break;
      acc.push(reading);
      build(index + 1, acc);
      acc.pop();
    }
  };
  build(0, []);
  return forms;
}

/** Jaccard similarity of two unit sets, in [0, 1]. */
function unitJaccard(a: readonly string[], b: readonly string[]): number {
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const unit of setA) if (setB.has(unit)) shared++;
  return shared / (setA.size + setB.size - shared);
}

/**
 * Normalise one side of a phonetic comparison.
 *
 * Compatibility fold, case fold and Traditional → Simplified run for every
 * script. Kana and Hangul are then romanised (Hepburn and Revised
 * Romanization); when either side of the comparison carries Japanese or Korean
 * script, the Latin side is folded into the same canonical spelling so
 * `Tarō`/`Tarou`/`たろう` and `Kim`/`Gim`/`김` reach one key. Hanzi stays for
 * the pinyin table to read.
 */
function normalizePhoneticText(
  text: string,
  folds: { readonly japanese: boolean; readonly korean: boolean },
): string {
  return transliterateKanaHangulFolded(text, folds);
}

/**
 * Phonetic similarity of two names/organisations in [0, 1].
 *
 * Returns 1 for identical non-empty strings, 0 when either side has no
 * letters, digits or known Hanzi. The maximum is taken over at most
 * {@link MAX_FORMS} × {@link MAX_FORMS} reading combinations, comparing both
 * the concatenated pinyin key and the order-insensitive unit set.
 */
export function cjkPinyinSimilarity(a: unknown, b: unknown): number {
  if (a === null || a === undefined || b === null || b === undefined) return 0;
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const rawA = String(a).trim();
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const rawB = String(b).trim();
  if (rawA === '' || rawB === '') return 0;
  if (rawA === rawB) return 1;

  // Symmetric script context: both sides are folded the same way whenever
  // either side is Japanese or Korean, so the score cannot depend on argument
  // order.
  const folds = {
    japanese: hasKana(rawA) || hasKana(rawB),
    korean: hasHangul(rawA) || hasHangul(rawB),
  };
  const unitsA = pinyinUnits(normalizePhoneticText(rawA, folds));
  const unitsB = pinyinUnits(normalizePhoneticText(rawB, folds));
  if (unitsA.length === 0 || unitsB.length === 0) return 0;
  const formsA = pinyinForms(unitsA);
  const formsB = pinyinForms(unitsB);

  let best = 0;
  for (const formA of formsA) {
    for (const formB of formsB) {
      const concatA = formA.join('');
      const concatB = formB.join('');
      const concatScore = levenshteinSimilarity(concatA, concatB);
      const tokenScore = unitJaccard(formA, formB);
      const score = Math.max(concatScore, tokenScore);
      if (score > best) best = score;
      if (best === 1) return 1;
    }
  }
  return best;
}
