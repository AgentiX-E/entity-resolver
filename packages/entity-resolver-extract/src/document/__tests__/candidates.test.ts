import { describe, expect, it } from 'vitest';
import {
  candidatesForField,
  findEmails,
  findIdentifiers,
  findOrganizations,
  findPersonNames,
  findPhones,
  findUrls,
  looksLikeOrganizationField,
  looksLikePersonField,
} from '../candidates.js';
import { irFromText } from '../chunker.js';
import type { FieldSpec } from '../types.js';

describe('findEmails', () => {
  it('finds and normalizes addresses', () => {
    const found = findEmails('Write to Zhang.San@Example.COM or sales@acme.co.uk.');
    expect(found.map((entry) => entry.value)).toEqual([
      'zhang.san@example.com',
      'sales@acme.co.uk',
    ]);
  });

  it('skips invalid candidates', () => {
    expect(findEmails('contact: not-an-email')).toEqual([]);
  });

  it('records absolute offsets', () => {
    const text = 'Email me at a@b.com today';
    const [candidate] = findEmails(text);
    expect(text.slice(candidate!.charStart, candidate!.charEnd)).toBe('a@b.com');
  });
});

describe('findUrls', () => {
  it('finds URLs and strips trailing punctuation', () => {
    const found = findUrls('Visit https://example.com/path, or http://a.b/c.');
    expect(found.map((entry) => entry.value)).toEqual(['https://example.com/path', 'http://a.b/c']);
  });

  it('ignores text without a scheme', () => {
    expect(findUrls('example.com')).toEqual([]);
  });
});

