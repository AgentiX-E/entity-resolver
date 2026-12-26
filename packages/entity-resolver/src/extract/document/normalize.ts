import {
  collapseWhitespace,
  isWhitespaceChar,
  trimLeadingSet,
  trimTrailingSet,
  trimTrailingWhere,
} from './text-scan.js';
/**
 * Value normalization.
 *
 * Normalization is where most extraction systems quietly lose accuracy: a
 * phone captured as `138 0013 8000` and a gold label of `+8613800138000` are
 * the same entity but score as a miss. The rule used here is narrow on
 * purpose — a normalizer may remove ambiguity the document already resolved,
 * and must never add a fact the document did not state. Every normalizer is
 * deterministic, validated (checksums, calendar validity), and returns null
 * rather than a plausible-looking guess.
 */

import { daysInMonth } from '../normalization/calendar-days.js';

/** Phone number classification used for confidence weighting. */
export type PhoneKind = 'mobile' | 'landline' | 'service' | 'international' | 'unknown';

export interface NormalizedPhone {
  /** E.164 form when the country is stated or unmistakable, otherwise null. */
  readonly e164: string | null;
  readonly digits: string;
  readonly extension: string | null;
  readonly kind: PhoneKind;
}

export interface PhoneNormalizeOptions {
  /**
   * ISO 3166-1 alpha-2 region to assume for numbers written without a country
   * code. Omitted by default: the caller knows its data, the document does not.
   */
  readonly defaultCountry?: string;
}

const PHONE_EXTENSION_MARKERS = ['extension', 'ext.', 'ext', 'x', '转', '分机'];

/**
 * Locate a trailing phone extension marker (`ext 12`, `x12`, `转 12`, ...)
 * without a backtracking regex: trim trailing whitespace, read up to six
 * trailing digits, unwrap optional whitespace and colon, then match a marker.
 */
function findPhoneExtensionEnd(text: string): { index: number; digits: string } | null {
  const lowered = text.toLowerCase();
  let end = text.length;
  while (end > 0 && isWhitespaceChar(text[end - 1]!)) end--;
  let digitStart = end;
  while (
    digitStart > 0 &&
    end - digitStart < 6 &&
    text[digitStart - 1]! >= '0' &&
    text[digitStart - 1]! <= '9'
  ) {
    digitStart--;
  }
  if (digitStart === end) return null;
  if (digitStart > 0 && text[digitStart - 1]! >= '0' && text[digitStart - 1]! <= '9') return null;
  let cursor = digitStart;
  while (cursor > 0 && isWhitespaceChar(text[cursor - 1]!)) cursor--;
  if (cursor > 0 && (text[cursor - 1] === ':' || text[cursor - 1] === '：')) cursor--;
  while (cursor > 0 && isWhitespaceChar(text[cursor - 1]!)) cursor--;
  for (const marker of PHONE_EXTENSION_MARKERS) {
    if (cursor >= marker.length && lowered.slice(cursor - marker.length, cursor) === marker) {
      return { index: cursor - marker.length, digits: text.slice(digitStart, end) };
    }
  }
  return null;
}

/**
 * Allocated mainland mobile prefixes.
 *
 * An eleven-digit run starting with `1` is ambiguous: `139 5718 6620` is a
 * mainland mobile, `1 415 555 0142` is a North American number whose trunk
 * prefix was written out. The allocation plan settles it — `139` is assigned
 * to China Mobile, `141` is assigned to nobody — so the table is consulted
 * instead of the digit count.
 */
const CN_MOBILE_PREFIXES: ReadonlySet<string> = new Set(
  [
    '130 131 132 133 134 135 136 137 138 139',
    '145 146 147 148 149',
    '150 151 152 153 155 156 157 158 159',
    '162 165 166 167',
    '170 171 172 173 174 175 176 177 178',
    '180 181 182 183 184 185 186 187 188 189',
    '191 193 195 196 197 198 199',
  ].flatMap((group) => group.split(' ')),
);

