/**
 * Candidate detectors are pure string scans, and their value is in what they
 * refuse: a number inside a longer token is an identifier, not a phone.
 */
import { describe, it, expect } from 'vitest';
import {
  findPhones,
  findEmails,
  findPersonNames,
  findOrganizations,
} from '../document/candidates.js';

const values = (list: { value: string }[]): string[] => list.map((c) => c.value);

describe('findPhones', () => {
  it('accepts a number that stands on its own', () => {
    expect(values(findPhones('Call 13800138000 now'))).toStrictEqual(['13800138000']);
  });

  it('accepts a number at the very start of the text', () => {
    // No preceding character to inspect: the guard must not treat that as a
    // reason to reject the candidate.
    expect(values(findPhones('13800138000 is the line'))).toStrictEqual(['13800138000']);
  });

  it('rejects a number embedded in a longer alphanumeric token', () => {
    expect(findPhones('ref A13800138000B')).toStrictEqual([]);
    expect(findPhones('91320500MA1NPQ1234')).toStrictEqual([]);
  });
});

describe('findEmails', () => {
  it('rejects an address the normaliser cannot validate', () => {
    expect(findEmails('write to ann@ for details')).toStrictEqual([]);
  });
});

describe('findPersonNames', () => {
  it('finds a labelled CJK name', () => {
    expect(values(findPersonNames('姓名：张伟'))).toContain('张伟');
  });

  it('finds nothing in text without names', () => {
    expect(findPersonNames('')).toStrictEqual([]);
  });

  it('strips a bound preposition from a three-character honorific name', () => {
    // 由 is the sentence's preposition, not part of the name.
    expect(values(findPersonNames('本次由李四先生负责'))).toStrictEqual(['李四']);
  });

  it('keeps a three-character name whose first character is part of it', () => {
    expect(values(findPersonNames('王小明先生'))).toStrictEqual(['王小明']);
  });

  it('keeps the first three characters when the name opens the text', () => {
    // Nothing precedes the match, so the guard has no evidence that the first
    // character is bound to a preceding clause.
    expect(values(findPersonNames('由李四先生负责'))).toStrictEqual(['由李四']);
  });
});

describe('findOrganizations', () => {
  it('stops at a token that cannot continue a company name', () => {
    const found = values(findOrganizations('北京字节跳动科技有限公司'));
    expect(found.some((v) => v.includes('字节跳动'))).toBe(true);
  });
});
