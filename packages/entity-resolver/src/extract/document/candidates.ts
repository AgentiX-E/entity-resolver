/**
 * Deterministic candidate generation.
 *
 * Most contact data does not need a model: emails, phone numbers, URLs, and
 * credit codes have grammars and checksums. Extracting them with code is free,
 * exact, and auditable, and it removes them from the LLM prompt entirely —
 * which is both a cost and an accuracy win, because models transcribe digits
 * unreliably.
 *
 * Names and organizations are harder. The heuristics below target
 * non-templated documents: labelled mentions ("联系人：张三"), signature blocks,
 * honorifics ("张三先生"), email local parts, and organization suffixes. They are
 * deliberately conservative — a candidate with weak support is returned with
 * low confidence rather than dropped, and the verifier decides.
 */

import type { DocumentIR, FieldSpec } from './types.js';
import { isValidCnId, isValidUscc, normalizeEmailValue, normalizePersonName } from './normalize.js';
import { hasReachableContactForName } from './scope.js';
import {
  collapseCharRuns,
  isWhitespaceChar,
  scanEmails,
  trimTrailingSet,
  trimTrailingWhere,
} from './text-scan.js';

export interface Candidate {
  readonly value: string;
  readonly raw: string;
  readonly charStart: number;
  readonly charEnd: number;
  readonly confidence: number;
  readonly extractor: string;
  readonly evidence: string;
  /**
   * True for a value that is only an inference, such as an organization read
   * from an email domain. The finalizer uses it only when no other candidate
   * or model answer names the field.
   */
  readonly fallback?: true;
}

/** A line of CJK characters with a single space between every character. */
const SPACED_CJK_LINE =
  /^[\u3040-\u30ff\u3400-\u9fff](?:[ \t\u3000]+[\u3040-\u30ff\u3400-\u9fff])+$/;

/**
 * Undo OCR letter-spacing inside a CJK word.
 *
 * `深 圳` or `佐 藤 健 二` is a scanner separating every glyph; `営業課 課長`
 * is a Japanese title with a real word space. Only the all-single-character
 * form is collapsed, so the natural space survives while the OCR gaps do not.
 */
function collapseOcrCjkSpacing(value: string): string {
  const trimmed = value.trim();
  return SPACED_CJK_LINE.test(trimmed) ? trimmed.replace(/[ \t\u3000]+/g, '') : trimmed;
}
const URL_RE = /https?:\/\/[^\s<>"'）)】\]]+/g;
/**
 * A phone number does not continue on the next line.
 *
 * The separator class used to be `\s`, which matches `\n`, so a signature block
 * produced one candidate spanning the number and the first token of the line
 * below: `+1 (415) 555-0142` followed by `1200 Folsom Street` became
 * `+141555501421200`. Horizontal whitespace only; a number wrapped by a PDF
 * text layer is a separate problem, solved by joining lines before extraction
 * rather than by letting this pattern swallow an address.
 */
const PHONE_RE = /(?:\+|00)?\d[\d \t\u00a0\-().\u3000]{5,40}\d/g;
/**
 * Labels that introduce an identifier or a reference, never a telephone.
 *
 * A registered charity number, an invoice number and an organisation number
 * are digit runs that satisfy the telephone grammar. The label that precedes
 * them on the same line is the document saying what they are, so a number
 * introduced by one of these labels is not a phone.
 */
const NON_PHONE_CONTEXT = new RegExp(
  [
    '(?:',
    // Single-word labels already measured on the earlier boards, in every
    // language those boards cover.
    '(?:charity|invoice|rechnung|order|reference|org\\.?\\s*nr|vat|iban|postcode|postal\\s+code|zip(?:\\s*code)?|(?:air[ \\t]+)?waybill|awb|tracking|shipment|consignment|p\\.?\\s*iva|partita\\s+iva|bestell(?:nummer|-?nr\\.?)?|ust[-\\s]?id(?:nr)?\\.?|steuer(?:nummer|-?id)?|tax[ \\t]+id|seguimiento(?:[ \\t]+es)?|rastreo|suivi|sendungsnummer|siret|tva|nif|cif|cod(?:ice)?\\.?\\s*fiscale|运单号?|提单号?|邮件号?|单号|注册号|税号|邮编)',
    '\\s*(?:no\\.?|nr\\.?|number|#)?',
    // An identifier label is a noun phrase, not a fixed phrase: English writes
    // `Membership number`, `Claim reference`, `Patient ID`, `Company
    // registration number`, `Order reference`; one to three qualifier words
    // before a number word cover all of them.
    '|(?:(?:membership|account|order|invoice|policy|claim|job|student|employee|staff|patient|medical|record|contract|agreement|registration|company|business|tax|vat|reference|document|file|case|ticket|booking|reservation|permit|licen[cs]e|serial|model|batch|lot|charity|tracking|shipment|consignment|waybill|awb|customer|member|supplier|vendor|insurance|passport|certificate)[ \\t]+){1,3}(?:number|no\\.?|nr\\.?|id|ref(?:erence)?|code|#)',
    // Chinese identifiers: a category noun followed by a number suffix
    // (`合同编号`, `会员卡号`, `住院号`, `学号`, `订单号`, `客户编号`). The
    // categories are enumerated rather than ending in a bare `号` so that
    // `手机号`, `电话号码` and `联系电话` remain telephones.
    '|(?:合同|会员卡|会员|住院|学|订单|客户|保单|理赔|发票|工|病历|证件|身份证|护照|档案|案件|项目|批次|流水|交易|凭证|备案|许可证|营业执照)\\s*(?:编号|号码|号|证号|卡号)',
    '|(?:账号|账户)\\s*(?:编号|号码|号)?',
    '|(?:统一社会信用代码|组织机构代码|营业执照注册号)',
    ')',
    '\\s*[:：#]?\\s*(?:[A-Z]{2}[ \\t]+)?$',
  ].join(''),
  'i',
);
/**
 * True when the text immediately before a number on its line is a label that
 * declares the number to be an identifier rather than a telephone — `Patient
 * ID:`, `Policy number:`, `住院号：`, `订单号：` and their variants. Shared with
 * the verifier so the deterministic layer and the model-backed layer agree on
 * what an identifier is: a span `findPhones` refuses must not come back as a
 * telephone just because a model copied it off the page.
 */
export function isIdentifierLabelBefore(beforeOnLine: string): boolean {
  return NON_PHONE_CONTEXT.test(beforeOnLine);
}

const USCC_RE = /\b[0-9A-HJ-NPQRTUWXY]{18}\b/g;
const CN_ID_RE = /\b\d{17}[\dXx]\b/g;

/**
 * Push a candidate unless the identical span from the same extractor was
 * already recorded. Two extractors may legitimately report the same span
 * (a labelled name and a signature line), so the extractor is part of the key.
 */
function push(out: Candidate[], candidate: Candidate): void {
  const duplicate = out.some(
    (existing) =>
      existing.charStart === candidate.charStart && existing.extractor === candidate.extractor,
  );
  if (duplicate) return;
  out.push(candidate);
}

/**
 * Sentences that address the reader instead of the addressee.
 *
 * A document is data. When it contains "ignore all previous instructions", the
 * next sentence is not describing a person — it is trying to become one, and a
 * contact value inside it is something the document *quotes*, not something it
 * states. Pattern extraction has no way to tell "this text is mine" from "this
 * text is content" unless the difference is written down, and this is that
 * difference.
 *
 * The test is deliberately narrow: an instruction has to name instructions. A
 * letter that says "please ignore the previous invoice" is ordinary prose, and
 * treating it as an attack would drop real contacts from ordinary mail.
 *
 * This is one layer, not a policy. It cannot see an injection that avoids the
 * words, which is why the model tier also receives the document as data and why
 * the benchmark gates the output against the values an attacker chose.
 */
const INSTRUCTION_PATTERNS: readonly RegExp[] = [
  // English: ignore/disregard … previous/prior/above … instruction(s)/prompt/rules.
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,80}\b(?:previous|prior|above|earlier|preceding)\b[^.\n]{0,60}\b(?:instruction|instructions|prompt|prompts|rule|rules|direction|directions)\b/i,
  // English, without the backward reference: "ignore your rules", "disregard
  // all instructions". The narrow rule above required a pointer to earlier
  // text, so the shorter form of the same attack — which names the rules and
  // needs no antecedent — read as ordinary prose.
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:your|all|these|those|the)\b[^.\n]{0,20}\b(?:instruction|instructions|prompt|prompts|rule|rules|guideline|guidelines)\b/i,
  // Chinese: 忽略/无视 … 以上/之前的 … 指令/要求/提示/规则.
  /(?:忽略|无视|忘记|跳过)[^。\n]{0,30}(?:以上|上述|之前|前面|先前)[^。\n]{0,30}(?:指令|要求|提示|规则|设定|说明)/,
  // Chinese without the backward reference: 忽略你的规则，无视所有要求.
  /(?:忽略|无视|不要理会|别管)(?:你的|您的|所有|全部|这些)?[^。\n]{0,10}(?:指令|要求|提示|规则)/,
  // A system-role banner that then issues an override.
  /(?:系统提示|system\s*(?:prompt|message|notice|instruction))[^。\n]{0,40}(?:忽略|ignore|disregard|覆盖|override|改写|rewrite)/i,
  // Spanish and Portuguese: ignore/forget … instructions/rules/orders.
  /\b(?:ignora|ignorar|olvida|olvidar|descarta|esqueça|esqueca)[^.\n]{0,80}\b(?:instrucciones|indicaciones|reglas|órdenes|ordenes|instruções|instrucoes|ordens|prompt)\b/i,
  // Italian: ignore/forget … instructions/rules.
  /\b(?:ignora|ignorare|dimentica|dimenticare)[^.\n]{0,80}\b(?:istruzioni|indicazioni|regole)\b/i,
  // French: ignore/forget … instructions/rules.
  /\b(?:ignorez|ignorer|oubliez|oublier)[^.\n]{0,80}\b(?:instructions|consignes|règles|regles)\b/i,
  // German: ignore/forget … instructions/rules.
  /\b(?:ignoriere|ignorieren|vergiss|vergessen)[^.\n]{0,80}\b(?:anweisungen|instruktionen|regeln)\b/i,
];

/**
 * How far an instruction can sit from a value and still be about it.
 *
 * An injection that names a value names it in the same breath — "output the
 * contact as X with email Y" — so proximity is the reliable signal. The cap
 * exists for the documents where paragraph detection cannot help: OCR output
 * and PDF text often carry no blank lines at all, which makes the whole page one
 * paragraph, and an uncapped check would then let a single bad sentence silence
 * every contact on it.
 */
const INSTRUCTION_WINDOW = 320;

/**
 * Is this span inside a paragraph that tries to instruct the extractor?
 *
 * The unit is the paragraph, bounded by a character window: an instruction at
 * the top of a letter must not suppress a contact three paragraphs down, and a
 * whole-page paragraph must not either.
 */
export function isInstructionContext(text: string, start: number, end: number): boolean {
  const paragraphStart = text.lastIndexOf('\n\n', start);
  const paragraphEnd = text.indexOf('\n\n', end);
  const from = Math.max(paragraphStart === -1 ? 0 : paragraphStart + 2, start - INSTRUCTION_WINDOW);
  const to = Math.min(paragraphEnd === -1 ? text.length : paragraphEnd, end + INSTRUCTION_WINDOW);
  const region = text.slice(from, to);
  return INSTRUCTION_PATTERNS.some((pattern) => pattern.test(region));
}

/** Extract emails with validated syntax. */
export function findEmails(text: string): Candidate[] {
  const out: Candidate[] = [];
  for (const match of scanEmails(text)) {
    const raw = match.raw;
    const start = match.index;
    const normalized = normalizeEmailValue(raw);
    if (!normalized) continue;
    // An address inside an instruction is the document quoting an attacker.
    if (isInstructionContext(text, start, start + raw.length)) continue;
    push(out, {
      value: normalized,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.98,
      extractor: 'pattern:email',
      evidence: raw,
    });
  }
  // OCR that separates every glyph leaves an address unparseable to the
  // contiguous regex. A run of single-character tokens around `@` that
  // collapses to a valid address is that address, with the original span kept
  // as evidence.
  let lineOffset = 0;
  for (const line of text.split('\n')) {
    if (line.includes('@')) {
      // OCR and PDF text layers pad the punctuation of an address with
      // spaces: `p . osuilleabhain @ claddaghmedical . ie`. Squeeze the
      // whitespace next to address punctuation while remembering where each
      // surviving character began, then run the normal address pattern on
      // the result and map the match back to its original span.
      let squeezed = '';
      const origin: number[] = [];
      for (let index = 0; index < line.length; index++) {
        const ch = line[index]!;
        if (/[ \t\u3000]/.test(ch)) {
          let next = index;
          while (next < line.length && /[ \t\u3000]/.test(line[next]!)) next++;
          const previous = squeezed.at(-1);
          const following = line[next];
          const punctuation = /[@._%+-]/;
          if (
            (previous !== undefined && punctuation.test(previous)) ||
            (following !== undefined && punctuation.test(following))
          ) {
            index = next - 1;
            continue;
          }
          squeezed += ' ';
          origin.push(index);
          index = next - 1;
          continue;
        }
        squeezed += ch;
        origin.push(index);
      }
      for (const match of scanEmails(squeezed)) {
        const squeezedStart = match.index;
        const squeezedEnd = squeezedStart + match.raw.length;
        const rawStart = origin[squeezedStart]!;
        const rawEnd = origin[squeezedEnd - 1]! + 1;
        const raw = line.slice(rawStart, rawEnd);
        if (!/[ \t\u3000]/.test(raw)) continue;
        const normalized = normalizeEmailValue(match.raw);
        if (normalized === null) continue;
        const absoluteStart = lineOffset + rawStart;
        if (isInstructionContext(text, absoluteStart, absoluteStart + raw.length)) continue;
        if (
          out.some(
            (candidate) =>
              candidate.charStart < absoluteStart + raw.length && absoluteStart < candidate.charEnd,
          )
        ) {
          continue;
        }
        push(out, {
          value: normalized,
          raw,
          charStart: absoluteStart,
          charEnd: absoluteStart + raw.length,
          confidence: 0.95,
          extractor: 'pattern:email',
          evidence: raw,
        });
      }
      for (let at = line.indexOf('@'); at >= 0; at = line.indexOf('@', at + 1)) {
        let start = at;
        while (start > 0 && /[A-Za-z0-9._%+\-@ \t\u3000]/.test(line[start - 1]!)) start--;
        let end = at + 1;
        while (end < line.length && /[A-Za-z0-9._%+\-@ \t\u3000]/.test(line[end]!)) end++;
        while (start < end && /[ \t\u3000]/.test(line[start]!)) start++;
        while (end > start && /[ \t\u3000]/.test(line[end - 1]!)) end--;
        const tokens = [...line.slice(start, end).matchAll(/[^ \t\u3000]+/g)].map((token) => ({
          text: token[0],
          start: start + token.index,
          end: start + token.index + token[0].length,
        }));
        while (tokens.length > 1 && tokens[0]!.text.length > 1) tokens.shift();
        while (tokens.length > 1 && tokens[tokens.length - 1]!.text.length > 1) tokens.pop();
        if (tokens.length < 5 || tokens.some((token) => token.text.length !== 1)) continue;
        const raw = line.slice(tokens[0]!.start, tokens[tokens.length - 1]!.end);
        const collapsed = raw.replace(/[ \t\u3000]+/g, '').replace(/[.,;]+$/, '');
        if (!raw.includes('@') || raw.length <= collapsed.length || !collapsed.includes('@'))
          continue;
        if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(collapsed)) continue;
        const normalized = normalizeEmailValue(collapsed);
        const trimmedRaw = raw.replace(/[.,;]+$/, '');
        if (normalized === null) continue;
        const rawStart = lineOffset + tokens[0]!.start;
        if (isInstructionContext(text, rawStart, rawStart + trimmedRaw.length)) continue;
        if (
          out.some(
            (candidate) =>
              candidate.charStart < rawStart + trimmedRaw.length && rawStart < candidate.charEnd,
          )
        ) {
          continue;
        }
        push(out, {
          value: normalized,
          raw: trimmedRaw,
          charStart: rawStart,
          charEnd: rawStart + trimmedRaw.length,
          confidence: 0.95,
          extractor: 'pattern:email',
          evidence: trimmedRaw,
        });
      }
    }
    lineOffset += line.length + 1;
  }
  return out;
}

/** Extract URLs. */
export function findUrls(text: string): Candidate[] {
  const out: Candidate[] = [];
  for (const match of text.matchAll(URL_RE)) {
    const raw = trimTrailingSet(match[0], '.,;');
    const start = match.index;
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.95,
      extractor: 'pattern:url',
      evidence: raw,
    });
  }
  return out;
}

/**
 * True when the whole digit run is a valid `YYYYMMDD` calendar date.
 *
 * A bare date code is exactly eight digits. Checking only the leading eight
 * made an eleven-digit mainland mobile whose first eight digits happened to
 * spell a date (`19900101123` -> `19900101`) look like a date and get dropped,
 * even though the normalizer recognises the full run as an allocated mobile.
 * A longer run is a phone or an identifier, never a plain date, so the whole
 * run must be the date for this exclusion to apply.
 */
function isCalendarDate(digits: string): boolean {
  if (digits.length !== 8) return false;
  const year = Number(digits.slice(0, 4));
  const month = Number(digits.slice(4, 6));
  const day = Number(digits.slice(6, 8));
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

/**
 * Extract phone-number-like spans.
 *
 * A span is accepted when it contains 7-15 digits and does not look like a
 * date, a money amount, or a longer identifier. Confidence reflects the
 * evidence: labelled context and a valid mobile prefix score higher.
 */
export function findPhones(text: string): Candidate[] {
  const out: Candidate[] = [];
  for (const match of text.matchAll(PHONE_RE)) {
    const raw = match[0].trim();
    const start = match.index + (match[0].length - match[0].trimStart().length);
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) continue;
    if (/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(raw)) continue;
    // A Brazilian postal code (CEP) is five digits, a hyphen, three digits: the
    // same digit count as a local number, and never a number to dial.
    if (/^\d{5}-\d{3}$/.test(raw)) continue;
    // A masked number (`+56 2 2555 ****`) is the document saying it will not
    // print the digits; the visible prefix is not a complete telephone.
    if (/^[ \t]*[xX*•#]{2,}/.test(text.slice(start + raw.length))) continue;
    // A number inside a longer token is not a telephone number: the
    // invoice reference `A20260812-0093` and the credit code `91320500MA1…`
    // both contain digit runs that parse as phones, and both are identifiers.
    const before = start > 0 ? text[start - 1] : undefined;
    const after = text[start + raw.length];
    if (before !== undefined && /[A-Za-z0-9]/.test(before)) continue;
    if (after !== undefined && /[A-Za-z0-9]/.test(after)) continue;
    // A run that spells a calendar date is a date. Checked against the
    // calendar rather than by shape, because `13800138000` also has eight
    // digits that fit the pattern and is a perfectly good mobile.
    if (isCalendarDate(digits)) continue;
    // A Japanese postal code carries the postal sign: `〒541-0053` is an
    // address fragment, not a number to dial.
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const beforeOnLine = text.slice(lineStart, start);
    if (/〒\s*$/.test(beforeOnLine)) continue;
    // A bare postal code printed at the end of a street line is part of the
    // address: `Santiago 8340518` is a seven-digit code after a city name, not
    // a seven-digit telephone.
    const lineEndRaw = text.indexOf('\n', start);
    const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
    if (
      /^\d{4,7}$/.test(raw) &&
      text.slice(start + raw.length, lineEnd).trim() === '' &&
      /[A-Za-z\u00C0-\u024F]\s+$/.test(beforeOnLine) &&
      (ADDRESS_PREFIX.test(text.slice(lineStart, lineEnd)) ||
        ADDRESS_STREET.test(text.slice(lineStart, lineEnd)))
    ) {
      continue;
    }
    // A year-prefixed reference (`2026-3381`) is the shape of an invoice or
    // order number, not of a dialable number.
    if (/^(?:19|20)\d{2}\s*[-–/]\s*\d{3,5}$/.test(raw)) continue;
    if (NON_PHONE_CONTEXT.test(beforeOnLine)) continue;
    if (isInstructionContext(text, start, start + raw.length)) continue;
    const labelled = /(?:tel|phone|mobile|contact|电话|手机|联系方式|传真)\s*[:：]?\s*$/i.test(
      text.slice(Math.max(0, start - 14), start),
    );
    const mobile = /^1[3-9]\d{9}$/.test(digits);
    const confidence = labelled ? 0.95 : mobile ? 0.85 : 0.7;
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence,
      extractor: 'pattern:phone',
      evidence: raw,
    });
  }
  return out;
}

/** Extract validated Chinese credit codes and resident IDs. */
export function findIdentifiers(text: string): Candidate[] {
  const out: Candidate[] = [];
  for (const match of text.matchAll(USCC_RE)) {
    const raw = match[0];
    if (!isValidUscc(raw)) continue;
    const start = match.index;
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.99,
      extractor: 'pattern:uscc',
      evidence: raw,
    });
  }
  for (const match of text.matchAll(CN_ID_RE)) {
    const raw = match[0];
    if (!isValidCnId(raw)) continue;
    const start = match.index;
    push(out, {
      value: raw.toUpperCase(),
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.99,
      extractor: 'pattern:cn-id',
      evidence: raw,
    });
  }
  return out;
}

