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

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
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
const NON_PHONE_CONTEXT =
  /(?:charity|invoice|rechnung|order|reference|org\.?\s*nr|vat|iban|postcode|postal\s+code|zip(?:\s*code)?|注册号|税号|邮编)\s*(?:no\.?|nr\.?|number|#)?\s*[:：#]?\s*$/i;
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
  for (const match of text.matchAll(EMAIL_RE)) {
    const raw = match[0];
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
  return out;
}

/** Extract URLs. */
export function findUrls(text: string): Candidate[] {
  const out: Candidate[] = [];
  for (const match of text.matchAll(URL_RE)) {
    const raw = match[0].replace(/[.,;]+$/, '');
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

/** True when a digit run begins with a valid `YYYYMMDD` calendar date. */
function isCalendarDate(digits: string): boolean {
  if (digits.length < 8) return false;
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
export function looksLikeAddressField(field: FieldSpec): boolean {
  if (field.type !== 'string') return false;
  return (
    /(?:^|[_\-\s])(?:postal|mailing|shipping|billing|delivery|street|home|office|residential)?[\s_-]*addr(?:ess)?(?:$|[_\-\s])/i.test(
      field.name,
    ) || /地址|住址|住所|所在地|anschrift|adresse|direcci[oó]n|endere[cç]o|주소/i.test(field.name)
  );
}

const ADDRESS_STREET =
  /(?<![A-Za-z])(?:Street|St\.?|Road|Rd\.?|Lane|Ln\.?|Avenue|Ave\.?|Walk|Way|Row|Quay|Square|Sq\.?|Court|Place|Terrace|Drive|Close|Crescent|Yard|Parkway|Highway|Broadway|Prospekt|Caddesi|Calle|Via|Viale|Piazza|Rue|rue|Quai|quai|Boulevard|boulevard|Avenue|avenue|Straße|Strasse|Gata|Gatan|Vägen|Vagen|Ul\.|ul\.|ул\.|Gate|Hill|Grove|Meadow|Gardens|Wharf|Works)(?![A-Za-z])/;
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

/** Normalize separator spacing in a postal address without changing its words. */
export function normalizeAddressValue(value: string): string {
  return value
    .replace(/[ \t\u3000]+/g, ' ')
    .replace(/\s+,\s*/g, ', ')
    .replace(/\s*,\s*/g, ', ')
    .trim();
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

function cleanCjkTail(raw: string): string {
  const punctuation = raw.search(/[。；;，,]/);
  let value = punctuation >= 0 ? raw.slice(0, punctuation) : raw;
  value = value.replace(/\s*(?:电话|手机|TEL|Tel|FAX|Fax|邮箱|Email|E-mail)\s*[:：]?.*$/, '');
  value = value.replace(/\s*(?:\+?\d[\d()\s-]{8,}\d)$/, '');
  return value.replace(/[、，。：:\s]+$/, '').trim();
}

function looksLikeCjkAddress(value: string): boolean {
  if (value.startsWith('〒')) return true;
  const region =
    /[\u4e00-\u9fff]{2,4}(?:省|自治区|都|府|県|市)[\u4e00-\u9fff]{1,6}(?:市|区|县|郡|町)/;
  const street =
    /(?:路|街|大道|巷|弄|道|通り)\s?[A-Za-z0-9０-９]|\d+\s*(?:号|栋|幢|座|楼|层|室|单元|首层|号楼|号院|丁目|番地|番)|\d+\s*[-－]\s*\d+/;
  return region.test(value) && street.test(value);
}

const CJK_ADDRESS_RE =
  /(?:〒\s*\d{3}[-－]?\d{4}\s*)?[\u4e00-\u9fff]{2,4}(?:省|自治区|都|府|県|市)[^\n。；;]*/g;
const KOREAN_ADDRESS_RE =
  /[\uac00-\ud7af]{2,8}(?:시|도)\s*[\uac00-\ud7af]{1,6}(?:구|군|시)\s*[\uac00-\ud7af]{1,16}(?:로|길)\s*\d+(?:-\d+)?/g;

/** The distinctive postcode shapes, then the numeric ones checked by context. */
const POSTCODE_RE = new RegExp(
  [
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
  if (/[0-9]{2,4}[- ]?[0-9]{3,4}/.test(trimmed) && /^\s*(?:\+|00|\()/.test(trimmed)) return false;
  return /\b(?:[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}|[A-Z]{2}\s+\d{5}|[A-Z]{2,3}\s+\d{4}|[A-Z]\d[A-Z]\s?\d[A-Z]\d)\b|\b\d{2,3}\s?\d{2}\s+[A-Z]/.test(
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
        /\b(?:Av\.|Ave\.|Calle|Carrera)\s+(?:[A-Z\u00C0-\u024F][\w\u00C0-\u024F.'’-]*\s+){0,3}\d+(?:\s*#\s*\d+(?:-\d+)?)?(?:,\s*[^,\n]{1,20}){0,2},\s*[A-Z\u00C0-\u024F][\w\u00C0-\u024F.'’-]+/g,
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
  /(?:姓名|联系人|寄件人|发件人|寄件方|发件方|寄件单位|发件单位|法定代表人|法人代表|负责人|经办人|委托人|收件人|客户姓名|签约人|甲方代表|乙方代表|签字|签名|签署人|签字人|主持|参会|出席|请假|咨询)(?:[ \t\u3000]*[:：][ \t\u3000]*|[ \t\u3000]+)([\u4e00-\u9fa5]{2,4})/g;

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
  /\b(?:Mr|Mrs|Ms|Dr|Prof|Sir|Madam|Miss)\.?[ \t]+([A-Z][A-Za-z'’.-]+(?: [A-Z][A-Za-z'’.-]+)+)/g;

/**
 * A CJK name written immediately after a role word and before an email.
 * The separator is optional — `原联系人王海涛（…@…）` has none — so the address
 * is what marks the boundary.
 */
const CJK_NAME_WITH_EMAIL =
  /(?:联系人|负责人|经办人|委托人|法定代表人|经理|主管|先生|女士)[ \t]*([\u4e00-\u9fa5]{2,3})[ \t]*[（(][^）)\n]*[A-Za-z0-9._%+-]+@/g;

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
  /^(?:(?:best|kind|warm|warmest|many)\s+)?(?:regards|wishes|thanks|thank\s+you|sincerely|cheers|yours|faithfully)[,.]?$/i;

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
  'institute',
  'international',
  'labs',
  'lead',
  'limited',
  'llc',
  'ltd',
  'manager',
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
  if (!tokens.every((token) => /^[A-Z](?:[a-z'’.-]+|\.)$/.test(token))) return null;
  if (tokens.some((token) => NOT_A_PERSON_WORD.has(token.toLowerCase().replace(/\.$/, '')))) {
    return null;
  }
  return tokens.join(' ');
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

  return out;
}

const ORG_SUFFIX_ZH =
  /([\u4e00-\u9fa5A-Za-z0-9（）()·& \t\u3000]{2,40}?(?:股份有限公司|有限责任公司|有限公司|集团|事务所|研究院|研究所|大学|学院|医院|银行|中心))/g;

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
const ORG_SUFFIX_EN =
  /\b([A-Z][A-Za-z&.'-]*(?:[ \t]+[A-Za-z&.'-]+){0,4}[ \t]+(?:Inc\.?|LLC|Ltd\.?|Limited|Corp\.?|Corporation|GmbH|Co\.|LLP|PLC|University|Bank))\b/g;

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
    if (!/^[A-Z0-9]/.test(token)) break;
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
  'AUTHORITY',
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
  const stem = column.split(/\s+[—–]\s+|\s+-\s+/)[0]!.trim();
  if (stem.length < 2 || stem.length > 64) return null;
  if (/\d/.test(stem)) return null;
  const letters = stem.replace(/[^A-Za-z]/g, '');
  if (letters.length < 4 || letters !== letters.toUpperCase()) return null;
  if (!/^[A-Za-z&.'’ -]+$/.test(stem)) return null;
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
    if (/\d+\s*号/.test(cleaned)) continue;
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

  for (const match of text.matchAll(ORG_SUFFIX_EN)) {
    const captured = match[1]!.trim();
    const raw = trimOrganizationNoise(captured);
    if (raw === null) continue;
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

  return out;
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
  const emails = [...text.matchAll(EMAIL_RE)];
  if (emails.length === 0) return null;

  let selected: { email: string; domain: string; index: number } | undefined;
  let offset = 0;
  for (const line of text.split('\n')) {
    if (SENDER_LINE.test(line)) {
      const match = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/.exec(line);
      if (match !== null) {
        selected = { email: match[0], domain: match[1]!, index: offset + match.index };
        break;
      }
    }
    offset += line.length + 1;
  }
  if (selected === undefined) {
    for (const match of emails) {
      const email = match[0];
      const local = (email.split('@')[0] ?? '').toLowerCase();
      if (ROLE_MAILBOXES.has(local.replace(/[._-].*/, ''))) {
        selected = { email, domain: email.split('@')[1] ?? '', index: match.index };
        break;
      }
    }
  }
  if (selected === undefined && ORGANIZATION_CUE.test(text) && ADDRESS_CUE.test(text)) {
    const match = emails.find(
      (item) => !FREE_MAIL_DOMAINS.has((item[0].split('@')[1] ?? '').toLowerCase()),
    );
    if (match !== undefined) {
      selected = { email: match[0], domain: match[0].split('@')[1] ?? '', index: match.index };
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
const CJK_ROLE_LABELLED = /(?:职务|职位|头衔)[ \t]*[:：][ \t\u3000]*([^\n，。；;,]{2,30})/g;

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
] as const;

const EN_ROLE_HEAD_RE = new RegExp(`\\b(?:${EN_ROLE_HEADS.join('|')})\\b`, 'i');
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
const EN_STOP_TAIL = /\b(?:at|of|in|for|to|on|from|with|and|the|a|an|by|as)$/i;
const EN_SENTENCE_WORD =
  /\b(?:i|we|you|my|our|your|his|her|their|who|which|where|when|that|this)\b/i;

/** A name token: one capitalised Latin word, accented letters included. */
const EN_WORD = String.raw`[A-Z][A-Za-z\u00c0-\u00ff'\u2019\u2019-]*`;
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
  if (!/^[A-Za-z\u00c0-\u00ff\u2019' .&/+-]+$/.test(role)) return false;
  if (!/[A-Za-z\u00c0-\u00ff]{2}/.test(role)) return false;
  if (EN_NOT_A_ROLE.has(role.toLowerCase())) return false;
  if (EN_STOP_TAIL.test(role)) return false;
  if (EN_SENTENCE_WORD.test(role)) return false;
  return EN_ROLE_HEAD_RE.test(role);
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

  /** Add a Latin-script role anchored at `start` inside `match`. */
  const addEnglishRole = (
    raw: string,
    start: number,
    match: RegExpMatchArray,
    confidence: number,
  ): void => {
    const role = raw.trim().replace(/[.,;:]+$/, '');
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
    `\\b(?:[Tt]he|[Oo]ur|[Aa]|[Aa]n)\\s+((?:[a-z\u00e0-\u00ff-]+[ \\t]+){1,3}[a-z\u00e0-\u00ff-]+?)(?=,?\\s+((?:(?:Mr|Mrs|Ms|Dr)\\.\\s*)?(?:${EN_INITIAL}[ \\t]+)?${EN_WORD}\\s+${EN_WORD}))`,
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
      const match =
        /^[ \t]*([A-Za-z\u00c0-\u00ff][A-Za-z\u00c0-\u00ff'\u2019 .&/,-]{1,44}?)(?:\s+[\u2014\u2013]\s+[^\n]+|\s*,\s*[A-Z][^\n]+)?[ \t]*$/.exec(
          current,
        );
      if (match) {
        const raw = match[1]!.trim();
        const start = offset + current.indexOf(raw);
        const role = raw.replace(/[.,;:]+$/, '');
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
    /^(?:name|from|to|date|subject|re|tel|phone|email|fax|attn|copy|cc|apologies|present|organiser|organizer|owner|broker contact|opened by|reply to)$/i;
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

  return out;
}

/** True when a field asks for a job title or role. */
export function looksLikeJobTitleField(field: FieldSpec): boolean {
  if (field.type !== 'string') return false;
  return /(?:job[\s_-]?title|title|role|position|职务|职位|头衔)/i.test(field.name);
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
