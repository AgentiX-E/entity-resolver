import { describe, expect, it } from 'vitest';
import {
  hasReachableContactForName,
  isRoleLabel,
  lineScope,
  retainSubjectScope,
  scopeAt,
} from '../scope.js';

const INVOICE = [
  'INVOICE 2026-0417',
  '',
  'Nordhavn Supply AB',
  'Skeppsbron 12, 111 30 Stockholm',
  '+46 8 410 245 90',
  '',
  'Bill to: Kestrel Marine Ltd, Aberdeen',
].join('\n');

const ENVELOPE = [
  'From: Marcus Ilori <marcus.illori@dunmorefreight.com>',
  'To: bookings@northkeytravel.example',
].join('\n');

describe('lineScope', () => {
  it('reads a counterparty label that opens the line', () => {
    expect(lineScope('To: bookings@northkeytravel.example')).toEqual({
      party: 'counterparty',
      label: 'to',
    });
  });

  it('reads a two-word counterparty label', () => {
    expect(lineScope('Bill to: Kestrel Marine Ltd, Aberdeen')).toEqual({
      party: 'counterparty',
      label: 'bill to',
    });
  });

  it('reads a full-width colon and a Chinese label', () => {
    expect(lineScope('  收件人：刘敏  139 2287 6651')).toEqual({
      party: 'counterparty',
      label: '收件人',
    });
  });

  it('reads a subject label', () => {
    expect(lineScope('From: Marcus Ilori')).toEqual({ party: 'subject', label: 'from' });
    expect(lineScope('寄件人：周建国')).toEqual({ party: 'subject', label: '寄件人' });
    expect(lineScope('Present: Duncan Achebe (Category Manager)')).toEqual({
      party: 'subject',
      label: 'present',
    });
  });

  it('reads a consignee as the delivery party', () => {
    expect(lineScope('Consignee: Petrov Import LLC')).toEqual({
      party: 'consignee',
      label: 'consignee',
    });
    expect(lineScope('收货人：刘敏')).toEqual({ party: 'consignee', label: '收货人' });
  });

  it('reads the workflow roles of a Chinese invoice as internal', () => {
    expect(lineScope('开票人：周敏  复核：李强')).toEqual({ party: 'internal', label: '开票人' });
  });

  it('requires the label to be a label, not a word that starts a sentence', () => {
    // The two lines below are why the colon is mandatory. `To reserve a place`
    // and `To the team at Brightwater Foods` both open with `To`, and treating
    // them as a recipient list would delete the party the letter is addressed
    // to — a value the labels of this corpus keep.
    expect(lineScope('To reserve a place, write to the Admissions Officer.')).toBeNull();
    expect(lineScope('To the team at Brightwater Foods,')).toBeNull();
  });

  it('does not read `Subject:` as the subject of the document', () => {
    // An email header names its topic, not its party. A table that matched the
    // word would mark every header line as the party that owns the values.
    expect(lineScope('Subject: Re: container release')).toBeNull();
    expect(lineScope('Sent: Tuesday, 09:12')).toBeNull();
    expect(lineScope('Date: 6 June 2026')).toBeNull();
  });

  it('reads a matter heading as a mention, not a contact', () => {
    // hb-019 opens with the patient the referral is about. The heading names
    // the matter's subject; the signatory at the foot is the contact.
    expect(lineScope('Referral — Ms. H. Duarte, left knee')).toEqual({
      party: 'counterparty',
      label: 'referral',
    });
    expect(lineScope('Re: conveyance 41 Marine Parade')).toEqual({
      party: 'counterparty',
      label: 're',
    });
    expect(lineScope('Regarding: Ms. H. Duarte')).toEqual({
      party: 'counterparty',
      label: 'regarding',
    });
  });

  it('requires a separator after the heading word', () => {
    expect(lineScope('Regarding the invoice from Acme')).toBeNull();
    expect(lineScope('Referral of this matter')).toBeNull();
  });

  it('accepts a bullet in front of the label', () => {
    expect(lineScope('- Attn: Ilya Petrov, +7 812 555 0177')).toEqual({
      party: 'subject',
      label: 'attn',
    });
  });

  it('returns null for a line without a label', () => {
    expect(lineScope('Skeppsbron 12, 111 30 Stockholm')).toBeNull();
    expect(lineScope('')).toBeNull();
    expect(lineScope('   ')).toBeNull();
  });
});

