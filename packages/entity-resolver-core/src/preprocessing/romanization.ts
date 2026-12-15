/**
 * Japanese and Korean romanisation for the phonetic bridge.
 *
 * `cjk_pinyin` links Chinese identities written in Hanzi and pinyin because one
 * embedded table maps every common Hanzi character to its readings. Japanese
 * and Korean have no such shared character spelling: a kana name and its romaji
 * are the same identity in two scripts, and a Hangul name and its Revised
 * Romanization differ in every code point. Without a transliteration step the
 * phonetic scorer returns 0 for `たなか` vs `Tanaka` and for `김민수` vs
 * `Kim Min-su`, which is what it did before this module existed.
 *
 * Both transliterations are deterministic and table-driven:
 *
 * - **Japanese** uses a Hepburn kana table (digraphs, small tsu, long-vowel
 *   mark) after folding katakana to hiragana. Kanji readings are a dictionary
 *   problem of their own and are left to the Hanzi pinyin table.
 * - **Korean** uses the Revised Romanization syllable rules from the algorithmic
 *   Hangul decomposition (initial/medial/final jamo), including liaison before a
 *   vowel, final-consonant neutralisation, `ㅎ` aspiration and the `ㄹㄹ` → `ll`
 *   rule. Conventional surname spellings (`Kim`, `Lee`, `Park`, `Choi`, `Jung`)
 *   are mapped to their Revised Romanization form so passport spellings compare
 *   equal to the Hangul record.
 *
 * Everything here is lowercase, NFKC-folded input. Folding of the Latin side is
 * applied by the caller only when either side of the comparison actually
 * contains Japanese or Korean script, so ordinary Latin matching is unaffected.
 */
import { traditionalToSimplified } from './cjk.js';

/** Combining marks left behind by NFKD decomposition. */
const COMBINING = /\p{M}+/gu;

/** Katakana → Hiragana shift (U+30A1–U+30F6 → U+3041–U+3096). */
const KATAKANA_SHIFT = 0x30a1 - 0x3041;

/** Hiragana letters, katakana letters and the katakana long-vowel mark. */
function isKanaChar(ch: string): boolean {
  const cp = ch.codePointAt(0)!;
  return (cp >= 0x3041 && cp <= 0x3096) || (cp >= 0x30a1 && cp <= 0x30fa) || cp === 0x30fc;
}

/** Halfwidth katakana or kana proper: true when the text needs kana handling. */
export function hasKana(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x3041 && cp <= 0x30ff) || (cp >= 0xff66 && cp <= 0xff9f)) {
      return true;
    }
  }
  return false;
}

/** Hangul syllable or jamo: true when the text needs Korean handling. */
export function hasHangul(text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0xac00 && cp <= 0xd7a3) return true;
    if (cp >= 0x1100 && cp <= 0x11ff) return true;
    if (cp >= 0x3130 && cp <= 0x318f) return true;
  }
  return false;
}

/** Fold fullwidth katakana to hiragana (NFKC handles halfwidth forms). */
export function katakanaToHiragana(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    out += cp >= 0x30a1 && cp <= 0x30f6 ? String.fromCodePoint(cp - KATAKANA_SHIFT) : ch;
  }
  return out;
}