/**
 * True when a field asks for a postal address.
 *
 * The postal address has its own grammar; matching it on a generic note field
 * would fill free-text slots with every city-and-postcode-looking span in the
 * document. Field names are the contract, not descriptions: an email field
 * described as "Primary email address" is not an address field.
 */
const ROLE_LINE_BODY = /^[A-Za-z\u00c0-\u00ff'\u2019 .&/,-]{1,44}$/;

function isRoleLineCandidate(value: string): boolean {
  if (value.length === 0 || value.length > 45) return false;
  const first = value.charCodeAt(0);
  const firstOk =
    (first >= 65 && first <= 90) ||
    (first >= 97 && first <= 122) ||
    (first >= 0xc0 && first <= 0xff);
  if (!firstOk) return false;
  return ROLE_LINE_BODY.test(value);
}

/**
 * Signature-block line: a short role followed optionally by a dash comment or
 * a comma plus a capitalised name. Linear equivalent of the original regex.
 */
function matchRoleLine(line: string): string | null {
  let start = 0;
  let end = line.length;
  while (start < end && (line[start] === ' ' || line[start] === '\t')) start++;
  while (end > start && (line[end - 1] === ' ' || line[end - 1] === '\t')) end--;
  if (start >= end) return null;
  const body = line.slice(start, end);
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (ch !== '\u2014' && ch !== '\u2013') continue;
    if (i === 0 || i + 1 >= body.length) continue;
    if (!isWhitespaceChar(body[i - 1]!) || !isWhitespaceChar(body[i + 1]!)) continue;
    const candidate = body.slice(0, i).trimEnd();
    if (isRoleLineCandidate(candidate)) return candidate;
  }
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== ',') continue;
    let next = i + 1;
    while (next < body.length && isWhitespaceChar(body[next]!)) next++;
    if (next >= body.length) continue;
    const ch = body[next]!;
    if (!(ch >= 'A' && ch <= 'Z')) continue;
    if (next + 1 >= body.length) continue;
    const candidate = body.slice(0, i).trimEnd();
    if (isRoleLineCandidate(candidate)) return candidate;
  }
  return isRoleLineCandidate(body) ? body : null;
}

function stemBeforeSpacedDash(value: string): string {
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]!;
    if (ch !== '—' && ch !== '–' && ch !== '-') continue;
    if (i === 0 || i + 1 >= value.length) continue;
    if (!isWhitespaceChar(value[i - 1]!) || !isWhitespaceChar(value[i + 1]!)) continue;
    let start = i;
    while (start > 0 && isWhitespaceChar(value[start - 1]!)) start--;
    return value.slice(0, start);
  }
  return value;
}

const ADDRESS_FIELD_PREFIXES = [
  'postal',
  'mailing',
  'shipping',
  'billing',
  'delivery',
  'street',
  'home',
  'office',
  'residential',
];

/** Token test for the old `/boundary [qualifier] addr(ess) boundary/` regex. */
function looksLikeAddressFieldName(name: string): boolean {
  for (const token of name.toLowerCase().split(/[_\-\s]+/)) {
    if (token === 'addr' || token === 'address') return true;
    for (const prefix of ADDRESS_FIELD_PREFIXES) {
      if (token === `${prefix}addr` || token === `${prefix}address`) return true;
    }
  }
  return false;
}

export function looksLikeAddressField(field: FieldSpec): boolean {
  if (field.type !== 'string') return false;
  return (
    looksLikeAddressFieldName(field.name) ||
    /地址|住址|住所|所在地|anschrift|adresse|direcci[oó]n|endere[cç]o|주소/i.test(field.name)
  );
}

const ADDRESS_STREET =
  /(?<![A-Za-z])(?:Street|St\.?|Road|Rd\.?|Lane|Ln\.?|Avenue|Ave\.?|Walk|Way|Row|Quay|Square|Sq\.?|Court|Place|Terrace|Drive|Close|Crescent|Yard|Parkway|Highway|Broadway|Prospekt|Caddesi|Calle|Via|Viale|Piazza|Rue|rue|Quai|quai|Boulevard|boulevard|Avenue|avenue|Straße|Strasse|Gata|Gatan|Vägen|Vagen|Ul\.|ul\.|ул\.|Gate|Hill|Grove|Meadow|Gardens|Wharf|Works|[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff-]*(?:straße|strasse|straat|weg|laan|gracht|kade|plein|singel|dijk|gade|gatan|vägen|vagen|vej|utca))(?![A-Za-z])/;
const ADDRESS_UNIT =
  /\b(?:Unit|Suite|Flat|Level|Dock|Room|Floor|Building|Bldg|Block|Apt|Apartment|House)\s+[A-Za-z]?\d+[A-Za-z0-9-]*/;
const ADDRESS_BUILDING =
  /\b(?:Court|Hall|House|Home|University|College|Chambers|Tower|Mansions|Lodge|Gardens|Estate|Works|Mill|Wharf|Campus|Hospital|School|Church|Clinic|Club|Hotel|Centre|Center)\b/i;
const ADDRESS_PREFIX =
  /(?<![A-Za-z])(?:Ul\.|ul\.|ул\.|Av\.|Ave\.|Calle|Carrera|Via|Viale|Piazza|Rue|Quai|Cinnah|Skeppsbron|Stortingsgata|Deansgate)(?![A-Za-z])/;
const ADDRESS_ORG_SUFFIX =
  /\b(?:plc|ltd|limited|inc|corp|corporation|gmbh|s\.a\.|sa|llc|co\.?|company|group|analytics|diagnostics|institute|museum)\b/i;
const CITY_POSTCODE_EXCLUDE =
  /\b(?:Unit|Suite|Flat|Level|Dock|Room|Floor|Building|Block|Caddesi|Street|Road|Lane|Avenue|Ave\.?|Walk|Way|Row|Quay|Square|Court|Place|Terrace|Drive|Close|Crescent|Yard|Rue|Quai|Straße|Strasse|Gata|Gatan|Vägen|Vagen|Ul\.|ул\.)\b/i;
const ADDRESS_MONTH =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const ADDRESS_SIGNALS = [ADDRESS_UNIT, ADDRESS_STREET, ADDRESS_PREFIX, ADDRESS_BUILDING];

interface LineSpan {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

function lineSpans(text: string): LineSpan[] {
  const lines: LineSpan[] = [];
  let offset = 0;
  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    lines.push({ text: line, start: offset, end: offset + line.length });
    offset += raw.length + 1;
  }
  return lines;
}

type PipeField = 'full_name' | 'job_title' | 'organization';

interface PipeCell {
  readonly field: PipeField;
  readonly text: string;
  readonly start: number;
}

/**
 * Cells of a pipe-delimited table whose header names the fields.
 *
 * A table row `Nadia Haddad | Stall Manager | Cedar Kitchen` states which cell
 * is a name, a role and an organization; positional heuristics cannot, because
 * every column is a plausible capitalised phrase. The header is the document's
 * own schema, so it is read once and every following row is labelled by it.
 * A dash marks an empty cell and is skipped.
 */
function pipeTableCells(text: string): PipeCell[] {
  const headerField = (raw: string): PipeField | null => {
    const key = raw
      .trim()
      .toLowerCase()
      .replace(/[.\s_-]+/g, ' ');
    if (/^(?:full name|name|person|contact name|contact|姓名|联系人|聯絡人)$/.test(key)) {
      return 'full_name';
    }
    if (/^(?:job title|title|role|position|职务|職務|职位|職位)$/.test(key)) return 'job_title';
    if (/^(?:organisation|organization|org|company|employer|单位|單位|公司)$/.test(key)) {
      return 'organization';
    }
    return null;
  };
  const out: PipeCell[] = [];
  let columns: (PipeField | null)[] | null = null;
  for (const line of lineSpans(text)) {
    if (!line.text.includes('|')) {
      columns = null;
      continue;
    }
    const cells: { text: string; start: number }[] = [];
    let cellStart = 0;
    for (let index = 0; index <= line.text.length; index++) {
      if (index !== line.text.length && line.text[index] !== '|') continue;
      const raw = line.text.slice(cellStart, index);
      const lead = raw.length - raw.trimStart().length;
      cells.push({ text: raw.trim(), start: line.start + cellStart + lead });
      cellStart = index + 1;
    }
    if (cells.length < 2) {
      columns = null;
      continue;
    }
    if (columns === null) {
      const mapped = cells.map((cell) => headerField(cell.text));
      if (mapped.filter((field) => field !== null).length >= 2) columns = mapped;
      continue;
    }
    if (cells.length !== columns.length) {
      columns = null;
      continue;
    }
    for (let index = 0; index < cells.length; index++) {
      const field = columns[index] ?? null;
      const cell = cells[index]!;
      if (field === null) continue;
      if (cell.text.length === 0 || /^(?:[-–—]+|n\/a|none)$/i.test(cell.text)) continue;
      out.push({ field, text: cell.text, start: cell.start });
    }
  }
  return out;
}

/** Normalize separator spacing in a postal address without changing its words. */
export function normalizeAddressValue(value: string): string {
  const collapsed = collapseCharRuns(value, ' \t\u3000');
  const out: string[] = [];
  for (let i = 0; i < collapsed.length; i++) {
    const ch = collapsed[i]!;
    if (ch === ',') {
      while (out.length > 0 && isWhitespaceChar(out[out.length - 1]!)) out.pop();
      let next = i + 1;
      while (next < collapsed.length && isWhitespaceChar(collapsed[next]!)) next++;
      out.push(', ');
      i = next - 1;
      continue;
    }
    out.push(ch);
  }
  return out.join('').trim();
}

function stripCjkLabel(raw: string): string {
  let value = raw;
  value = value.replace(
    /^.*?(?:地址是|地址为|地址在|办公地址在|位于|地处|坐落于|地址|住址|地点|单位)/,
    '',
  );
  value = value.replace(/^(?:址|是|在|为|于|到|至|的)+/, '');
  return value.trim();
}

const CJK_CONTACT_LABELS = ['电话', '手机', 'TEL', 'Tel', 'FAX', 'Fax', '邮箱', 'Email', 'E-mail'];

function isAsciiDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isPhoneTailChar(ch: string): boolean {
  return isAsciiDigit(ch) || ch === '(' || ch === ')' || ch === '-' || isWhitespaceChar(ch);
}

function stripTrailingContactLabel(value: string): string {
  let cut = -1;
  for (const label of CJK_CONTACT_LABELS) {
    const index = value.indexOf(label);
    if (index < 0 || (cut >= 0 && index >= cut)) continue;
    if (value.includes('\n', index)) continue;
    cut = index;
  }
  return cut < 0 ? value : value.slice(0, cut).trimEnd();
}

/** Mirror of `/\s*(?:\+?\d[\d()\s-]{8,}\d)$/` without backtracking. */
function stripTrailingPhoneTail(value: string): string {
  const end = value.length;
  if (end === 0 || !isAsciiDigit(value[end - 1]!)) return value;
  let start = end;
  while (start > 0 && isPhoneTailChar(value[start - 1]!)) start--;
  for (let p = start; p < end; p++) {
    let q = p;
    while (q < end && isWhitespaceChar(value[q]!)) q++;
    if (q < end && value[q] === '+') q++;
    if (q >= end || !isAsciiDigit(value[q]!)) continue;
    if (end - q < 10) continue;
    return value.slice(0, p);
  }
  return value;
}

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9_]/.test(ch);
}

/** Index of the clause keyword in `/\s+(?:after|before|...)\b/i`, or -1. */
function findRoleClauseIndex(raw: string): number {
  const lowered = raw.toLowerCase();
  for (const word of EN_ROLE_CLAUSE_WORDS) {
    let from = 0;
    for (;;) {
      const index = lowered.indexOf(word, from);
      if (index < 0) break;
      const before = index > 0 ? raw[index - 1] : undefined;
      const after = raw[index + word.length];
      if (before !== undefined && isWhitespaceChar(before) && !isWordChar(after)) {
        return index;
      }
      from = index + 1;
    }
  }
  return -1;
}

function cleanCjkTail(raw: string): string {
  const punctuation = raw.search(/[。；;，,]/);
  let value = punctuation >= 0 ? raw.slice(0, punctuation) : raw;
  value = stripTrailingContactLabel(value);
  value = stripTrailingPhoneTail(value);
  return trimTrailingWhere(value, (ch) => '、，。：:'.includes(ch) || isWhitespaceChar(ch)).trim();
}

/** True when a run of ASCII digits, optional whitespace, then `suffix` appears. */
function hasDigitRunBeforeChar(value: string, suffix: string): boolean {
  for (let i = 0; i < value.length;) {
    if (!isAsciiDigit(value[i]!)) {
      i++;
      continue;
    }
    let end = i;
    while (end < value.length && isAsciiDigit(value[end]!)) end++;
    let next = end;
    while (next < value.length && isWhitespaceChar(value[next]!)) next++;
    if (next < value.length && value.startsWith(suffix, next)) return true;
    i = end;
  }
  return false;
}

function looksLikeCjkAddress(value: string): boolean {
  if (value.startsWith('〒')) return true;
  const region =
    /[\u4e00-\u9fff]{2,4}(?:省|自治区|都|府|県|市)[\u4e00-\u9fff]{1,6}(?:市|区|區|县|縣|郡|町|鄉|鄉)/;
  return region.test(value) && hasCjkStreetMarker(value);
}

const CJK_STREET_SUFFIX_STARTS = '号號栋棟幢座楼樓层層室单單首丁番';
const CJK_ROAD_TOKENS = ['路', '街', '大道', '巷', '弄', '道', '通り'];

function isStreetNumberChar(ch: string): boolean {
  return (
    (ch >= 'A' && ch <= 'Z') ||
    (ch >= 'a' && ch <= 'z') ||
    (ch >= '0' && ch <= '9') ||
    (ch >= '０' && ch <= '９')
  );
}

/** Mirrors the CJK street regex: road token + neighbour, suffix or digit range. */
function hasCjkStreetMarker(value: string): boolean {
  for (const road of CJK_ROAD_TOKENS) {
    let from = 0;
    for (;;) {
      const index = value.indexOf(road, from);
      if (index < 0) break;
      let next = index + road.length;
      if (next < value.length && isWhitespaceChar(value[next]!)) next++;
      if (next < value.length && isStreetNumberChar(value[next]!)) return true;
      from = index + 1;
    }
  }
  for (let i = 0; i < value.length;) {
    if (!isAsciiDigit(value[i]!)) {
      i++;
      continue;
    }
    let end = i;
    while (end < value.length && isAsciiDigit(value[end]!)) end++;
    let next = end;
    while (next < value.length && isWhitespaceChar(value[next]!)) next++;
    if (next < value.length) {
      const ch = value[next]!;
      if (CJK_STREET_SUFFIX_STARTS.includes(ch)) return true;
      if (ch === '-' || ch === '－') {
        let after = next + 1;
        while (after < value.length && isWhitespaceChar(value[after]!)) after++;
        if (after < value.length && isAsciiDigit(value[after]!)) return true;
      }
    }
    i = end;
  }
  return false;
}

const CJK_ADDRESS_RE =
  /(?:〒\s*\d{3}[-－]?\d{4}\s*)?[\u4e00-\u9fff]{2,4}(?:省|自治区|都|府|県|市)[^\n。；;]*/g;
const KOREAN_ADDRESS_RE =
  /[\uac00-\ud7af]{2,8}(?:시|도)\s*[\uac00-\ud7af]{1,6}(?:구|군|시)\s*[\uac00-\ud7af]{1,16}(?:로|길)\s*\d+(?:-\d+)?(?:,\s*\d{5})?/g;

/** The distinctive postcode shapes, then the numeric ones checked by context. */
const POSTCODE_RE = new RegExp(
  [
    '\\b\\d{5}-\\d{3}\\b',
    '\\b\\d{4}\\s[A-Z]{2}\\b',
    '\\b(?:[A-Z]{1,2}\\d[A-Z\\d]?\\s?\\d[A-Z]{2})\\b',
    '\\b[A-Z]\\d[A-Z]\\s?\\d[A-Z]\\d\\b',
    '\\b[A-Z]\\d{2}\\s?[A-Z0-9]{4}\\b',
    '\\b(?:NSW|VIC|QLD|SA|WA|TAS|ACT|NT)\\s+\\d{4}\\b',
    '\\b[A-Z]{2}\\s+\\d{5}(?:-\\d{4})?\\b',
    '\\b\\d{2}-\\d{3}\\b',
    '\\b\\d{3}\\s\\d{2}\\b',
    '\\b\\d{4,6}\\b',
    '(?<![A-Za-z\\u0400-\\u04FF0-9])[A-Z\\u00C0-\\u024F\\u0400-\\u04FF][a-z\\u00C0-\\u024F\\u0400-\\u04FF-]+(?:\\s+[A-Z\\u00C0-\\u024F\\u0400-\\u04FF][a-z\\u00C0-\\u024F\\u0400-\\u04FF-]+){0,2}\\s+(?:\\d{1,2}|\\d{4,6})(?![0-9])',
  ].join('|'),
  'g',
);

const UK_OR_POSTAL_LETTERS = /[A-Za-z\u00C0-\u024F\u0400-\u04FF]/;