/** Countries whose national notation carries a `0` trunk prefix. */
const TRUNK_ZERO_COUNTRIES: ReadonlySet<string> = new Set([
  'AU',
  'BR',
  'CH',
  'CN',
  'DE',
  'ES',
  'FR',
  'GB',
  'ID',
  'IE',
  'IN',
  'IT',
  'JP',
  'KR',
  'MY',
  'NL',
  'NZ',
  'PH',
  'PL',
  'RU',
  'SE',
  'TH',
  'VN',
  'ZA',
]);

/** Calling code per region, limited to the markets the guide documents. */
const CALLING_CODES: Readonly<Record<string, string>> = {
  AE: '971',
  AU: '61',
  BR: '55',
  CA: '1',
  CH: '41',
  CN: '86',
  DE: '49',
  ES: '34',
  FR: '33',
  GB: '44',
  HK: '852',
  ID: '62',
  IE: '353',
  IN: '91',
  IT: '39',
  JP: '81',
  KR: '82',
  MO: '853',
  MX: '52',
  MY: '60',
  NL: '31',
  NZ: '64',
  PH: '63',
  PL: '48',
  RU: '7',
  SA: '966',
  SE: '46',
  SG: '65',
  TH: '66',
  TW: '886',
  US: '1',
  VN: '84',
  ZA: '27',
};

/** E.164 allows at most fifteen digits including the country code. */
const MAX_E164_DIGITS = 15;

/**
 * Mainland service hotlines (400/800) are domestic-only: they carry no
 * international dialable form. A single predicate shared by the no-region and
 * the `defaultCountry` paths keeps every path from inventing a `+86` E.164 for
 * a number the plan says cannot be dialled internationally.
 */
function isMainlandServiceNumber(national: string): boolean {
  return /^(400|800)\d{7}$/.test(national);
}

function international(digits: string, extension: string | null): NormalizedPhone | null {
  if (digits.length < 8 || digits.length > MAX_E164_DIGITS) return null;
  // A `+86` / `0086` number with a mainland shape is a mobile only when its
  // three-digit prefix is actually allocated. Digit shape alone (`1[3-9]`)
  // would label `+86141…` — a prefix assigned to nobody — as a mobile, exactly
  // the guess the bare-86 and defaultCountry paths refuse. Consult the same
  // allocation table so every path agrees on what a mainland mobile is.
  const national = digits.startsWith('86') ? digits.slice(2) : '';
  const isMainlandMobile =
    national.length === 11 &&
    /^1[3-9]\d{9}$/.test(national) &&
    CN_MOBILE_PREFIXES.has(national.slice(0, 3));
  const kind: PhoneKind = isMainlandMobile ? 'mobile' : 'international';
  return { e164: `+${digits}`, digits, extension, kind };
}

/**
 * Rewrite a national number into E.164 using a region the caller supplied.
 *
 * The trunk prefix is removed only where the plan defines one, and the result
 * is length-checked: a caller misconfiguration produces `null`, never a
 * wrongly prefixed number.
 */
function withCountry(
  digits: string,
  country: string,
  extension: string | null,
): NormalizedPhone | null {
  const callingCode = CALLING_CODES[country];
  if (!callingCode) return null;

  // A mainland hotline is domestic-only even when the caller names CN. Attach
  // no country code and classify it as `service`, exactly as the no-region
  // path does — a caller region must not turn a 400/800 hotline into a `+86`
  // landline that cannot be dialled internationally. Checked before E.164 is
  // assembled so no fabricated country code can reach the extractor.
  if (country === 'CN' && isMainlandServiceNumber(digits)) {
    return { e164: null, digits, extension, kind: 'service' };
  }

  let national = digits;
  if (country === 'US' || country === 'CA') {
    if (national.length === 11 && national.startsWith('1')) national = national.slice(1);
    if (national.length !== 10) return null;
  } else if (TRUNK_ZERO_COUNTRIES.has(country) && national.startsWith('0')) {
    national = national.slice(1);
  }
  if (national.length < 6) return null;

  const e164 = `${callingCode}${national}`;
  if (e164.length > MAX_E164_DIGITS) return null;
  // An eleven-digit `1`-prefix under a mainland caller region claims the mobile
  // shape. The allocation plan, not digit shape, decides whether it is a real
  // mobile (ADR-057): the bare and explicit `+`/`00` paths already consult
  // CN_MOBILE_PREFIXES. This path must not be looser. An unallocated prefix is
  // neither a mobile nor a landline — asserting either invents a number the
  // plan says nobody owns — so withhold the class as `unknown`. The E.164 stays:
  // the caller explicitly supplied the country, so `+86` is authorised.
  let kind: PhoneKind = 'landline';
  if (country === 'CN' && /^1[3-9]\d{9}$/.test(national)) {
    kind = CN_MOBILE_PREFIXES.has(national.slice(0, 3)) ? 'mobile' : 'unknown';
  }
  return { e164: `+${e164}`, digits: national, extension, kind };
}