/** Single-kana Hepburn readings. */
const KANA_SINGLE: Readonly<Record<string, string>> = {
  ぁ: 'a',
  あ: 'a',
  ぃ: 'i',
  い: 'i',
  ぅ: 'u',
  う: 'u',
  ぇ: 'e',
  え: 'e',
  ぉ: 'o',
  お: 'o',
  か: 'ka',
  が: 'ga',
  き: 'ki',
  ぎ: 'gi',
  く: 'ku',
  ぐ: 'gu',
  け: 'ke',
  げ: 'ge',
  こ: 'ko',
  ご: 'go',
  さ: 'sa',
  ざ: 'za',
  し: 'shi',
  じ: 'ji',
  す: 'su',
  ず: 'zu',
  せ: 'se',
  ぜ: 'ze',
  そ: 'so',
  ぞ: 'zo',
  た: 'ta',
  だ: 'da',
  ち: 'chi',
  ぢ: 'ji',
  つ: 'tsu',
  づ: 'zu',
  て: 'te',
  で: 'de',
  と: 'to',
  ど: 'do',
  な: 'na',
  に: 'ni',
  ぬ: 'nu',
  ね: 'ne',
  の: 'no',
  は: 'ha',
  ば: 'ba',
  ぱ: 'pa',
  ひ: 'hi',
  び: 'bi',
  ぴ: 'pi',
  ふ: 'fu',
  ぶ: 'bu',
  ぷ: 'pu',
  へ: 'he',
  べ: 'be',
  ぺ: 'pe',
  ほ: 'ho',
  ぼ: 'bo',
  ぽ: 'po',
  ま: 'ma',
  み: 'mi',
  む: 'mu',
  め: 'me',
  も: 'mo',
  ゃ: 'ya',
  や: 'ya',
  ゅ: 'yu',
  ゆ: 'yu',
  ょ: 'yo',
  よ: 'yo',
  ら: 'ra',
  り: 'ri',
  る: 'ru',
  れ: 're',
  ろ: 'ro',
  ゎ: 'wa',
  わ: 'wa',
  ゐ: 'wi',
  ゑ: 'we',
  を: 'o',
  ん: 'n',
  ゔ: 'vu',
};

/** Digraph Hepburn readings (palatalised and loanword combos). */
const KANA_DIGRAPH: Readonly<Record<string, string>> = {
  きゃ: 'kya',
  きゅ: 'kyu',
  きょ: 'kyo',
  ぎゃ: 'gya',
  ぎゅ: 'gyu',
  ぎょ: 'gyo',
  しゃ: 'sha',
  しゅ: 'shu',
  しょ: 'sho',
  じゃ: 'ja',
  じゅ: 'ju',
  じょ: 'jo',
  ちゃ: 'cha',
  ちゅ: 'chu',
  ちょ: 'cho',
  ぢゃ: 'ja',
  ぢゅ: 'ju',
  ぢょ: 'jo',
  にゃ: 'nya',
  にゅ: 'nyu',
  にょ: 'nyo',
  ひゃ: 'hya',
  ひゅ: 'hyu',
  ひょ: 'hyo',
  びゃ: 'bya',
  びゅ: 'byu',
  びょ: 'byo',
  ぴゃ: 'pya',
  ぴゅ: 'pyu',
  ぴょ: 'pyo',
  みゃ: 'mya',
  みゅ: 'myu',
  みょ: 'myo',
  りゃ: 'rya',
  りゅ: 'ryu',
  りょ: 'ryo',
  ふぁ: 'fa',
  ふぃ: 'fi',
  ふぇ: 'fe',
  ふぉ: 'fo',
  てぃ: 'ti',
  でぃ: 'di',
  とぅ: 'tu',
  どぅ: 'du',
  うぃ: 'wi',
  うぇ: 'we',
  うぉ: 'wo',
  ゔぁ: 'va',
  ゔぃ: 'vi',
  ゔぇ: 've',
  ゔぉ: 'vo',
  くぁ: 'kwa',
  ぐぁ: 'gwa',
};

/**
 * Romanise kana to Hepburn romaji, leaving every other character in place.
 *
 * `っ` doubles the following mora's leading consonant (`t` before `ch`), `ー`
 * repeats the previous vowel, and characters without a reading are passed
 * through unchanged. Callers fold long vowels separately so `たろう`,
 * `Tarō` and `Tarou` reach the same key.
 */
