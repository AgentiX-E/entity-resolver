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

// ─── Organisation similarity ────────────────────────────────────

/**
 * CJK legal-form phrases removed before comparing organisations.
 *
 * Longest first so `股份有限公司` disappears before the trailing `公司` rule
 * can leave `股份有限` behind. Both Traditional and Simplified spellings are
 * listed because the strip runs before the script fold, and Korean forms are
 * included for the same reason.
 */
const LEGAL_FORM_SUFFIXES: readonly string[] = [
  '股份有限公司',
  '有限责任公司',
  '集团有限公司',
  '有限責任公司',
  '集團有限公司',
  '株式会社',
  '有限会社',
  '株式會社',
  '有限會社',
  '주식회사',
  '유한회사',
  '有限公司',
  '公司',
  '集团',
  '集團',
];

/** Legal forms that precede the brand name (`株式会社トヨタ`). */
const LEGAL_FORM_PREFIXES: readonly string[] = ['株式会社', '株式會社', '주식회사'];

/** Separators skipped while matching a CJK legal-form phrase. */
const LEGAL_FORM_SEPARATOR = /[\s.,()（）·\-]/;

/** Latin legal-form tokens stripped from either edge of a name. */
const LATIN_LEGAL_FORMS: ReadonlySet<string> = new Set([
  'corp',
  'corporation',
  'inc',
  'incorporated',
  'ltd',
  'limited',
  'llc',
  'llp',
  'co',
  'company',
  'gmbh',
  'plc',
  'sa',
  'srl',
  'bv',
  'pte',
  'pty',
]);

/**
 * Remove `phrase` from the end of `text`, ignoring separators between its
 * characters. Returns `undefined` when the phrase does not match or removing
 * it would leave no word character behind.
 */
function removeTrailingPhrase(text: string, phrase: string): string | undefined {
  let i = text.length - 1;
  let p = phrase.length - 1;
  while (i >= 0 && p >= 0) {
    const ch = text[i]!;
    if (LEGAL_FORM_SEPARATOR.test(ch)) {
      i--;
      continue;
    }
    if (ch !== phrase[p]) return undefined;
    i--;
    p--;
  }
  if (p >= 0) return undefined;
  const rest = text.slice(0, i + 1);
  return /\p{L}|\p{N}/u.test(rest) ? rest : undefined;
}

/** Mirror of {@link removeTrailingPhrase} for a leading phrase. */
function removeLeadingPhrase(text: string, phrase: string): string | undefined {
  let i = 0;
  let p = 0;
  while (i < text.length && p < phrase.length) {
    const ch = text[i]!;
    if (LEGAL_FORM_SEPARATOR.test(ch)) {
      i++;
      continue;
    }
    if (ch !== phrase[p]) return undefined;
    i++;
    p++;
  }
  if (p < phrase.length) return undefined;
  const rest = text.slice(i);
  return /\p{L}|\p{N}/u.test(rest) ? rest : undefined;
}

/**
 * Strip legal-form phrases and Latin company suffixes from an organisation
 * name, leaving the brand core.
 */
function stripLegalForm(raw: string): string {
  let text = raw.trim();
  for (const suffix of LEGAL_FORM_SUFFIXES) {
    const stripped = removeTrailingPhrase(text, suffix);
    if (stripped !== undefined) {
      text = stripped;
      break;
    }
  }
  for (const prefix of LEGAL_FORM_PREFIXES) {
    const stripped = removeLeadingPhrase(text, prefix);
    if (stripped !== undefined) {
      text = stripped;
      break;
    }
  }
  const words = text.split(/[\s.,()（）·\-]+/).filter((word) => word !== '');
  while (words.length > 1 && LATIN_LEGAL_FORMS.has(words[words.length - 1]!.toLowerCase())) {
    words.pop();
  }
  while (words.length > 1 && LATIN_LEGAL_FORMS.has(words[0]!.toLowerCase())) {
    words.shift();
  }
  return words.join(' ');
}

/** One phonetic form of an organisation: concatenated key and unit boundaries. */
interface OrganizationKey {
  readonly concat: string;
  readonly units: readonly string[];
  readonly boundaries: ReadonlySet<number>;
}

