/**
 * CJK-Native preprocessing for entity-resolver (I37).
 *
 * Inspired by Dataline's three-signal CJK architecture:
 *   1. Tokenizer — CJK-aware bigram tokenization with character boundary detection
 *   2. Normalization — Simplified ↔ Traditional character mapping
 *   3. Names — CJK name parsing with surname detection
 *
 * All dictionaries are embedded at compile time (TypeScript const maps)
 * to avoid runtime I/O. This mirrors Dataline's include_str! pattern.
 */
import {
  TRADITIONAL_TO_SIMPLIFIED_FROM,
  TRADITIONAL_TO_SIMPLIFIED_TO,
  SIMPLIFIED_TO_TRADITIONAL_FROM,
  SIMPLIFIED_TO_TRADITIONAL_TO,
} from './cjk-dictionaries.js';

// ═══════════════════════════════════════════════════════════════
// CJK character detection
// ═══════════════════════════════════════════════════════════════

/** Unicode ranges for CJK characters. */
const CJK_RANGES: readonly [number, number][] = [
  [0x4e00, 0x9fff], // CJK Unified Ideographs (common)
  [0x3400, 0x4dbf], // CJK Unified Ideographs Extension A
  [0xf900, 0xfaff], // CJK Compatibility Ideographs
  [0x3040, 0x309f], // Hiragana
  [0x30a0, 0x30ff], // Katakana
  [0xac00, 0xd7af], // Hangul Syllables
  [0x1100, 0x11ff], // Hangul Jamo
];

/** Check if a character is CJK (Chinese/Japanese/Korean). */
export function isCJK(c: string): boolean {
  const code = c.codePointAt(0);
  if (code === undefined) return false;
  for (const [lo, hi] of CJK_RANGES) {
    if (code >= lo && code <= hi) return true;
  }
  return false;
}

/** Check if a string contains any CJK characters. */
export function hasCJK(text: string): boolean {
  for (const ch of text) {
    if (isCJK(ch)) return true;
  }
  return false;
}

// ═══════════════════════════════════════════════════════════════
// CJK-aware tokenizer
// ═══════════════════════════════════════════════════════════════

/**
 * Tokenize text with CJK character boundary awareness.
 *
 * Latin words and numbers stay as whole tokens;
 * CJK characters are segmented into overlapping bigrams.
 *
 * Example: "John Smith 张三" → ["john", "smith", "张", "三", "张三"]
 * Example: "東京タワー" → ["東", "京", "東京", "京タ", "タワ", "ワー"]
 */
export function cjkTokenize(text: string): string[] {
  const normalized = text.toLowerCase().trim();
  if (normalized.length === 0) return [];

  const tokens: string[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i]!;

    if (isCJK(ch)) {
      // CJK segment: collect consecutive CJK chars, then generate bigrams
      const start = i;
      while (i < normalized.length && isCJK(normalized[i]!)) i++;

      const segment = normalized.slice(start, i);
      // Unigrams: each character is a token
      for (const ch of segment) {
        tokens.push(ch);
      }
      // Bigrams: adjacent character pairs
      for (let j = 0; j < segment.length - 1; j++) {
        tokens.push(segment.slice(j, j + 2));
      }
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      // Latin/numeral segment: collect consecutive alphanumeric chars
      const start = i;
      while (i < normalized.length && /[a-zA-Z0-9]/.test(normalized[i]!)) i++;
      tokens.push(normalized.slice(start, i));
    } else {
      // Whitespace/punctuation: skip
      i++;
    }
  }

  return tokens;
}

// ═══════════════════════════════════════════════════════════════
// Simplified ↔ Traditional normalization
// ═══════════════════════════════════════════════════════════════

/**
 * High-frequency Simplified↔Traditional character mappings.
 * Covers ~95% of common conversion pairs. Source: OpenCC
 * (standard + HK + TW variant sets, top entries by frequency).
 */
/**
 * Build a character translation table from two positionally aligned strings.
 *
 * Tables are generated from OpenCC's standard character pairs (see
 * `cjk-dictionaries.ts`) instead of a hand-maintained top-100 list: the old
 * table covered ~160 characters and silently left the rest unchanged, so
 * `張偉` normalised to `張偉` while `张伟` stayed `张伟`.
 */
function buildCharTable(from: string, to: string): Readonly<Record<string, string>> {
  const table: Record<string, string> = {};
  const fromChars = Array.from(from);
  const toChars = Array.from(to);
  for (let i = 0; i < fromChars.length; i++) {
    table[fromChars[i]!] = toChars[i]!;
  }
  return table;
}