/**
 * Normalize a phone number.
 *
 * Three outcomes, in order of how much the input states:
 *
 *   1. an international prefix (`+`, `00`) fixes the country — E.164;
 *   2. a plan-specific shape that belongs to exactly one country — a mainland
 *      mobile prefix, or a North American `1` + ten digits — is readable as
 *      E.164, because the allocation table proves it;
 *   3. anything else stays national, with the digits exactly as written.
 *
 * The third rule is the important one. `020 7946 0321` is a London number and
 * a syntactically valid Guangzhou number; `0161 555 0134` is Manchester and
 * `0512 6688 7712` is Suzhou. Prefixing `+86` because the shape fits invented a
 * country that no document stated, and made the extracted entity compare
 * unequal to the text it was read from. Callers that know their data pass
 * `defaultCountry` and get E.164 for national numbers too.
 */
export function normalizePhoneValue(
  raw: string,
  options: PhoneNormalizeOptions = {},
): NormalizedPhone {
  let working = raw.normalize('NFKC').trim();
  let extension: string | null = null;

  const extMatch = findPhoneExtensionEnd(working);
  if (extMatch !== null) {
    extension = extMatch.digits;
    working = working.slice(0, extMatch.index);
  }

  const hasPlus = working.trimStart().startsWith('+');
  const digits = working.replace(/\D/g, '');

  if (hasPlus) {
    return international(digits, extension) ?? { e164: null, digits, extension, kind: 'unknown' };
  }
  // `00` is the international access prefix used across most of the world; it
  // is written without a plus sign but means the same thing.
  if (digits.startsWith('00')) {
    const rest = digits.slice(2);
    return (
      international(rest, extension) ?? { e164: null, digits: rest, extension, kind: 'unknown' }
    );
  }

  if (digits.length < 5) {
    return { e164: null, digits, extension, kind: 'unknown' };
  }

  const country = options.defaultCountry?.toUpperCase();
  if (country !== undefined) {
    const regional = withCountry(digits, country, extension);
    if (regional) return regional;
  }

  // Service numbers are not dialable internationally; their digits are all the
  // document can tell us. The same predicate guards the defaultCountry path so
  // the two cannot drift on what a mainland hotline is.
  if (isMainlandServiceNumber(digits)) {
    return { e164: null, digits, extension, kind: 'service' };
  }

  // Mainland mobile: eleven digits whose three-digit prefix is allocated.
  if (
    digits.length === 11 &&
    /^1[3-9]\d{9}$/.test(digits) &&
    CN_MOBILE_PREFIXES.has(digits.slice(0, 3))
  ) {
    return { e164: `+86${digits}`, digits, extension, kind: 'mobile' };
  }

  // A `86` country code written without a plus sign.
  if (digits.length === 13 && digits.startsWith('86')) {
    const rest = digits.slice(2);
    if (/^1[3-9]\d{9}$/.test(rest) && CN_MOBILE_PREFIXES.has(rest.slice(0, 3))) {
      return { e164: `+${digits}`, digits: rest, extension, kind: 'mobile' };
    }
  }

  // North American number with the trunk prefix written out: 1 + NPA + number.
  // The area code may not start with 0 or 1, which is what separates this shape
  // from an unallocated mainland prefix.
  if (digits.length === 11 && /^1[2-9]\d{9}$/.test(digits)) {
    return { e164: `+${digits}`, digits, extension, kind: 'international' };
  }

  // National forms: keep every digit, invent nothing.
  if (/^0\d{8,12}$/.test(digits)) {
    return { e164: null, digits, extension, kind: 'landline' };
  }
  if (/^\d{7,8}$/.test(digits)) {
    return { e164: null, digits, extension, kind: 'landline' };
  }
  return { e164: null, digits, extension, kind: 'unknown' };
}