/**
 * Build the bounded phonetic forms of an organisation name.
 *
 * Legal forms are stripped first so `联信信息` and
 * `广州联信信息有限责任公司` compare brand cores rather than suffixes, then the
 * same transliteration as {@link cjkPinyinSimilarity} turns Hanzi, kana and
 * Hangul into pinyin/romaji keys.
 */
function organizationKeys(
  raw: string,
  folds: { readonly japanese: boolean; readonly korean: boolean },
): OrganizationKey[] {
  const units = pinyinUnits(normalizePhoneticText(stripLegalForm(raw), folds));
  if (units.length === 0) return [];
  return pinyinForms(units).map((form) => {
    let concat = '';
    const boundaries = new Set<number>([0]);
    for (const unit of form) {
      concat += unit;
      boundaries.add(concat.length);
    }
    return { concat, units: form, boundaries };
  });
}

/** Minimum units an abbreviation must keep before containment counts. */
const ABBREVIATION_MIN_UNITS = 2;

/**
 * Whether `short` appears inside `long` at unit boundaries.
 *
 * Containment is restricted to boundaries because a substring starting in the
 * middle of a syllable would join unrelated names (`keji` inside `huakejidi`
 * is a real Chinese brand, but not an abbreviation of it). Every occurrence is
 * tried, not just the first.
 */
function isContainedAtBoundary(short: OrganizationKey, long: OrganizationKey): boolean {
  if (short.units.length < ABBREVIATION_MIN_UNITS || short.concat.length > long.concat.length) {
    return false;
  }
  let from = 0;
  for (;;) {
    const at = long.concat.indexOf(short.concat, from);
    if (at < 0) return false;
    if (long.boundaries.has(at) && long.boundaries.has(at + short.concat.length)) return true;
    from = at + 1;
  }
}

/**
 * Organisation similarity that bridges scripts, abbreviations and legal forms.
 *
 * `cjk_pinyin` is designed for names: it rewards edit distance on the whole
 * romanised key, which dilutes a long organisation against its short brand
 * (`上海凌云科技股份有限公司` vs `Shanghai Lingyun Keji` scored 0.53) and gives
 * two different companies sharing a city and prefix a moderate score. Legal
 * forms and script variants hide the actual identity — the brand core.
 *
 * This scorer strips common Chinese/Japanese/Korean and Latin legal forms,
 * romanises with the same tables as `cjk_pinyin`, and then:
 * - returns 1 when the brand-core keys are equal across scripts or spellings;
 * - returns 1 when one brand core is an abbreviation of the other at unit
 *   boundaries (`联信信息` inside `广州联信信息`);
 * - otherwise returns the Jaccard similarity over phonetic units, which
 *   separates two companies sharing a prefix (`西安盛世建材` vs `西安盛世电子`
 *   scores 0.5) from one company spelled two ways.
 *
 * Like `cjk_pinyin`, the script context is symmetric: if either side carries
 * kana or Hangul, both sides are folded into the same canonical Latin spelling.
 */
export function cjkOrganizationSimilarity(a: unknown, b: unknown): number {
  if (a === null || a === undefined || b === null || b === undefined) return 0;
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textA = String(a);
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- scorer contract accepts arbitrary field values
  const textB = String(b);
  // Identical non-empty values agree before trimming: the scorer contract
  // returns 1 for equal strings even when they consist only of whitespace.
  if (textA !== '' && textA === textB) return 1;
  const rawA = textA.trim();
  const rawB = textB.trim();
  if (rawA === '' || rawB === '') return 0;
  if (rawA === rawB) return 1;

  const folds = {
    japanese: hasKana(rawA) || hasKana(rawB),
    korean: hasHangul(rawA) || hasHangul(rawB),
  };
  const keysA = organizationKeys(rawA, folds);
  const keysB = organizationKeys(rawB, folds);
  if (keysA.length === 0 || keysB.length === 0) return 0;

  let best = 0;
  for (const keyA of keysA) {
    for (const keyB of keysB) {
      if (keyA.concat === keyB.concat) return 1;
      if (isContainedAtBoundary(keyA, keyB) || isContainedAtBoundary(keyB, keyA)) return 1;
      const score = unitJaccard(keyA.units, keyB.units);
      if (score > best) best = score;
    }
  }
  return best;
}