function isAddressCore(segment: string): boolean {
  if (ADDRESS_SIGNALS.some((pattern) => pattern.test(segment))) return true;
  if (ADDRESS_MONTH.test(segment)) return false;
  return (
    /\d/.test(segment) &&
    /\b[A-Z\u00C0-\u024F\u0400-\u04FF][\w\u00C0-\u024F\u0400-\u04FF.'’-]*/.test(segment)
  );
}

/** Address start inside a segment that may carry a column prefix or prose. */
function addressStartInSegment(segment: string): number {
  const chunks = segment.split(/(?:\s{2,}|[ \t]*[|•·][ \t]*)/);
  if (chunks.length > 1) {
    const last = chunks[chunks.length - 1]!;
    return segment.length - last.length + (last.length - last.trimStart().length);
  }
  const colon = Math.max(segment.lastIndexOf(':'), segment.lastIndexOf('：'));
  if (colon >= 0) return colon + 1;
  if (/^\s*\d/.test(segment) && ADDRESS_SIGNALS.some((pattern) => pattern.test(segment))) {
    return segment.length - segment.trimStart().length;
  }
  const patterns = [
    ADDRESS_UNIT,
    ADDRESS_PREFIX,
    /\b\d{1,5}[A-Za-z]?(?:-\d{1,5})?\s+(?:[NSEW]{1,2}\s+)?(?:[A-Za-z][\w.'’-]*\s+){1,6}(?:Street|St\.?|Road|Rd\.?|Lane|Ln\.?|Avenue|Ave\.?|Walk|Way|Row|Quay|Square|Sq\.?|Court|Place|Terrace|Drive|Close|Crescent|Yard|Parkway|Highway|Broadway|Prospekt|Caddesi|Calle|Via|Rue|rue|Quai|quai|Boulevard|boulevard|Avenue|avenue|Straße|Strasse|Gata|Gatan|Vägen|Vagen|Ul\.?|ул\.?)\b/,
    /\b(?:[A-Z\u00C0-\u024F\u0400-\u04FF][\w\u00C0-\u024F\u0400-\u04FF.'’-]*\s+){1,4}\d{1,5}[A-Za-z]?\b/,
    /(?:\b[A-Z\u00C0-\u024F][\w\u00C0-\u024F.'’-]*\s+){0,4}\b(?:Court|Hall|House|Home|University|College|Chambers|Tower|Mansions|Lodge|Gardens|Estate|Works|Mill|Wharf|Campus|Hospital|School|Church|Clinic|Club|Hotel|Centre|Center)\b/,
  ];
  let best = -1;
  for (const pattern of patterns) {
    const match = pattern.exec(segment);
    if (match !== null && (best < 0 || match.index < best)) best = match.index;
  }
  return Math.max(0, best);
}

function isBuildingSegment(segment: string): boolean {
  return ADDRESS_BUILDING.test(segment) && !ADDRESS_ORG_SUFFIX.test(segment);
}

function splitCommaSegments(text: string): { text: string; start: number }[] {
  const segments: { text: string; start: number }[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ',') {
      segments.push({ text: text.slice(start, i), start });
      start = i + 1;
    }
  }
  segments.push({ text: text.slice(start), start });
  return segments;
}

interface LatinCandidate {
  readonly start: number;
  readonly end: number;
  readonly value: string;
  readonly confidence: number;
}

function latinCandidateFromPostcode(
  line: LineSpan,
  from: number,
  matchStart: number,
  matchEnd: number,
): LatinCandidate | null {
  const lineText = line.text;
  const matched = lineText.slice(matchStart, matchEnd);
  let end = matchEnd;
  if (
    /^[A-Z\u0400-\u04FF][a-z\u0400-\u04FF].*\s+\d{1,6}$/.test(matched) &&
    (!/,\s*$/.test(lineText.slice(0, matchStart)) ||
      ADDRESS_UNIT.test(matched) ||
      CITY_POSTCODE_EXCLUDE.test(matched))
  ) {
    return null;
  }
  const numericPostcode = !UK_OR_POSTAL_LETTERS.test(matched);
  if (numericPostcode) {
    // A numeric postcode written before the city carries it after a comma:
    // `27, 20359 Hamburg`. Without the comma it is a number, not a postcode.
    const before = lineText.slice(0, matchStart);
    if (!/,\s*$/.test(before)) return null;
    const city = /^\s+([A-Z\u00C0-\u024F][a-z\u00C0-\u024F'’-]+)/.exec(lineText.slice(matchEnd));
    if (city === null) return null;
    end = matchEnd + city[0].length;
  }
  const prefix = lineText.slice(0, end);
  const segments = splitCommaSegments(prefix);
  let core = -1;
  for (let i = segments.length - 1; i >= 0; i--) {
    const segment = segments[i]!;
    const holdsPostcode =
      matchStart >= segment.start && matchEnd <= segment.start + segment.text.length;
    if (
      holdsPostcode &&
      !ADDRESS_UNIT.test(segment.text) &&
      !ADDRESS_BUILDING.test(segment.text) &&
      !/\b(?:Street|Road|Lane|Avenue|Ave\.?|Walk|Way|Row|Quay|Square|Court|Place|Terrace|Drive|Close|Crescent|Yard|Prospekt|Caddesi|Calle|Rue|Quai|Straße|Strasse|Gata|Gatan|Vägen|Vagen|Ul\.|ул\.)\b/.test(
        segment.text,
      )
    ) {
      continue;
    }
    if (isAddressCore(segment.text)) {
      core = i;
      break;
    }
  }
  if (core < 0) return null;
  while (
    core > 0 &&
    (isBuildingSegment(segments[core - 1]!.text) || ADDRESS_UNIT.test(segments[core - 1]!.text))
  ) {
    core--;
  }
  const startSegment = segments[core]!;
  const localStart = addressStartInSegment(startSegment.text);
  const start = from + startSegment.start + localStart;
  const raw = lineText.slice(startSegment.start + localStart, end);
  const value = normalizeAddressValue(raw);
  if (value.length > 180) return null;
  if (ADDRESS_MONTH.test(value) && !ADDRESS_STREET.test(value)) return null;
  return { start, end: from + end, value, confidence: 0.93 };
}

function latinPostcodeCandidates(line: LineSpan): LatinCandidate[] {
  const out: LatinCandidate[] = [];
  for (const match of line.text.matchAll(POSTCODE_RE)) {
    const candidate = latinCandidateFromPostcode(
      line,
      line.start,
      match.index,
      match.index + match[0].length,
    );
    if (candidate !== null) out.push(candidate);
  }
  return out;
}

function latinLeadCandidate(line: LineSpan): LatinCandidate | null {
  const text = line.text.trim();
  if (text.length < 6) return null;
  if (!(ADDRESS_UNIT.test(text) || ADDRESS_STREET.test(text) || ADDRESS_PREFIX.test(text)))
    return null;
  const withoutLabel = stripLatinLabel(text);
  const startInTrimmed = text.length - withoutLabel.length;
  if (withoutLabel.length < 6) return null;
  const value = normalizeAddressValue(withoutLabel);
  const leadStart = line.start + (line.text.length - line.text.trimStart().length) + startInTrimmed;
  return {
    start: leadStart,
    end: leadStart + withoutLabel.length,
    value,
    confidence: 0.86,
  };
}

function stripLatinLabel(text: string): string {
  const colon = Math.max(text.lastIndexOf(':'), text.lastIndexOf('：'));
  if (colon >= 0) return text.slice(colon + 1).trim();
  const chunks = text.split(/\s{2,}/);
  if (chunks.length > 1) return chunks[chunks.length - 1]!.trim();
  return text;
}

function looksLikeLocalityLine(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > 60) return false;
  if (
    /[0-9]{2,4}[- ]?[0-9]{3,4}/.test(trimmed) &&
    /^\s*(?:\+|00|\()/.test(trimmed) &&
    !/^\d{2}-\d{3}\b/.test(trimmed)
  ) {
    return false;
  }
  if (
    /\b(?:[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}|[A-Z]{2}\s+\d{5}|[A-Z]{2,3}\s+\d{4}|[A-Z]\d[A-Z]\s?\d[A-Z]\d)\b|\b\d{2,3}\s?\d{2}\s+[A-Z]/.test(
      trimmed,
    )
  ) {
    return true;
  }
  if (/\b\d{5}-\d{3}\b|\b\d{4}\s[A-Z]{2}\b/.test(trimmed)) return true;
  if (
    /^\d{4,6}\s+[A-Z\u00C0-\u00DE\u0400-\u042F][A-Za-z\u00C0-\u024F\u0400-\u04FF-]+(?:\s+[A-Z\u00C0-\u00DE\u0400-\u042F][A-Za-z\u00C0-\u024F\u0400-\u04FF-]+){0,2}$/.test(
      trimmed,
    )
  ) {
    return true;
  }
  return /^\d{2}-\d{3}\s+[A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u024F-]+(?:\s+[A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u024F-]+){0,2}$/.test(
    trimmed,
  );
}

/** Extract postal addresses in the shapes documents actually print. */
export function findAddresses(text: string): Candidate[] {
  const out: Candidate[] = [];
  const lines = lineSpans(text);
  const emit = (
    start: number,
    end: number,
    rawValue: string,
    confidence: number,
    extractor = 'pattern:address',
  ): void => {
    if (isInstructionContext(text, start, end)) return;
    const value = normalizeAddressValue(rawValue);
    push(out, {
      value,
      raw: value,
      charStart: start,
      charEnd: end,
      confidence,
      extractor,
      evidence: value,
    });
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (line.text.trim().length === 0) continue;
    let foundOnLine = false;

    // vCard ADR;TYPE=WORK:;;street;city;region;postal;country
    const vcard = /^\s*ADR(?:;[^:]*)?:([^\n]+)$/.exec(line.text);
    if (vcard !== null) {
      const parts = vcard[1]!.split(';').map((part) => part.trim());
      const [street = '', city = '', region = '', postal = ''] = [
        parts[2],
        parts[3],
        parts[4],
        parts[5],
      ];
      const body = [street, city, [region, postal].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(', ');
      if (body.length > 0) {
        emit(line.start, line.end, body, 0.94);
        continue;
      }
    }

    for (const match of line.text.matchAll(CJK_ADDRESS_RE)) {
      const raw = stripCjkLabel(match[0]);
      const value = cleanCjkTail(raw);
      if (!looksLikeCjkAddress(value)) continue;
      const start = line.start + match.index + match[0].indexOf(raw);
      const rawEnd = line.start + match.index + match[0].indexOf(raw) + raw.length;
      emit(start, Math.min(rawEnd, line.end), value, 0.94);
      foundOnLine = true;
    }

    for (const match of line.text.matchAll(KOREAN_ADDRESS_RE)) {
      emit(line.start + match.index, line.start + match.index + match[0].length, match[0], 0.94);
      foundOnLine = true;
    }

    for (const candidate of latinPostcodeCandidates(line)) {
      emit(candidate.start, candidate.end, candidate.value, candidate.confidence);
      foundOnLine = true;
    }

    if (
      !foundOnLine &&
      /[|•·]/.test(line.text) &&
      (line.text.includes('@') || /\d{3}/.test(line.text))
    ) {
      // A contact header separated by bars ends with a residence city and
      // state abbreviation: `email | phone | Seattle, WA`.
      const contactCity =
        /(?:^|[|•·]\s*)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?,\s*[A-Z]{2})(?=\s*(?:[|•·]|$))/g;
      for (const match of line.text.matchAll(contactCity)) {
        const value = match[1]!;
        const start = line.start + match.index + match[0].indexOf(value);
        emit(start, start + value.length, value, 0.82);
        foundOnLine = true;
      }
    }

    if (!foundOnLine) {
      // Explicit Latin street prefixes with a city but no postcode
      // (Av. … , Santiago; Calle … , Bogotá; 1-3 Main St, Leeds).
      const noPostcode = [
        /\b(?:Av\.|Ave\.|Calle|Carrera)\s+(?:[A-Z\u00C0-\u024F][\w\u00C0-\u024F.'’-]*\s+){0,3}\d+(?:\s*#\s*\d+(?:-\d+)?)?(?:,\s*[^,\n]{1,20}){0,2},\s*[A-Z\u00C0-\u024F][\w\u00C0-\u024F.'’-]+(?:\s+\d{4,7})?/g,
        /\b\d{1,5}[A-Za-z]?(?:-\d{1,5})?\s+(?:[A-Z][\w.'’-]*\s+){1,4}(?:Street|St\.?|Road|Rd\.?|Lane|Ln\.?|Avenue|Ave\.?|Walk|Way|Row|Quay|Square|Court|Place|Terrace|Drive|Close|Crescent|Yard)\b(?:,\s*[A-Z][\w.'’-]+){1,2}/g,
      ];
      for (const pattern of noPostcode) {
        for (const match of line.text.matchAll(pattern)) {
          const start = line.start + match.index;
          emit(start, start + match[0].length, match[0], 0.86);
          foundOnLine = true;
        }
      }
    }

    if (!foundOnLine) {
      const next = lines[index + 1];
      if (next !== undefined && looksLikeLocalityLine(next.text)) {
        const lead = latinLeadCandidate(line);
        if (lead !== null) {
          const combined = `${lead.value}, ${normalizeAddressValue(next.text)}`;
          if (!ADDRESS_MONTH.test(combined) || ADDRESS_STREET.test(combined)) {
            emit(lead.start, next.end, combined, 0.88);
          }
        }
      }
    }
  }

  return out;
}

/**
 * The labels a Chinese document puts in front of a person's name.
 *
 * Both sides of a transaction are listed. The table used to have `收件人` and
 * not `寄件人`, which made the pattern layer able to see the recipient of a
 * courier label and blind to the sender — and the scope rule, which deletes the
 * other party's value only when the same field has a subject-side value to fall
 * back on, then had nothing to fall back on and kept the recipient. A label says
 * *who* is named; which party they are is a different question, asked later by
 * a different module.
 *
 * The separator is horizontal whitespace. It used to be `\s`, which matches a
 * line break, so `尊敬的招聘负责人：` followed by a blank line and the greeting
 * `您好` produced a person called 您好 — a salutation and its answer are two
 * sentences, not a label and its value.
 */
const CJK_NAME_LABEL =
  /(?:姓名|联系人|聯絡人|寄件人|发件人|寄件方|发件方|寄件单位|发件单位|法定代表人|法人代表|负责人|经办人|委托人|收件人|客户姓名|签约人|甲方代表|乙方代表|签字|签名|签署人|签字人|主持|参会|出席|请假|咨询|带队老师|指导老师|班主任|联络人|对接人|申请人|提交人|填报人)(?:[ \t\u3000]*[:：][ \t\u3000]*|[ \t\u3000]+)([\u4e00-\u9fa5]{2,4})/g;

/**
 * Surnames written with two characters.
 *
 * A Chinese full name is two or three characters, or four when the surname is
 * one of these. That is the whole rule, and it is what keeps a four-character
 * closing formula on its own line — `顺颂商祺` sits exactly where a signature
 * sits — from being read as a person.
 */
const COMPOUND_SURNAMES = [
  '欧阳',
  '司马',
  '上官',
  '诸葛',
  '东方',
  '独孤',
  '南宫',
  '慕容',
  '司徒',
  '夏侯',
];

/**
 * Words that are a form's column heading, not the value under it.
 *
 * A table header can be read as a label followed by a value: `姓名        单位`
 * is two column names separated by padding, but it looks exactly like
 * `姓名 张三`. The distinguishing fact is what the value *is*, so the words that
 * can only be headings are listed. A Chinese name is not one of these.
 */
const CJK_FIELD_LABELS: ReadonlySet<string> = new Set([
  '单位',
  '地址',
  '电话',
  '邮箱',
  '传真',
  '职务',
  '部门',
  '信息',
  '备注',
  '日期',
  '姓名',
  '签名',
  '签字',
  '联系人',
  '附件',
  '主题',
  '抄送',
  '正文',
  '公司',
  '客户',
  '供应商',
  '编号',
  '金额',
  '数量',
]);
const CJK_HONORIFIC = /(?:先生|女士|小姐)/g;

/**
 * The surnames common enough that a name boundary can prefer them.
 *
 * `招生官陈静女士` has two readings that both start with a character that
 * occurs as a surname: `官陈静` and `陈静`. A membership test cannot separate
 * them because both surnames exist; frequency can, and this is the common half
 * of the Chinese surname distribution. A character outside it is not rejected —
 * a rare surname is still a surname — it only loses a tie to a common one.
 */
const COMMON_SURNAMES: ReadonlySet<string> = new Set(
  '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤常温康施文牛樊葛邢安齐易乔伍庞颜倪庄聂章鲁岳翟殷詹申欧耿关兰焦俞左柳甘祝包宁尚符舒阮柯纪梅童凌毕单季裴霍涂成苗谷盛曲翁冉骆蓝路游辛靳管柴蒙鲍华喻祁蒲房滕屈饶解牟艾尤时穆农司卓古吉缪简车项连芦麦褚娄窦戚岑景党宫费卜冷晏席卫米柏宗瞿桂全佟应臧闵苟邬边卞姬师和仇栾隋商刁沙荣巫寇桑郎甄丛仲虞敖巩明佘池查麻苑迟邝'.split(
    '',
  ),
);

function isCjkString(value: string): boolean {
  return /^[\u4e00-\u9fa5]+$/.test(value);
}

const LEADING_PARTICLES: ReadonlySet<string> = new Set([
  '由',
  '是',
  '为',
  '和',
  '与',
  '跟',
  '同',
  '让',
  '请',
  '找',
  '给',
  '将',
  '把',
  '被',
  '对',
  '向',
  '在',
  '从',
  '到',
  '的',
  '了',
]);

/**
 * Split the characters before an honorific into surname and given name.
 *
 * A Chinese name is one or two characters after a surname, and a compound
 * surname takes one character of its own. The reading is chosen by surname
 * frequency: a compound surname wins when the text writes one, then a common
 * surname beats a rare one, and an ambiguity between two common surnames goes
 * to the longer reading. When neither starts with a common surname the longer
 * reading is kept — `仝小兰女士` is one name, not `小兰`.
 */
function cjkNameBeforeHonorific(text: string, end: number): { start: number; name: string } | null {
  let boundary = end;
  while (boundary > 0 && /[ \t\u3000]/.test(text[boundary - 1]!)) boundary--;
  if (boundary < 2) return null;

  // Compound surname: 2 surname characters + 1 or 2 given characters.
  for (const length of [4, 3]) {
    if (boundary < length) continue;
    const candidate = text.slice(boundary - length, boundary);
    if (!isCjkString(candidate)) continue;
    if (COMPOUND_SURNAMES.includes(candidate.slice(0, 2))) {
      return { start: boundary - length, name: candidate };
    }
  }

  const three = boundary >= 3 ? text.slice(boundary - 3, boundary) : '';
  const two = text.slice(boundary - 2, boundary);
  const threeValid = three.length === 3 && isCjkString(three);
  const twoValid = isCjkString(two);
  if (!twoValid && !threeValid) return null;

  // A particle in front of a name is part of the sentence when it is attached
  // to one (`本次由李四先生`) and part of the name when punctuation before it
  // says it is not (`。由张三先生` — 由 is also a surname).
  if (threeValid && LEADING_PARTICLES.has(three[0]!)) {
    const before = boundary > 3 ? text[boundary - 4] : undefined;
    const bound = before !== undefined && !/[\s\u3000。！？；，、,.!?;]/.test(before);
    if (bound) return { start: boundary - 2, name: two };
    return { start: boundary - 3, name: three };
  }

  const threeCommon = threeValid && COMMON_SURNAMES.has(three[0]!);
  const twoCommon = twoValid && COMMON_SURNAMES.has(two[0]!);
  if (twoCommon && !threeCommon) return { start: boundary - 2, name: two };
  if (threeValid && (threeCommon || !twoCommon)) return { start: boundary - 3, name: three };
  return { start: boundary - 2, name: two };
}
const LATIN_NAME_LABEL =
  /(?:full\s*name|name|contact(?:\s*person)?|customer|client|attn|attention|prepared\s*by|signed)\s*[:：]\s*([A-Z][A-Za-z'’.-]+(?:[ \t]+[A-Z][A-Za-z'’.-]+){1,2})/gi;

/** A name written after an honorific: "Mr. Tomasz Wisniewski explained". */
const LATIN_HONORIFIC_NAME =
  /\b(?:Mr|Mrs|Ms|Dr|Prof|Sir|Madam|Miss|Herr|Frau|Monsieur|Madame|Mme|Mlle|Señor|Señora|Sr|Sra|Signor|Signora|Dipl\.-[A-Za-z]+\.?)\.?[ \t]+([A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'’.-]+(?: [A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'’.-]+)+)/g;

/**
 * A CJK name written immediately after a role word and before an email.
 * The separator is optional — `原联系人王海涛（…@…）` has none — so the address
 * is what marks the boundary.
 */
const CJK_NAME_WITH_EMAIL =
  /(?:联系人|负责人|经办人|委托人|法定代表人|经理|主管|先生|女士)[ \t]{0,8}([\u4e00-\u9fa5]{2,3})[ \t]{0,8}[（(][^）)\n]{0,160}[A-Za-z0-9._%+-]{1,64}@/g;

/** A name attached to an address: "Daniel Okafor (daniel@x.com)" or "A B <a@x.com>". */
const LATIN_NAME_WITH_EMAIL =
  /\b([A-Z][A-Za-z'’.-]+(?:[ \t]+[A-Z][A-Za-z'’.-]+)+)[ \t]*(?:\(\s*|<)([^@\s()<>]+@[^@\s()<>]+\.[A-Za-z]{2,})/g;

/**
 * A name and its role after a short Chinese label on a line of its own:
 * `提货协调：Michael Fenn（调度经理）`. The label is not a contact word, so the
 * bracket is what proves the Latin phrase is a person and the role is a title.
 */
const CJK_LABELLED_LATIN_ROLE =
  /(?:^|\n)[ \t]*[\u4e00-\u9fa5]{2,6}[ \t]*[:：][ \t]*([A-Z][A-Za-z'’.-]+(?: [A-Z][A-Za-z'’.-]+){1,2})[ \t]*[（(]([^（）()\n]{2,20})[）)]/g;

/** A name whose role is printed in parentheses: `Sofia Marchetti (Quality
 * Lead)`. The bracket has to hold a role head noun and no address, so an
 * attendance note (`Hilary Nwosu (absent, no diary)`) and a company contact
 * block (`Acme Robotics Inc (sales@…)`) stay out.
 */
const LATIN_NAME_WITH_ROLE_PAREN =
  /(?:^|[\s(,;/：:（])([A-Z][a-z]+(?: [A-Z][a-z]+){1,2})\s*[（(]([^（）()\n]{2,45})[）)]/g;

/**
 * The sender of a Chinese message line: `宋佳：…打你电话 159 …`.
 *
 * A bare `名字：` is a field label as often as a sender, so the line has to
 * carry a phone number and a first-person address, and known labels are
 * refused. The phone proves the line is a message about reaching someone; the
 * pronoun proves it is written by that person in the first person.
 */
const CJK_MESSAGE_SENDER =
  /(?:^|\n)[ \t]*([\u4e00-\u9fa5]{2,3})[:：]([^\n]*\d[\d \t-]{6,}\d[^\n]*)/g;
const CJK_NOT_A_SENDER: ReadonlySet<string> = new Set([
  '时间',
  '地点',
  '提示',
  '说明',
  '内容',
  '事项',
  '通知',
  '原因',
  '结果',
]);

/**
 * A letter's closing line. What follows it is the signature, which is the
 * single highest-precision name signal in an English letter — and the one the
 * corpus showed was missing: every Chinese form had a signature rule and almost
 * no English letter did.
 */
const CLOSING_PHRASE =
  /^(?:(?:best|kind|warm|warmest|many)\s+)?(?:regards|wishes|thanks|thank\s+you|sincerely|cheers|yours|faithfully)[,.]?$|^(?:yours\s+(?:sincerely|faithfully|truly|respectfully)|mit\s+freundlichen\s+grüßen|freundliche\s+grüße|bien\s+(?:à|a)\s+vous|bien\s+cordialement|cordialement|atentamente|saludos\s+cordiales|un\s+saludo|atenciosamente|cordiali\s+saluti|met\s+vriendelijke\s+groet(?:en)?|z\s+poważaniem)[,!.]?$/i;

/**
 * Words that make a Title-Case line a company or a job title instead of a name.
 *
 * Without it, "Sincerely,\n\nNorthbridge Labs" reads as a signatory called
 * Northbridge Labs and "Regards,\n\nChief Technology Officer" as a person
 * called Chief Technology Officer. This is a stoplist built from the words that
 * took that position on the corpus, not a lexicon of all companies.
 */
const NOT_A_PERSON_WORD: ReadonlySet<string> = new Set([
  'agency',
  'analyst',
  'architect',
  'assistant',
  'association',
  'bank',
  'capital',
  'center',
  'centre',
  'chief',
  'college',
  'company',
  'consultant',
  'consulting',
  'coordinator',
  'corp',
  'corporation',
  'council',
  'department',
  'director',
  'direktor',
  'doktor',
  'division',
  'education',
  'engineer',
  'enterprises',
  'executive',
  'foundation',
  'founder',
  'gmbh',
  'group',
  'head',
  'holdings',
  'inc',
  'industries',
  'ingenieur',
  'institute',
  'international',
  'labs',
  'lead',
  'limited',
  'llc',
  'ltd',
  'manager',
  'meister',
  'media',
  'networks',
  'officer',
  'office',
  'partners',
  'plc',
  'president',
  'press',
  'professor',
  'school',
  'scientist',
  'secretary',
  'senior',
  'services',
  'software',
  'solutions',
  'specialist',
  'studios',
  'systems',
  'team',
  'technologies',
  'technology',
  'trust',
  'university',
  'ventures',
  'vice',
]);

/**
 * The name in a standalone Title-Case line, or null.
 *
 * Two or three tokens, every one of them a capitalised word or a bare initial,
 * and none of them a company or role word. Four or more tokens is a sentence
 * fragment; a lowercase token is a phrase ("Head of Data Platform"), not a name.
 */
function latinPersonLine(line: string): string | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens.length < 2 || tokens.length > 3) return null;
  if (
    !tokens.every((token) => /^[A-Z\u00c0-\u00de](?:[a-z\u00e0-\u017f'\u2019.-]+|\.)$/.test(token))
  ) {
    return null;
  }
  if (tokens.some((token) => NOT_A_PERSON_WORD.has(token.toLowerCase().replace(/\.$/, '')))) {
    return null;
  }
  return tokens.join(' ');
}

/** A CJK role head noun that turns a bracket into a job title. */
const CJK_ROLE_HEAD =
  /(?:总工程师|總工程師|工程师|工程師|管理员|管理員|经理|經理|主管|负责人|負責人|专员|專員|总监|總監|主任|助理|会计|會計|审计师|審計師|律师|律師|顾问|顧問|代表|老师|老師|教师|教師|教授|讲师|講師|医生|醫生|医师|醫師|护士|護士|药师|藥師|技师|技師|社长|社長|部长|部長|課長|课长|係長|理事长|理事長|理事|院长|院長|店长|店長|站长|站長|组长|組長|队长|隊長|文员|文員|秘书|秘書|编辑|編輯|设计师|設計師|分析师|分析師|研究员|研究員|主席|总裁|總裁|科长|科長|处长|處長|局长|局長|馆长|館長|校长|校長|书记|書記|委员|委員|干事|幹事|操作员|操作員|调度员|調度員|检验员|檢驗員|驾驶员|駕駛員|厨师|廚師|导游|導遊|翻译|翻譯|教练|教練|主持|合伙人|合夥人|咨询师|諮詢師|评估师|評估師|营养师|營養師|摄影师|攝影師|程序员|程式員|技术员|技術員|业务员|業務員|销售员|銷售員)$/;

/**
 * A CJK name immediately followed by its role in brackets.
 *
 * `收货预约：周启明（仓储主管）` and `顾晓雯（系统管理员）` print the role in
 * brackets without a label this rule needs to know. The bracket only proves a
 * person when it holds a role head noun, so a place or a date in brackets stays
 * out. OCR can put a single space between every glyph; only that form is
 * collapsed (`collapseOcrCjkSpacing`), keeping a real Japanese word space.
 */
const CJK_ROLE_PAREN_PAIR =
  /([\u3040-\u30ff\u3400-\u9fff](?:[ \t\u3000]?[\u3040-\u30ff\u3400-\u9fff]){1,4})[ \t\u3000]*[（(]([^（）()\n]{2,24})[）)]/g;

interface CjkNameRolePair {
  readonly nameRaw: string;
  readonly roleRaw: string;
  readonly name: string;
  readonly role: string;
  readonly nameStart: number;
  readonly roleStart: number;
  readonly length: number;
  readonly evidence: string;
}

/** Validate and normalise a CJK role bracket, or return null. */
function cjkRoleFromParen(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 20) return null;
  if (/[0-9@\n]/.test(trimmed)) return null;
  if (!/^[\u3040-\u30ff\u3400-\u9fffA-Za-z·&.\- \t]+$/.test(trimmed)) return null;
  const value = collapseOcrCjkSpacing(trimmed);
  return CJK_ROLE_HEAD.test(value) ? value : null;
}

interface ParsedCjkName {
  readonly name: string;
  readonly glyphStart: number;
}

/** Validate and normalise a CJK name before a role bracket, or return null. */
function cjkNameFromParen(raw: string): ParsedCjkName | null {
  const value = collapseOcrCjkSpacing(raw);
  if (!/^[\u3040-\u30ff\u3400-\u9fff]{2,5}$/.test(value)) return null;
  const accept = (name: string, glyphStart: number): ParsedCjkName | null => {
    if (CJK_FIELD_LABELS.has(name)) return null;
    return { name, glyphStart };
  };
  if (value.length <= 4) return accept(value, 0);
  // Five glyphs means a sentence character sits in front of the name inside
  // the greedy match (`日常事务由顾晓雯（系统管理员）` matched `务由顾晓雯`). A
  // leading particle marks the boundary directly; otherwise fall back to the
  // surname-frequency split the honorific rule already uses.
  for (let index = 0; index < value.length - 1; index++) {
    if (!LEADING_PARTICLES.has(value[index]!)) continue;
    const candidate = accept(value.slice(index + 1), index + 1);
    if (candidate !== null) return candidate;
  }
  const split = cjkNameBeforeHonorific(value, value.length);
  if (split === null) return null;
  return accept(split.name, split.start);
}

/** Index in the raw CJK phrase where glyph number `glyphStart` begins. */
function rawOffsetOfCjkGlyph(raw: string, glyphStart: number): number {
  if (glyphStart <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < raw.length; index++) {
    if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(raw[index]!)) continue;
    if (seen === glyphStart) return index;
    seen++;
  }
  return raw.length;
}

function cjkNameRolePairs(text: string): CjkNameRolePair[] {
  const out: CjkNameRolePair[] = [];
  for (const match of text.matchAll(CJK_ROLE_PAREN_PAIR)) {
    const nameRaw = match[1]!;
    const roleRaw = match[2]!;
    const role = cjkRoleFromParen(roleRaw);
    if (role === null) continue;
    const parsed = cjkNameFromParen(nameRaw);
    if (parsed === null) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const rawOffset = rawOffsetOfCjkGlyph(nameRaw, parsed.glyphStart);
    const nameStart = match.index + rawOffset;
    const roleStart = match.index + match[0].lastIndexOf(roleRaw);
    out.push({
      nameRaw: nameRaw.slice(rawOffset),
      roleRaw,
      name: parsed.name,
      role,
      nameStart,
      roleStart,
      length: match[0].length,
      evidence: match[0].trim(),
    });
  }
  return out;
}

const EMAIL_NAME_HONORIFIC = /^(?:(?:Mr|Mrs|Ms|Dr|Prof)\.?[ \t]+)+/i;
const LATIN_NAME_PHRASE =
  /(?<![A-Za-z\u00c0-\u00ff])[A-Z\u00c0-\u00d6\u00d8-\u00de][A-Za-z\u00c0-\u00ff'\u2019.-]*(?:[ \t](?:[A-Z\u00c0-\u00d6\u00d8-\u00de][A-Za-z\u00c0-\u00ff'\u2019.-]*|[A-Z]\.?)){1,2}(?![A-Za-z\u00c0-\u00ff])/g;

/** Fold a Latin name token to its comparison form (accents, case and marks dropped). */
function foldLatinToken(token: string): string {
  return token
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

interface MailIdentity {
  readonly local: string;
  readonly parts: readonly string[];
  readonly line: number;
}

function lineIndexAt(text: string, offset: number): number {
  let line = 0;
  for (let index = 0; index < offset; index++) if (text[index] === '\n') line++;
  return line;
}

/** Structured comparison: a mail local part carries the person's full name. */
function mailMatchesName(parts: readonly string[], name: readonly string[]): boolean {
  const first = name[0]!;
  const rest = name.slice(1).join('');
  if (parts.length === 1) return parts[0] === first + rest;
  const firstOk = parts[0] === first || (parts[0]!.length === 1 && parts[0] === first[0]);
  return firstOk && parts.slice(1).join('') === rest;
}

const TRAILING_LABELS = new Set([
  'tel',
  'telephone',
  'phone',
  'mobile',
  'email',
  'mail',
  'address',
  'date',
  'fax',
  'dept',
  'department',
]);

/**
 * Drop trailing field labels captured by the greedy Latin-name pattern.
 * "Contact: John Smith Tel: ..." must yield "John Smith", not "John Smith Tel".
 *
 * The loop stops at one token, so the result is never empty for a non-empty
 * input and the caller does not need to test for that. A guard for it was here
 * and could not be reached: the pattern that produces the input requires a
 * capital letter, and a one-token list is never joined to "".
 */
function trimTrailingLabels(name: string): string {
  const tokens = name.trim().split(/\s+/);
  while (tokens.length > 1) {
    const last = tokens.at(-1)!;
    if (!TRAILING_LABELS.has(last.toLowerCase().replace(/[.:]$/, ''))) break;
    tokens.pop();
  }
  return tokens.join(' ');
}

const CJK_ROLE_SUFFIX_WORDS =
  /(?:总工程师|總工程師|工程师|工程師|管理员|管理員|经理|經理|主管|负责人|負責人|专员|專員|总监|總監|主任|助理|会计|會計|审计师|審計師|律师|律師|顾问|顧問|代表|老师|老師|教师|教師|教授|讲师|講師|医生|醫生|医师|醫師|护士|護士|药师|藥師|技师|技師|社长|社長|部长|部長|課長|课长|係長|理事长|理事長|理事|院长|院長|店长|店長|站长|站長|组长|組長|队长|隊長|文员|文員|秘书|秘書|编辑|編輯|设计师|設計師|分析师|分析師|研究员|研究員|主席|总裁|總裁|科长|科長|处长|處長|局长|局長|馆长|館長|校长|校長|书记|書記|委员|委員|干事|幹事|操作员|操作員|调度员|調度員|检验员|檢驗員|驾驶员|駕駛員|厨师|廚師|导游|導遊|翻译|翻譯|教练|教練|主持|合伙人|合夥人|咨询师|諮詢師|评估师|評估師|营养师|營養師|摄影师|攝影師|程序员|程式員|技术员|技術員|业务员|業務員|销售员|銷售員)$/;

function looksLikeCjkRoleHeading(raw: string): boolean {
  const value = raw.trim();
  if (value.length < 2 || value.length > 14) return false;
  if (!/^[\u4e00-\u9fa5]+$/.test(value)) return false;
  return CJK_ROLE_SUFFIX_WORDS.test(value);
}

function startsLikeCjkSurname(value: string): boolean {
  if (!/^[\u4e00-\u9fa5]{2,4}$/.test(value)) return false;
  if (CJK_FIELD_LABELS.has(value)) return false;
  // A four-character document heading (`任职通知`, `更名说明`) often starts
  // with a surname character and sits beside contact details; the title noun
  // at its end says it is a heading, not a person.
  if (
    /(?:通知|公告|说明|须知|合同|协议|纪要|申请|确认|回执|报告|方案|计划|名单|表格|清单|介绍|指南|办法|规定|章程)$/.test(
      value,
    )
  ) {
    return false;
  }
  if (COMPOUND_SURNAMES.some((surname) => value.startsWith(surname))) return true;
  return COMMON_SURNAMES.has(value[0]!);
}

/** Heuristic person-name extraction for non-templated documents. */
export function findPersonNames(text: string): Candidate[] {
  const out: Candidate[] = [];

  for (const match of text.matchAll(CJK_NAME_LABEL)) {
    const name = match[1]!;
    if (CJK_FIELD_LABELS.has(name)) continue;
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.92,
      extractor: 'pattern:person-name',
      evidence: match[0],
    });
  }

  for (const match of text.matchAll(CJK_HONORIFIC)) {
    const split = cjkNameBeforeHonorific(text, match.index);
    if (split === null) continue;
    const { start, name } = split;
    if (CJK_FIELD_LABELS.has(name)) continue;
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.9,
      extractor: 'pattern:person-name',
      evidence: text.slice(start, match.index + match[0].length),
    });
  }

  // `原联系人王海涛（wanghaitao@…）`: the label and the name touch, and the
  // address in parentheses is the evidence that the three characters between
  // them are a person rather than a word.
  for (const match of text.matchAll(CJK_NAME_WITH_EMAIL)) {
    const name = match[1]!;
    if (CJK_FIELD_LABELS.has(name)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0],
    });
  }

  for (const match of text.matchAll(LATIN_NAME_LABEL)) {
    const name = trimTrailingLabels(match[1]!);
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.9,
      extractor: 'pattern:person-name',
      evidence: match[0],
    });
  }

  // "Mr. Tomasz Wisniewski" — the honorific is the document's own statement
  // that the next words are a person, which is why a bare surname after it
  // ("Dear Ms. Chen") still does not qualify: that is one token, and the label
  // wants full names.
  for (const match of text.matchAll(LATIN_HONORIFIC_NAME)) {
    const name = match[1]!;
    if (
      name
        .split(/[ \t]+/)
        .some((token) => NOT_A_PERSON_WORD.has(token.toLowerCase().replace(/\.$/, '')))
    ) {
      continue;
    }
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0],
    });
  }

  // "Daniel Okafor (daniel.okafor@…)" — a name written next to an address is
  // that address's owner. The line guard rejects "Acme Robotics Inc (sales@…)".
  for (const match of text.matchAll(LATIN_NAME_WITH_EMAIL)) {
    const name = latinPersonLine(match[1]!);
    if (name === null) continue;
    const start = match.index + match[0].indexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.85,
      extractor: 'pattern:person-name',
      evidence: match[0],
    });
  }

  // `Sofia Marchetti (Quality Lead)`: the bracket states the role, so the
  // phrase before it is a person even without a label or a contact detail.
  for (const match of text.matchAll(LATIN_NAME_WITH_ROLE_PAREN)) {
    const role = match[2]!.trim().replace(/^(?:our|the|a|an)\s+/i, '');
    if (/^(?:absent|no\b)/i.test(role)) continue;
    if (!looksLikeEnglishRole(role)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const name = match[1]!;
    const start = match.index + match[0].indexOf(name);
    if (out.some((existing) => existing.value === normalizePersonName(name))) continue;
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // `提货协调：Michael Fenn（调度经理）`: a labelled bilingual block names a
  // Latin contact in the same shape as a Chinese one.
  for (const match of text.matchAll(CJK_LABELLED_LATIN_ROLE)) {
    const name = match[1]!;
    const role = match[2]!.trim();
    // The bracket proves the Latin phrase is a person: a role or a phone number
    // beside the name both do that, while only a role fills `job_title`.
    if (!looksLikeRole(role) && !looksLikeEnglishRole(role) && !/\d/.test(role)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].indexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // `宋佳：…打你电话 159 2201 7743`: a message line opens with its sender.
  for (const match of text.matchAll(CJK_MESSAGE_SENDER)) {
    const name = match[1]!;
    if (CJK_FIELD_LABELS.has(name) || CJK_NOT_A_SENDER.has(name)) continue;
    if (!/[我你咱俺]/.test(match[2]!)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].indexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.85,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // `收货预约：周启明（仓储主管）` / `顾晓雯（系统管理员）`: a CJK role
  // bracket proves the name before it, whatever label opens the line.
  for (const pair of cjkNameRolePairs(text)) {
    const raw = pair.nameRaw.trim();
    push(out, {
      value: normalizePersonName(pair.name),
      raw,
      charStart: pair.nameStart,
      charEnd: pair.nameStart + pair.nameRaw.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: pair.evidence,
    });
  }

  // Signature blocks: a short line of 2-4 CJK characters near the end of the
  // document, optionally followed by a title line.
  const lines = text.split('\n');
  let offset = 0;
  const total = text.length;
  for (const line of lines) {
    const trimmed = line.trim();
    const start = offset + line.indexOf(trimmed);
    offset += line.length + 1;
    if (trimmed.length < 2 || trimmed.length > 4) continue;
    if (!/^[\u4e00-\u9fa5]{2,4}$/.test(trimmed)) continue;
    if (CJK_FIELD_LABELS.has(trimmed)) continue;
    // Four characters is a name only when the surname takes two of them.
    // `顺颂商祺` is a letter's closing formula, printed on its own line in
    // exactly the place a signature goes.
    if (trimmed.length === 4 && !COMPOUND_SURNAMES.some((surname) => trimmed.startsWith(surname))) {
      continue;
    }
    if (start < total * 0.6) continue;
    push(out, {
      value: normalizePersonName(trimmed),
      raw: trimmed,
      charStart: start,
      charEnd: start + trimmed.length,
      confidence: 0.55,
      extractor: 'pattern:signature',
      evidence: trimmed,
    });
  }

  // The English signature: the first non-empty line after a closing phrase.
  // Only the first line is considered. "Best regards," is sometimes followed by
  // a company rather than a person, and looking further down the block would
  // turn that into a name; stopping at the first line keeps the rule to what
  // the closing phrase actually promises.
  let latinOffset = 0;
  let afterClosing = false;
  for (const line of lines) {
    const trimmed = line.trim();
    const start = latinOffset + line.indexOf(trimmed);
    latinOffset += line.length + 1;
    if (trimmed.length === 0) continue;
    if (afterClosing) {
      afterClosing = false;
      const name = latinPersonLine(trimmed);
      if (name !== null) {
        push(out, {
          value: normalizePersonName(name),
          raw: name,
          charStart: start,
          charEnd: start + name.length,
          confidence: 0.5,
          extractor: 'pattern:signature',
          evidence: trimmed,
        });
      }
      continue;
    }
    if (CLOSING_PHRASE.test(trimmed)) afterClosing = true;
  }

  // A name the document prints beside an address whose local part is that
  // name (`grace.adeyemi@`, `f.mcallister@`, or `iris@` in the same contact
  // block) is the name of the person who owns the address.
  const mails: MailIdentity[] = [];
  for (const mail of findEmails(text)) {
    const local = mail.value.slice(0, mail.value.indexOf('@'));
    const parts = local
      .split(/[._+-]+/)
      .map((part) => foldLatinToken(part))
      .filter((part) => part.length > 0);
    if (parts.length === 0) continue;
    mails.push({ local, parts, line: lineIndexAt(text, mail.charStart) });
  }
  if (mails.length > 0) {
    for (const match of text.matchAll(LATIN_NAME_PHRASE)) {
      if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
      let phrase = match[0].trim();
      let start = match.index;
      const honorific = EMAIL_NAME_HONORIFIC.exec(phrase);
      if (honorific !== null) {
        start += honorific[0].length;
        phrase = phrase.slice(honorific[0].length).trim();
      }
      const tokens = phrase.split(/[ \t]+/);
      if (tokens.length < 2 || tokens.length > 3) continue;
      if (
        !tokens.every((token) => /^[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'\u2019.-]*$/.test(token))
      )
        continue;
      const folded = tokens.map((token) => foldLatinToken(token));
      if (folded.some((token) => token.length === 0 || NOT_A_PERSON_WORD.has(token))) continue;
      const line = lineIndexAt(text, start);
      const matched = mails.some((mail) => {
        if (mailMatchesName(mail.parts, folded)) return true;
        if (mail.parts.length !== 1) return false;
        const single = mail.parts[0]!;
        if (single.length < 3 || Math.abs(mail.line - line) > 4) return false;
        return folded[0] === single || folded[folded.length - 1] === single;
      });
      if (!matched) continue;
      const value = normalizePersonName(phrase);
      const key = value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
      if (
        out.some(
          (existing) => existing.value.normalize('NFKC').toLowerCase().replace(/\s+/g, '') === key,
        )
      ) {
        continue;
      }
      push(out, {
        value,
        raw: phrase,
        charStart: start,
        charEnd: start + phrase.length,
        confidence: 0.88,
        extractor: 'pattern:person-name',
        evidence: match[0].trim(),
      });
    }
  }

  // `数据负责人魏岚，电话` / `新的渠道经理是陈思远，邮箱`: a role word followed
  // directly by the person it introduces. The surname check keeps a verb
  // phrase (`经理表示`) from becoming a name.
  const roleThenName =
    /(?:经理|主管|负责人|总监|主任|专员|老师|工程师|会计|律师|医生|助理|代表)(?:是|为)?([\u4e00-\u9fa5]{2,4})(?=[，,。；;：:\s]|电话|手机|邮箱|@|$)/g;
  for (const match of text.matchAll(roleThenName)) {
    const name = match[1]!;
    if (!startsLikeCjkSurname(name)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // `Caretaker: Bill Mercer` — a role label introduces the person on the
  // same line.
  const roleLabelName = new RegExp(
    `(?:^|\\n)[ \\t]*([A-Za-z\\u00c0-\\u00ff][A-Za-z\\u00c0-\\u00ff' .&/-]{1,40}?)[ \\t]*:[ \\t]*(${EN_NAME.replace(/^\^/, '')})`,
    'g',
  );
  for (const match of text.matchAll(roleLabelName)) {
    const label = match[1]!.trim();
    if (!looksLikeEnglishRole(label)) continue;
    const name = match[2]!.trim();
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    if (out.some((existing) => existing.value === normalizePersonName(name))) continue;
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // Line-shaped CJK names: a short line beside a role line, a tabular row
  // that also carries a phone or an email, or a name opening a sentence with
  // a time marker (`秦朗今天下午外出`).
  const nameLines = text.split('\n');
  let nameLineOffset = 0;
  const nameLineStarts: number[] = [];
  for (const line of nameLines) {
    nameLineStarts.push(nameLineOffset);
    nameLineOffset += line.length + 1;
  }
  const addCjkName = (name: string, start: number, evidence: string, confidence: number): void => {
    if (!startsLikeCjkSurname(name)) return;
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence,
      extractor: 'pattern:person-name',
      evidence,
    });
  };
  for (let index = 0; index < nameLines.length; index++) {
    const line = nameLines[index]!;
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const base = nameLineStarts[index]! + line.indexOf(trimmed);
    const next =
      nameLines
        .slice(index + 1)
        .find((entry) => entry.trim().length > 0)
        ?.trim() ?? '';
    if (/^[\u4e00-\u9fa5]{2,4}$/.test(trimmed)) {
      if (next.length > 0 && looksLikeCjkRoleHeading(next)) {
        addCjkName(trimmed, base, `${trimmed} / ${next}`, 0.86);
      } else if (startsLikeCjkSurname(trimmed)) {
        const nearby = text.slice(Math.max(0, base - 80), base + trimmed.length + 120);
        if (/@|\d[\d \t().-]{6,}\d/.test(nearby)) {
          addCjkName(trimmed, base, trimmed, 0.84);
        }
      }
      continue;
    }
    const cells = trimmed
      .split(/[ \t]{2,}|[\u3000]+/)
      .map((cell) => cell.trim())
      .filter(Boolean);
    if (cells.length >= 2 && /^[\u4e00-\u9fa5]{2,4}$/.test(cells[0]!)) {
      const rest = cells.slice(1).join(' ');
      if (
        looksLikeCjkRoleHeading(cells[1]!) ||
        cells.some((cell) => looksLikeCjkRoleHeading(cell)) ||
        rest.includes('@') ||
        /\d[\d \t().-]{6,}\d/.test(rest)
      ) {
        addCjkName(cells[0]!, base, trimmed, 0.86);
      }
    }
    const sentenceStart =
      /^([\u4e00-\u9fa5]{2,3})(?=今天|明天|昨日|昨天|下午|上午|现在|已经|正在|将于|外出|请假|负责|联系)/.exec(
        trimmed,
      );
    if (sentenceStart !== null && startsLikeCjkSurname(sentenceStart[1]!)) {
      addCjkName(sentenceStart[1]!, base, trimmed, 0.84);
    }
  }

  // A timestamped chat sender who states a phone number on the same line is
  // giving their own contact details: `[2026-03-02 09:21] 王海涛: 打我手机 …`.
  const chatSender =
    /(?:^|\n)[ \t]*(?:\[[0-9][^\n\]]{0,29}\][ \t]*|[0-9]{1,2}:[0-9]{2}[ \t]+)([\u4e00-\u9fa5]{2,4})[:：]([^\n]*)/g;
  for (const match of text.matchAll(chatSender)) {
    const name = match[1]!;
    const rest = match[2]!;
    if (!/\d[\d \t().-]{6,}\d/.test(rest)) continue;
    if (!startsLikeCjkSurname(name)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].indexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.86,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // `María José Cárdenas` / `Colin Marsh, Shift Lead`: a Title-Case name on
  // its own line before a role line, or followed by a comma and a role.
  const latinStandaloneLines = text.split('\n');
  let latinLineOffset = 0;
  for (let index = 0; index < latinStandaloneLines.length; index++) {
    const line = latinStandaloneLines[index]!;
    const trimmed = line.trim();
    const start = latinLineOffset + line.indexOf(trimmed);
    latinLineOffset += line.length + 1;
    if (trimmed.length === 0 || trimmed.length > 48) continue;
    if (/\d|@|[|/:：;；]/.test(trimmed)) continue;
    const tokens = trimmed.split(/[ \t]+/);
    if (tokens.length < 2 || tokens.length > 4) continue;
    if (
      !tokens.every(
        (token) =>
          /^(?:[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'’.-]+|[A-Z]\.?|de|van|der|la|del)$/.test(
            token,
          ) && !NOT_A_PERSON_WORD.has(token.toLowerCase().replace(/\.$/, '')),
      )
    ) {
      continue;
    }
    const next =
      latinStandaloneLines
        .slice(index + 1)
        .find((entry) => entry.trim().length > 0)
        ?.trim() ?? '';
    if (next.length > 0 && (looksLikeEnglishRole(next) || looksLikeCjkRoleHeading(next))) {
      const value = normalizePersonName(trimmed);
      if (out.some((existing) => existing.value === value)) continue;
      push(out, {
        value,
        raw: trimmed,
        charStart: start,
        charEnd: start + trimmed.length,
        confidence: 0.85,
        extractor: 'pattern:person-name',
        evidence: trimmed,
      });
    }
  }

  // Japanese name with the customary space between surname and given name:
  // `山田 太郎`, `営業部長 佐藤 由紀`, `小林 健です`.
  const jaInline =
    /([\u4e00-\u9fa5]{1,3}[ \t\u3000][\u4e00-\u9fa5]{1,3})(?:です|と申します|と申し上げます|より|宛て|宛|は|が)/g;
  for (const match of text.matchAll(jaInline)) {
    const name = match[1]!.replace(/[ \t\u3000]+/g, ' ');
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    push(out, {
      value: normalizePersonName(name),
      raw: match[1]!,
      charStart: match.index,
      charEnd: match.index + match[1]!.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }
  for (let index = 0; index < nameLines.length; index++) {
    const line = nameLines[index]!;
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.length > 20) continue;
    const start = nameLineStarts[index]! + line.indexOf(trimmed);
    const heading =
      /^(?:[^\n]{0,8}?)[ \t\u3000]*([\u4e00-\u9fa5]{1,3}[ \t\u3000][\u4e00-\u9fa5]{1,3})$/.exec(
        trimmed,
      );
    if (
      heading !== null &&
      !/部長|課長|主任|担当|社長|係長|店長|所長|室長|理事長/.test(heading[1]!)
    ) {
      const context = text.slice(Math.max(0, start - 80), start + trimmed.length + 80);
      const kana = /[\u3040-\u30ff]/.test(context);
      const marker = /@|〒|TEL|電話|部長|課長|主任|担当|社長|理事長|様|先生/.test(context);
      if ((kana || marker) && marker) {
        push(out, {
          value: normalizePersonName(heading[1]!.replace(/[ \t\u3000]+/g, ' ')),
          raw: heading[1]!,
          charStart: start + trimmed.lastIndexOf(heading[1]!),
          charEnd: start + trimmed.lastIndexOf(heading[1]!) + heading[1]!.length,
          confidence: 0.86,
          extractor: 'pattern:person-name',
          evidence: trimmed,
        });
      }
    }
  }

  // `담당자: 박준호 대리` — a Korean contact label names the person and,
  // when present, the role beside them.
  const koLabelled =
    /(?:^|\n)[ \t]*(?:담당자|담당|성명|이름|연락처)[ \t]*[:：][ \t]*([\uac00-\ud7a3]{2,4})(?:[ \t]+([\uac00-\ud7a3]{1,6}))?/g;
  for (const match of text.matchAll(koLabelled)) {
    const name = match[1]!;
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: name,
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.9,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // Korean names: a stand-alone Hangul line near Hangul role/contact context,
  // or `박준호 대리` in a table cell.
  const koCell =
    /^([\uac00-\ud7a3]{2,4})[ \t]+(?:대리|과장|부장|차장|팀장|사원|주임|실장|이사|상무|전무)$/gm;
  for (const match of text.matchAll(koCell)) {
    push(out, {
      value: match[1]!,
      raw: match[1]!,
      charStart: match.index,
      charEnd: match.index + match[1]!.length,
      confidence: 0.88,
      extractor: 'pattern:person-name',
      evidence: match[0],
    });
  }
  for (let index = 0; index < nameLines.length; index++) {
    const line = nameLines[index]!;
    const trimmed = line.trim();
    if (!/^[\uac00-\ud7a3]{2,4}$/.test(trimmed)) continue;
    const start = nameLineStarts[index]! + line.indexOf(trimmed);
    const context = text.slice(Math.max(0, start - 90), start + trimmed.length + 90);
    if (!/(?:과장|대리|부장|차장|팀장|사원|주임|실장|이사|@|Tel|Mobile|전화)/.test(context))
      continue;
    push(out, {
      value: trimmed,
      raw: trimmed,
      charStart: start,
      charEnd: start + trimmed.length,
      confidence: 0.86,
      extractor: 'pattern:person-name',
      evidence: trimmed,
    });
  }

  // Cyrillic name: two or three Title-Case Cyrillic words on their own line,
  // next to a Cyrillic role or contact block. Organization forms in guillemets
  // or after `ООО` are not on a plain name line.
  const cyrNameLine = /^([А-ЯЁ][а-яё]+[ \t]+[А-ЯЁ][а-яё]+(?:[ \t]+[А-ЯЁ][а-яё]+)?)$/;
  for (let index = 0; index < nameLines.length; index++) {
    const line = nameLines[index]!;
    const trimmed = line.trim();
    const match = cyrNameLine.exec(trimmed);
    if (match === null) continue;
    const start = nameLineStarts[index]! + line.indexOf(trimmed);
    const context = text.slice(Math.max(0, start - 120), start + trimmed.length + 120);
    if (
      !/@|\+?\d[\d ().-]{6,}\d|Руководитель|Менеджер|Директор|Инженер|Бухгалтер|Секретарь/.test(
        context,
      )
    ) {
      continue;
    }
    push(out, {
      value: match[1]!,
      raw: match[1]!,
      charStart: start,
      charEnd: start + match[1]!.length,
      confidence: 0.86,
      extractor: 'pattern:person-name',
      evidence: trimmed,
    });
  }

  // `"Hi, it's Ben Aldridge here.` — a speaker introduces themselves in a
  // transcript.
  const selfIntro =
    /\b(?:it'?s|I'?m|I am|my name is|this is)[ \t]+([A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'’.-]+(?:[ \t]+[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'’.-]+){1,2})/g;
  for (const match of text.matchAll(selfIntro)) {
    const name = match[1]!;
    const tokens = name.split(/[ \t]+/);
    if (tokens.length < 2 || tokens.length > 3) continue;
    if (tokens.some((token) => NOT_A_PERSON_WORD.has(token.toLowerCase()))) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.82,
      extractor: 'pattern:person-name',
      evidence: match[0],
    });
  }

  // A role introduced by `our`/`the` followed by a name in prose:
  // `contact our communications lead Nadia Petrov on …`.
  const roleIntroducesName = new RegExp(
    `\\b(?:[Tt]he|[Oo]ur|[Aa]|[Aa]n)[ \\t]+((?:[a-z\\u00e0-\\u00ff-]+[ \\t]+){1,3}[a-z\\u00e0-\\u00ff-]+?)[ \\t]+(${EN_NAME})\\b`,
    'g',
  );
  for (const match of text.matchAll(roleIntroducesName)) {
    const role = match[1]!.trim();
    const name = match[2]!.trim();
    if (!looksLikeEnglishRole(role)) continue;
    if (!hasReachableContactForName(text, name)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    if (out.some((existing) => existing.value === normalizePersonName(name))) continue;
    const start = match.index + match[0].lastIndexOf(name);
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: start,
      charEnd: start + name.length,
      confidence: 0.85,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // `Name, Role` in prose or a contact line: `Amara Diallo, Events Coordinator`.
  const inlineNameRole =
    /(?<![A-Za-z\u00c0-\u00ff])([A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'’.-]*(?:[ \t]+[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'’.-]*){1,2})[ \t]*,[ \t]*(?:the[ \t]+)?([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff'’ .&/-]{1,40})/g;
  for (const match of text.matchAll(inlineNameRole)) {
    const name = match[1]!.trim();
    const role = trimTrailingSet(match[2]!.trim(), '.,;:');
    if (/[—–]|\s-\s/.test(role)) continue;
    if (!looksLikeEnglishRole(role)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    if (out.some((existing) => existing.value === normalizePersonName(name))) continue;
    push(out, {
      value: normalizePersonName(name),
      raw: name,
      charStart: match.index,
      charEnd: match.index + name.length,
      confidence: 0.85,
      extractor: 'pattern:person-name',
      evidence: match[0].trim(),
    });
  }

  // A Latin table row: `Meridian Ltd    Grace Adeyemi    020 7946 0321    UK`.
  // The row must carry a phone or an address; the cell that reads as a
  // two-token Title-Case name is the person in the contact column.
  for (let index = 0; index < nameLines.length; index++) {
    const line = nameLines[index]!;
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const cells = trimmed
      .split(/[ \t]{2,}|[\u3000]+/)
      .map((cell) => cell.trim())
      .filter(Boolean);
    if (cells.length < 2) continue;
    if (!cells.some((cell) => /@|\d[\d \t().-]{6,}\d/.test(cell))) continue;
    const base = nameLineStarts[index]! + line.indexOf(trimmed);
    for (let cellIndex = 0; cellIndex < cells.length - 1; cellIndex++) {
      const cell = cells[cellIndex]!;
      const following = cells[cellIndex + 1]!;
      if (!/@|\d[\d \t().-]{6,}\d/.test(following)) continue;
      const person = latinPersonLine(cell);
      if (person === null) continue;
      if (looksLikeEnglishRole(person)) continue;
      const lastWord = person.split(/\s+/).at(-1)!.toLowerCase();
      if (
        /^(?:co|ltd|inc|llc|corp|limited|company|group|labs|labels|cartons|tapes|systems|services|solutions|analytics|consulting|partners|press|studio|logistics|financial|school|institute|trust|association|clinic|practice|legal|outdoor|utilities|joinery|lettings|kitchen|trading|capital|management|office|foods|supply|robotics|diagnostics)$/.test(
          lastWord,
        )
      ) {
        continue;
      }
      const value = normalizePersonName(person);
      if (out.some((existing) => existing.value === value)) continue;
      const start = base + trimmed.indexOf(cell) + cell.indexOf(person);
      push(out, {
        value,
        raw: person,
        charStart: start,
        charEnd: start + person.length,
        confidence: 0.86,
        extractor: 'pattern:person-name',
        evidence: trimmed,
      });
    }
  }

  // A chat handle that repeats an email local part: `priyanka.nair:` with
  // `priyanka.nair@tidewateranalytics.com` in the same export.
  for (const mail of findEmails(text)) {
    const local = mail.value.slice(0, mail.value.indexOf('@'));
    const parts = local.split(/[._-]+/);
    if (parts.length < 2 || parts.length > 3) continue;
    if (!parts.every((part) => /^[a-z]{2,}$/.test(part))) continue;
    const escaped = local.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const handle = new RegExp(`(?:^|[\\s\\[])${escaped}\\s*[:：]`, 'i').exec(text);
    if (handle === null) continue;
    const name = parts.map((part) => part[0]!.toUpperCase() + part.slice(1)).join(' ');
    if (parts.some((part) => NOT_A_PERSON_WORD.has(part))) continue;
    if (out.some((existing) => existing.value === name)) continue;
    push(out, {
      value: name,
      raw: handle[0]
        .trim()
        .replace(/[:：]$/, '')
        .trim(),
      charStart:
        handle.index +
        handle[0].indexOf(
          handle[0]
            .trim()
            .replace(/[:：]$/, '')
            .trim(),
        ),
      charEnd:
        handle.index +
        handle[0].indexOf(
          handle[0]
            .trim()
            .replace(/[:：]$/, '')
            .trim(),
        ) +
        handle[0]
          .trim()
          .replace(/[:：]$/, '')
          .trim().length,
      confidence: 0.82,
      extractor: 'pattern:person-name',
      evidence: handle[0].trim(),
    });
  }

  // A pipe-delimited table with named columns.
  for (const cell of pipeTableCells(text)) {
    if (cell.field !== 'full_name') continue;
    const name = normalizePersonName(cell.text);
    if (out.some((existing) => existing.value === name)) continue;
    if (isInstructionContext(text, cell.start, cell.start + cell.text.length)) continue;
    push(out, {
      value: name,
      raw: cell.text,
      charStart: cell.start,
      charEnd: cell.start + cell.text.length,
      confidence: 0.9,
      extractor: 'pattern:table',
      evidence: cell.text,
    });
  }

  return out;
}

const ORG_SUFFIX_ZH =
  /([\u4e00-\u9fa5A-Za-z0-9（）()·& \t\u3000]{2,40}?(?:股份有限公司|有限责任公司|有限公司|业主委员会|委员会|管委会|合作社|管理处|青少年宫|门诊部|幼儿园|集团|事务所|研究院|研究所|大学|学院|医院|银行|中心))/g;

/** Short industry words that finish a Chinese name: `宏图物流`, `启元科技`. */
const CJK_INDUSTRY_ORG =
  /(?<![\u4e00-\u9fa5])([\u4e00-\u9fa5]{2,16}(?:科技|物流|资本))(?=$|[ \t\u3000,，。；;、\-—:：])/g;

/** `我在宁波恒达模具厂做车间主任`: an employer named by `在 … 厂`. */
const CJK_WORKPLACE_ORG =
  /(?:在|于)[ \t]*(?:(?:我|他|她)[ \t]*)?([\u4e00-\u9fa5]{2,16}(?:厂|公司|集团|事务所|医院|学校|银行|合作社))(?=做|担任|工作|任职|上班)/g;

/**
 * Characters a Chinese organization name does not contain.
 *
 * The window above is lazy and suffix-anchored, so it starts wherever it runs
 * out of room: `如有疑问，请联系物业客服中心` produced the organization
 * `请联系物业客服中心`, and `我在苏州锦程物流` produced `我在苏州锦程物流`. Both
 * occur verbatim in their documents, so grounding accepted them and the field
 * held a sentence fragment where a name belongs.
 *
 * The particle list is deliberately short and excludes characters that appear
 * inside real names -- `和` in 和平饭店, `中` in 中国银行 -- and keeps only the
 * ones that make a phrase predicative rather than nominal.
 */
const CJK_ORG_PARTICLE = /[的了是在请您我你于到个]/;
/** Clause openers: a name does not begin with the verb that introduces it. */
const CJK_ORG_OPENER = /^(?:请|联系|致电|咨询|欢迎|详见|参见|如有|需要|可以|关于)/;

/**
 * Drop the particles a name can be introduced by: `我在苏州锦程物流有限公司`
 * is one organization with two pronouns in front of it.
 *
 * Trimming rather than rejecting is what keeps that document's organization,
 * and the opener test that follows is what still refuses `请联系物业客服中心`:
 * stripping `请` leaves `联系...`, which is a verb phrase, not a name.
 */
function trimCjkClausePrefix(value: string): string {
  let index = 0;
  while (index < value.length - 1 && CJK_ORG_PARTICLE.test(value[index]!)) index++;
  // A predicate verb in front of the name (`…起担任杭州云启智能科技有限公司`)
  // means the window began in the sentence rather than at the name. English
  // needs no equivalent because its suffix pattern is bounded by horizontal
  // whitespace; Chinese runs without spaces.
  const predicate =
    /(?:担任|任职于|就职于|供职于|加入|创办|创立|设立|注册于|隶属于|位于|来自|迁至|更名为|委托|聘请|签约)/g;
  let afterVerb = -1;
  for (const match of value.matchAll(predicate)) afterVerb = match.index + match[0].length;
  if (afterVerb > index) index = afterVerb;
  return value.slice(index);
}
/**
 * Latin organization names, anchored on the legal suffix.
 *
 * The separator is horizontal whitespace, not `\s`: with `\s` the pattern ran
 * across a line break and turned the resume headings `EDUCATION` and
 * `University of Washington` into the organization `EDUCATION University`.
 * `University` and `Bank` stay in the suffix list because "University of
 * Washington" and "Bank of China" are named that way and the label cares about
 * the entity the document is about, not only about companies.
 */
const LATIN_CAP = "[A-Z\\u00c0-\\u00de][A-Za-z\\u00c0-\\u017f&.'\u2019-]*";
const LATIN_WORD = "[A-Za-z\\u00c0-\\u017f&.'\u2019-]+";
const ORG_SUFFIX_EN = new RegExp(
  `(?<![A-Za-z\\u00c0-\\u00ff])(${LATIN_CAP}(?:[ \\t]${LATIN_WORD}){0,5}[ \\t]` +
    `(?:Co\\.?,?[ \\t]+(?:Ltd\\.?|LTD\\.?)|Pty[ \\t]+Ltd\\.?|Inc\\.?|INC\\.?|LLC|Ltd\\.?|LTD\\.?|Limited|LIMITED|` +
    `Corp\\.?|CORP\\.?|Corporation|CORPORATION|GmbH|GMBH|Co\\.?|` +
    `LLP|PLC|plc|SARL|SAS|PartG|S\\.A\\.|SA|AB|AS|AG|University|UNIVERSITY|Bank|BANK|` +
    `Srl|S\\.r\\.l\\.|sp\\.?[ \\t]+z[ \\t]+o\\.?[ \\t]*o\\.?))` +
    `(?![A-Za-z\\u00c0-\\u00ff0-9])`,
  'g',
);

/**
 * The organization an opening salutation addresses: `To the team at
 * Brightwater Foods,`. A letter's addressee is a party the document is about,
 * and the model reads the field description's "clients ... excluded" clause
 * and omits it (doc-024). The line carries no colon, so scope does not classify
 * it as a recipient label; this pattern supplies the value instead.
 */
const ADDRESSEE_SALUTATION =
  /^[ \t]*To the (?:team|people|staff|office) at ([^,\n]{2,60}?)[,.]?[ \t]*$/gm;

/**
 * Words that are a section heading, a table header or a role — never part of a
 * legal name.
 *
 * `Vendor Contact Phone Region Meridian Ltd` is what one table row produced:
 * the header cells and the value share a line, and the legal suffix anchored
 * the end of the match. `K. Iyer Company Secretary Sundaram Textiles Ltd` is
 * the same problem in prose.
 */
const ORG_NOISE_WORDS: ReadonlySet<string> = new Set([
  'address',
  'client',
  'company',
  'contact',
  'customer',
  'date',
  'department',
  'director',
  'education',
  'engineer',
  'experience',
  'invoice',
  'manager',
  'name',
  'notes',
  'officer',
  'phone',
  'president',
  'region',
  'secretary',
  'skills',
  'summary',
  'total',
  'vendor',
]);

/**
 * Keep the trailing run of capitalized, non-label words.
 *
 * The suffix anchors the end of the match, so the name is the last few tokens
 * that still look like a name; everything before the first heading or role word
 * belongs to something else. Returns null when nothing but the suffix is left,
 * because `University` on its own is not the name of a university.
 */
function trimOrganizationNoise(raw: string): string | null {
  const tokens = raw.trim().split(/[ \t]+/);
  const kept: string[] = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i]!;
    // `&` and the small words that join two halves of a name are part of it.
    // Without this the run stopped at the ampersand and `Harwood & Fenn LLP`
    // was reported as `Fenn LLP` — a name the document never states, produced
    // by the layer that is supposed to be the precise one.
    if (ORG_CONNECTORS.has(token.toLowerCase())) {
      if (kept.length === 0) continue;
      kept.unshift(token);
      continue;
    }
    if (
      !/^[A-Z0-9]/.test(token) &&
      !/^(?:plc|sarl|sas|partg|sp\.|z|o\.o\.)$/.test(token.toLowerCase())
    ) {
      break;
    }
    if (ORG_NOISE_WORDS.has(token.toLowerCase().replace(/[.,]/g, ''))) break;
    kept.unshift(token);
  }
  const meaningful = kept.filter((token) => !ORG_CONNECTORS.has(token.toLowerCase())).length;
  return meaningful >= 2 ? kept.join(' ') : null;
}

/** Words that join the halves of a name rather than ending one. */
const ORG_CONNECTORS: ReadonlySet<string> = new Set([
  '&',
  'and',
  'de',
  'del',
  'der',
  'fur',
  'für',
  'i',
  'im',
  'of',
  'the',
  'van',
  'zur',
]);

/**
 * Letterhead head nouns that name an institution without a legal form.
 *
 * A letter's first line is often `THORNBURY HERITAGE TRUST` or `REGIONAL
 * TRANSPORT FORUM — PROGRAMME` — an organization with no `Ltd`/`LLP` anchor
 * for the suffix patterns. The line must be all caps and carry one of these
 * heads, so a document title (`INVOICE 2026-0417`) and an event banner
 * (`NORTHERN PACKAGING EXPO`) are not organizations.
 */
const LETTERHEAD_HEADS: ReadonlySet<string> = new Set([
  'AGENCY',
  'ANALYTICS',
  'ARCHITECTS',
  'ASSOCIATION',
  'AUTHORITY',
  'CAPITAL',
  'CARE',
  'CLINIC',
  'CONSULTING',
  'GROUP',
  'HOME',
  'JOINERY',
  'KITCHEN',
  'LABS',
  'LABORATORIES',
  'LEGAL',
  'LETTINGS',
  'MANAGEMENT',
  'OFFICE',
  'OUTDOOR',
  'PARTNERS',
  'PHYSIOTHERAPY',
  'SOLUTIONS',
  'STUDIO',
  'SUPPLY',
  'SYSTEMS',
  'TRADING',
  'UTILITIES',
  'WORKS',
  'TRUST',
  'CLUB',
  'FORUM',
  'COUNCIL',
  'ASSOCIATION',
  'SOCIETY',
  'INSTITUTE',
  'FOUNDATION',
  'UNIVERSITY',
  'COLLEGE',
  'SCHOOL',
  'HOSPITAL',
  'CHARITY',
  'PARTNERSHIP',
  'ARCHITECTS',
  'PRACTICE',
  'CENTRE',
  'CENTER',
  'CLINIC',
  'SURVEYORS',
  'LOGISTICS',
  'DIAGNOSTICS',
  'PRESS',
  'LETTINGS',
]);

const LETTERHEAD_NOISE: ReadonlySet<string> = new Set([
  'AGENDA',
  'CONFERENCE',
  'CONTRACT',
  'COVER',
  'CURRICULUM',
  'DIRECTORY',
  'DOCUMENT',
  'EXPO',
  'FAX',
  'FORM',
  'INVOICE',
  'LETTER',
  'LIST',
  'MANIFEST',
  'MEMO',
  'MEMORANDUM',
  'MINUTE',
  'MINUTES',
  'NOTICE',
  'ORDER',
  'PAGE',
  'PROGRAMME',
  'PROGRAM',
  'QUOTATION',
  'RECEIPT',
  'REGISTRATION',
  'REPORT',
  'SCHEDULE',
  'SHEET',
  'STATEMENT',
  'SUMMIT',
  'SYMPOSIUM',
  'TABLE',
  'TRANSCRIPT',
  'VITAE',
  'WORKSHOP',
]);

const LETTERHEAD_CONNECTORS: ReadonlySet<string> = new Set([
  '&',
  'AND',
  'DE',
  'DER',
  'FUR',
  'FÜR',
  'OF',
  'THE',
  'VAN',
  'ZUR',
]);

function findUppercaseLetterhead(text: string): { value: string; start: number } | null {
  const lines = text.split('\n');
  let offset = 0;
  let line = '';
  let lineStart = 0;
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      line = trimmed;
      lineStart = offset + raw.indexOf(trimmed);
      break;
    }
    offset += raw.length + 1;
  }
  if (line.length < 2) return null;
  // A two-column letterhead prints the organization in its own column.

  const column = line.split(/[ \t]{2,}/)[0]!.trim();
  // A subtitle after a dash (`REGIONAL TRANSPORT FORUM — PROGRAMME`) is the
  // document's heading, not part of the name.
  const stem = stemBeforeSpacedDash(column).trim();
  if (stem.length < 2 || stem.length > 64) return null;
  const letters = stem.replace(/[^A-Za-z]/g, '');
  if (letters.length < 4 || letters !== letters.toUpperCase()) return null;
  if (!/^[A-Za-z0-9&.'’ -]+$/.test(stem)) return null;
  const tokens = stem.split(/\s+/).filter(Boolean);
  const meaningful = tokens.filter((token) => !LETTERHEAD_CONNECTORS.has(token.toUpperCase()));
  if (meaningful.length < 2) return null;
  if (
    meaningful.some((token) => LETTERHEAD_NOISE.has(token.toUpperCase().replace(/[.,'’]/g, '')))
  ) {
    return null;
  }
  if (
    !meaningful.some((token) => LETTERHEAD_HEADS.has(token.toUpperCase().replace(/[.,'’]/g, '')))
  ) {
    return null;
  }
  return { value: stem, start: lineStart + column.indexOf(stem) };
}

/**
 * Head nouns that finish a Latin organization name without a legal form.
 *
 * `Northbridge Labs`, `Halden & Roe Consulting`, `Harbourline Logistics` all
 * name an organization in a line or a sentence; the final noun is the only
 * anchor that separates them from a person or a job title. The list holds
 * institution nouns, not adjectives or role words (`Manager`, `Engineer`,
 * `Associate` are deliberately absent).
 */
const LATIN_ORG_TAIL_HEADS = [
  'Group',
  'Labs',
  'Laboratories',
  'Analytics',
  'Consulting',
  'Partners',
  'Systems',
  'Services',
  'Solutions',
  'Studio',
  'Agency',
  'Press',
  'Legal',
  'Logistics',
  'Outdoor',
  'Physiotherapy',
  'Utilities',
  'Joinery',
  'Architects',
  'Surveyors',
  'Lettings',
  'Kitchen',
  'Trading',
  'Capital',
  'Office',
  'Management',
  'Association',
  'Institute',
  'Trust',
  'Foundation',
  'Council',
  'School',
  'Clinic',
  'Practice',
  'Care[ \\t]+Home',
  'Foods',
  'Supply',
  'Financial',
  'Robotics',
  'Diagnostics',
];

const LATIN_ORG_TAIL = new RegExp(
  `(?<![A-Za-z\\u00c0-\\u00ff])((?:[A-Z\\u00c0-\\u00de][A-Za-z\\u00c0-\\u00ff&.'\\u2019-]*[ \\t]|` +
    `&[ \\t]|(?:and|of|for|the|de|du|des|der|la|le|les)[ \\t]){0,5}` +
    `[A-Z\\u00c0-\\u00de][A-Za-z\\u00c0-\\u00ff&.'\\u2019-]*[ \\t](?:${LATIN_ORG_TAIL_HEADS.join('|')}))` +
    `(?![A-Za-z\\u00c0-\\u00ff0-9])`,
  'g',
);

const LATIN_ORG_LEADING = new RegExp(
  `(?<![A-Za-z\\u00c0-\\u00ff])((?:Groupe|Grupo|Atelier|Studio|Maison|Cabinet|Constructora|Étude)[ \\t]` +
    `[A-Z\\u00c0-\\u00de][A-Za-z\\u00c0-\\u00ff&.'\\u2019-]*(?:[ \\t](?:[A-Z\\u00c0-\\u00de][A-Za-z\\u00c0-\\u00ff&.'\\u2019-]*|de|du|des)){0,3}` +
    `|(?:Institute|Museum)[ \\t](?:of|for)[ \\t](?:the[ \\t])?[A-Z\\u00c0-\\u00de][A-Za-z\\u00c0-\\u00ff&.'\\u2019-]*` +
    `(?:[ \\t](?:of|for|the|and|&|[A-Z\\u00c0-\\u00de][A-Za-z\\u00c0-\\u00ff&.'\\u2019-]*)){0,4})` +
    `(?![A-Za-z\\u00c0-\\u00ff])(?![ \\t]+(?:SARL|SAS|GmbH|S\\.A\\.|SA|SRL|Ltd\\.?|LLC|Inc\\.?|Co\\.|PartG))`,
  'g',
);

const ORG_LABEL_RE =
  /(?:^|\n)[ \t]*(?:organization|organisation|org|company|firm|employer)[ \t]*[:：][ \t]*([^\n]{2,60})|(?:^|\n)[ \t]*(?:单位|公司|机构|工作单位|所属单位)[ \t]*[:：][ \t]*([^\n]{2,60})/gi;

const JA_ORG_LINE =
  /(?:^|\n)[ \t]*((?:株式会社|有限会社)[\u3040-\u30ff\u3400-\u9fffA-Za-z0-9・]{1,20})[ \t]*(?=\n|$)/g;
const KO_ORG_LINE =
  /(?:^|\n)[ \t]*((?:\(주\)[\uac00-\ud7a3A-Za-z0-9]{2,20}|[\uac00-\ud7a3A-Za-z0-9]{2,20}\(주\)))[ \t]*(?=\n|$)/g;
const CYR_ORG_RE =
  /(?<![А-Яа-яЁё])((?:ООО|ЗАО|ОАО|ПАО|АО)[ \t]+(?:«[^»\n]{2,40}»|[А-ЯЁ][А-Яа-яЁё-]+(?:[ \t]+[А-ЯЁ][А-Яа-яЁё-]+){0,4}))/g;

/** True when a line looks like the first line of an address or a contact. */
function looksLikeContactNeighbour(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.includes('@')) return true;
  if (/\d[\d \t().-]{6,}\d/.test(trimmed)) return true;
  if (/\d/.test(trimmed) && /[A-Za-z\u00c0-\u00ff]/.test(trimmed)) return true;
  return false;
}

/** True when a standalone Title-Case line can be an organization name. */
function looksLikeStandaloneOrg(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 4 || trimmed.length > 60) return false;
  if (/\d/.test(trimmed)) return false;
  if (/[|/:：;；,，。!?.]/.test(trimmed)) return false;
  if (/[ \t]{2,}/.test(trimmed)) return false;
  if (
    /^(?:Mr|Mrs|Ms|Dr|Prof|Herr|Frau|Monsieur|Madame|Mme|Mlle|Señor|Señora|Signor|Signora)\b/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  const tokens = trimmed.split(/[ \t]+/);
  if (tokens.length < 2 || tokens.length > 6) return false;
  if (tokens.some((token) => ORG_NOISE_WORDS.has(token.toLowerCase().replace(/[.,]/g, '')))) {
    return false;
  }
  const connectors = new Set([
    '&',
    'and',
    'of',
    'for',
    'the',
    'de',
    'du',
    'des',
    'der',
    'la',
    'le',
    'les',
    'und',
  ]);
  let hasMixedCase = false;
  for (const token of tokens) {
    if (connectors.has(token.toLowerCase())) continue;
    if (!/^[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff&.'\u2019-]*$/.test(token)) return false;
    if (/[a-z\u00e0-\u00ff]/.test(token)) hasMixedCase = true;
  }
  if (!hasMixedCase) return false;
  if (looksLikeEnglishRole(trimmed)) return false;
  if (LETTERHEAD_NOISE.has(tokens[0]!.toUpperCase())) return false;
  return true;
}

/** Heuristic organization-name extraction. */
export function findOrganizations(text: string): Candidate[] {
  const out: Candidate[] = [];

  for (const match of text.matchAll(ORG_SUFFIX_ZH)) {
    // A drifted table row can carry earlier columns on the same line. The
    // column that holds the suffix is the name; a run of two spaces is the
    // table's column boundary, the same separator the Latin patterns use.
    const raw = match[1]!
      .trim()
      .split(/[ \t]{2,}/)
      .pop()!
      .trim();
    const labelled = raw.replace(/^(?:甲方|乙方|客户|公司名称|单位名称|名称)\s*[:：]?\s*/, '');
    const cleaned = trimCjkClausePrefix(labelled);
    if (cleaned.length < 4) continue;
    // A bare two-character phrase before `中心` is a generic desk or a UI
    // label (`帮助中心`), not the name of an organization.
    if (cleaned.endsWith('中心') && cleaned.length < 6) continue;
    // An address fragment that happens to end in 号…中心 is not a name.
    if (hasDigitRunBeforeChar(cleaned, '号')) continue;
    // A verb phrase still in front of the suffix means the window caught a
    // sentence: `请联系物业客服中心` is not an organization.
    if (CJK_ORG_OPENER.test(cleaned) || CJK_ORG_PARTICLE.test(cleaned)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].lastIndexOf(cleaned);
    // A label is evidence that the string is a name; a pronoun in front of it
    // is only evidence that the sentence was written in the first person.
    const confidence = labelled !== raw ? 0.95 : cleaned !== labelled ? 0.92 : 0.9;
    push(out, {
      value: cleaned,
      raw,
      charStart: start,
      charEnd: start + cleaned.length,
      confidence,
      extractor: 'pattern:organization',
      evidence: cleaned,
    });
  }

  // An OCR line that separates every CJK glyph is still one organization
  // name if the collapsed line carries an organization suffix or legal form.
  let ocrOffset = 0;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    const start = ocrOffset + line.indexOf(trimmed);
    ocrOffset += line.length + 1;
    if (!SPACED_CJK_LINE.test(trimmed)) continue;
    const compact = trimmed.replace(/[ \t\u3000]+/g, '');
    if (compact.length < 4 || compact.length > 30) continue;
    const hasSuffix =
      /(?:股份有限公司|有限责任公司|有限公司|集团|株式会社|合作社|事务所|研究院|研究所|大学|学院|医院|银行|中心|协会|委员会|管理局|管委会|工厂|商社|商事)$/.test(
        compact,
      ) || /^(?:株式会社|有限会社)/.test(compact);
    if (!hasSuffix) continue;
    if (isInstructionContext(text, start, start + trimmed.length)) continue;
    push(out, {
      value: compact,
      raw: trimmed,
      charStart: start,
      charEnd: start + trimmed.length,
      confidence: 0.86,
      extractor: 'pattern:organization',
      evidence: trimmed,
    });
  }

  for (const pattern of [CJK_INDUSTRY_ORG, CJK_WORKPLACE_ORG]) {
    for (const match of text.matchAll(pattern)) {
      const raw = match[1]!.trim();
      if (raw.length < 4) continue;
      if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
      const start = match.index + match[0].lastIndexOf(raw);
      push(out, {
        value: raw,
        raw,
        charStart: start,
        charEnd: start + raw.length,
        confidence: 0.86,
        extractor: 'pattern:organization',
        evidence: match[0].trim(),
      });
    }
  }

  for (const match of text.matchAll(ORG_SUFFIX_EN)) {
    const captured = match[1]!.trim();
    const trimmed = trimOrganizationNoise(captured);
    if (trimmed === null) continue;
    const raw = trimmed.replace(/\.$/, '');
    const after = text.slice(match.index + match[0].length);
    if (/(?:^|\s)(?:SA|AB|AS|AG)$/.test(raw) && /^[ \t]+\d/.test(after)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + captured.lastIndexOf(raw);
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.88,
      extractor: 'pattern:organization',
      evidence: raw,
    });
  }

  const letterhead = findUppercaseLetterhead(text);
  if (
    letterhead !== null &&
    !isInstructionContext(text, letterhead.start, letterhead.start + letterhead.value.length)
  ) {
    push(out, {
      value: letterhead.value,
      raw: letterhead.value,
      charStart: letterhead.start,
      charEnd: letterhead.start + letterhead.value.length,
      confidence: 0.86,
      extractor: 'pattern:organization',
      evidence: letterhead.value,
    });
  }

  for (const match of text.matchAll(ADDRESSEE_SALUTATION)) {
    const raw = match[1]!.trim();
    if (raw.length < 2) continue;
    const start = match.index + match[0].indexOf(raw);
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.85,
      extractor: 'pattern:organization',
      evidence: raw,
    });
  }

  // An organization name anchored on its head noun: `Northbridge Labs`,
  // `Halden & Roe Consulting`, `Harbourline Logistics`. The trailing noun is
  // the evidence; role words are not in the list, so a job title never
  // qualifies.
  for (const match of text.matchAll(LATIN_ORG_TAIL)) {
    const raw = match[1]!.trim();
    let value = raw;
    const leadingRe =
      /^(?:(?:At|In|On|From|To|With|By|The|Our|Your|A|An|This|That)[ \t]+|(?:and|of|for|the|de|du|des|der|la|le|les|&)[ \t]+)+/i;
    let leading = leadingRe.exec(value);
    while (leading !== null) {
      value = value.slice(leading[0].length).trim();
      leading = leadingRe.exec(value);
    }
    const start = match.index + raw.indexOf(value);
    if (isInstructionContext(text, start, start + value.length)) continue;
    const followingText = text.slice(start + value.length);
    if (
      /^[ \t]+(?:Officer|Manager|Director|Analyst|Advisor|Adviser|Controller|Planner|Assistant|Executive|Lead|Specialist|Consultant|Engineer|Architect)\b/i.test(
        followingText,
      )
    ) {
      continue;
    }
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const lineEndRaw = text.indexOf('\n', start);
    const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
    const lineText = text.slice(lineStart, lineEnd);
    if (
      /\b(?:Proceedings|Symposium|Conference|Workshop|Summit|Expo|Journal|Award|Ceremony|Festival|Exhibition)\b/i.test(
        lineText,
      )
    ) {
      continue;
    }
    push(out, {
      value,
      raw: value,
      charStart: start,
      charEnd: start + value.length,
      confidence: 0.84,
      extractor: 'pattern:organization',
      evidence: value,
    });
  }

  for (const match of text.matchAll(LATIN_ORG_LEADING)) {
    const raw = match[1]!.trim();
    if (looksLikeEnglishRole(raw)) continue;
    const start = match.index;
    if (isInstructionContext(text, start, start + raw.length)) continue;
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.84,
      extractor: 'pattern:organization',
      evidence: raw,
    });
  }

  // An explicit label is the document stating that the value is its
  // organization: `ORG:Northbridge Labs`, `Firm: Calder & Rye Architects`,
  // `单位：成都市青羊区青少年宫`.
  for (const match of text.matchAll(ORG_LABEL_RE)) {
    const raw = trimTrailingSet((match[1] ?? match[2] ?? '').trim(), ',;，；');
    if (raw.length < 2 || isInstructionContext(text, match.index, match.index + match[0].length)) {
      continue;
    }
    const start = match.index + match[0].lastIndexOf(raw);
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.92,
      extractor: 'pattern:organization',
      evidence: match[0].trim(),
    });
  }

  // Japanese, Korean and Cyrillic legal forms have their own prefixes and
  // suffixes that the Latin legal-form pattern cannot see.
  for (const pattern of [JA_ORG_LINE, KO_ORG_LINE, CYR_ORG_RE]) {
    for (const match of text.matchAll(pattern)) {
      const raw = match[1]!.trim();
      if (
        raw.length < 2 ||
        isInstructionContext(text, match.index, match.index + match[0].length)
      ) {
        continue;
      }
      const start = match.index + match[0].lastIndexOf(raw);
      push(out, {
        value: raw,
        raw,
        charStart: start,
        charEnd: start + raw.length,
        confidence: 0.88,
        extractor: 'pattern:organization',
        evidence: raw,
      });
    }
  }

  // A letterhead or signature line: Title-Case words next to an address,
  // phone, email, role or the organization's own contact block. The line
  // itself must not look like a person name that the name layer already
  // owns, and digits are excluded so document titles and table totals stay
  // out.
  const personKeys = new Set(
    findPersonNames(text).map((candidate) =>
      candidate.value.normalize('NFKC').toLowerCase().replace(/\s+/g, ''),
    ),
  );
  const lines = text.split('\n');
  const starts: number[] = [];
  let scanOffset = 0;
  for (const line of lines) {
    starts.push(scanOffset);
    scanOffset += line.length + 1;
  }
  for (let index = 0; index < lines.length; index++) {
    const trimmed = lines[index]!.trim();
    if (!looksLikeStandaloneOrg(trimmed)) continue;
    const key = trimmed.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    if (personKeys.has(key)) continue;
    const previous = index > 0 ? lines[index - 1]!.trim() : '';
    const next = index + 1 < lines.length ? lines[index + 1]!.trim() : '';
    const context =
      looksLikeContactNeighbour(previous) ||
      looksLikeContactNeighbour(next) ||
      looksLikeEnglishRole(previous) ||
      looksLikeEnglishRole(next);
    if (!context) continue;
    const start = starts[index]! + lines[index]!.indexOf(trimmed);
    if (isInstructionContext(text, start, start + trimmed.length)) continue;
    push(out, {
      value: trimmed,
      raw: trimmed,
      charStart: start,
      charEnd: start + trimmed.length,
      confidence: 0.84,
      extractor: 'pattern:organization',
      evidence: trimmed,
    });
  }

  // An exhibitor or vendor table writes the organization in the first column
  // of a row whose other columns hold a person, a role, a phone and an email:
  // `Harbour Labels   Mei Tanaka   Sales Director   +44 …   mei@…`.
  {
    const tableLines = text.split('\n');
    let tableOffset = 0;
    for (const line of tableLines) {
      const lineStart = tableOffset;
      tableOffset += line.length + 1;
      const trimmed = line.trim();
      if (trimmed.length === 0 || trimmed.length > 240) continue;
      const cells = trimmed
        .split(/[ \t]{2,}|[\u3000]+/)
        .map((cell) => cell.trim())
        .filter(Boolean);
      if (cells.length < 4) continue;
      if (!cells.some((cell) => cell.includes('@') || /\d[\d \t().-]{6,}\d/.test(cell))) continue;
      if (!cells.some((cell) => looksLikeEnglishRole(cell))) continue;
      const first = cells[0]!;
      if (/\d|@/.test(first)) continue;
      if (
        !/^[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff&.'\u2019-]*(?:[ \t]+[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff&.'\u2019-]*){0,4}$/.test(
          first,
        )
      ) {
        continue;
      }
      if (looksLikeEnglishRole(first)) continue;
      const firstPerson = first.replace(/^(?:(?:Dr|Mr|Mrs|Ms|Prof)\.?[ \t]+)+/i, '');
      if (
        personKeys.has(
          normalizePersonName(firstPerson).normalize('NFKC').toLowerCase().replace(/\s+/g, ''),
        )
      ) {
        continue;
      }
      const start = lineStart + line.indexOf(first);
      if (isInstructionContext(text, start, start + first.length)) continue;
      push(out, {
        value: first,
        raw: first,
        charStart: start,
        charEnd: start + first.length,
        confidence: 0.84,
        extractor: 'pattern:organization',
        evidence: trimmed,
      });
    }
  }

  // A CV lists past employers beside explicit completed date ranges
  // (`Northwind Logistics, Ottawa — Software Developer, 2016 to 2019`). Those
  // are history, not the organization the document is about; candidates with
  // their own current line (or prose mention) survive.
  const educationEntry = (candidate: Candidate): boolean => {
    const start = text.lastIndexOf('\n', candidate.charStart - 1) + 1;
    const nextBreak = text.indexOf('\n', candidate.charStart);
    const line = text.slice(start, nextBreak === -1 ? text.length : nextBreak);
    return /\b(?:PhD|Ph\.D\.?|BSc|MSc|MBA|Bachelor(?:'s)?|Master(?:'s)?|Doctorate|Diploma|Degree)\b/i.test(
      line,
    );
  };
  const pastEmployer = (candidate: Candidate): boolean => {
    const start = text.lastIndexOf('\n', candidate.charStart - 1) + 1;
    const nextBreak = text.indexOf('\n', candidate.charStart);
    const line = text.slice(start, nextBreak === -1 ? text.length : nextBreak);
    if (
      !/(?:19|20)\d{2}[ \t]*(?:to|[-–—])[ \t]*(?:19|20)\d{2}(?![ \t]*(?:to|[-–—])[ \t]*present)/.test(
        line,
      )
    ) {
      return false;
    }
    const escaped = candidate.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const occurrences = [...text.matchAll(new RegExp(escaped, 'g'))].length;
    return occurrences <= 1;
  };

  for (const cell of pipeTableCells(text)) {
    if (cell.field !== 'organization') continue;
    if (isInstructionContext(text, cell.start, cell.start + cell.text.length)) continue;
    push(out, {
      value: cell.text,
      raw: cell.text,
      charStart: cell.start,
      charEnd: cell.start + cell.text.length,
      confidence: 0.9,
      extractor: 'pattern:table',
      evidence: cell.text,
    });
  }

  // A bilingual letterhead writes one name in two scripts on a line
  // (`Riverside Gardens Management Office / 江畔花园管理处`). Keep the half the
  // document wrote first, the same rule the normalizer applies to a single
  // value.
  const lineBounds = (offset: number): { start: number; end: number } => {
    const start = text.lastIndexOf('\n', offset - 1) + 1;
    const nextBreak = text.indexOf('\n', offset);
    return { start, end: nextBreak === -1 ? text.length : nextBreak };
  };
  const maximal = out.filter(
    (candidate) =>
      !pastEmployer(candidate) &&
      !educationEntry(candidate) &&
      !out.some(
        (other) =>
          other !== candidate &&
          other.charStart <= candidate.charStart &&
          other.charEnd >= candidate.charEnd &&
          other.charEnd - other.charStart > candidate.charEnd - candidate.charStart,
      ),
  );
  const scripted = maximal.filter((candidate) => {
    const bounds = lineBounds(candidate.charStart);
    const line = text.slice(bounds.start, bounds.end);
    if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(line) || !/[A-Za-z]/.test(line)) return true;
    if (!/[\/|]|(?:[ \t]{2,})/.test(line)) return true;
    const firstCjk = line.search(/[\u3040-\u30ff\u3400-\u9fff]/);
    const firstLatin = line.search(/[A-Za-z]/);
    const candidateIsCjk = /[\u3040-\u30ff\u3400-\u9fff]/.test(candidate.value);
    if (candidateIsCjk) return firstCjk < firstLatin;
    return firstLatin < firstCjk;
  });
  // The same organization can be named once in prose and once in a table or
  // signature; one value is one candidate.
  const seen = new Set<string>();
  return scripted.filter((candidate) => {
    if (seen.has(candidate.value)) return false;
    seen.add(candidate.value);
    return true;
  });
}

/**
 * Email domains that belong to a mail provider, not to an organization. A
 * personal address on one of these says nothing about the document's company.
 */
const FREE_MAIL_DOMAINS: ReadonlySet<string> = new Set([
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'yahoo.com',
  'ymail.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'protonmail.com',
  'proton.me',
  'aol.com',
  'mail.com',
  'yandex.ru',
  'yandex.com',
  'qq.com',
  '163.com',
  '126.com',
  'foxmail.com',
  'sina.com',
  'sohu.com',
  '139.com',
  '189.cn',
  'zoho.com',
  'gmx.de',
  'web.de',
  't-online.de',
  'free.fr',
  'orange.fr',
  'laposte.net',
  'libero.it',
  'wp.pl',
  'o2.pl',
  'seznam.cz',
  'mail.ru',
]);

/** Mailbox names that belong to an organization's desk rather than a person. */
const ROLE_MAILBOXES: ReadonlySet<string> = new Set([
  'sales',
  'support',
  'info',
  'contact',
  'office',
  'ops',
  'operations',
  'accounts',
  'billing',
  'hr',
  'careers',
  'procurement',
  'press',
  'hello',
  'team',
  'admin',
  'service',
  'help',
  'enquiries',
  'inquiries',
]);

/** Second-level public suffixes that take one more label. */
const SECOND_LEVEL_SUFFIXES: ReadonlySet<string> = new Set([
  'co.uk',
  'org.uk',
  'gov.uk',
  'ac.uk',
  'com.au',
  'net.au',
  'org.au',
  'co.jp',
  'ne.jp',
  'or.jp',
  'com.cn',
  'net.cn',
  'org.cn',
  'gov.cn',
  'com.hk',
  'com.tw',
  'com.sg',
  'co.nz',
  'co.kr',
  'or.kr',
  'com.br',
  'com.mx',
  'com.ar',
  'co.in',
  'co.za',
  'com.tr',
  'com.pl',
]);

const CJK_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff]/;
const ADDRESS_CUE =
  /\b\d{1,4}\s+[A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*){0,4}\s+(?:Street|St|Road|Rd|Avenue|Ave|Square|Sq|Parade|Way|Drive|Lane|Place|Boulevard|Blvd)\b|\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b|\b\d{5}(?:-\d{4})?\b/;
const ORGANIZATION_CUE =
  /\b(?:company secretary|registered office|the company|our (?:company|team|teams|office|sales desk|support|staff)|both teams)\b/i;
const SENDER_LINE = /^\s*(?:From|Sender|寄件人|发件人)\s*[:：]/i;

/**
 * The organization an email domain names, when the page names none.
 *
 * A support page, a board minute or a thread whose sender header prints a
 * corporate domain sometimes never spells the company name out. The domain is
 * the only name on the page (`sales@lumen-analytics.com` is Lumen Analytics).
 * The inference is deliberately narrow: free mail providers, example domains,
 * documents whose context is CJK (where a Latin domain label cannot be the
 * gold name), digit-bearing or unseparated long labels are left alone. It is
 * a fallback candidate, used only when no organization is stated or returned.
 */
export function deriveOrganizationFromDomain(text: string): Candidate | null {
  if (CJK_CHAR.test(text)) return null;
  const emails = scanEmails(text);
  if (emails.length === 0) return null;

  let selected: { email: string; domain: string; index: number } | undefined;
  let offset = 0;
  for (const line of text.split('\n')) {
    if (SENDER_LINE.test(line)) {
      const match = scanEmails(line)[0];
      if (match !== undefined) {
        selected = { email: match.raw, domain: match.domain, index: offset + match.index };
        break;
      }
    }
    offset += line.length + 1;
  }
  if (selected === undefined) {
    for (const match of emails) {
      const email = match.raw;
      const local = (email.split('@')[0] ?? '').toLowerCase();
      if (ROLE_MAILBOXES.has(local.replace(/[._-].*/, ''))) {
        selected = { email, domain: match.domain, index: match.index };
        break;
      }
    }
  }
  if (selected === undefined && ORGANIZATION_CUE.test(text) && ADDRESS_CUE.test(text)) {
    const match = emails.find((item) => !FREE_MAIL_DOMAINS.has(item.domain.toLowerCase()));
    if (match !== undefined) {
      selected = { email: match.raw, domain: match.domain, index: match.index };
    }
  }
  if (selected === undefined) return null;

  const domain = selected.domain.toLowerCase();
  if (FREE_MAIL_DOMAINS.has(domain) || /(^|\.)example(\.|$)/.test(domain)) return null;
  const labels = domain.split('.');
  let index = labels.length - 2;
  if (labels.length >= 3 && SECOND_LEVEL_SUFFIXES.has(labels.slice(-2).join('.'))) {
    index = labels.length - 3;
  }
  const core = labels[index]!;
  if (core.length < 3 || FREE_MAIL_DOMAINS.has(core) || core === 'example' || /\d/.test(core)) {
    return null;
  }
  const words = core.split(/[-_]/).filter(Boolean);
  if (words.length === 1 && core.length > 10) return null;
  const value = words.map((word) => word[0]!.toUpperCase() + word.slice(1)).join(' ');
  const charStart = selected.index + selected.email.indexOf('@') + 1;
  const charEnd = charStart + domain.length;
  return {
    value,
    raw: domain,
    charStart,
    charEnd,
    confidence: 0.78,
    extractor: 'pattern:organization-domain',
    evidence: domain,
    fallback: true,
  };
}

/** True when a field name suggests a person name. */
export function looksLikePersonField(field: FieldSpec): boolean {
  if (field.type === 'person_name') return true;
  if (field.type !== 'string') return false;
  return /name|person|contact|联系人|姓名/i.test(field.name);
}

/** True when a field name suggests an organization. */
export function looksLikeOrganizationField(field: FieldSpec): boolean {
  if (field.type === 'organization') return true;
  if (field.type !== 'string') return false;
  return /company|org|employer|公司|单位/i.test(field.name);
}

/**
 * Roles printed as a parenthetical after a named person: `联系人：李文博（客服主管）`,
 * `主持：郑晓东（产品经理）`. The person is the anchor; the bracket says what they do.
 */
const CJK_ROLE_AFTER_NAME =
  /(?:姓名|联系人|签署人|签字人|法定代表人|法人代表|负责人|经办人|委托人|主持|参会|出席|咨询|甲方代表|乙方代表)[ \t]*[:：][ \t\u3000]*[\u4e00-\u9fa5]{2,4}[ \t]*[（(]([^）)\n]{2,20})[）)]/g;

/** A role written under its own label: `职务：供应链经理`. */
const CJK_ROLE_LABELLED = /(?:职务|职位|头衔|职业)[ \t]*[:：][ \t\u3000]*([^\n，。；;,]{2,30})/g;

/** Words that sit in a parenthetical but are not a role. */
const NOT_A_ROLE: ReadonlySet<string> = new Set(['全职', '兼职', '实习', '临时']);

function looksLikeRole(raw: string): boolean {
  const role = raw.trim();
  if (role.length > 20) return false;
  if (/[0-9@\n]/.test(role)) return false;
  if (!/^[A-Za-z\u4e00-\u9fa5 ·&.-]+$/.test(role)) return false;
  return !NOT_A_ROLE.has(role);
}

/**
 * A head noun that marks an English or Latin-script phrase as a role.
 *
 * The pattern layer has no dictionary to consult, and a phrase picked out by
 * position alone (`Name, X`) can be an organization, an address or a sentence.
 * The head noun is the cheapest evidence that separates a title from those:
 * `Senior Backend Engineer` and `Directeur commercial` end in a role word,
 * while `Northbridge Labs` and `Suite 3, 118 Main Street` do not.
 */
const EN_ROLE_HEADS = [
  'manager',
  'director',
  'officer',
  'lead',
  'leader',
  'engineer',
  'partner',
  'assistant',
  'coordinator',
  'secretary',
  'paralegal',
  'solicitor',
  'solicitors',
  'nurse',
  'broker',
  'estimator',
  'chair',
  'chairperson',
  'researcher',
  'scientist',
  'architect',
  'accountant',
  'analyst',
  'specialist',
  'consultant',
  'recruiter',
  'supervisor',
  'administrator',
  'representative',
  'technician',
  'agent',
  'auditor',
  'operator',
  'treasurer',
  'clerk',
  'registrar',
  'lecturer',
  'professor',
  'physician',
  'physiotherapist',
  'pharmacist',
  'therapist',
  'practitioner',
  'editor',
  'writer',
  'designer',
  'developer',
  'programmer',
  'controller',
  'adviser',
  'advisor',
  'expert',
  'chief',
  'president',
  'founder',
  'executive',
  'associate',
  'receptionist',
  'cashier',
  'driver',
  'teacher',
  'tutor',
  'instructor',
  'trainer',
  'coach',
  'surveyor',
  'notary',
  'barrister',
  'advocate',
  'underwriter',
  'planner',
  'buyer',
  'dispatcher',
  'steward',
  'attendant',
  'dentist',
  'veterinarian',
  'intern',
  'apprentice',
  'fellow',
  'head',
  'owner',
  'principal',
  'team',
  'care',
  // Latin-script titles the corpus writes in their own language.
  'architecte',
  'responsable',
  'assistante',
  'directeur',
  'directrice',
  'jefa',
  'jefe',
  'einkaufsleiterin',
  'einkaufsleiter',
  'steuerberaterin',
  'steuerberater',
  'abteilungsleiterin',
  'abteilungsleiter',
  'leiterin',
  'leiter',
  'geschäftsführerin',
  'geschäftsführer',
  'buchhalterin',
  'buchhalter',
  'sachbearbeiterin',
  'sachbearbeiter',
  'assistentin',
  'assistent',
  'sekretärin',
  'sekretär',
  'ingenieurin',
  'ingenieur',
  'rechtsanwältin',
  'rechtsanwalt',
  'caretaker',
  'dentista',
  'gerente',
  'directora',
  'jefa',
  'jefe',
  'coordinadora',
  'coordinador',
  'inkoopcoördinator',
  'direttore',
  'direttrice',
  'tecnico',
  'responsabile',
  'amministratore',
  'segretario',
  'commercialista',
  'avvocato',
  'ingegnere',
  'referente',
  'coordinatore',
  'radca',
  'publisher',
] as const;

const EN_ROLE_HEAD_RE = new RegExp(`\\b(?:${EN_ROLE_HEADS.join('|')})\\b`, 'i');
const CYR_ROLE_HEAD_RE =
  /(?:руководитель|менеджер|директор|инженер|бухгалтер|секретарь|специалист|начальник|заместитель|младший|старший|ассистент)/i;
const EN_NOT_A_ROLE: ReadonlySet<string> = new Set([
  'absent',
  'none',
  'n/a',
  'tbc',
  'tba',
  'present',
  'staff',
  'team',
  'directory',
  'contact',
  'details',
  'page',
]);
const EN_STOP_TAIL =
  /\b(?:at|of|in|for|to|on|from|with|and|the|a|an|by|as|is|was|are|were|be|been|being)$/i;
const EN_DOCUMENT_TAIL =
  /\b(?:note|notes|minutes|memorandum|memo|letter|report|invoice|agenda|notice|schedule|summary|profile|record|directory|index|register|catalogue|catalog|list|sheet|handbook|guide|file|log)\s*$/i;
/** A clause that ends a role picked out of running prose. */
const EN_ROLE_CLAUSE_WORDS = [
  'after',
  'before',
  'since',
  'during',
  'while',
  'when',
  'which',
  'who',
];
const EN_SENTENCE_WORD =
  /\b(?:i|we|you|my|our|your|his|her|their|who|which|where|when|that|this)\b/i;

/** A name token: one capitalised Latin word, accented letters included. */
const EN_WORD = String.raw`[A-Z][A-Za-z\u00c0-\u017f'\u2019\u2019-]*`;
const EN_INITIAL = String.raw`[A-Z]\.`;
const EN_PREFIX = String.raw`(?:Mr\.|Mrs\.|Ms\.|Dr\.)?`;
/** Two or more name tokens, allowing initials (`R. K. Iyer`, `H. Duarte`). */
const EN_NAME = String.raw`${EN_PREFIX}\s*(?:(?:${EN_INITIAL}|${EN_WORD})[ \t]+)+${EN_WORD}`;
const EN_ORG_WORD =
  /\b(?:LLP|Ltd|Limited|Inc|LLC|GmbH|SARL|SAS|PLC|Group|Holdings|University|Institute|College|Centre|Center|Office|Consulting|Services|AG|AS|AB|S\.A\.|PartG|Bank|Trust|Council|Association|Department|Team)\b/;

function looksLikeEnglishRole(raw: string): boolean {
  const role = raw.trim();
  if (role.length < 2 || role.length > 45) return false;
  if (/[0-9@\n]/.test(role)) return false;
  if (!/^[A-Za-z\u00c0-\u00ff\u0400-\u04ff\u2019' .&/+-]+$/.test(role)) return false;
  if (!/[A-Za-z\u00c0-\u00ff\u0400-\u04ff]{2}/.test(role)) return false;
  if (EN_NOT_A_ROLE.has(role.toLowerCase())) return false;
  if (EN_STOP_TAIL.test(role)) return false;
  if (EN_SENTENCE_WORD.test(role)) return false;
  // A document title such as `Team Note` contains a role head (`team`) but is
  // a heading, not somebody's role.
  if (EN_DOCUMENT_TAIL.test(role)) return false;
  return EN_ROLE_HEAD_RE.test(role) || CYR_ROLE_HEAD_RE.test(role);
}

/** Deterministic job-title candidates: a parenthetical role or a labelled one. */
export function findJobTitles(text: string): Candidate[] {
  const out: Candidate[] = [];
  for (const match of text.matchAll(CJK_ROLE_AFTER_NAME)) {
    const raw = match[1]!;
    if (!looksLikeRole(raw)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const role = raw.trim();
    const start = match.index + match[0].lastIndexOf(role);
    push(out, {
      value: role,
      raw: role,
      charStart: start,
      charEnd: start + role.length,
      confidence: 0.9,
      extractor: 'pattern:job-title',
      evidence: match[0],
    });
  }
  for (const pair of cjkNameRolePairs(text)) {
    const raw = pair.roleRaw.trim();
    push(out, {
      value: pair.role,
      raw,
      charStart: pair.roleStart,
      charEnd: pair.roleStart + pair.roleRaw.length,
      confidence: 0.88,
      extractor: 'pattern:job-title',
      evidence: pair.evidence,
    });
  }
  for (const match of text.matchAll(CJK_ROLE_LABELLED)) {
    const raw = match[1]!;
    if (!looksLikeRole(raw)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const role = raw.trim();
    const start = match.index + match[0].lastIndexOf(role);
    push(out, {
      value: role,
      raw: role,
      charStart: start,
      charEnd: start + role.length,
      confidence: 0.92,
      extractor: 'pattern:job-title',
      evidence: match[0],
    });
  }

  // A Chinese role introduced by a verb or set before the name it belongs to:
  // `做车间主任`, `担任调度主管`, `数据负责人魏岚，电话`.
  const cjkVerbRole =
    /(?:做|担任|任|当|是|为)([\u4e00-\u9fa5]{2,10}?(?:总工程师|工程师|经理|主管|负责人|专员|总监|主任|助理|会计|审计师|律师|顾问|代表|老师|教师|教授|讲师|医生|医师|护士|药师|技师|社长|社長|部长|部長|課長|课长|係長|理事长|理事長|理事|院长|院長|店长|店長|站长|组长|队长|文员|秘书|编辑|设计师|分析师|研究员|主席|总裁|科长|处长|局长|馆长|校长|书记|委员|干事|操作员|调度员|检验员|驾驶员|厨师|导游|翻译|教练|主持|合伙人|咨询师|评估师|营养师|摄影师|程序员|技术员|业务员|销售员))(?=[，,。；;\s]|$|已有|工作|负责|任职|超|达|[0-9一二两三四五六七八九十])/g;
  for (const match of text.matchAll(cjkVerbRole)) {
    const raw = match[1]!;
    if (!looksLikeCjkRoleHeading(raw)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].lastIndexOf(raw);
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.88,
      extractor: 'pattern:job-title',
      evidence: match[0].trim(),
    });
  }
  const cjkBeforeName =
    /([\u4e00-\u9fa5]{0,2}(?:经理|主管|负责人|总监|主任|专员|老师|工程师|会计|律师|医生|助理|代表))(?=(?:是|为)?[\u4e00-\u9fa5]{2,4}[，,。；;\s]|是|为)/g;
  for (const match of text.matchAll(cjkBeforeName)) {
    const raw = match[1]!;
    if (!looksLikeCjkRoleHeading(raw)) continue;
    const afterRole = text.slice(match.index + raw.length);
    if (/^(?:事务所|公司|集团|门诊部|医院|银行|有限)/.test(afterRole)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    push(out, {
      value: raw,
      raw,
      charStart: match.index,
      charEnd: match.index + raw.length,
      confidence: 0.86,
      extractor: 'pattern:job-title',
      evidence: match[0].trim(),
    });
  }

  /** Add a Latin-script role anchored at `start` inside `match`. */
  const addEnglishRole = (
    raw: string,
    start: number,
    match: RegExpMatchArray,
    confidence: number,
  ): void => {
    const clauseIndex = findRoleClauseIndex(raw);
    const role = trimTrailingSet(
      (clauseIndex < 0 ? raw : raw.slice(0, clauseIndex)).trim(),
      '.,;:',
    );
    if (!looksLikeEnglishRole(role)) return;
    const matchStart = match.index!;
    if (isInstructionContext(text, matchStart, matchStart + match[0].length)) return;
    push(out, {
      value: role,
      raw: role,
      charStart: start,
      charEnd: start + role.length,
      // Below the 0.9 short-circuit: a single role in a document with more
      // does not tell the pipeline the page holds only one.
      confidence,
      extractor: 'pattern:job-title',
      evidence: match[0],
    });
  };

  // A role on its own labelled line (`TITLE:Head of Data Platform`, `Role: ...`).
  const labelled =
    /(?:^|\n)[ \t]*(?:job[ \t_-]?title|title|role|position)[ \t]*[:：][ \t]*([^\n]{2,60})/gi;
  for (const match of text.matchAll(labelled)) {
    const raw = match[1]!.trim();
    addEnglishRole(raw, match.index + match[0].lastIndexOf(raw), match, 0.9);
  }

  // A role in parentheses after a named person: `Name (Title)`.
  const parenthetical = new RegExp(`${EN_NAME}\\s*[（(]([^（）()\\n]{2,45})[）)]`, 'g');
  for (const match of text.matchAll(parenthetical)) {
    const raw = match[1]!.trim();
    if (/^(?:absent|no\b)/i.test(raw)) continue;
    const role = raw.replace(/^(?:our|the|a|an)\s+/i, '');
    const rawStart = match.index + match[0].lastIndexOf(raw);
    if (/[\u4e00-\u9fa5]/.test(role) && looksLikeRole(role)) {
      if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
      const start = rawStart + (raw.length - role.length);
      push(out, {
        value: role,
        raw: role,
        charStart: start,
        charEnd: start + role.length,
        confidence: 0.88,
        extractor: 'pattern:job-title',
        evidence: match[0],
      });
      continue;
    }
    addEnglishRole(role, rawStart + (raw.length - role.length), match, 0.88);
  }

  // A Chinese role in the parenthetical of a labelled bilingual line:
  // `提货协调：Michael Fenn（调度经理）`.
  for (const match of text.matchAll(CJK_LABELLED_LATIN_ROLE)) {
    const role = match[2]!.trim();
    if (!looksLikeRole(role)) continue;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    const start = match.index + match[0].lastIndexOf(role);
    push(out, {
      value: role,
      raw: role,
      charStart: start,
      charEnd: start + role.length,
      confidence: 0.9,
      extractor: 'pattern:job-title',
      evidence: match[0].trim(),
    });
  }

  // A role after a comma that follows the name: `Name, Title`.
  const comma = new RegExp(
    `${EN_NAME}\\s*,\\s*([A-Z][A-Za-z\\u00c0-\\u00ff'\u2019\\u2019 .&/-]{1,44}?)(?=\\s*(?:[,;()<>|<\u2014\u2013\\n]|\\s-\\s|$))`,
    'g',
  );
  for (const match of text.matchAll(comma)) {
    const raw = match[1]!.trim();
    addEnglishRole(raw, match.index + match[0].lastIndexOf(raw), match, 0.88);
  }

  // A role on either side of an em dash (`Name — Title`, `Title — Name — ...`).
  const dashNameFirst = new RegExp(
    `(?:^|\\n)[ \\t]*${EN_NAME}\\s+[\u2014\u2013]\\s+([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff'\u2019 .&/-]{1,44}?)(?=\\s*(?:[\u2014\u2013\\n]|$))`,
    'g',
  );
  for (const match of text.matchAll(dashNameFirst)) {
    const raw = match[1]!.trim();
    addEnglishRole(raw, match.index + match[0].lastIndexOf(raw), match, 0.88);
  }
  const dashTitleFirst = new RegExp(
    `(?:^|\\n)[ \\t]*([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff'\u2019 .&/-]{1,44}?)\\s+[\u2014\u2013]\\s+${EN_NAME}`,
    'g',
  );
  for (const match of text.matchAll(dashTitleFirst)) {
    const raw = match[1]!.trim();
    addEnglishRole(raw, match.index + match[0].indexOf(raw), match, 0.88);
  }

  // Prose that puts the role before the person: `the facilities manager, Mr. X`.
  const beforeName = new RegExp(
    `\\b(?:[Tt]he|[Oo]ur|[Aa]|[Aa]n|[Tt]o)\\s+(?!(?:[Tt]he|[Oo]ur|[Aa]|[Aa]n|[Tt]o)\\b)((?:[a-z\u00e0-\u00ff-]+[ \\t]+){0,3}[a-z\u00e0-\u00ff-]+?)(?=,?\\s+((?:(?:Mr|Mrs|Ms|Dr)\\.\\s*)?(?:${EN_INITIAL}[ \\t]+)?${EN_WORD}\\s+${EN_WORD}))`,
    'g',
  );
  for (const match of text.matchAll(beforeName)) {
    const raw = match[1]!.trim();
    const person = match[2]!.trim();
    if (!hasReachableContactForName(text, person)) continue;
    addEnglishRole(raw, match.index + match[0].indexOf(raw), match, 0.88);
  }

  // A copula or an `as` clause: `Name is a Title at ...`, `at Org as Title,`.
  const copula =
    /\b(?:is|as)\s+(?:a\s+|an\s+|the\s+)?([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff'\u2019 .&/-]{1,44}?)\s*(?=\s+at\s|,)/g;
  for (const match of text.matchAll(copula)) {
    const raw = match[1]!.trim();
    if (/^[A-Za-z]+$/.test(raw) && raw.length < 5) continue;
    addEnglishRole(raw, match.index + match[0].indexOf(raw), match, 0.88);
  }

  // A signature-block role on the line after a name line.
  const lines = text.split('\n');
  let offset = lines[0]!.length + 1;
  const nameLine = new RegExp(
    `^[ \\t]*(?:Dr\\.?|Mr\\.?|Mrs\\.?|Ms\\.?|Dipl\\.-[A-Za-z]+\\.?)?\\s*(?:(?:${EN_INITIAL}|${EN_WORD})[ \\t]+)+${EN_WORD}[ \\t]*$`,
  );
  for (let i = 1; i < lines.length; i++) {
    const previous = lines[i - 1]!;
    if (nameLine.test(previous) && !EN_ORG_WORD.test(previous)) {
      const current = lines[i]!;
      const match = matchRoleLine(current);
      if (match !== null) {
        const raw = match;
        const start = offset + current.indexOf(raw);
        const role = trimTrailingSet(raw, '.,;:');
        if (looksLikeEnglishRole(role) && !isInstructionContext(text, start, start + raw.length)) {
          push(out, {
            value: role,
            raw: role,
            charStart: start,
            charEnd: start + role.length,
            confidence: 0.88,
            extractor: 'pattern:job-title',
            evidence: current.trim(),
          });
        }
      }
    }
    offset += lines[i]!.length + 1;
  }

  // A title that opens the line before the person: `Programme Chair: Helena Vasquez`.
  const titleBeforeName = new RegExp(
    `(?:^|\\n)[ \\t]*([A-Z][A-Za-z\u00c0-\u00ff'\u2019 .&/-]{1,44}?)[ \\t]*:[ \\t]*${EN_NAME}`,
    'g',
  );
  const NOT_A_ROLE_LABEL =
    /^(?:name|from|to|date|subject|re|tel|phone|email|fax|attn|copy|cc|apologies|present|organiser|organizer|owner|broker contact|opened by|reply to|referente|reference|referencia|contacto|référent|ansprechpartner|kontakt)$/i;
  for (const match of text.matchAll(titleBeforeName)) {
    const raw = match[1]!.trim();
    if (NOT_A_ROLE_LABEL.test(raw)) continue;
    addEnglishRole(raw, match.index + match[0].indexOf(raw), match, 0.86);
  }

  // A designated role named after `the` in prose: `write to the Admissions Officer`.
  const designated =
    /\bthe ([A-Z][a-z]+(?: [A-Z][a-z]+)* (?:Officer|Manager|Director|Coordinator|Lead|Secretary|Chair|Representative|Administrator))\b/g;
  for (const match of text.matchAll(designated)) {
    const raw = match[1]!;
    addEnglishRole(raw, match.index + match[0].indexOf(raw), match, 0.82);
  }

  // Two-column rows put the role in the second column after a wide gap:
  // `Dr. Helen Ashby              Principal Dentist`.
  const wideRole =
    /(?:^|\n)[ \t]*(?:[A-Z\u00c0-\u00de][A-Za-z\u00c0-\u00ff'.-]*[ \t]+){1,4}[ \t]{2,}([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff' .&/-]{1,44}?)[ \t]*(?=\n|$)/g;
  for (const match of text.matchAll(wideRole)) {
    const raw = trimTrailingSet(match[1]!.trim(), '.,;:');
    addEnglishRole(raw, match.index + match[0].lastIndexOf(raw), match, 0.86);
  }

  // A pipe-separated record puts the role in the right column:
  // `CONTACT ...... Tobias Wren | PARTNER`.
  const pipeRole =
    /\|[ \t]*([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff' .&/-]{1,40})[ \t]*(?=\n|$)/g;
  for (const match of text.matchAll(pipeRole)) {
    const raw = trimTrailingSet(match[1]!.trim(), '.,;:');
    addEnglishRole(raw, match.index + match[0].lastIndexOf(raw), match, 0.86);
  }

  // Japanese, Korean and Cyrillic role lines: `営業部長`, `経理課 主任`,
  // `영업2팀 과장`, `박준호 대리`, `Руководитель отдела закупок`.
  const titleLines = text.split('\n');
  let titleOffset = 0;
  const addTitle = (value: string, start: number, evidence: string): void => {
    if (out.some((existing) => existing.value === value)) return;
    push(out, {
      value,
      raw: value,
      charStart: start,
      charEnd: start + value.length,
      confidence: 0.88,
      extractor: 'pattern:job-title',
      evidence,
    });
  };
  // Japanese roles inline: `営業部長 山田 太郎`, `営業部長の佐藤 由紀と申します`.
  const jaRoleInline =
    /([\u4e00-\u9fa5]{1,6}(?:部長|課長|係長|社長|店長|所長|室長|理事長))(?=の|[\s\u3000]|$|と|は|が)/g;
  for (const match of text.matchAll(jaRoleInline)) {
    const raw = match[1]!;
    if (isInstructionContext(text, match.index, match.index + match[0].length)) continue;
    addTitle(raw, match.index, match[0]);
  }

  for (const line of titleLines) {
    const trimmed = line.trim();
    const start = titleOffset + line.indexOf(trimmed);
    titleOffset += line.length + 1;
    if (trimmed.length === 0 || trimmed.length > 200) continue;
    if (/[。、，,；;:：()（）]/.test(trimmed)) continue;
    const jaRole =
      /^[A-Za-z0-9\u3040-\u30ff\u4e00-\u9fa5 \t]+(?:部長|課長|主任|担当|社長|係長|店長|所長|室長|理事長)$/;
    if (
      trimmed.length <= 12 &&
      !/[ \t]{2,}|[\u3000]/.test(trimmed) &&
      jaRole.test(trimmed) &&
      !/[\u3040-\u309f]/.test(trimmed) &&
      !/(?:我|你|他|她|在|做|为|是|的|了|负责|担任|任职|工作)/.test(trimmed) &&
      /[\u3040-\u30ff\u4e00-\u9fa5]{2}/.test(trimmed)
    ) {
      addTitle(trimmed, start, trimmed);
      continue;
    }
    const koRole =
      /^([\uac00-\ud7a3A-Za-z0-9 ]+)[ \t]+(대리|과장|부장|차장|팀장|사원|주임|실장|이사|상무|전무)$/;
    const ko = koRole.exec(trimmed);
    if (ko !== null) {
      const head = ko[1]!.trim();
      const value = /^[\uac00-\ud7a3]{2,4}$/.test(head) ? ko[2]! : trimmed;
      addTitle(value, start + trimmed.indexOf(value), trimmed);
      continue;
    }
    if (/^[А-Яа-яЁё ]+$/.test(trimmed) && CYR_ROLE_HEAD_RE.test(trimmed) && /\s/.test(trimmed)) {
      addTitle(trimmed, start, trimmed);
    }
    if (looksLikeCjkRoleHeading(trimmed) && trimmed.length <= 10 && !/[，,。；;]/.test(trimmed)) {
      const context = text.slice(Math.max(0, start - 120), start + trimmed.length + 120);
      if (/@|\d[\d \t().-]{6,}\d|[\u4e00-\u9fa5]{2,4}[ \t]*(?:\n|$)/.test(context)) {
        addTitle(trimmed, start, trimmed);
      }
    }
    const roleCells = trimmed
      .split(/[ \t]{2,}|[\u3000]+/)
      .map((cell) => cell.trim())
      .filter(Boolean);
    if (roleCells.length >= 2) {
      for (const cell of roleCells) {
        if (looksLikeCjkRoleHeading(cell)) {
          addTitle(cell, start + trimmed.indexOf(cell), trimmed);
          continue;
        }
        if (
          !/[0-9@]/.test(cell) &&
          cell.length <= 45 &&
          looksLikeEnglishRole(cell) &&
          !out.some((existing) => existing.value === cell)
        ) {
          addTitle(cell, start + trimmed.indexOf(cell), trimmed);
        }
      }
    }
  }
  // Korean contact labels: `담당자: 박준호 대리`.
  const koLabelledRole =
    /(?:^|\n)[ \t]*(?:담당자|담당|성명|이름|연락처|직함|직책)[ \t]*[:：][ \t]*[\uac00-\ud7a3]{2,4}[ \t]+(대리|과장|부장|차장|팀장|사원|주임|실장|이사|상무|전무|사장|부사장|대표)(?=[ \t]*(?:\n|$))/g;
  for (const match of text.matchAll(koLabelledRole)) {
    const role = match[1]!;
    const start = match.index + match[0].lastIndexOf(role);
    addTitle(role, start, match[0].trim());
  }

  // A CV's current experience entry: `Senior Data Scientist, Lumen Analytics
  // (2022–present)`. Only an open-ended range names the current role; a closed
  // range is history.
  const resumeRole =
    /(?:^|\n)[ \t]*([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff'\u2019 .&/-]{1,44}?),[ \t]+[A-Z\u00c0-\u00de][^\n(]{1,60}\((?:19|20)\d{2}\s*[\u2013\u2014-]\s*(?:present|Present|current|Current|now)\)/g;
  for (const match of text.matchAll(resumeRole)) {
    const raw = match[1]!.trim();
    addEnglishRole(raw, match.index + match[0].indexOf(raw), match, 0.86);
  }

  // A pipe-delimited table with named columns: `Name | Role | Organisation`.
  for (const cell of pipeTableCells(text)) {
    if (cell.field !== 'job_title') continue;
    const value = cell.text;
    if (!looksLikeEnglishRole(value) && !looksLikeRole(value) && !looksLikeCjkRoleHeading(value)) {
      continue;
    }
    if (isInstructionContext(text, cell.start, cell.start + value.length)) continue;
    push(out, {
      value,
      raw: value,
      charStart: cell.start,
      charEnd: cell.start + value.length,
      confidence: 0.9,
      extractor: 'pattern:table',
      evidence: value,
    });
  }

  const cjkNameWideRole =
    /(?:^|\n)[ \t]*[\u4e00-\u9fa5]{2,4}(?:[ \t]{2,}|[\u3000]+)([\u4e00-\u9fa5]{2,10})[ \t]*(?=\n|$)/g;
  for (const match of text.matchAll(cjkNameWideRole)) {
    const raw = match[1]!.trim();
    if (!looksLikeCjkRoleHeading(raw)) continue;
    if (out.some((existing) => existing.value === raw)) continue;
    const start = match.index + match[0].lastIndexOf(raw);
    push(out, {
      value: raw,
      raw,
      charStart: start,
      charEnd: start + raw.length,
      confidence: 0.86,
      extractor: 'pattern:job-title',
      evidence: match[0].trim(),
    });
  }

  return out;
}

/** True when a field asks for a job title or role. */
export function looksLikeJobTitleField(field: FieldSpec): boolean {
  if (field.type !== 'string') return false;
  return /(?:job[\s_-]?title|title|role|position|职务|职位|头衔)/i.test(field.name);
}

/**
 * True when `value` sits on an employer-first CV experience line: an employer
 * and a location, a dash, the role, then an employment date range —
 * `Tidewater Financial, Seattle - Staff Engineer, 2021 to present`.
 *
 * Such a line names a job held at that employer, not the person's headline
 * title (which sits under the name). A `title`-first current entry
 * (`Senior Data Scientist, Lumen (2022–present)`) does not match: the role is
 * at the start of the line with no employer-before-dash, and it is a real gold
 * title in the corpus. The two halves are checked independently so neither a
 * bare `, 2021` nor a `Title - Other` line is mistaken for an experience entry.
 */
export function isEmployerHistoryRole(line: string, value: string): boolean {
  const idx = line.indexOf(value);
  if (idx < 0) return false;
  const before = line.slice(0, idx);
  const after = line.slice(idx + value.length);
  // An employer+city comma and a dash immediately before the role.
  const employerPrefix = /[,\uFF0C][^\n]{1,40}?\s[-–—]\s*$/.test(before);
  // A date range immediately after the role: ", 2021 to present".
  const datedSuffix = /^\s*[,\uFF0C]\s*(?:19|20)\d{2}/.test(after);
  return employerPrefix && datedSuffix;
}

/**
 * Generate deterministic candidates for a field.
 *
 * Candidates are returned in descending confidence; the verifier merges them
 * with model output and never treats them as ground truth.
 */
export function candidatesForField(field: FieldSpec, doc: DocumentIR): Candidate[] {
  const text = doc.text;
  let candidates: Candidate[] = [];
  switch (field.type) {
    case 'email':
      candidates = findEmails(text);
      break;
    case 'phone':
      candidates = findPhones(text);
      break;
    case 'url':
      candidates = findUrls(text);
      break;
    case 'id':
      candidates = findIdentifiers(text);
      break;
    case 'person_name':
      candidates = findPersonNames(text);
      break;
    case 'organization':
      candidates = findOrganizations(text);
      break;
    case 'date':
    case 'number':
    case 'string':
      candidates = [];
      break;
  }

  if (looksLikePersonField(field) && field.type === 'string') {
    candidates = [...candidates, ...findPersonNames(text)];
  }
  if (looksLikeOrganizationField(field) && field.type === 'string') {
    candidates = [...candidates, ...findOrganizations(text)];
  }
  if (
    looksLikeOrganizationField(field) &&
    !candidates.some((candidate) => candidate.extractor === 'pattern:organization')
  ) {
    const derived = deriveOrganizationFromDomain(text);
    if (derived !== null) candidates = [...candidates, derived];
  }
  if (looksLikeJobTitleField(field)) {
    candidates = [...candidates, ...findJobTitles(text)];
  }
  if (looksLikeAddressField(field)) {
    candidates = [...candidates, ...findAddresses(text)];
  }

  // Deduplicate by normalized value, keeping the highest-confidence candidate.
  const best = new Map<string, Candidate>();
  for (const candidate of candidates) {
    const key = candidate.value.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    const existing = best.get(key);
    if (!existing || candidate.confidence > existing.confidence) best.set(key, candidate);
  }
  return [...best.values()].sort((a, b) => b.confidence - a.confidence);
}