describe('scopeAt', () => {
  it('finds the label of the line a value sits on', () => {
    const offset = INVOICE.indexOf('Kestrel');
    expect(scopeAt(INVOICE, offset)).toEqual({ party: 'counterparty', label: 'bill to' });
  });

  it('returns null for a value on an unlabelled line', () => {
    expect(scopeAt(INVOICE, INVOICE.indexOf('Nordhavn'))).toBeNull();
    expect(scopeAt(INVOICE, INVOICE.indexOf('+46 8'))).toBeNull();
  });

  it('treats the first line as a line if the value starts at offset zero', () => {
    expect(scopeAt('From: a@x.example', 0)).toEqual({ party: 'subject', label: 'from' });
  });

  it('ignores an out-of-range offset instead of throwing', () => {
    expect(scopeAt(ENVELOPE, -5)).toBeNull();
    expect(scopeAt(ENVELOPE, ENVELOPE.length + 10)).toBeNull();
  });
});

describe('retainSubjectScope', () => {
  it('drops the recipient when the same field already has a sender value', () => {
    // hb-002: the model read the To: address as a second email. The document
    // gives one address for the person it is about and one for the travel
    // agency it is writing to.
    expect(
      retainSubjectScope(ENVELOPE, [
        'marcus.illori@dunmorefreight.com',
        'bookings@northkeytravel.example',
      ]),
    ).toEqual(['marcus.illori@dunmorefreight.com']);
  });

  it('keeps a recipient value when it is the only one the document has', () => {
    const text = 'To: bookings@northkeytravel.example\n\nTwo trucks, Thursday.';
    expect(retainSubjectScope(text, ['bookings@northkeytravel.example'])).toEqual([
      'bookings@northkeytravel.example',
    ]);
  });

  it('drops the consignee organization of a manifest', () => {
    // hb-012: `Shipper:` and `Consignee:` name two companies; the document is
    // about the shipper.
    const text = [
      'Shipper: Transandes Cargo SA, Av. Libertador 1445, Santiago',
      'Consignee: Meridian Tooling GmbH, Essen',
    ].join('\n');
    expect(retainSubjectScope(text, ['Transandes Cargo SA', 'Meridian Tooling GmbH'])).toEqual([
      'Transandes Cargo SA',
    ]);
  });

  it('does not use an unlocatable value as the anchor that deletes the others', () => {
    // A value the model assembled from two spellings has no single offset. It
    // was verified by the grounder already; guessing a line for it would decide
    // the whole field on a position that does not exist, so it counts as
    // neither party and the field is left as it was.
    expect(
      retainSubjectScope(ENVELOPE, ['bookings@northkeytravel.example', 'northkey travel']),
    ).toEqual(['bookings@northkeytravel.example', 'northkey travel']);
  });

  it('does not touch a document whose values are all unlabelled', () => {
    expect(retainSubjectScope(INVOICE, ['Nordhavn Supply AB'])).toEqual(['Nordhavn Supply AB']);
  });

  it('drops internal roles by default and keeps them on request', () => {
    // doc-016 is an invoice whose only people are the issuer and the checker.
    // Neither is given a way to reach them, so neither is a contact: the corpus
    // labels no name at all, and the default now follows the field contract
    // rather than requiring every caller to know the option exists.
    const text = '开票人：周敏  复核：李强\n苏州恒昌精密制造有限公司';
    expect(retainSubjectScope(text, ['周敏', '李强'])).toEqual([]);
    expect(retainSubjectScope(text, ['周敏', '李强'], { dropInternal: false })).toEqual([
      '周敏',
      '李强',
    ]);
  });

  it('drops a value that is a role label rather than an entry beside it', () => {
    // doc-016: the model answered `开票人` and `复核` as job titles. Both
    // strings are on the page, but they name the columns, not the people
    // filling them.
    const text = '开票人：周敏  复核：李强';
    // With internal roles kept, the two column names are still not values: the
    // label check runs before the party check, so a caller that asks for internal
    // roles gets `周敏` and not `开票人`.
    expect(retainSubjectScope(text, ['开票人', '复核', '周敏'], { dropInternal: false })).toEqual([
      '周敏',
    ]);
    expect(retainSubjectScope(text, ['开票人', '复核', '周敏'])).toEqual([]);
  });

  it('drops the destination line of a waybill', () => {
    const text = [
      '寄件人：周建国',
      '地址：杭州市余杭区文一西路 1500 号',
      '收件人：刘敏',
      '目的地：广州市天河区',
    ].join('\n');
    expect(retainSubjectScope(text, ['杭州市余杭区文一西路 1500 号', '广州市天河区'])).toEqual([
      '杭州市余杭区文一西路 1500 号',
    ]);
  });

  it("keeps a recipient address on the sender's own mail domain", () => {
    // cc-011: the accounts desk of the company that signs the mail is written
    // after `To:`. It is the same party, and the corpus labels it. Deleting it
    // would cost a true positive to remove a value that was never wrong.
    const text = [
      'From: Ruth Okonkwo',
      'To: accounts@lindenandpark.co.uk',
      'Ruth.Okonkwo@lindenandpark.co.uk',
    ].join('\n');
    expect(
      retainSubjectScope(text, [
        'accounts@lindenandpark.co.uk',
        'Ruth.Okonkwo@lindenandpark.co.uk',
      ]),
    ).toEqual(['accounts@lindenandpark.co.uk', 'Ruth.Okonkwo@lindenandpark.co.uk']);
  });

  it('still drops a recipient address on a different domain', () => {
    const text = [
      'From: Marcus Ilori <marcus@dunmorefreight.com>',
      'To: bookings@northkeytravel.example',
    ].join('\n');
    expect(
      retainSubjectScope(text, ['marcus@dunmorefreight.com', 'bookings@northkeytravel.example']),
    ).toEqual(['marcus@dunmorefreight.com']);
  });

  it('treats a title that is also a subject label as a value, not a label', () => {
    // hb-030: `Chair, Ashcombe Court Residents Association` is a job title line
    // and `Chair` is the value. A label table that deleted every string it
    // recognized would delete the title.
    expect(isRoleLabel('Chair')).toBe(false);
    expect(isRoleLabel('Contact')).toBe(false);
    expect(isRoleLabel('开票人')).toBe(true);
    expect(isRoleLabel('Bill to')).toBe(true);
    const text = ['Geraldine Mott', 'Chair', 'Ashcombe Court Residents Association'].join('\n');
    expect(retainSubjectScope(text, ['Chair'])).toEqual(['Chair']);
  });

  it('keeps an internal role that the same line gives a way to reach', () => {
    // The rule is "a name with no way to reach them is not a contact", not "a
    // workflow role is never a contact". An issuer who printed their mobile
    // beside their name is reachable, and the line says so.
    const reachable = '开票人：周敏  138 6742 1180';
    expect(retainSubjectScope(reachable, ['周敏'])).toEqual(['周敏']);
    const unreachable = ['From: Greta Lindqvist', '开票人：周敏  复核：李强'].join('\n');
    expect(retainSubjectScope(unreachable, ['周敏'])).toEqual([]);
  });

  it('treats a trading name that contains another as the same party', () => {
    // `Greystone Architects LLP` and `Greystone Architects` sign the same
    // letter under a longer name. The longer one is not a second organization,
    // so a subject-side value that contains a counterparty value keeps it.
    const text = [
      'Shipper: Greystone Architects',
      'Consignee: Greystone Architects LLP, Leeds',
    ].join('\n');
    expect(retainSubjectScope(text, ['Greystone Architects', 'Greystone Architects LLP'])).toEqual([
      'Greystone Architects',
      'Greystone Architects LLP',
    ]);
  });

  it('treats a short form of the sender as the same party', () => {
    // The containment test runs in both directions: a consignee written as the
    // short form of the shipper's registered name is the shipper.
    const text = ['Shipper: Acme Holdings Group', 'Consignee: Acme'].join('\n');
    expect(retainSubjectScope(text, ['Acme Holdings Group', 'Acme'])).toEqual([
      'Acme Holdings Group',
      'Acme',
    ]);
  });

  it('drops a short name that is not contained in the sender', () => {
    const text = ['Shipper: Acme Holdings Group', 'Consignee: Zenith'].join('\n');
    expect(retainSubjectScope(text, ['Acme Holdings Group', 'Zenith'])).toEqual([
      'Acme Holdings Group',
    ]);
  });

  it('treats two spellings of one name as the same party', () => {
    // Case and width are the same rule the grounder and the scorer use, so a
    // consignee written `Acme Corp` and a shipper written `ACME CORP` are one
    // organization.
    const text = ['Shipper: ACME CORP', 'Consignee: Acme Corp'].join('\n');
    expect(retainSubjectScope(text, ['ACME CORP', 'Acme Corp'])).toEqual([
      'ACME CORP',
      'Acme Corp',
    ]);
  });

  it('does not read a two-letter fragment as a short form', () => {
    // Containment alone would call any short string a trading name: `AB` is
    // contained in half the alphabet. Four characters is the floor.
    const text = ['Shipper: Acme Holdings Group', 'Consignee: AB'].join('\n');
    expect(retainSubjectScope(text, ['Acme Holdings Group', 'AB'])).toEqual([
      'Acme Holdings Group',
    ]);
  });

  it('ignores a pair of values that fold to nothing', () => {
    // Two separator-only strings cannot be said to name the same party; the
    // empty case is answered before the containment test runs.
    const text = ['Shipper: Acme', 'Consignee: Acme Holdings'].join('\n');
    expect(retainSubjectScope(text, ['Acme', '---'])).toEqual(['Acme', '---']);
  });

  it('reads the consignee of a manifest as the delivery subject and drops the carrier', () => {
    // doc-015 labels `Carrier:` and `Consignee:` as its two parties and gives
    // the delivery contact and address to the consignee. With no shipper line,
    // the consignee is the document's party and the carrier is a service
    // provider beside it.
    const text = ['Carrier: Nordwind Freight', 'Consignee: Petrov Import LLC'].join('\n');
    expect(retainSubjectScope(text, ['Nordwind Freight', 'Petrov Import LLC'])).toEqual([
      'Petrov Import LLC',
    ]);
  });

  it('lets a shipper outrank a consignee', () => {
    // hb-012 prints both a shipper and a consignee; the document is about the
    // shipper, so the consignee yields even though it is the delivery subject
    // in a carrier-consignee manifest.
    const text = ['Shipper: Transandes Cargo SA', 'Consignee: Meridian Tooling GmbH'].join('\n');
    expect(retainSubjectScope(text, ['Transandes Cargo SA', 'Meridian Tooling GmbH'])).toEqual([
      'Transandes Cargo SA',
    ]);
  });

  it('treats a consignee that is the carrier under another name as one party', () => {
    const text = ['Carrier: Greystone Architects', 'Consignee: Greystone Architects LLP'].join(
      '\n',
    );
    expect(retainSubjectScope(text, ['Greystone Architects', 'Greystone Architects LLP'])).toEqual([
      'Greystone Architects',
      'Greystone Architects LLP',
    ]);
  });

  it('keeps a lone carrier when no delivery party is printed', () => {
    const text = 'Carrier: Nordwind Freight\n1 crate, 12 kg';
    expect(retainSubjectScope(text, ['Nordwind Freight'])).toEqual(['Nordwind Freight']);
  });

  it('reads the Chinese consignee of a waybill as the delivery subject', () => {
    const text = ['承运人：顺丰速运', '收货人：宏图物流'].join('\n');
    expect(retainSubjectScope(text, ['顺丰速运', '宏图物流'])).toEqual(['宏图物流']);
  });

  it('drops a patient named in a referral heading when the signatory is named', () => {
    const text = [
      'Referral — Ms. H. Duarte, left knee',
      '',
      'I have seen Ms. Duarte twice for post-operative rehabilitation.',
      '',
      'Iris Kavanagh',
      'Senior Physiotherapist',
    ].join('\n');
    expect(retainSubjectScope(text, ['H. Duarte', 'Iris Kavanagh'])).toEqual(['Iris Kavanagh']);
  });

  it('keeps a matter heading name when it is the only name the document gives', () => {
    const text = 'Referral — Ms. H. Duarte, left knee\n\nNo contact details printed.';
    expect(retainSubjectScope(text, ['H. Duarte'])).toEqual(['H. Duarte']);
  });
});