export function romanizeKana(text: string): string {
  const chars = Array.from(katakanaToHiragana(text));
  let out = '';
  let i = 0;
  let geminate = false;
  let lastVowel = '';
  while (i < chars.length) {
    const ch = chars[i]!;
    if (ch === 'っ') {
      geminate = true;
      i++;
      continue;
    }
    if (ch === 'ー') {
      // Repeating the vowel keeps the syllable count readable; the long-vowel
      // fold collapses both spellings afterwards.
      out += lastVowel;
      i++;
      continue;
    }
    let romaji: string | undefined;
    if (i + 1 < chars.length) {
      romaji = KANA_DIGRAPH[ch + chars[i + 1]!];
    }
    if (romaji !== undefined) {
      i += 2;
    } else {
      romaji = KANA_SINGLE[ch];
      i += 1;
    }
    if (romaji === undefined) {
      geminate = false;
      out += ch;
      lastVowel = '';
      continue;
    }
    if (geminate) {
      out += romaji.startsWith('ch') ? 't' : romaji[0]!;
      geminate = false;
    }
    out += romaji;
    const end = romaji[romaji.length - 1]!;
    lastVowel = 'aeiou'.includes(end) ? end : '';
  }
  return out;
}

// ═══════════════════════════════════════════════════════════════
// Korean — Revised Romanization from Hangul jamo
// ═══════════════════════════════════════════════════════════════

/** 19 initial consonants (초성), in Unicode order. */
const HANGUL_INITIAL: readonly string[] = [
  'g',
  'kk',
  'n',
  'd',
  'tt',
  'r',
  'm',
  'b',
  'pp',
  's',
  'ss',
  '',
  'j',
  'jj',
  'ch',
  'k',
  't',
  'p',
  'h',
];

/** 21 medials (중성), in Unicode order. */
const HANGUL_MEDIAL: readonly string[] = [
  'a',
  'ae',
  'ya',
  'yae',
  'eo',
  'e',
  'yeo',
  'ye',
  'o',
  'wa',
  'wae',
  'oe',
  'yo',
  'u',
  'wo',
  'we',
  'wi',
  'yu',
  'eu',
  'ui',
  'i',
];

/** 28 finals (종성), in Unicode order. */
const HANGUL_FINAL: readonly string[] = [
  '',
  'ㄱ',
  'ㄲ',
  'ㄳ',
  'ㄴ',
  'ㄵ',
  'ㄶ',
  'ㄷ',
  'ㄹ',
  'ㄺ',
  'ㄻ',
  'ㄼ',
  'ㄽ',
  'ㄾ',
  'ㄿ',
  'ㅀ',
  'ㅁ',
  'ㅂ',
  'ㅄ',
  'ㅅ',
  'ㅆ',
  'ㅇ',
  'ㅈ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ',
];

/** Representative sound of a final consonant before a consonant or pause. */
const FINAL_SOUND: readonly string[] = [
  '',
  'k',
  'k',
  'k',
  'n',
  'n',
  'n',
  't',
  'l',
  'k',
  'm',
  'l',
  'l',
  'l',
  'p',
  'l',
  'm',
  'p',
  'p',
  't',
  't',
  'ng',
  't',
  't',
  'k',
  't',
  'p',
  't',
];

/** Double finals: [final kept on this syllable, onset moved to the next]. */
const COMPOUND_LIAISON: Readonly<Record<string, readonly [string, string]>> = {
  ㄳ: ['k', 's'],
  ㄵ: ['n', 'j'],
  ㄶ: ['n', ''],
  ㄺ: ['l', 'g'],
  ㄻ: ['l', 'm'],
  ㄼ: ['l', 'b'],
  ㄽ: ['l', 's'],
  ㄾ: ['l', 't'],
  ㄿ: ['l', 'p'],
  ㅀ: ['', 'r'],
  ㅄ: ['p', 's'],
};

/** Next onset index → aspirated sound after a final `ㅎ`. */
const ASPIRATED_ONSET: Readonly<Record<number, string>> = {
  0: 'k', // ㄱ + ㅎ → ㅋ
  3: 't', // ㄷ + ㅎ → ㅌ
  9: 'ss', // ㅅ + ㅎ → ㅆ
  12: 'ch', // ㅈ + ㅎ → ㅊ
};

interface HangulSyllable {
  readonly initial: number;
  readonly medial: number;
  readonly final: number;
}

