// Data preprocessing pipeline for entity-resolver.
// Provides Unicode repair (ftfy-equivalent), CJK normalization,
// and field-type-aware cleaning.

import { getFieldString } from '../types/core.js';

// ═══════════════════════════════════════════════════════════════
// Unicode repair — Western confusables + mojibake
// ═══════════════════════════════════════════════════════════════

/** Unicode replacement character. */
const REPLACEMENT_CHAR = '\uFFFD';

/** Common Unicode confusables map (ftfy-inspired). */
const UNICODE_FIXES: Readonly<Record<string, string>> = Object.freeze({
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2013': '-',
  '\u2014': '--',
  '\u00A0': ' ',
  '\u2026': '...',
  '\u00AD': '',
  '\u200B': '',
  '\uFEFF': '',
  '\u2122': '(TM)',
  '\u00AE': '(R)',
});

/** Moji-bake (garbled text) repair patterns. */
const MOJIBAKE_PATTERNS: readonly { pattern: RegExp; replacement: string }[] = [
  { pattern: /Ã©/g, replacement: 'é' },
  { pattern: /Ã¨/g, replacement: 'è' },
  { pattern: /Ã«/g, replacement: 'ë' },
  { pattern: /Ã¼/g, replacement: 'ü' },
  { pattern: /Ã¶/g, replacement: 'ö' },
  { pattern: /Ã¤/g, replacement: 'ä' },
  { pattern: /Ã /g, replacement: 'à' },
  { pattern: /Ã§/g, replacement: 'ç' },
  { pattern: /Ã±/g, replacement: 'ñ' },
  { pattern: /â\u0080\u0099/g, replacement: "'" },
  { pattern: /â\u0080\u009C/g, replacement: '"' },
  { pattern: /â\u0080\u009D/g, replacement: '"' },
  { pattern: /â\u0080\u0093/g, replacement: '-' },
  { pattern: /â\u0080\u0094/g, replacement: '--' },
];

/** Characters to strip for normalization. */
const STRIP_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;

/**
 * Repair common Unicode issues in a string (ftfy-equivalent).
 */
/** Lone surrogates: a high surrogate not followed by a low one, or a low
 *  surrogate without a leading high one. Neither can be encoded as UTF-8, so
 *  they break JSON and SQL round-trips. */
const LONE_SURROGATES = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function repairUnicode(input: string): string {
  let result = input.replaceAll(REPLACEMENT_CHAR, '').replace(LONE_SURROGATES, '');
  for (const { pattern, replacement } of MOJIBAKE_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  for (const [bad, good] of Object.entries(UNICODE_FIXES)) {
    result = result.replaceAll(bad, good);
  }
  return result.replace(STRIP_CHARS, '').trim();
}

// ═══════════════════════════════════════════════════════════════
// CJK Normalization
// ═══════════════════════════════════════════════════════════════

/** Katakana → Hiragana shift (U+30A1–U+30F6 → U+3041–U+3096). */
const KATAKANA_SHIFT = 0x30a1 - 0x3041;

/**
 * Normalize CJK text for entity resolution.
 *
 * Operations (in order):
 * 1. NFKC normalization — folds fullwidth ASCII, fullwidth currency symbols
 *    (U+FFE0–U+FFE6) and the ideographic space (U+3000) onto their ASCII forms
 * 2. Katakana → Hiragana
 * 3. Control-character removal
 *
 * This ensures that:
 * - "Ｍｉｃｒｏｓｏｆｔ" matches "Microsoft"
 * - "株式会社" written in halfwidth matches fullwidth
 * - "コンピュータ" (katakana) matches "こんぴゅーた" (hiragana, after normalization)
 *
 * @param value — string to normalize
 * @returns CJK-normalized string
 */
export function normalizeCJK(value: string): string {
  // NFKC already mapped every fullwidth range, so the only CJK-specific step
  // left is the katakana fold. Iterating code points keeps surrogate pairs
  // (emoji, rare ideographs) intact without manual pairing.
  let mapped = '';
  for (const ch of value.normalize('NFKC')) {
    const cp = ch.codePointAt(0)!;
    mapped += cp >= 0x30a1 && cp <= 0x30f6 ? String.fromCodePoint(cp - KATAKANA_SHIFT) : ch;
  }

  // Strip control characters + trim
  return mapped.replace(STRIP_CHARS, '').trim();
}

// ═══════════════════════════════════════════════════════════════
// Public normalization API
// ═══════════════════════════════════════════════════════════════

/**
 * Normalize a string value for comparison:
 * - Unicode repair (confusables, mojibake)
 * - CJK normalization (NFKC, fullwidth, katakana)
 * - Lowercase + whitespace collapse
 */
export function normalize(value: unknown): string {
  const str = getFieldString({ _v: value }, '_v');
  const repaired = repairUnicode(str);
  const cjkNormalized = normalizeCJK(repaired);
  return cjkNormalized.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Normalize an email address.
 */
export function normalizeEmail(value: unknown): string {
  const str = getFieldString({ _v: value }, '_v').trim().toLowerCase();
  if (!str.includes('@')) return str;
  const [local, domain] = str.split('@') as [string, string];
  const cleanLocal = local.replace(/\./g, '');
  return `${cleanLocal}@${domain}`;
}

/**
 * Normalize a phone number — strip non-digits.
 */
export function normalizePhone(value: unknown): string {
  return getFieldString({ _v: value }, '_v').replace(/\D/g, '');
}

/**
 * Apply preprocessing to a batch of records in-place.
 */
export function preprocessRecords(
  records: Record<string, unknown>[],
  options?: {
    readonly emailFields?: readonly string[];
    readonly phoneFields?: readonly string[];
  },
): void {
  const { emailFields = [], phoneFields = [] } = options ?? {};
  for (const record of records) {
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (typeof value !== 'string') continue;
      if (emailFields.includes(key)) {
        record[key] = normalizeEmail(value);
      } else if (phoneFields.includes(key)) {
        record[key] = normalizePhone(value);
      } else {
        record[key] = normalize(value);
      }
    }
  }
}