function isEmailLocalChar(ch: string): boolean {
  return /^[A-Za-z0-9._%+-]$/.test(ch);
}

function isEmailDomainChar(ch: string): boolean {
  return /^[A-Za-z0-9-]$/.test(ch);
}

/** Validate `local@label(.label)+` without a nested-quantifier regex. */
function isValidEmailAddress(value: string): boolean {
  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@') || at === value.length - 1) return false;
  for (let i = 0; i < at; i++) {
    if (!isEmailLocalChar(value[i]!)) return false;
  }
  const labels = value.slice(at + 1).split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (label.length === 0) return false;
    for (const ch of label) {
      if (!isEmailDomainChar(ch)) return false;
    }
  }
  return true;
}

/** Normalize and validate an email address. Returns null when invalid. */
export function normalizeEmailValue(raw: string): string | null {
  const withoutScheme = raw
    .normalize('NFKC')
    .trim()
    .replace(/^mailto:/i, '');
  const cleaned = trimTrailingWhere(
    withoutScheme,
    (ch) => isWhitespaceChar(ch) || ch === ',' || ch === ';',
  ).toLowerCase();
  // The pattern already requires a non-empty label on both sides of every dot,
  // so a leading, trailing or doubled dot can never reach this point. An extra
  // guard here would be unreachable code masquerading as a safety net.
  return isValidEmailAddress(cleaned) ? cleaned : null;
}

/**
 * Titles that close a CJK name — `张三先生`, `李四女士`.
 *
 * These stay a list because Chinese appends the honorific instead of leading
 * with it, and the token that follows a name can only be one of a handful of
 * words before it stops being an honorific and starts being the next sentence.
 */
const CJK_HONORIFICS = ['先生', '女士', '小姐', '同志', '老师', '教授', '博士'];

/**
 * Titles that open a Latin or German name.
 *
 * The dot is optional: a letterhead writes `Dr. Imani Adeyemi` and a referral
 * note writes `Dr Imani Adeyemi`, and both are the same title in front of the
 * same name. Requiring the dot meant the corpus document that opens
 * `Name: Dr Imani Adeyemi` kept the title, which the gold label does not have,
 * so one correct person scored as a false positive *and* a false negative.
 *
 * What separates a title from a name is the space, not the punctuation:
 * `Drake` and `Missy` start with the letters of one and are names.
 */
const TITLE_WORDS = [
  'mr',
  'mrs',
  'ms',
  'mx',
  'miss',
  'dr',
  'prof',
  'sir',
  'madam',
  'rev',
  'herr',
  'frau',
  'dipl\\.-kfm',
  'dipl\\.-kffr',
  'dipl\\.-ing',
  'dipl\\.-phys',
  'dipl\\.-math',
];

/** A title followed by the name it belongs to. */
const TITLE_PREFIX = new RegExp(`^(?:${TITLE_WORDS.join('|')})\\.?[ \\t\\u3000]+`, 'i');

/** A title with nothing behind it, which leaves no name at all. */
const TITLE_ONLY = new RegExp(`^(?:${TITLE_WORDS.join('|')})\\.?$`, 'i');