/** Decompose a composed Hangul syllable into its jamo indices. */
function decomposeSyllable(ch: string): HangulSyllable | undefined {
  const code = ch.codePointAt(0);
  if (code === undefined || code < 0xac00 || code > 0xd7a3) return undefined;
  const offset = code - 0xac00;
  return {
    initial: Math.floor(offset / 588),
    medial: Math.floor((offset % 588) / 28),
    final: offset % 28,
  };
}

/**
 * Romanise one run of Hangul syllables with Revised Romanization sandhi.
 *
 * Sandhi rules that change a name's spelling are applied: liaison of a final
 * consonant into a following vowel onset, neutralisation before a consonant,
 * `ㅎ` + `ㄱ/ㄷ/ㅈ/ㅅ` aspiration, and `ㄹ` + `ㄹ` → `ll`. The remaining
 * morphophonemic rules (tensification, palatalisation) do not affect the
 * syllable-level spelling of most names and are intentionally out of scope.
 */
function romanizeHangulRun(syllables: readonly HangulSyllable[]): string[] {
  const onsets: (string | undefined)[] = [];
  const finals: string[] = [];
  for (let k = 0; k < syllables.length; k++) {
    const cur = syllables[k]!;
    const finalJamo = HANGUL_FINAL[cur.final]!;
    let finalPiece = FINAL_SOUND[cur.final]!;
    let nextOnset: string | undefined;

    const next = syllables[k + 1];
    if (cur.final !== 0 && next !== undefined) {
      const nextInitial = next.initial;
      if (nextInitial === 11) {
        // Vowel onset (ㅇ). Simple finals stay on their syllable: Korean
        // personal names are romanised syllable by syllable (박연우 → Bak
        // Yeonu, not Ba Gyeonu) and inserted spaces must not change the
        // reading. Moving the consonant would also split a hyphenated romaji
        // given name differently from its Hangul spelling. Silent ㅎ and
        // compound finals (앉아 → anja) keep their phonological form.
        if (finalJamo === 'ㅎ') {
          finalPiece = '';
        } else if (finalJamo === 'ㅇ') {
          // ㅇ stays as ng and does not move to the next onset.
        } else if (finalJamo === 'ㄶ') {
          finalPiece = 'n';
        } else if (finalJamo === 'ㅀ') {
          finalPiece = '';
          nextOnset = 'r';
        } else if (finalJamo in COMPOUND_LIAISON) {
          const [keep, move] = COMPOUND_LIAISON[finalJamo]!;
          finalPiece = keep;
          nextOnset = move;
        }
      } else {
        // Consonant onset: neutralisation plus the ㅎ aspiration cases.
        const aspirated = ASPIRATED_ONSET[nextInitial];
        if (aspirated !== undefined) {
          if (finalJamo === 'ㅎ') {
            finalPiece = '';
            nextOnset = aspirated;
          } else if (finalJamo === 'ㄶ') {
            finalPiece = 'n';
            nextOnset = aspirated;
          } else if (finalJamo === 'ㅀ') {
            finalPiece = 'l';
            nextOnset = aspirated;
          }
        } else if (finalJamo === 'ㄹ' && nextInitial === 5) {
          // ㄹ + ㄹ → ll (물류 → mullyu).
          nextOnset = 'l';
        }
      }
    }

    finals.push(finalPiece);
    if (nextOnset !== undefined) onsets[k + 1] = nextOnset;
  }

  const result: string[] = [];
  for (let k = 0; k < syllables.length; k++) {
    const cur = syllables[k]!;
    const onset = onsets[k] ?? HANGUL_INITIAL[cur.initial]!;
    result.push(`${onset}${HANGUL_MEDIAL[cur.medial]!}${finals[k]!}`);
  }
  return result;
}

/**
 * Romanise every Hangul syllable run in the text, leaving other characters in
 * place. Syllables are separated by single spaces so each one is a phonetic
 * unit, matching how Hanzi readings are compared per character.
 */
