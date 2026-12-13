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
 * Area codes of the mainland numbering plan, written with their trunk prefix.
 *
 * Two-digit codes belong to the municipalities and the regional centres; the
 * three-digit codes cover the provincial capitals and the prefecture cities.
 * A number whose prefix is not in this table is not treated as Chinese:
 * guessing a country is worse than returning the national form the document
 * wrote (a Manchester number `0161 555 0134` was once rewritten as `+86…`).
 *
 * Grouped by province so the table can be audited against the plan; entries are
 * kept as one string per group to stay readable.
 */
const MAINLAND_AREA_CODES: ReadonlySet<string> = new Set(
  [
    // Municipalities and regional centres (two-digit codes).
    '010 020 021 022 023 024 025 027 028 029',
    // Hebei, Shanxi, Inner Mongolia.
    '0310 0311 0312 0313 0314 0315 0316 0317 0318 0319',
    '0349 0350 0351 0352 0353 0354 0355 0356 0357 0358 0359',
    '0470 0471 0472 0473 0474 0475 0476 0477 0478 0479',
    '0482 0483',
    // Liaoning, Jilin, Heilongjiang.
    '0410 0411 0412 0413 0414 0415 0416 0417 0418 0419',
    '0421 0427 0429 0431 0432 0433 0434 0435 0436 0437',
    '0438 0439 0451 0452 0453 0454 0455 0456 0457 0458',
    '0459 0464 0467 0468 0469',
    // Jiangsu, Zhejiang, Anhui, Fujian, Jiangxi, Shandong.
    '0510 0511 0512 0513 0514 0515 0516 0517 0518 0519',
    '0523 0527 0570 0571 0572 0573 0574 0575 0576 0577',
    '0578 0579 0580 0550 0551 0552 0553 0554 0555 0556',
    '0557 0558 0559 0561 0562 0563 0564 0566 0591 0592',
    '0593 0594 0595 0596 0597 0598 0599 0790 0791 0792',
    '0793 0794 0795 0796 0797 0798 0799',
    '0530 0531 0532 0533 0534 0535 0536 0537 0538 0539',
    '0543 0546 0631 0632 0633 0635',
    // Henan, Hubei, Hunan.
    '0370 0371 0372 0373 0374 0375 0376 0377 0379 0391',
    '0392 0393 0394 0395 0396 0398 0710 0711 0712 0713',
    '0714 0715 0716 0717 0718 0719 0722 0724 0728',
    '0730 0731 0732 0734 0735 0736 0737 0738 0739 0743',
    '0744 0745 0746',
    // Guangdong, Guangxi, Hainan.
    '0660 0662 0663 0668 0750 0751 0752 0753 0754 0755',
    '0756 0757 0758 0759 0760 0762 0763 0766 0768 0769',
    '0770 0771 0772 0773 0774 0775 0776 0777 0778 0779',
    '0890 0898 0899',
    // Sichuan, Guizhou, Yunnan, Tibet.
    '0812 0813 0816 0817 0818 0825 0826 0827 0830 0831',
    '0832 0833 0834 0835 0836 0837 0838 0839 0851 0852',
    '0853 0854 0855 0856 0857 0858 0859 0870 0871 0872',
    '0873 0874 0875 0876 0877 0878 0879 0881 0883 0886',
    '0887 0888 0891 0892 0893 0894 0895 0896 0897',
    // Shaanxi, Gansu, Ningxia, Qinghai, Xinjiang.
    '0910 0911 0912 0913 0914 0915 0916 0917 0919 0930',
    '0931 0932 0933 0934 0935 0936 0937 0938 0939 0941',
    '0943 0951 0952 0953 0954 0955 0971 0972 0973 0974',
    '0975 0976 0977 0901 0902 0903 0906 0908 0909 0990',
    '0991 0992 0993 0994 0995 0996 0997 0998 0999',
  ].flatMap((group) => group.split(' ')),
);

/** True when `code` (with its leading zero) belongs to the mainland plan. */
function isMainlandAreaCode(code: string): boolean {
  return MAINLAND_AREA_CODES.has(code);
}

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
  // Mainland landline with area code: 0XX-XXXXXXXX.
  //
  // The area code must actually be one: a UK number such as 0161 555 0134 has
  // the same shape as a Chinese landline (leading 0, eleven digits) and used to
  // be rewritten as +861615550134, inventing a country that was never stated.
  // Numbers outside the Chinese plan stay national, which is what the document
  // said.
  // Try the three-digit code first, then the two-digit one: anchoring on
  // `^(0\d{3}|0\d{2})` takes four characters whenever it can, so `0108…`
  // (Beijing) never matched `010` and lost its country code entirely. The plan
  // itself is unambiguous, so consult the table rather than the digit count.
  const longCode = digits.slice(0, 4);
  const shortCode = digits.slice(0, 3);
  const areaCode = isMainlandAreaCode(longCode)
    ? longCode
    : isMainlandAreaCode(shortCode)
      ? shortCode
      : undefined;
  if (areaCode !== undefined && digits.length >= 10 && digits.length <= 12) {
    const national = digits.slice(1);
    return { e164: `+86${national}`, digits: national, extension, kind: 'landline' };
  }
  // Leading-zero numbers outside the mainland plan: national form, no inferred
  // country. Guessing here is what turned a Manchester number into a Chinese
  // one.
  if (/^0\d{9,11}$/.test(digits)) {
    return { e164: null, digits, extension, kind: 'landline' };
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