describe('findPhones', () => {
  it('finds labelled mobiles with high confidence', () => {
    const found = findPhones('联系电话：138 0013 8000');
    expect(found).toHaveLength(1);
    expect(found[0]?.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('finds unlabelled mobiles with moderate confidence', () => {
    const found = findPhones('Call 13800138000 now');
    expect(found[0]?.confidence).toBe(0.85);
  });

  it('finds international numbers', () => {
    const found = findPhones('Phone: +44 20 7946 0958');
    expect(found[0]?.raw).toContain('+44');
  });

  it('ignores dates', () => {
    expect(findPhones('2026-03-05')).toEqual([]);
  });

  it('ignores short digit runs', () => {
    expect(findPhones('order 12345')).toEqual([]);
  });

  it('keeps a seven-digit local number, which is too short to be a date', () => {
    expect(findPhones('Tel: 5550142').map((e) => e.value)).toEqual(['5550142']);
  });

  it('records offsets that map back to the source', () => {
    const text = 'mobile +86 138 0013 8000.';
    const [candidate] = findPhones(text);
    expect(text.slice(candidate!.charStart, candidate!.charEnd)).toBe(candidate!.raw);
  });

  /**
   * A newline ends a telephone number.
   *
   * The character class used to include `\s`, which matches `\n`, so a
   * signature block produced one candidate spanning the phone and the first
   * token of the address below it — `+1 (415) 555-0142` followed by `1200`
   * became the fifteen-digit `+141555501421200`.
   */
  it('does not run past the end of the line', () => {
    const text = 'Priya Raghavan\n+1 (415) 555-0142\n1200 Folsom Street';
    const found = findPhones(text);
    expect(found).toHaveLength(1);
    expect(found[0]?.raw).toBe('+1 (415) 555-0142');
    expect(found[0]?.raw.replace(/\D/g, '')).toBe('14155550142');
  });
});

describe('findIdentifiers', () => {
  it('finds a valid credit code', () => {
    const found = findIdentifiers('统一社会信用代码 91350100M000100Y43');
    expect(found[0]?.value).toBe('91350100M000100Y43');
    expect(found[0]?.extractor).toBe('pattern:uscc');
  });

  it('finds a valid identity number', () => {
    const found = findIdentifiers('身份证 11010519491231002X');
    expect(found[0]?.extractor).toBe('pattern:cn-id');
  });

  it('rejects invalid checksums', () => {
    expect(findIdentifiers('91350100M000100Y44')).toEqual([]);
    expect(findIdentifiers('110105194912310021')).toEqual([]);
  });
});

describe('findPersonNames', () => {
  it('finds labelled CJK names', () => {
    const found = findPersonNames('联系人：张三\n电话：12345678');
    expect(found[0]?.value).toBe('张三');
    expect(found[0]?.confidence).toBeGreaterThan(0.9);
  });

  it('finds CJK names with honorifics', () => {
    const found = findPersonNames('本次由李四先生负责。');
    expect(found[0]?.value).toBe('李四');
  });

  it('finds labelled Latin names', () => {
    const found = findPersonNames('Contact: John Smith\nTel: 12345678');
    expect(found[0]?.value).toBe('John Smith');
  });

  it('detects signature-block names near the end', () => {
    const filler = 'Contract body line.\n'.repeat(20);
    const found = findPersonNames(`${filler}王五\n经理`);
    const signature = found.find((entry) => entry.extractor === 'pattern:signature');
    expect(signature?.value).toBe('王五');
  });

  it('does not treat early short lines as signatures', () => {
    const found = findPersonNames('王五\n' + 'Body line.\n'.repeat(50));
    expect(found.some((entry) => entry.extractor === 'pattern:signature')).toBe(false);
  });
});

describe('findOrganizations', () => {
  it('finds CJK organizations with a suffix', () => {
    const found = findOrganizations('甲方：示例科技（北京）有限公司');
    expect(found[0]?.value).toContain('有限公司');
    expect(found[0]?.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it('finds Latin organizations with a suffix', () => {
    const found = findOrganizations('Vendor: Acme Robotics Inc. since 1999');
    expect(found[0]?.value).toContain('Acme Robotics Inc');
  });

  it('ignores short tokens', () => {
    expect(findOrganizations('有限公司')).toEqual([]);
    expect(findOrganizations('甲方集团')).toEqual([]);
  });

  it('strips a label in front of the name and says so in the confidence', () => {
    // A name that needed a label removed is stronger evidence than a bare
    // suffix match: the document itself said "this is the company name".
    // The full-width colon ends the pattern's character class, so the label is
    // only inside a match when nothing separates it from the name.
    const found = findOrganizations('公司名称 苏州恒昌精密制造有限公司');
    expect(found[0]?.value).toBe('苏州恒昌精密制造有限公司');
    expect(found[0]?.confidence).toBe(0.95);
  });

  it('drops a name that is only a label remainder', () => {
    expect(findOrganizations('名称：公司')).toEqual([]);
  });

  /**
   * The legal suffix anchors the end of the match, so whatever precedes it on
   * the line comes along. Three real shapes from the corpus: a resume heading
   * on the line above, a table header and its cell on one line, and a person
   * with a job title in front of the company.
   */
  it('does not run across a line break', () => {
    expect(findOrganizations('EDUCATION\nUniversity of Washington, BSc')).toEqual([]);
  });

  it('keeps the name and drops a table header', () => {
    expect(
      findOrganizations('Vendor Contact Phone Region Meridian Ltd').map((e) => e.value),
    ).toEqual(['Meridian Ltd']);
  });

  it('keeps the name and drops a person and role in front of it', () => {
    expect(
      findOrganizations('K. Iyer Company Secretary Sundaram Textiles Ltd').map((e) => e.value),
    ).toEqual(['Sundaram Textiles Ltd']);
  });

  it('drops a capture that is nothing but a label and a suffix', () => {
    // `Company Secretary Ltd` trims back to `Ltd`, which is a suffix, not a
    // name — a legal form with nothing before it describes no one.
    expect(findOrganizations('Company Secretary Ltd')).toEqual([]);
  });

  it('keeps a plain vendor line intact', () => {
    expect(findOrganizations('Vendor: Acme Robotics Inc. since 1999')[0]?.value).toBe(
      'Acme Robotics Inc',
    );
  });
});

describe('candidate de-duplication', () => {
  it('records one candidate when two patterns name the same person', () => {
    // "联系人：张三先生" is both a labelled name and an honorific name, and both
    // matches start at the same character. The verifier wants one candidate.
    const found = findPersonNames('联系人：张三先生');
    const zhangs = found.filter((entry) => entry.value === '张三');
    expect(zhangs).toHaveLength(1);
  });
});

describe('field heuristics', () => {
  const person: FieldSpec = { name: 'contact_name', type: 'string', description: 'x' };
  const company: FieldSpec = { name: 'company', type: 'string', description: 'x' };
  const other: FieldSpec = { name: 'notes', type: 'string', description: 'x' };

  it('detects person-like fields by name and type', () => {
    expect(looksLikePersonField(person)).toBe(true);
    expect(looksLikePersonField({ ...person, type: 'person_name' })).toBe(true);
    expect(looksLikePersonField(other)).toBe(false);
    expect(looksLikePersonField({ ...person, type: 'email' })).toBe(false);
  });

  it('detects organization-like fields', () => {
    expect(looksLikeOrganizationField(company)).toBe(true);
    expect(looksLikeOrganizationField({ ...company, name: 'employer' })).toBe(true);
    expect(looksLikeOrganizationField(other)).toBe(false);
    expect(looksLikeOrganizationField({ ...company, type: 'phone' })).toBe(false);
  });
});

describe('candidatesForField', () => {
  const doc = irFromText(
    '联系人：张三\n邮箱：zhang.san@example.com\n电话：138 0013 8000\n公司：示例科技有限公司',
  );

  it('routes each field type to the right extractor', () => {
    const email = candidatesForField({ name: 'email', type: 'email', description: 'x' }, doc);
    expect(email[0]?.value).toBe('zhang.san@example.com');
    const phone = candidatesForField({ name: 'phone', type: 'phone', description: 'x' }, doc);
    expect(phone[0]?.value).toContain('138');
    const name = candidatesForField(
      { name: 'contact', type: 'person_name', description: 'x' },
      doc,
    );
    expect(name.some((entry) => entry.value === '张三')).toBe(true);
    const org = candidatesForField(
      { name: 'company', type: 'organization', description: 'x' },
      doc,
    );
    expect(org.some((entry) => entry.value.includes('有限公司'))).toBe(true);
  });

  it('uses name heuristics for generic string fields', () => {
    const name = candidatesForField(
      { name: 'contact_name', type: 'string', description: 'x' },
      doc,
    );
    expect(name.length).toBeGreaterThan(0);
    const company = candidatesForField(
      { name: 'company_name', type: 'string', description: 'x' },
      doc,
    );
    expect(company.length).toBeGreaterThan(0);
  });

  it('returns no candidates for dates and numbers', () => {
    expect(candidatesForField({ name: 'signed_on', type: 'date', description: 'x' }, doc)).toEqual(
      [],
    );
    expect(candidatesForField({ name: 'amount', type: 'number', description: 'x' }, doc)).toEqual(
      [],
    );
  });

  it('deduplicates by normalized value keeping the strongest evidence', () => {
    const duplicateDoc = irFromText('联系人：张三\n本次由张三负责。');
    const found = candidatesForField(
      { name: 'name', type: 'person_name', description: 'x' },
      duplicateDoc,
    );
    expect(found.filter((entry) => entry.value === '张三')).toHaveLength(1);
  });

  it('returns candidates sorted by confidence', () => {
    const found = candidatesForField({ name: 'phone', type: 'phone', description: 'x' }, doc);
    for (let i = 1; i < found.length; i++) {
      expect(found[i - 1]!.confidence).toBeGreaterThanOrEqual(found[i]!.confidence);
    }
  });
});