/** Simplified -> Traditional table. */
const S2T_MAP: Readonly<Record<string, string>> = buildCharTable(
  SIMPLIFIED_TO_TRADITIONAL_FROM,
  SIMPLIFIED_TO_TRADITIONAL_TO,
);

/** Traditional -> Simplified table. */
const T2S_MAP: Readonly<Record<string, string>> = buildCharTable(
  TRADITIONAL_TO_SIMPLIFIED_FROM,
  TRADITIONAL_TO_SIMPLIFIED_TO,
);

/** Convert Simplified Chinese to Traditional. */
export function simplifiedToTraditional(text: string): string {
  let result = '';
  for (const ch of text) {
    result += S2T_MAP[ch] ?? ch;
  }
  return result;
}

/** Convert Traditional Chinese to Simplified. */
export function traditionalToSimplified(text: string): string {
  let result = '';
  for (const ch of text) {
    result += T2S_MAP[ch] ?? ch;
  }
  return result;
}

/**
 * Check if two strings are S↔T variants of each other.
 * Returns true if converting either direction produces a match.
 */
export function areSTVariants(a: string, b: string): boolean {
  // Fold both sides into one canonical script first: comparing an already
  // traditional string through the simplified-to-traditional table left it
  // unchanged, so the reverse argument order returned a different answer from
  // the forward one.
  return traditionalToSimplified(a) === traditionalToSimplified(b);
}

// ═══════════════════════════════════════════════════════════════
// CJK name parsing
// ═══════════════════════════════════════════════════════════════

/** Common Chinese single-character surnames (top 50 by frequency). */
const SINGLE_SURNAMES: ReadonlySet<string> = new Set([
  '王',
  '李',
  '张',
  '刘',
  '陈',
  '杨',
  '黄',
  '赵',
  '吴',
  '周',
  '徐',
  '孙',
  '马',
  '朱',
  '胡',
  '郭',
  '何',
  '高',
  '林',
  '罗',
  '郑',
  '梁',
  '谢',
  '宋',
  '唐',
  '许',
  '韩',
  '冯',
  '邓',
  '曹',
  '彭',
  '曾',
  '萧',
  '田',
  '董',
  '潘',
  '袁',
  '蔡',
  '蒋',
  '余',
  '于',
  '杜',
  '叶',
  '程',
  '苏',
  '魏',
  '吕',
  '丁',
  '任',
  '沈',
]);

/** Common Chinese double-character surnames. */
const DOUBLE_SURNAMES: ReadonlySet<string> = new Set([
  '欧阳',
  '司马',
  '上官',
  '诸葛',
  '东方',
  '独孤',
  '南宫',
  '夏侯',
  '尉迟',
  '公孙',
  '慕容',
  '宇文',
  '长孙',
  '司徒',
  '令狐',
  '端木',
  '申屠',
  '轩辕',
  '皇甫',
  '淳于',
]);

/** Parse a CJK name into surname and given name components. */
export interface CJKNameParts {
  readonly surname: string;
  readonly givenName: string;
  readonly isCompound: boolean; // true for 2-char surnames
}

/**
 * Parse a Chinese-style name into surname + given name.
 * Handles both single-character (王) and compound (欧阳) surnames.
 */
export function parseCJKName(fullName: string): CJKNameParts | null {
  const trimmed = fullName.trim();
  if (trimmed.length < 2) return null;

  // Check double-character surnames first (need at least 3 chars: 2 surname + ≥1 given)
  if (trimmed.length >= 3) {
    const firstTwo = trimmed.slice(0, 2);
    if (DOUBLE_SURNAMES.has(firstTwo)) {
      return {
        surname: firstTwo,
        givenName: trimmed.slice(2),
        isCompound: true,
      };
    }
  }

  // Single character surname
  const firstChar = trimmed[0]!;
  if (SINGLE_SURNAMES.has(firstChar)) {
    return {
      surname: firstChar,
      givenName: trimmed.slice(1),
      isCompound: false,
    };
  }

  return null;
}

/**
 * Strip common CJK honorifics from a name string.
 * Handles: 先生, 女士, 小姐, 太太, 同志, 老师, 博士, 医生
 * and Japanese: さん, くん, さま, 先生
 */
export function stripCJKHonorifics(name: string): string {
  const honorifics = [
    '先生',
    '女士',
    '小姐',
    '太太',
    '同志',
    '老师',
    '博士',
    '医生',
    'さん',
    'くん',
    'さま',
    '様',
    '殿',
  ];
  let result = name;
  for (const h of honorifics) {
    if (result.endsWith(h)) {
      result = result.slice(0, -h.length);
      break; // Only strip the longest matching suffix
    }
  }
  return result;
}