/** Normalize a person name: strip honorifics, collapse whitespace. */
export function normalizePersonName(raw: string): string {
  let name = raw.normalize('NFKC').trim().replace(/\s+/g, ' ');
  // A German letterhead stacks them — `Herr Dr. Jonas Löffler`, `Prof. Dr.
  // Hans Meier` — so the strip repeats until the string stops changing.
  for (;;) {
    const stripped = name.replace(TITLE_PREFIX, '').trim();
    if (stripped === name) break;
    name = stripped;
  }
  if (TITLE_ONLY.test(name)) return '';
  // Trailing honorific for CJK names ("张三先生")
  for (const honorific of CJK_HONORIFICS) {
    if (name.endsWith(honorific)) {
      name = name.slice(0, -honorific.length).trim();
      break;
    }
  }
  return trimLeadingSet(trimTrailingSet(name, ',;:：-–—'), ',;:：-–—').trim();
}

/**
 * True when a string is a mail domain rather than an organization name.
 *
 * A model reading `alison.reyes@calder-group.com` sometimes answers with the
 * domain. It occurs verbatim in the document, so grounding accepts it, and the
 * field then holds an address fragment where a name belongs. Two labels are not
 * a domain test, but a known top-level label is: the value must also look like
 * `label(.label)+` and end in one.
 */
const ADDRESS_LABEL =
  /^(?:com|net|org|io|ai|co|cn|uk|de|fr|jp|ru|pl|nl|se|ch|es|it|in|br|au|ca|us|me|app|dev|tech|cloud|group)$/;

export function looksLikeMailDomain(value: string): boolean {
  const trimmed = value.trim().toLowerCase();
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(trimmed)) return false;
  const labels = trimmed.split('.');
  const last = labels.at(-1) ?? '';
  return labels.length >= 2 && ADDRESS_LABEL.test(last);
}

/** Shape of a dotted, space-free string: a domain, not a name. */
export function isDomainShaped(value: string): boolean {
  return /^[a-z0-9-]+(?:[.][a-z0-9-]+)+$/i.test(value.trim());
}

/**
 * True when the value is the domain of an address that occurs in the document.
 *
 * The label list above is a guess about the world: it knows `com` and `io` and
 * does not know `design`, so `brightlamp.design` was accepted as an
 * organization name. The document is better evidence than the list. A dotted
 * value that appears immediately after an `@` in the same text is an address
 * fragment whatever its top-level label is, and one that does not is a name the
 * document states.
 */
export function isMailDomainInDocument(value: string, text: string | undefined): boolean {
  if (text === undefined || !isDomainShaped(value)) return false;
  const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`@\\s*${escaped}(?![A-Za-z0-9.-])`, 'i').test(text);
}

/** Normalize an organization name. */
export function normalizeOrganization(raw: string): string {
  const spaced = collapseWhitespace(raw.normalize('NFKC'));
  const out: string[] = [];
  for (let i = 0; i < spaced.length; i++) {
    const ch = spaced[i]!;
    if (ch === '(' || ch === '（') {
      while (out.length > 0 && out[out.length - 1] === ' ') out.pop();
      out.push(' (');
      while (i + 1 < spaced.length && spaced[i + 1] === ' ') i++;
      continue;
    }
    if (ch === ')' || ch === '）') {
      while (out.length > 0 && out[out.length - 1] === ' ') out.pop();
      out.push(') ');
      while (i + 1 < spaced.length && spaced[i + 1] === ' ') i++;
      continue;
    }
    if (',.;:'.includes(ch)) {
      while (out.length > 0 && out[out.length - 1] === ' ') out.pop();
      out.push(ch);
      continue;
    }
    out.push(ch);
  }
  return keepFirstScript(trimTrailingSet(out.join(''), ';；,，。').trim());
}

/** A legal-form suffix at the end of an organization name, as a whole token. */
const LEGAL_SUFFIX_EN =
  /\s+(?:LLC|LLP|Inc\.?|Corp\.?|Corporation|Ltd\.?|Limited|GmbH|PLC|plc|SARL|SAS|PartG|S\.A\.|SA|AB|AS|Co\.)$/;

/**
 * Prefer a letterhead name over its legal form when the page prints both.
 *
 * `GREYSTONE ARCHITECTS` at the top and `Greystone Architects LLP` under the
 * signature are one organization: the letterhead carries the display name and
 * the suffix is the legal form. When the first non-empty line of the document
 * is the candidate's stem, return that stem; otherwise leave the value alone.
 */