describe('retainSubjectScope — a vacancy is not a job title', () => {
  it('drops the advertised vacancy when the contact has a title', () => {
    // `招聘：课程顾问` is the position the page advertises; `联系人：罗嘉（人事
    // 专员）` is the role of the person who can be reached. The corpus labels
    // the second and not the first.
    const text = ['招聘：课程顾问（全职）', '联系人：罗嘉（人事专员）'].join('\n');
    expect(retainSubjectScope(text, ['课程顾问', '人事专员'])).toEqual(['人事专员']);
  });
});

describe('scopeAt — unlabelled lines inherit the block label above them', () => {
  it('treats the lines after a consignee label as that party until a blank line', () => {
    const text = [
      'Shipper: Calderon Export SA',
      'Contact: Lucia Calderon',
      'lucia@calderonexport.es',
      '',
      'Consignee: Brightwell Retail Group',
      '18 Dock Road, Liverpool L3 4AA',
      'Daniel Osei, Imports Lead',
      'd.osei@brightwellretail.co.uk / +44 151 555 0162',
    ].join('\n');
    expect(scopeAt(text, text.indexOf('Daniel'))).toEqual({
      party: 'consignee',
      label: 'consignee',
    });
    expect(scopeAt(text, text.indexOf('d.osei'))).toEqual({
      party: 'consignee',
      label: 'consignee',
    });
    expect(scopeAt(text, text.indexOf('lucia@'))).toEqual({ party: 'subject', label: 'contact' });
    expect(retainSubjectScope(text, ['Lucia Calderon', 'Daniel Osei'])).toEqual(['Lucia Calderon']);
    expect(
      retainSubjectScope(text, ['lucia@calderonexport.es', 'd.osei@brightwellretail.co.uk']),
    ).toEqual(['lucia@calderonexport.es']);
  });

  it('does not carry a block label onto a different colon-labelled field', () => {
    const text = ['收件人：刘敏', '电话：139 2287 6651'].join('\n');
    expect(scopeAt(text, text.indexOf('139'))).toBeNull();
    expect(retainSubjectScope(text, ['139 2287 6651'], { dropInternal: true })).toEqual([
      '139 2287 6651',
    ]);
  });

  it('reads a German recipient label that is longer than a short label', () => {
    expect(lineScope('Rechnungsempfänger: Hartwig Verfahrenstechnik AG')).toEqual({
      party: 'counterparty',
      label: 'rechnungsempfänger',
    });
    const text = [
      'Bockmann Messtechnik GmbH',
      'Industriestraße 41, 44263 Dortmund',
      'Rechnungsempfänger:',
      'Hartwig Verfahrenstechnik AG',
      'Werkstraße 9, 47059 Duisburg',
    ].join('\n');
    expect(scopeAt(text, text.indexOf('Werkstraße'))).toEqual({
      party: 'counterparty',
      label: 'rechnungsempfänger',
    });
    expect(
      retainSubjectScope(text, [
        'Industriestraße 41, 44263 Dortmund',
        'Werkstraße 9, 47059 Duisburg',
      ]),
    ).toEqual(['Industriestraße 41, 44263 Dortmund']);
  });

  it('stops inheriting at a blank line or a later explicit label', () => {
    const text = ['To: bookings@northkeytravel.example', '', 'Body line'].join('\n');
    expect(scopeAt(text, text.indexOf('Body'))).toBeNull();
    const labelled = ['To: bookings@northkeytravel.example', 'From: Marcus Ilori'].join('\n');
    expect(scopeAt(labelled, labelled.indexOf('Marcus'))).toEqual({
      party: 'subject',
      label: 'from',
    });
  });

  it('reads a quoted message block as the other party', () => {
    // hd-019: the top message is the document; the original message below the
    // separator is Priya's signature block, not a second sender.
    const text = [
      'From: Daniel Okafor <d.okafor@meridian-rail.com>',
      'To: Priya Raman <p.raman@northside-logistics.example>',
      '',
      'Daniel Okafor',
      'Meridian Rail Services Ltd',
      '',
      '-----Original Message-----',
      'From: Priya Raman <p.raman@northside-logistics.example>',
      '',
      'Priya Raman',
      'Site Operations',
      'Northside Logistics',
    ].join('\n');
    expect(scopeAt(text, text.lastIndexOf('Daniel Okafor'))).toBeNull();
    expect(scopeAt(text, text.indexOf('Priya Raman', text.indexOf('Original')))).toEqual({
      party: 'counterparty',
      label: 'quoted',
    });
    expect(scopeAt(text, text.indexOf('Northside'))).toEqual({
      party: 'counterparty',
      label: 'quoted',
    });
    expect(
      retainSubjectScope(text, [
        'Meridian Rail Services Ltd',
        'Northside Logistics',
        'Site Operations',
      ]),
    ).toEqual(['Meridian Rail Services Ltd']);
  });
});