export function romanizeHangul(text: string): string {
  const chars = Array.from(text);
  let out = '';
  let i = 0;
  while (i < chars.length) {
    const syllable = decomposeSyllable(chars[i]!);
    if (syllable === undefined) {
      out += chars[i]!;
      i++;
      continue;
    }
    const run: HangulSyllable[] = [];
    while (i < chars.length) {
      const next = decomposeSyllable(chars[i]!);
      if (next === undefined) break;
      run.push(next);
      i++;
    }
    const romanized = romanizeHangulRun(run).join(' ');
    // Keep the romanised syllables separate from adjacent Latin text.
    const needsLeadingSpace = out !== '' && !/[\s]$/.test(out) && /[a-z0-9]$/.test(out);
    out += (needsLeadingSpace ? ' ' : '') + romanized;
  }
  return out;
}

/**
 * Conventional Korean romanisation spellings mapped to Revised Romanization.
 *
 * Passport spellings predate the 2000 system: 김 is usually `Kim`, not `Gim`,
 * 이 is `Lee`, 박 is `Park`, 최 is `Choi`, 정 is `Jung`. The map covers the
 * common surname and given-name syllables whose conventional spelling differs
 * from the algorithmic output, so both spellings reach the same key. Entries
 * are lowercase word tokens.
 */
const KOREAN_ROMAN_VARIANTS: Readonly<Record<string, string>> = {
  kim: 'gim',
  gim: 'gim',
  lee: 'i',
  yi: 'i',
  rhee: 'i',
  park: 'bak',
  bak: 'bak',
  choi: 'choe',
  choe: 'choe',
  jung: 'jeong',
  jeong: 'jeong',
  cheong: 'jeong',
  kang: 'gang',
  gang: 'gang',
  cho: 'jo',
  jo: 'jo',
  yoon: 'yun',
  oh: 'o',
  ko: 'go',
  lim: 'im',
  noh: 'no',
  yun: 'yun',
  shin: 'sin',
  sin: 'sin',
  kwon: 'gwon',
  gwon: 'gwon',
  ahn: 'an',
  an: 'an',
  yoo: 'yu',
  yu: 'yu',
  hyun: 'hyeon',
  hyeon: 'hyeon',
  kyung: 'gyeong',
  gyeong: 'gyeong',
  sung: 'seong',
  seong: 'seong',
  young: 'yeong',
  yeong: 'yeong',
  hee: 'hui',
  hui: 'hui',
  heui: 'hui',
  hoon: 'hun',
  hun: 'hun',
  moon: 'mun',
  mun: 'mun',
  woo: 'u',
  chul: 'cheol',
  cheol: 'cheol',
  soo: 'su',
  joo: 'ju',
  joon: 'jun',
  hyuk: 'hyeok',
  hyeok: 'hyeok',
  suk: 'seok',
  seok: 'seok',
};

/** Rewrite Latin word tokens through the Korean spelling-variant table. */
export function canonicalizeKoreanLatin(text: string): string {
  return text.replace(/[a-z0-9]+/gi, (token) => {
    const lower = token.toLowerCase();
    return KOREAN_ROMAN_VARIANTS[lower] ?? lower;
  });
}

/** Precomposed vowel letters with a macron (Hepburn long vowels). */
const MACRON_FOLD: Readonly<Record<string, string>> = {
  ā: 'a',
  ē: 'e',
  ī: 'i',
  ō: 'o',
  ū: 'u',
};

/**
 * Collapse Japanese long-vowel spellings to one canonical form.
 *
 * `Tōkyō` (macron), `Toukyou` (wāpuro) and `Tokyo` all reduce to `tokyo`;
 * `コーポレーション` romanises to `kooporeeshon` and folds to `koporeshon`,
 * which matches the macron spelling `Kōporēshon`. Runs are folded repeatedly
 * because collapsing one pair can expose another (`oouu` → `ou` → `o`).
 */