export function preferLetterheadName(value: string, text: string | undefined): string {
  if (text === undefined) return value;
  const match = LEGAL_SUFFIX_EN.exec(value);
  if (match === null) return value;
  const stem = value.slice(0, match.index).trim();
  if (stem.length < 2) return value;
  const firstLine =
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? '';
  const fold = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
  return fold(firstLine) === fold(stem) ? stem : value;
}

const CJK_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const LATIN_CHAR = /[A-Za-z]/;

/**
 * The characters that may sit between the two halves of a bilingual name.
 *
 * `Riverside Gardens Management Office / 江畔花园管理处`, `前海衡远资本  HENGYUAN
 * CAPITAL`, `中国银行 Bank of China` — a letterhead writes one organization
 * twice, and the corpus labels the head. Everything in between is a separator,
 * which is what distinguishes a bilingual name from a name that happens to
 * contain a translation in brackets.
 */
const SCRIPT_JOIN = /^[\s/|·—–-]*$/;

/**
 * Keep the half of a bilingual name the document wrote first.
 *
 * A bilingual letterhead writes one organization in two scripts on one line,
 * and the corpus labels the part written first: `前海衡远资本  HENGYUAN CAPITAL`
 * is labelled `前海衡远资本`, and `Riverside Gardens Management Office / 江畔花园
 * 管理处` is labelled `Riverside Gardens Management Office`. Returning both
 * scores as a value the document does not contain — it contains the two halves
 * of one name.
 *
 * The cut is only made when the two halves are separated by whitespace or a
 * separator character. `Acme Robotics (中国)` is one name with a gloss; the
 * bracket already says which part is the name, so the parenthesis is not a
 * join and the value is left alone.
 */
function keepFirstScript(value: string): string {
  let head: 'cjk' | 'latin' | null = null;
  let lastHead = -1;
  for (let index = 0; index < value.length; index++) {
    const char = value[index]!;
    const script: 'cjk' | 'latin' | null = CJK_CHAR.test(char)
      ? 'cjk'
      : LATIN_CHAR.test(char)
        ? 'latin'
        : null;
    if (script === null) continue;
    if (head === null) {
      head = script;
      lastHead = index;
      continue;
    }
    if (script === head) {
      lastHead = index;
      continue;
    }
    if (!SCRIPT_JOIN.test(value.slice(lastHead + 1, index))) return value;
    const kept = value.slice(0, lastHead + 1).trim();
    // Two characters is the shortest name either script can hold; a one-letter
    // head is the article of a name that has not started yet.
    return kept.length >= 2 ? kept : value;
  }
  return value;
}

/** True when two values are one name written in two scripts. */
export function isScriptPair(a: string, b: string): boolean {
  const left = scriptOf(a);
  const right = scriptOf(b);
  return (left === 'cjk' && right === 'latin') || (left === 'latin' && right === 'cjk');
}

/** True when the text between them is nothing but the characters that join them. */
export function isScriptJoin(text: string): boolean {
  return SCRIPT_JOIN.test(text);
}

/** Which writing system a value is written in. */
function scriptOf(value: string): 'cjk' | 'latin' | 'mixed' | 'none' {
  let cjk = false;
  let latin = false;
  for (const char of value) {
    if (CJK_CHAR.test(char)) cjk = true;
    else if (LATIN_CHAR.test(char)) latin = true;
  }
  if (cjk && latin) return 'mixed';
  if (cjk) return 'cjk';
  return latin ? 'latin' : 'none';
}

const ROLE_NICKNAME_PREFIXES: readonly string[] = [
  '客服',
  '前台',
  '销售',
  '行政',
  '人事',
  '财务',
  '技术',
  '运营',
  '市场',
  '售后',
  '设计',
  '项目',
  '产品',
];

