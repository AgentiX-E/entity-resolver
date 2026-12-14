/**
 * Field scope: whose value is this?
 *
 * A document extraction is not only a transcription problem. The same page
 * names the sender and the recipient, the company and its bank, the person who
 * signed and the patient the letter is about. Every one of those strings is
 * grounded — it occurs, character for character — so grounding cannot tell the
 * two apart, and the model, asked for "the" organization, returns both.
 *
 * The rule the corpus labels is scope, not transcription: a party counts when
 * the document gives a way to reach it or makes it the signatory; a third party
 * it mentions does not count. This module reads the one cue a plain text layer
 * still carries about that distinction — the role label that opens a line —
 * and drops the values a document assigns to the wrong party.
 *
 * Two design notes:
 *
 * - Only *removal* labels are enumerated. A line without a label is treated as
 *   the subject's, so `From:`, `Attn:` and `寄件人：` need no entry, and an
 *   unfamiliar label cannot delete a value by being missing from a table.
 * - Labels are matched at the start of a line and only when a colon follows.
 *   `To the team at Brightwater Foods,` and `To reserve a place` both open with
 *   the word `To`; requiring the colon is what keeps a salutation from being
 *   read as a recipient list.
 */

import { alignEvidence } from './grounding.js';
import { canonicalForm } from './normalize.js';

/**
 * Who a line's values belong to.
 *
 * A consignee is the delivery party: it is the document's party when no shipper
 * is named, and yields to the shipper when one is. A carrier or a bank is a
 * service provider beside the document's party.
 */
export type Party = 'subject' | 'consignee' | 'counterparty' | 'internal';

export interface LineScope {
  /** The party the line assigns its values to. */
  readonly party: Party;
  /** The label that assigned it, lowercased and unfolded (`Bill to` becomes `bill to`). */
  readonly label: string;
}

/**
 * Labels that name the party a document is written *to*, or one it merely
 * mentions. Values on these lines are dropped when the same field already has a
 * value from somewhere else.
 */
const COUNTERPARTY: ReadonlySet<string> = new Set([
  'to',
  'cc',
  'billto',
  'soldto',
  'shipto',
  'deliverto',
  'deliveryto',
  'notify',
  'recipient',
  'carrier',
  'buyer',
  'customer',
  'client',
  'destination',
  'apologies',
  // The bank a document quotes is a third party, not the organization it is
  // about: an invoice names `中国银行宁波分行` because that is where the money
  // goes, and the corpus does not call the bank the seller.
  '开户行',
  '开户行及账号',
  '开户银行',
  'bank',
  'bankname',
  '收件人',
  '承运人',
  '买方',
  '需方',
  '客户',
  '目的地',
  '请假',
  // A recruitment line names the vacancy the page advertises, not the role of
  // the person who can be reached: an advert's `招聘：课程顾问` is not the
  // `联系人：罗嘉（人事专员）` beside it.
  '招聘',
  '抄送',
]);

/**
 * Labels that name the delivery party of a shipment. It is the document's party
 * when no shipper is named (`doc-015` Carries and Consignees: the delivery
 * contact and address belong to the consignee) and yields to the shipper when
 * one is (`hb-012`: the shipper is the document's own side).
 */
const CONSIGNEE: ReadonlySet<string> = new Set(['consignee', '收货人']);

/**
 * Labels for workflow roles inside a document's own record keeping — who
 * issued an invoice, who checked it. They are not the document's subject and
 * they never carry a way to reach anyone.
 */
const INTERNAL: ReadonlySet<string> = new Set([
  '开票人',
  '复核',
  '审核人',
  '制表人',
  '收款人',
  '经办人',
  '证明人',
  '记账人',
  '批准人',
]);

/**
 * Labels that name the party a document is *about*. They are listed for
 * diagnostics and for the `label` on a returned scope; a line without a label
 * is already treated as the subject's.
 */
const SUBJECT: ReadonlySet<string> = new Set([
  'from',
  'sender',
  'sentby',
  'shipper',
  'consignor',
  'seller',
  'vendor',
  'supplier',
  'issuer',
  'attn',
  'attention',
  'contact',
  'queries',
  'enquiries',
  'inquiries',
  'present',
  'attendees',
  'participants',
  'chair',
  'signature',
  'signed',
  '寄件人',
  '发件人',
  '联系人',
  '联系',
  '参会',
  '出席',
  '主持',
  '签名',
  '签署',
]);

