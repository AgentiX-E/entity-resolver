/**
 * Deterministic non-Latin script transliteration for blocking keys.
 *
 * A name written once in Cyrillic and once in Latin shares no code point:
 * `Шперов Павел Валентинович` and `Pavel Valentinovich Shperov` are two
 * spellings of one person, and a block that keys on the raw tokens never puts
 * them in one bucket. The blocking key therefore needs a script bridge, the
 * same role `cjk_romanize` plays for kana and Hangul, for the alphabets whose
 * romanisation is a per-character rule rather than a dictionary reading.
 *
 * All tables are deterministic code-point maps — no statistics, no model,
 * no per-record context — so a record's key does not depend on its bucket
 * mates:
 *
 * - **Cyrillic**: Russian, Ukrainian, Belarusian, Bulgarian, Serbian and
 *   Macedonian letters in a common English/ISO-9-oriented romanisation
 *   (`ж -> zh`, `ч -> ch`, `ш -> sh`, `щ -> shch`, `х -> kh`, `ц -> ts`,
 *   `ы -> y`, `ю -> yu`, `я -> ya`). Soft and hard signs are dropped.
 * - **Greek**: monotonic and polytonic letters after NFKD mark removal,
 *   `η -> i`, `ω -> o`, `θ -> th`, `χ -> ch`, `ξ -> x`, `ψ -> ps`, `υ -> y`.
 * - **Arabic**: letter-skeleton romanisation (`ش -> sh`, `خ -> kh`, `ع -> a`,
 *   `ة -> a`, alef variants `a`, waw `w`, ya `y`), Persian/Urdu extensions
 *   included; harakat and tatweel are dropped.
 * - **Hebrew**: letter romanisation with final forms folded to their medial
 *   letter (`א -> a`, `ב -> b`, `ש -> sh`, `צ -> ts`).
 * - **Latin**: NFKD removes accents; letters that NFKD does not decompose
 *   (`ß`, `æ`, `œ`, `ø`, `ł`, `đ`, `ð`, `þ`, `ı`) map explicitly.
 *
 * Text in any other script (Hanzi, kana, Hangul, ...) is passed through
 * unchanged; `cjk_romanize` is the bridge for kana and Hangul, and Hanzi
 * needs the pinyin dictionary. Output is lowercase; punctuation and spacing
 * are preserved so the caller's tokenizer still decides word boundaries.
 */

/** Combining marks left behind by NFKD decomposition and Arabic harakat. */
const COMBINING = /\p{M}+/gu;

/** Character-level maps keyed by a single lower-case code point. */
const CYRILLIC: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  ґ: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  є: 'ye',
  ж: 'zh',
  з: 'z',
  и: 'i',
  і: 'i',
  ї: 'yi',
  й: 'i',
  ј: 'j',
  к: 'k',
  ќ: 'k',
  л: 'l',
  љ: 'lj',
  м: 'm',
  н: 'n',
  њ: 'nj',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  ћ: 'c',
  у: 'u',
  ў: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  џ: 'dz',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ђ: 'dj',
  ѓ: 'gj',
  ѕ: 'dz',
};

const GREEK: Readonly<Record<string, string>> = {
  α: 'a',
  β: 'v',
  γ: 'g',
  δ: 'd',
  ε: 'e',
  ζ: 'z',
  η: 'i',
  θ: 'th',
  ι: 'i',
  κ: 'k',
  λ: 'l',
  μ: 'm',
  ν: 'n',
  ξ: 'x',
  ο: 'o',
  π: 'p',
  ρ: 'r',
  σ: 's',
  ς: 's',
  τ: 't',
  υ: 'y',
  φ: 'f',
  χ: 'ch',
  ψ: 'ps',
  ω: 'o',
};

const ARABIC: Readonly<Record<string, string>> = {
  ء: '',
  آ: 'a',
  أ: 'a',
  ؤ: 'w',
  إ: 'i',
  ئ: 'y',
  ا: 'a',
  ب: 'b',
  ة: 'a',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ى: 'a',
  ي: 'y',
  پ: 'p',
  چ: 'ch',
  ژ: 'zh',
  گ: 'g',
  ک: 'k',
  ی: 'y',
  ۀ: 'a',
};

const HEBREW: Readonly<Record<string, string>> = {
  א: 'a',
  ב: 'b',
  ג: 'g',
  ד: 'd',
  ה: 'h',
  ו: 'v',
  ז: 'z',
  ח: 'h',
  ט: 't',
  י: 'y',
  כ: 'k',
  ך: 'k',
  ל: 'l',
  מ: 'm',
  ם: 'm',
  נ: 'n',
  ן: 'n',
  ס: 's',
  ע: 'a',
  פ: 'p',
  ף: 'p',
  צ: 'ts',
  ץ: 'ts',
  ק: 'k',
  ר: 'r',
  ש: 'sh',
  ת: 't',
};

const LATIN_SPECIAL: Readonly<Record<string, string>> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ı: 'i',
};

/** Arabic tatweel and zero-width joiners/format marks that carry no sound. */
const INVISIBLE = /[\u0640\u200b-\u200f\u202a-\u202e]/gu;

/** Arabic-Indic and Persian digits are ASCII digits. */
const ARABIC_INDIC_START = 0x0660;
const EXTENDED_ARABIC_INDIC_START = 0x06f0;

/**
 * Transliterate Cyrillic, Greek, Arabic and Hebrew to a lower-case Latin key.
 *
 * Text in scripts without a table is left as is. The transform is
 * deterministic and idempotent on its Latin output: transliterating a
 * romanised spelling changes nothing but case and accents, so a record and
 * its Latin counterpart reach the same blocking tokens.
 */
function lookupChar(ch: string): string | undefined {
  return CYRILLIC[ch] ?? GREEK[ch] ?? ARABIC[ch] ?? HEBREW[ch] ?? LATIN_SPECIAL[ch];
}

function transliterateChar(ch: string): string {
  const direct = lookupChar(ch);
  if (direct !== undefined) return direct;
  const decomposed = ch.normalize('NFKD').replace(COMBINING, '');
  if (decomposed !== ch) {
    let out = '';
    for (const part of decomposed) out += lookupChar(part) ?? part;
    return out;
  }
  const cp = ch.codePointAt(0)!;
  if (cp >= ARABIC_INDIC_START && cp <= ARABIC_INDIC_START + 9) {
    return String(cp - ARABIC_INDIC_START);
  }
  if (cp >= EXTENDED_ARABIC_INDIC_START && cp <= EXTENDED_ARABIC_INDIC_START + 9) {
    return String(cp - EXTENDED_ARABIC_INDIC_START);
  }
  return ch;
}

export function transliterateToLatin(value: string): string {
  // Greek omicron-upsilon is the Latin `ou` digraph in names (Παπαδόπουλος ->
  // Papadopoulos); handling it before the per-letter table keeps upsilon as
  // `y` in `Ψυχικό` -> `psychiko` where it is a single vowel.
  const lowered = value.toLowerCase().replace(INVISIBLE, '').replace(/ου/g, 'ou');
  let out = '';
  for (const ch of lowered) out += transliterateChar(ch);
  return out;
}
