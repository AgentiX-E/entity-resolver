/**
 * Value normalization.
 *
 * Normalization is where most extraction systems quietly lose accuracy: a
 * phone captured as `138 0013 8000` and a gold label of `+8613800138000` are
 * the same entity but score as a miss. Every normalizer here is deterministic,
 * validated (checksums, calendar validity), and returns null rather than a
 * plausible-looking guess.
 */

/** Phone number classification used for confidence weighting. */
export type PhoneKind = 'mobile' | 'landline' | 'service' | 'international' | 'unknown';

export interface NormalizedPhone {
  /** E.164 form when the country could be inferred, otherwise null. */
  readonly e164: string | null;
  readonly digits: string;
  readonly extension: string | null;
  readonly kind: PhoneKind;
}

const PHONE_EXTENSION = /(?:ext\.?|extension|x|转|分机)\s*[:：]?\s*(\d{1,6})\s*$/i;

/**
 * Normalize a phone number.
 *
 * Handles mainland-China mobile and landline formats plus international
 * `+`/`00` prefixes. Service numbers (400/800) are kept as digits only because
 * they are not internationally dialable.
 */
export function normalizePhoneValue(raw: string): NormalizedPhone {
  let working = raw.normalize('NFKC').trim();
  let extension: string | null = null;

  const extMatch = PHONE_EXTENSION.exec(working);
  if (extMatch?.[1]) {
    extension = extMatch[1];
    working = working.slice(0, extMatch.index);
  }

  const hasPlus = working.trimStart().startsWith('+');
  let digits = working.replace(/\D/g, '');

  if (!hasPlus && digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length < 5) {
    return { e164: null, digits, extension, kind: 'unknown' };
  }

  if (hasPlus) {
    if (digits.length >= 8 && digits.length <= 15) {
      return { e164: `+${digits}`, digits, extension, kind: 'international' };
    }
    return { e164: null, digits, extension, kind: 'unknown' };
  }

  // Mainland China mobile: 11 digits, 1[3-9]xxxxxxxxx
  if (digits.length === 11 && /^1[3-9]\d{9}$/.test(digits)) {
    return { e164: `+86${digits}`, digits, extension, kind: 'mobile' };
  }
  // Already prefixed with 86
  if (digits.length === 13 && digits.startsWith('86')) {
    const rest = digits.slice(2);
    if (/^1[3-9]\d{9}$/.test(rest)) {
      return { e164: `+${digits}`, digits: rest, extension, kind: 'mobile' };
    }
  }
  // Service numbers (not dialable internationally)
  if (/^(400|800)\d{7}$/.test(digits)) {
    return { e164: null, digits, extension, kind: 'service' };
  }
  // Mainland landline with area code: 0XX-XXXXXXXX (10-12 digits after strip)
  if (/^0\d{9,11}$/.test(digits)) {
    const national = digits.slice(1);
    return { e164: `+86${national}`, digits: national, extension, kind: 'landline' };
  }
  // Bare 7-8 digit local number: no area code, cannot be made E.164
  if (/^\d{7,8}$/.test(digits)) {
    return { e164: null, digits, extension, kind: 'landline' };
  }
  if (digits.length >= 8 && digits.length <= 15) {
    return { e164: `+${digits}`, digits, extension, kind: 'international' };
  }
  return { e164: null, digits, extension, kind: 'unknown' };
}

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

/** Normalize and validate an email address. Returns null when invalid. */
export function normalizeEmailValue(raw: string): string | null {
  const cleaned = raw
    .normalize('NFKC')
    .trim()
    .replace(/^mailto:/i, '')
    .replace(/[\s,;]+$/g, '')
    .toLowerCase();
  if (!EMAIL_PATTERN.test(cleaned)) return null;
  const [, domain] = cleaned.split('@');
  if (!domain || domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
    return null;
  }
  return cleaned;
}

const HONORIFICS = [
  'mr.',
  'mrs.',
  'ms.',
  'miss',
  'dr.',
  'prof.',
  'sir',
  'madam',
  '先生',
  '女士',
  '小姐',
  '同志',
  '老师',
  '教授',
  '博士',
];

/** Normalize a person name: strip honorifics, collapse whitespace. */
export function normalizePersonName(raw: string): string {
  let name = raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const lower = name.toLowerCase();
  for (const honorific of HONORIFICS) {
    if (lower.startsWith(honorific)) {
      name = name.slice(honorific.length).trim();
      break;
    }
  }
  // Trailing honorific for CJK names ("张三先生")
  for (const honorific of HONORIFICS) {
    if (name.endsWith(honorific)) {
      name = name.slice(0, -honorific.length).trim();
      break;
    }
  }
  return name.replace(/^[,;:：\-–—]+|[,;:：\-–—]+$/g, '').trim();
}

/** Normalize an organization name. */
export function normalizeOrganization(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .replace(/\s*([（(])\s*/g, ' (')
    .replace(/\s*([）)])\s*/g, ') ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/[;；,，。]+$/g, '')
    .trim();
}

function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  if (month === 2 && isLeap) return 29;
  return lengths[month - 1]!;
}

function buildIso(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1000 || year > 2999) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  const pad = (value: number, width: number) => String(value).padStart(width, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

const DATE_PATTERNS: readonly RegExp[] = [
  /(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})/,
  /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/,
];

/**
 * Normalize a date to ISO 8601 (`YYYY-MM-DD`).
 *
 * Only unambiguous formats are accepted; `03/05/2026` is rejected because day
 * and month order cannot be determined without a locale. Invalid calendar
 * dates (e.g. 2026-02-30) return null instead of rolling over.
 */
export function normalizeDateValue(raw: string): string | null {
  const text = raw.normalize('NFKC').trim();
  for (const pattern of DATE_PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return buildIso(year, month, day);
  }
  return null;
}

const USCC_CHARSET = '0123456789ABCDEFGHJKLMNPQRTUWXY';
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28] as const;

/** Validate a Unified Social Credit Code (GB 32100-2015). */
export function isValidUscc(value: string): boolean {
  const code = value.normalize('NFKC').trim().toUpperCase();
  if (code.length !== 18) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const index = USCC_CHARSET.indexOf(code[i]!);
    if (index < 0) return false;
    sum += index * USCC_WEIGHTS[i]!;
  }
  const remainder = sum % 31;
  const check = remainder === 0 ? 0 : 31 - remainder;
  const expected = USCC_CHARSET[check];
  return expected !== undefined && code[17] === expected;
}

const CN_ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2] as const;
const CN_ID_CHECK = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'] as const;

/** Validate a mainland-China 18-digit resident identity number. */
export function isValidCnId(value: string): boolean {
  const code = value.normalize('NFKC').trim().toUpperCase();
  if (code.length !== 18) return false;
  if (!/^\d{17}[\dX]$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    sum += Number(code[i]) * CN_ID_WEIGHTS[i]!;
  }
  const expected = CN_ID_CHECK[sum % 11];
  return expected !== undefined && code[17] === expected;
}