const DESK_WORDS: ReadonlySet<string> = new Set([
  ...ROLE_NICKNAME_PREFIXES,
  '采购',
  '物流',
  '法务',
  '研发',
  '品控',
  '质量',
  '生产',
  '仓储',
  // Departments named in the document's own language. `Buchhaltung` in a
  // German invoice is the accounting desk, not the person writing it.
  'buchhaltung',
  'einkauf',
  'finanzen',
  'kundenservice',
  'lager',
  'logistik',
  'personal',
  'produktion',
  'technik',
  'verwaltung',
  'vertrieb',
  'versand',
  'comptabilité',
  'achats',
  'administration',
  'ressources humaines',
  'ventes',
  'contabilidad',
  'compras',
  'recursos humanos',
  'ventas',
  // English internal desks and departments. A bare `Facilities` in a memo
  // header or a `Building manager's office` in a note is neither a job title
  // nor the organization the document is about.
  'accounts',
  'accounting',
  'admin',
  'billing',
  'facilities',
  'facility management',
  'finance',
  'front desk',
  'helpdesk',
  'help desk',
  'hr',
  'human resources',
  'it',
  'legal',
  'logistics',
  'maintenance',
  'operations',
  'payroll',
  'procurement',
  'purchasing',
  'reception',
  'sales',
  'security',
  'support',
]);

/**
 * True when an organization candidate names an internal unit, a desk or a
 * generic office rather than an organization.
 *
 * The pattern layer rejects a Chinese department abbreviation (`园区环保办`),
 * and the model contract already excludes internal departments, but a
 * reasoning model still returned `Facilities` and `Building manager's office`
 * from a memo header and a note. Neither is an organization the document is
 * about: they occur verbatim and pass grounding, so the verifier has to know
 * their shape. A single desk word, a Chinese `…办`/`…办公室`, or a role's
 * possessive office is rejected; a real name carrying a legal form
 * (`Facilities Management Ltd`) is not a desk word and stays.
 */