export function foldJapaneseLongVowels(text: string): string {
  let out = text.replace(/[\u0304]/g, '').replace(/[āēīōū]/g, (ch) => MACRON_FOLD[ch]!);
  for (let pass = 0; pass < 3; pass++) {
    const next = out.replace(/ou|oo|uu|aa|ii|ee/g, (run) => run[0]!);
    if (next === out) break;
    out = next;
  }
  return out;
}

/**
 * Transliterate kana and Hangul to lowercase Latin while preserving the rest.
 *
 * Hanzi is left for the pinyin table; Latin accented letters lose their marks
 * unless the text carries kana (whose voiced marks are semantic and must
 * survive). This is the shared script bridge used by the phonetic scorer and
 * by the `cjk_romanize` blocking transform.
 */
export function transliterateKanaHangul(text: string): string {
  const kanaPresent = hasKana(text);
  let folded = '';
  for (const ch of text.normalize('NFKC')) {
    const cp = ch.codePointAt(0)!;
    const isHangulSyllable = cp >= 0xac00 && cp <= 0xd7a3;
    const isKana = isKanaChar(ch);
    // Voiced kana (が, ば, ぱ) carry their distinction in a combining mark; a
    // blanket NFKD + mark strip turned が into か and ぱ into は. When the text
    // contains kana the whole string skips mark stripping, matching the SQL
    // tokenizer's `CASE WHEN kana THEN raw ELSE strip_accents(raw)` rule.
    folded +=
      isHangulSyllable || isKana || kanaPresent ? ch : ch.normalize('NFKD').replace(COMBINING, '');
  }
  const lowered = traditionalToSimplified(folded.toLowerCase());
  const romanized = romanizeHangul(romanizeKana(katakanaToHiragana(lowered)));
  return romanized;
}

/** Script context flags that decide which Latin spellings need folding. */
export interface TransliterationFolds {
  readonly japanese: boolean;
  readonly korean: boolean;
}

/**
 * Transliterate kana/Hangul and fold Latin spellings into the same canonical
 * key.
 *
 * Korean surname and given-name variants (`Kim` → `gim`, `Young-hee` →
 * `yeong hui`) are rewritten on the *source* text before transliteration, so
 * only ASCII tokens the user actually wrote are touched: romanised Hangul
 * syllables like `cheong` (청) must stay `cheong`, not be rewritten to `jeong`
 * by the 정 spelling rule, and Japanese `ko` must not become the Korean 고 `go`.
 * Japanese long vowels are folded before and after romanisation for the same
 * reason: macrons on Latin input and `ー`/`ou` runs in kana output both have to
 * reach `tokyo`.
 */
export function transliterateKanaHangulFolded(text: string, folds: TransliterationFolds): string {
  let source = text;
  if (folds.korean) source = canonicalizeKoreanLatin(source);
  if (folds.japanese) source = foldJapaneseLongVowels(source);
  let romanized = transliterateKanaHangul(source);
  if (folds.japanese) romanized = foldJapaneseLongVowels(romanized);
  return romanized;
}

/**
 * Compact blocking key for Japanese/Korean script variants.
 *
 * The phonetic scorer compares two values; blocking needs one string that is
 * identical across scripts and spacing conventions. This folds case, fullwidth
 * forms, Traditional Chinese, kana and Hangul, canonicalises Korean surname
 * spellings and Japanese long vowels, and drops every separator so
 * `Minato Denki`, `ミナトデンキ` and `MinatoDenki` produce `minatodenki`.
 */
export function cjkRomanizeKey(text: string): string {
  // Blocking keys are computed one record at a time, so each side canonicalises
  // without knowing what it will be paired with. Korean surname spellings fold
  // unconditionally on the Latin source; the Japanese long-vowel fold runs only
  // when the value carries kana, because `Seoul` itself contains `ou` and
  // folding it to `seol` would split it from the Hangul record's key. Latin
  // macrons (`Tōkyō`) already lose their mark in the NFKD fold, so they match
  // the kana key without the long-vowel pass.
  const folded = transliterateKanaHangulFolded(text, {
    japanese: hasKana(text),
    korean: true,
  });
  return folded.replace(/[^\p{L}\p{N}]+/gu, '');
}