describe('secondary party mentions', () => {
  it('requires a reachable channel on a bare attendance roster', () => {
    // hd-005: four attendees, but only the two the document gives a channel to
    // are contacts. An inline `Present:` line is a labelled line, not a roster.
    const roster = [
      'Present:',
      'Alan Petrov (Engineering Director)',
      'Bethan Cole (Network Manager)',
      'Idris Khan (Capital Planner)',
      'Rosa Nkemelu (Finance Analyst)',
      '',
      '2. Bethan Cole can be reached at b.cole@ridgewaywater.co.uk or +44 113 496 0122.',
      '3. contact Alan Petrov on +44 113 496 0157.',
    ].join('\n');
    expect(
      retainSubjectScope(roster, ['Alan Petrov', 'Bethan Cole', 'Idris Khan', 'Rosa Nkemelu'], {
        secondaryParties: true,
      }),
    ).toEqual(['Alan Petrov', 'Bethan Cole']);
    expect(
      retainSubjectScope(
        roster,
        ['Engineering Director', 'Network Manager', 'Capital Planner', 'Finance Analyst'],
        { secondaryParties: true },
      ),
    ).toEqual(['Engineering Director', 'Network Manager']);

    const inline =
      'Present: Duncan Achebe (Category Manager), Sofia Marchetti (Quality Lead)\nApologies: Hilary Nwosu';
    expect(
      retainSubjectScope(inline, ['Duncan Achebe', 'Sofia Marchetti'], { secondaryParties: true }),
    ).toEqual(['Duncan Achebe', 'Sofia Marchetti']);
  });

  it('requires a reachable channel in a second column of a two-column line', () => {
    // hd-014: Bill is the contact with a phone and email; Nadia in the footer
    // column has neither, so her role and name are not contacts.
    const text = [
      'OAKFIELD YOUTH CLUB          Registered charity 1189402',
      'Caretaker: Bill Mercer       11 Oakfield Lane, Norwich NR3 2QT',
      'Phone 01603 555 0149         bill.mercer@oakfieldyouth.org.uk',
      'Open Mon-Thu 16:00-20:00     Club lead: Nadia Rahman',
    ].join('\n');
    expect(
      retainSubjectScope(text, ['Caretaker', 'Club lead'], { secondaryParties: true }),
    ).toEqual(['Caretaker']);
    expect(
      retainSubjectScope(text, ['Bill Mercer', 'Nadia Rahman'], { secondaryParties: true }),
    ).toEqual(['Bill Mercer']);
    // Without the option the values are untouched: other fields use the same
    // scope filter.
    expect(retainSubjectScope(text, ['Caretaker', 'Club lead'])).toEqual([
      'Caretaker',
      'Club lead',
    ]);
  });

  it('keeps a priced contact row whose secondary columns carry a channel', () => {
    const row =
      'Harbour Labels        Mei Tanaka        Sales Director      +44 161 555 0114   mei.tanaka@harbourlabels.co.uk';
    expect(
      retainSubjectScope(row, ['Mei Tanaka', 'Sales Director'], { secondaryParties: true }),
    ).toEqual(['Mei Tanaka', 'Sales Director']);
  });

  it('reads reachability from an email local part or a same-line phone', () => {
    const text = [
      'b.cole@ridgewaywater.co.uk',
      'contact Alan Petrov on +44 113 496 0157',
      'Idris Khan raised the capital forecast.',
    ].join('\n');
    expect(hasReachableContactForName(text, 'Bethan Cole')).toBe(true);
    expect(hasReachableContactForName(text, 'Alan Petrov')).toBe(true);
    expect(hasReachableContactForName(text, 'Idris Khan')).toBe(false);
    expect(hasReachableContactForName(text, 'A')).toBe(false);
  });
});

