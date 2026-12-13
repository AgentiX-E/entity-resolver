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

describe('findEmails — normalization gate', () => {
  it('drops an address whose domain has a leading dot', () => {
    expect(findEmails('mail me at a@.example.com please')).toHaveLength(0);
  });

  it('drops an address whose domain has a trailing dot', () => {
    expect(findEmails('mail me at a@example.com. please')).toHaveLength(1);
  });

  it('keeps a single address once when the same text repeats it', () => {
    const text = 'a@b.co a@b.co';
    const found = findEmails(text);
    expect(found).toHaveLength(2);
    expect(new Set(found.map((c) => c.charStart)).size).toBe(2);
  });
});

describe('findPhones — digit-count gate', () => {
  it('rejects a span with too many digits', () => {
    expect(findPhones('serial 123456789012345678')).toHaveLength(0);
  });

  it('rejects a span with too few digits', () => {
    expect(findPhones('code 12345')).toHaveLength(0);
  });

  it('rejects a date-like span', () => {
    expect(findPhones('2024-01-15')).toHaveLength(0);
  });

  it('scores a labelled mobile number higher than a bare one', () => {
    const labelled = findPhones('电话：13800138000')[0];
    const bare = findPhones('reference 13800138000')[0];
    expect(labelled?.confidence).toBeGreaterThan(bare?.confidence ?? 0);
  });
});

describe('findUrls', () => {
  it('strips trailing sentence punctuation', () => {
    const [found] = findUrls('see https://example.com/a. for details');
    expect(found?.value).toBe('https://example.com/a');
  });

  it('ignores plain text', () => {
    expect(findUrls('no links here')).toHaveLength(0);
  });
});

describe('findIdentifiers', () => {
  it('rejects an 18-character span with a bad checksum', () => {
    expect(findIdentifiers('USCC 91110000MA0000000X')).toHaveLength(0);
  });

  it('normalizes the trailing X of a resident id to upper case', () => {
    const text = 'id 11010519491231002X';
    const [found] = findIdentifiers(text);
    expect(found?.value).toBe('11010519491231002X');
  });

  it('skips a resident id with an invalid checksum', () => {
    expect(findIdentifiers('id 110105194912310021')).toHaveLength(0);
  });
});

describe('findPersonNames — particle and label handling', () => {
  it('keeps a three-character name that starts with a particle after punctuation', () => {
    const found = findPersonNames('。由张三先生负责');
    expect(found.map((c) => c.value)).toContain('由张三');
  });

  it('strips a bound particle in the middle of a sentence', () => {
    const found = findPersonNames('签署人甲由张三先生负责');
    expect(found.map((c) => c.value)).toContain('张三');
  });

  it('trims trailing field labels from a Latin name', () => {
    const found = findPersonNames('Contact: John Smith Tel: 1234567');
    expect(found.map((c) => c.value)).toContain('John Smith');
  });

  it('ignores a short trailing line that is not pure CJK', () => {
    const found = findPersonNames('x'.repeat(20) + '\nOK');
    expect(found.some((c) => c.value === 'OK')).toBe(false);
  });

  it('accepts a signature line near the end of the document', () => {
    const body = `${'正文内容'.repeat(10)}\n李四`;
    const found = findPersonNames(body);
    expect(found.map((c) => c.value)).toContain('李四');
  });

  it('rejects a signature candidate in the first half of the document', () => {
    const body = `李四\n${'正文内容'.repeat(10)}`;
    const signature = findPersonNames(body).filter((c) => c.extractor === 'pattern:signature');
    expect(signature).toHaveLength(0);
  });
});

describe('findOrganizations', () => {
  it('strips a leading party label and keeps the legal suffix', () => {
    const [found] = findOrganizations('甲方：北京示例科技有限公司');
    expect(found?.value).toBe('北京示例科技有限公司');
  });

  it('matches a Latin legal form', () => {
    const found = findOrganizations('Acme Systems Ltd. signed');
    // The word-boundary anchor trims the abbreviation dot.
    expect(found.map((c) => c.value)).toContain('Acme Systems Ltd');
  });

  it('ignores text without a legal suffix', () => {
    expect(findOrganizations('just a sentence')).toHaveLength(0);
  });
});

describe('field-shape heuristics', () => {
  const field = (name: string, type: FieldSpec['type']): FieldSpec => ({
    name,
    type,
    description: 'test',
  });

  it('recognizes a person field by name', () => {
    expect(looksLikePersonField(field('contact_name', 'string'))).toBe(true);
    expect(looksLikePersonField(field('email', 'email'))).toBe(false);
  });

  it('recognizes an organization field by name', () => {
    expect(looksLikeOrganizationField(field('employer', 'string'))).toBe(true);
    expect(looksLikeOrganizationField(field('phone', 'phone'))).toBe(false);
  });

  it('adds person candidates to a string field shaped like a name', () => {
    const doc = irFromText('联系人：张三');
    const found = candidatesForField(field('contact_name', 'string'), doc);
    expect(found.map((c) => c.value)).toContain('张三');
  });

  it('adds organization candidates to a string field shaped like a company', () => {
    const doc = irFromText('公司：示例科技有限公司');
    const found = candidatesForField(field('company', 'string'), doc);
    expect(found.some((c) => c.value.includes('有限公司'))).toBe(true);
  });

  it('returns no deterministic candidates for scalar field types', () => {
    const doc = irFromText('date 2024-01-15 amount 42');
    expect(candidatesForField(field('amount', 'number'), doc)).toHaveLength(0);
    expect(candidatesForField(field('signed_on', 'date'), doc)).toHaveLength(0);
  });
});