export function looksLikeInternalUnit(value: string): boolean {
  const trimmed = value.trim();
  if (looksLikeDeskLabel(trimmed)) return true;
  if (/^[\u4e00-\u9fa5]{2,12}(?:办公室|办)$/.test(trimmed)) return true;
  return /^(?:[A-Za-z][A-Za-z'’-]*\s+){0,4}(?:manager|superintendent|landlord|caretaker|supervisor|coordinator)['’]s?\s+office$/i.test(
    trimmed,
  );
}

/**
 * True when a string names a desk or a department rather than a job title.
 *
 * The job-title field excludes generic desk labels (`contact`, `sales desk`)
 * and a department is not a person's role: a chat line's bare `客服` and a
 * letterhead's `采购部` are shapes the verifier used to accept because they
 * occur verbatim. A real title carries a rank or a function (`客服主管`,
 * `渠道经理`, `采购专员`) and is left alone.
 */
export function looksLikeDeskLabel(value: string): boolean {
  const trimmed = value.trim();
  if (DESK_WORDS.has(trimmed) || DESK_WORDS.has(trimmed.toLowerCase())) return true;
  // A Chinese department is `…部/科/室/组/处`, but a lexicalized organization
  // noun ends in the same character: `海港俱乐部` is a five-character club
  // name, not a desk, and treating it as one made the verifier discard the
  // organization the document was about.
  if (/^[\u4e00-\u9fa5]{2,4}(?:部|科|室|组|处)$/.test(trimmed)) {
    if (!trimmed.endsWith('俱乐部')) return true;
  }
  return /^(?:[A-Za-z][A-Za-z &/'-]*\s)?(?:contact|desk|department)$/i.test(trimmed);
}

/**
 * True when a CJK string is a workplace nickname (`客服小周`) rather than a
 * full name. The field asks for a full name; a desk word followed by 小 or 老
 * and one character is how a colleague is addressed, not how a person is
 * named on a record.
 */
export function looksLikeRoleNickname(value: string): boolean {
  // `小周` on its own is the same nickname without the desk word in front; a
  // two-character Chinese name is otherwise a valid full name, so the prefix
  // character is the whole signal.
  if (/^[小老阿][\u4e00-\u9fa5]$/.test(value)) return true;
  if (!/^[\u4e00-\u9fa5]{3,4}$/.test(value)) return false;
  const prefix = ROLE_NICKNAME_PREFIXES.find((word) => value.startsWith(word));
  if (prefix === undefined) return false;
  const rest = value.slice(prefix.length);
  return rest.length === 2 && /^[小老阿][\u4e00-\u9fa5]$/.test(rest);
}

/**
 * True when the document wrote only part of a number.
 *
 * `138****1234` is the shape of a phone number with four digits withheld. The
 * digits that survive are not a number, and reporting them states something the
 * document never said — the normalizer's own rule is that it may remove
 * ambiguity the document resolved, never add a fact it did not state. A mask is
 * the document saying "unknown", so the field is absent rather than truncated.
 */
export function looksMasked(value: string): boolean {
  return /[*×✕•]|#{2,}|[Xx]{2,}/.test(value);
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
  // Positions 7-14 encode a real YYYYMMDD birth date. A checksum-valid body
  // carrying an impossible date (month 13, 30 February, ...) is not a resident
  // identity number and must not be extracted as one. buildIso is the single
  // calendar gate shared by every numeric-date path in this module, so the ID
  // validator cannot drift from the date normalizer's notion of a real day.
  if (
    buildIso(Number(code.slice(6, 10)), Number(code.slice(10, 12)), Number(code.slice(12, 14))) ===
    null
  ) {
    return false;
  }
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    sum += Number(code[i]) * CN_ID_WEIGHTS[i]!;
  }
  const expected = CN_ID_CHECK[sum % 11];
  return expected !== undefined && code[17] === expected;
}

/**
 * Characters that separate the parts of a value without identifying it.
 *
 * A document writes `14 rue des Lilas` and `750 20 Paris` on two lines; a model
 * reports `14 rue des Lilas, 750 20 Paris` on one. One comma apart, and the
 * pipeline called it an invention while the scorer — which has always erased
 * these characters before comparing two spellings — called it a match. Two
 * rulers, two verdicts, and only one of them was ever right: the pipeline's
 * extraction is graded by the scorer, so the two must agree on what "the same
 * value" means.
 *
 * The set is exactly the scorer's, minus nothing, because a character that one
 * side erases and the other does not is a disagreement about identity.
 */
const SEPARATOR_RUN = /[\s\u3000.,;:：；，。、()（）[\]【】"'`\-–—_/\\]+/g;
const SEPARATOR_CHAR = /^[\s\u3000.,;:：；，。、()（）[\]【】"'`\-–—_/\\]$/;

/** True for a character that groups or separates, and never identifies. */
export function isValueSeparator(ch: string): boolean {
  return SEPARATOR_CHAR.test(ch);
}

/**
 * Identity form of a value: what two spellings of it have in common.
 *
 * Case, width and separators are erased; no other character is. A wrong digit
 * or a wrong letter still separates two values, which is what keeps this from
 * being a fuzzy match.
 */
export function canonicalForm(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(SEPARATOR_RUN, '');
}

/**
 * Key used to collapse duplicates, and the reason it is narrower than
 * {@link canonicalForm}.
 *
 * Collapsing *deletes* a value, so the equivalence it relies on has to be one
 * the document cannot disagree about: case, width and spacing. `1-3 Main St`
 * and `13 Main St` are two addresses that `canonicalForm` happens to make
 * equal, and deleting one of them because of a hyphen would lose a real
 * address. Admitting a value and deleting a value are not the same act, so
 * they do not use the same key.
 */
export function dedupeKey(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '');
}

/**
 * Dedupe key for a postal address.
 *
 * Lines and commas separate the same address in a model answer and in a
 * pattern candidate (`14 rue des Lilas\n750 20 Paris` versus
 * `14 rue des Lilas, 750 20 Paris`), while a hyphen inside a house number is
 * a digit (`1-3 Main St` is not `13 Main St`). Spaces and commas fold, hyphens
 * stay.
 */
export function addressDedupeKey(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000,]+/g, '');
}