describe('retainSubjectScope — background mentions', () => {
  const NOTE = [
    'Brightwater Insight — Team Note',
    '',
    'Elena Marsh joined Brightwater Insight as a Senior Planner after spending four years at Holloway Logistics Ltd, where she ran the operations desk as Head of Operations. Before that she was an Analyst at Kestrel Consulting.',
    '',
    'For project enquiries contact Elena at elena.marsh@brightwater-insight.example or +44 20 7946 0102.',
  ].join('\n');

  it('drops a past employer that exists only in the historical clause', () => {
    expect(
      retainSubjectScope(
        NOTE,
        ['Brightwater Insight', 'Holloway Logistics Ltd', 'Kestrel Consulting'],
        { background: 'organization' },
      ),
    ).toEqual(['Brightwater Insight']);
  });

  it('keeps a current role followed by a past-time clause and drops its trailing clause', () => {
    expect(retainSubjectScope(NOTE, ['Senior Planner'], { background: 'role' })).toEqual([
      'Senior Planner',
    ]);
  });

  it('drops Chinese former employers and former titles in a 此前 sentence', () => {
    const text = [
      '任职通知',
      '',
      '张伟明自 2026 年 1 月起担任杭州云启智能科技有限公司产品总监。此前他在星河数据有限公司担任高级产品经理，并在蓝海咨询公司任产品经理。',
    ].join('\n');
    expect(
      retainSubjectScope(text, ['杭州云启智能科技有限公司', '星河数据有限公司', '蓝海咨询公司'], {
        background: 'organization',
      }),
    ).toEqual(['杭州云启智能科技有限公司']);
    expect(
      retainSubjectScope(text, ['产品总监', '高级产品经理', '产品经理'], { background: 'role' }),
    ).toEqual(['产品总监']);
  });

  it('drops a client or investor named in prose while keeping the acting firm', () => {
    const text = [
      'Ashgrove Partners',
      '',
      "Our client, Meridian Retail Group, has asked us to confirm the timetable for the store refit. Kestrel Ventures, Meridian's principal investor, has also reviewed the plan. Ashgrove Partners acts for Meridian Retail Group in this matter.",
      '',
      'Please direct queries to Thomas Hale, Partner.',
    ].join('\n');
    expect(
      retainSubjectScope(text, ['Ashgrove Partners', 'Meridian Retail Group'], {
        background: 'organization',
      }),
    ).toEqual(['Ashgrove Partners']);
    expect(
      retainSubjectScope(text, ["Meridian's principal investor", 'Partner'], {
        background: 'role',
      }),
    ).toEqual(['Partner']);
  });

  it('drops a two-word corporate phrase from a person-name field', () => {
    const text =
      "Ashgrove Partners\n\nKestrel Ventures, Meridian's principal investor, has reviewed the plan.";
    expect(retainSubjectScope(text, ['Kestrel Ventures'], { background: 'person' })).toEqual([]);
  });

  it('keeps a background value that also occurs on the letterhead', () => {
    const text = [
      'Holloway Logistics Ltd',
      '',
      'The client portal is operated for Holloway Logistics Ltd by a third party.',
    ].join('\n');
    expect(
      retainSubjectScope(text, ['Holloway Logistics Ltd'], { background: 'organization' }),
    ).toEqual(['Holloway Logistics Ltd']);
  });

  it('treats purchase-order workflow labels as labels, never as role values', () => {
    for (const label of ['订货人', '收货人', '发货人', '付款人', '投保人', '被保险人']) {
      expect(isRoleLabel(label)).toBe(true);
    }
    expect(isRoleLabel('客户经理')).toBe(false);
    const text = '采购订单确认\n订货人：王芳\n收货人：刘洋\n供应商联系人：何静，客户经理';
    expect(retainSubjectScope(text, ['订货人', '收货人', '客户经理'])).toEqual(['客户经理']);
  });
});