/**
 * Every label this module treats as a *name*, for the "a value that is a label"
 * check.
 *
 * Only the labels this module is willing to delete on are listed. Adding the
 * subject labels here would delete `Chair` — a job title that happens to open
 * one line of a residents' association letter — and `Contact`, which is a role
 * at least as often as it is a column heading.
 */
const ALL_LABELS: ReadonlySet<string> = new Set([...COUNTERPARTY, ...INTERNAL]);

/**
 * A label is one word or two (`bill to`), never a sentence: sixteen characters
 * admits `delivery to` and `目的地` and rejects the clause before the first
 * colon of a prose line.
 */
const LABEL_LINE = /^\s*[-*•]?\s*([^\s:：][^:：]{0,15})[:：]/;

/**
 * A heading that names the matter rather than a party: `Referral — Ms. H.
 * Duarte, left knee` names the patient the letter is about, while the
 * signatory at the foot is the contact. The marker must be followed by a
 * separator (colon or dash) so prose that merely opens with the same word is
 * left alone, and an email's `Subject:` header stays unclassified because it is
 * metadata, not a mention.
 */
const MATTER_HEADING = /^\s*(referral|re|regarding|concerning)\s*(?:[:：]|[—–]|\s-\s)/i;

/** Classify a single line by the role label it opens with. */
export function lineScope(line: string): LineScope | null {
  const heading = MATTER_HEADING.exec(line);
  if (heading !== null) {
    return { party: 'counterparty', label: heading[1]!.toLowerCase() };
  }
  const match = LABEL_LINE.exec(line);
  if (match === null) return null;
  const raw = match[1]!.trim().normalize('NFKC').toLowerCase();
  const key = canonicalForm(raw);
  if (CONSIGNEE.has(key)) return { party: 'consignee', label: raw };
  if (COUNTERPARTY.has(key)) return { party: 'counterparty', label: raw };
  if (INTERNAL.has(key)) return { party: 'internal', label: raw };
  if (SUBJECT.has(key)) return { party: 'subject', label: raw };
  return null;
}

/** Classify the line that carries the character at `offset`. */
export function scopeAt(text: string, offset: number): LineScope | null {
  if (!Number.isInteger(offset) || offset < 0 || offset >= text.length) return null;
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  const end = text.indexOf('\n', offset);
  const line = text.slice(start, end < 0 ? text.length : end);
  const own = lineScope(line);
  if (own !== null) return own;
  // A line that opens its own colon label (`电话：`, `Subject:`) is a separate
  // field with its own meaning, even when that meaning is not in the table;
  // it does not continue the block above it.
  if (LABEL_LINE.test(line)) return null;
  // An unlabelled line inside a labelled block belongs to that block: a
  // consignee or recipient block prints its contact lines under the label,
  // not beside it. A blank line closes the block, so prose after an envelope
  // header stays the subject's, and a later label overrides the one above.
  let cursor = start - 1;
  while (cursor >= 0) {
    const prevStart = text.lastIndexOf('\n', cursor - 1) + 1;
    const prevLine = text.slice(prevStart, cursor);
    if (prevLine.trim() === '') return null;
    const inherited = lineScope(prevLine);
    if (inherited !== null) return inherited;
    if (prevStart === 0) break;
    cursor = prevStart - 1;
  }
  return null;
}

/** True when `value` is one of the role labels rather than an entry beside one. */
export function isRoleLabel(value: string): boolean {
  return ALL_LABELS.has(canonicalForm(value.trim()));
}

export interface ScopeOptions {
  /**
   * Drop values on a workflow-role line even when nothing else supplies the
   * field. An invoice's `开票人` is a name, but not one the document offers a
   * way to reach; the corpus leaves both the name and the role out.
   *
   * On by default, because the field contract it serves says the same thing: a
   * name with no email, phone or postal address anywhere in the document is not
   * a contact. The one exception is a role whose own line carries a way to
   * reach them — an issuer who printed their mobile beside their name is
   * reachable, and that is decided below rather than here.
   */
  readonly dropInternal?: boolean;
}

/** Where a value sits, as far as scope is concerned. */
type Placement =
  | { readonly kind: 'label' }
  | { readonly kind: 'unlocated' }
  | {
      readonly kind: 'line';
      readonly scope: LineScope | null;
      /** True when the value's own line gives a way to reach the named party. */
      readonly reachable: boolean;
    };

/** A line that carries an address, a number or an email is a contact line. */
function carriesContact(line: string): boolean {
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(line) || /\d[\d \t-]{5,}\d/.test(line);
}

/**
 * Keep the values a document assigns to its own subject.
 *
 * A value is dropped when it sits on a counterparty line and at least one other
 * value for the same field sits anywhere else — a lone `To:` address is the
 * document's only email, and deleting it would trade a false positive for a
 * false negative. Values the grounder cannot place are kept and do not vote:
 * they were verified, and a position that does not exist must not decide a
 * field.
 */
export function retainSubjectScope(
  text: string,
  values: readonly string[],
  options: ScopeOptions = {},
): string[] {
  const dropInternal = options.dropInternal ?? true;
  const placements: Placement[] = values.map((value) => {
    if (isRoleLabel(value)) return { kind: 'label' };
    const alignment = alignEvidence(text, value);
    if (alignment.status !== 'ok') return { kind: 'unlocated' };
    return {
      kind: 'line',
      scope: scopeAt(text, alignment.charStart),
      reachable: carriesContact(lineAt(text, alignment.charStart)),
    };
  });

  const explicitAnchor = placements.some(
    (placement) =>
      placement.kind === 'line' &&
      (placement.scope === null ||
        placement.scope.party === 'subject' ||
        (placement.scope.party === 'internal' && (!dropInternal || placement.reachable))),
  );

  // The values that belong to the document's own side. A counterparty value
  // that names the same party as one of these is a second address for it, not
  // a different party: `To: accounts@lindenandpark.co.uk` is the accounts desk
  // of the company that signs the mail, and the corpus keeps it.
  const subjectValues = values.filter((_, index) => {
    const placement = placements[index]!;
    if (placement.kind === 'unlocated') return true;
    if (placement.kind !== 'line') return false;
    return (placement.scope?.party ?? 'subject') === 'subject';
  });
  const consigneeValues = values.filter((_, index) => {
    const placement = placements[index]!;
    return placement.kind === 'line' && placement.scope?.party === 'consignee';
  });

  return values.filter((value, index) => {
    const placement = placements[index]!;
    if (placement.kind === 'label') return false;
    if (placement.kind === 'unlocated') return true;
    const party = placement.scope?.party ?? 'subject';
    if (party === 'internal') return !dropInternal || placement.reachable;
    if (party === 'subject') return true;
    // A consignee is the delivery subject only when no shipper anchors the
    // document; under a shipper it is a counterparty like any other.
    if (party === 'consignee') {
      if (!explicitAnchor) return true;
      return subjectValues.some((other) => sameParty(value, other));
    }
    // A carrier or bank is dropped when the document's own side or its delivery
    // party is printed elsewhere; a document whose only value sits after `To:`
    // keeps it.
    if (explicitAnchor) return subjectValues.some((other) => sameParty(value, other));
    if (consigneeValues.length > 0) {
      return consigneeValues.some((other) => sameParty(value, other));
    }
    return true;
  });
}

/** The line that carries the character at `offset`, without its newline. */
function lineAt(text: string, offset: number): string {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  const end = text.indexOf('\n', offset);
  return text.slice(start, end < 0 ? text.length : end);
}

/** The domain of a mail address, or null when the string is not one. */
function mailDomain(value: string): string | null {
  const match = /@([^@\s>]+)/.exec(value);
  return match === null ? null : match[1]!.toLowerCase();
}

/**
 * True when two values name the same party.
 *
 * Two addresses on one domain are one organization writing to itself; an
 * organization whose name contains the other's is the same organization under
 * a longer trading name. Anything else is a different party, and a different
 * party is what this module exists to remove — so the test is deliberately
 * narrow, and a miss costs one false positive instead of one deleted answer.
 */
function sameParty(a: string, b: string): boolean {
  const domainA = mailDomain(a);
  const domainB = mailDomain(b);
  if (domainA !== null && domainB !== null) return domainA === domainB;
  const foldedA = canonicalForm(a);
  const foldedB = canonicalForm(b);
  // Two separators are not a name. `===` already answers the empty case, and
  // asking it as a length test would have left a branch no input can reach:
  // a value that folds to nothing is refused by the grounder long before it is
  // compared to anything.
  if (foldedA === foldedB) return foldedA.length > 0;
  const [shorter, longer] =
    foldedA.length <= foldedB.length ? [foldedA, foldedB] : [foldedB, foldedA];
  return shorter.length >= 4 && longer.includes(shorter);
}
