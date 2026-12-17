import { describe, expect, it } from 'vitest';
import {
  addressDedupeKey,
  canonicalForm,
  dedupeKey,
  isMailDomainInDocument,
  isScriptJoin,
  isScriptPair,
  isValueSeparator,
  isValidCnId,
  isValidUscc,
  looksLikeDeskLabel,
  looksLikeInternalUnit,
  looksLikeRoleNickname,
  looksMasked,
  normalizeDateValue,
  normalizeEmailValue,
  normalizeOrganization,
  normalizePersonName,
  normalizePhoneValue,
  preferLetterheadName,
} from '../normalize.js';

describe('normalizePhoneValue', () => {
  it('normalizes a mainland mobile number with spaces', () => {
    const result = normalizePhoneValue('138 0013 8000');
    expect(result).toEqual({
      e164: '+8613800138000',
      digits: '13800138000',
      extension: null,
      kind: 'mobile',
    });
  });

  it('normalizes a mobile with dashes and country code', () => {
    expect(normalizePhoneValue('+86-138-0013-8000').e164).toBe('+8613800138000');
  });

  it('normalizes a mobile already prefixed with 86', () => {
    expect(normalizePhoneValue('8613800138000').e164).toBe('+8613800138000');
  });

  it('converts a 00 international prefix', () => {
    const result = normalizePhoneValue('0044 20 7946 0958');
    expect(result.e164).toBe('+442079460958');
    expect(result.kind).toBe('international');
  });

  it('normalizes a landline with area code to its national digits', () => {
    const result = normalizePhoneValue('010-12345678');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('01012345678');
    expect(result.kind).toBe('landline');
  });

  it('keeps service numbers as digits without a country code', () => {
    const result = normalizePhoneValue('400-123-4567');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('service');
    expect(result.digits).toBe('4001234567');
  });

  it('keeps local numbers without inventing a country code', () => {
    const result = normalizePhoneValue('1234567');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('landline');
  });

  it('extracts an extension', () => {
    const result = normalizePhoneValue('+86 21 1234 5678 ext. 123');
    expect(result.extension).toBe('123');
    expect(result.e164).toBe('+862112345678');
  });

  it('extracts a CJK extension marker', () => {
    expect(normalizePhoneValue('021-12345678转888').extension).toBe('888');
  });

  it('rejects numbers that are too short', () => {
    const result = normalizePhoneValue('123');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('unknown');
  });

  it('rejects an over-long international number', () => {
    const result = normalizePhoneValue('+1234567890123456789');
    expect(result.e164).toBeNull();
    expect(result.kind).toBe('unknown');
  });

  it('treats a bare 8-digit number as a local landline', () => {
    expect(normalizePhoneValue('87654321').kind).toBe('landline');
  });

  it('does not turn a bare 10-digit run into an international number', () => {
    const result = normalizePhoneValue('4420794609');
    expect(result.kind).toBe('unknown');
    expect(result.e164).toBeNull();
  });
});

/**
 * A national number is not evidence of a country.
 *
 * The same shape belongs to more than one numbering plan: `020 7946 0321` is a
 * London number and also a syntactically valid Guangzhou one, and `0161 555
 * 0134` is Manchester while `0512 6688 7712` is Suzhou. Rewriting either to
 * `+86…` invents a fact the document never stated, and the entity then compares
 * unequal to the very text it was read from.
 */
describe('normalizePhoneValue — no invented country', () => {
  it('keeps a London number national instead of reading 020 as Guangzhou', () => {
    const result = normalizePhoneValue('020 7946 0321');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('02079460321');
    expect(result.kind).toBe('landline');
  });

  it('keeps a Manchester number national', () => {
    expect(normalizePhoneValue('0161 555 0134').e164).toBeNull();
  });

  it('keeps a bare digit run national instead of prefixing +', () => {
    const result = normalizePhoneValue('202608120093');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('202608120093');
  });

  it('keeps a leading-zero mainland landline national', () => {
    const result = normalizePhoneValue('010-12345678');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('01012345678');
  });

  it('still reads an allocated mainland mobile prefix as +86', () => {
    const result = normalizePhoneValue('139 5718 6620');
    expect(result.e164).toBe('+8613957186620');
    expect(result.kind).toBe('mobile');
  });

  it('does not read an unallocated 1-prefix as a mainland mobile', () => {
    const result = normalizePhoneValue('14155550142');
    expect(result.e164).toBe('+14155550142');
    expect(result.kind).toBe('international');
  });

  it('uses the caller country only when asked', () => {
    expect(normalizePhoneValue('0161 555 0134', { defaultCountry: 'GB' }).e164).toBe(
      '+441615550134',
    );
    expect(normalizePhoneValue('010-12345678', { defaultCountry: 'CN' }).e164).toBe(
      '+861012345678',
    );
    expect(normalizePhoneValue('(206) 555-0117', { defaultCountry: 'US' }).e164).toBe(
      '+12065550117',
    );
  });

  it('refuses a caller region whose conversion would not be a valid number', () => {
    // A nine-digit US number cannot be made E.164 from a region alone, and a
    // fourteen-digit national number would exceed the fifteen-digit ceiling.
    expect(normalizePhoneValue('415 555 014', { defaultCountry: 'US' }).e164).toBeNull();
    expect(normalizePhoneValue('020 7946 0321 99', { defaultCountry: 'AE' }).e164).toBeNull();
    expect(normalizePhoneValue('01234', { defaultCountry: 'GB' }).e164).toBeNull();
  });

  it('classifies a mainland mobile supplied with a caller region', () => {
    const result = normalizePhoneValue('139 5718 6620', { defaultCountry: 'CN' });
    expect(result.e164).toBe('+8613957186620');
    expect(result.kind).toBe('mobile');
  });

  it('strips the North American trunk prefix when the caller says US', () => {
    expect(normalizePhoneValue('1 415 555 0142', { defaultCountry: 'US' }).e164).toBe(
      '+14155550142',
    );
  });

  it('accepts a lowercase region name', () => {
    expect(normalizePhoneValue('0161 555 0134', { defaultCountry: 'gb' }).e164).toBe(
      '+441615550134',
    );
  });

  it('drops an over-long explicit international number', () => {
    const result = normalizePhoneValue('+123456789012345');
    expect(result.e164).toBe('+123456789012345');
    expect(normalizePhoneValue('+123456').e164).toBeNull();
  });

  it('treats a 00 prefix the same as a plus', () => {
    expect(normalizePhoneValue('0086 138 0013 8000').e164).toBe('+8613800138000');
    expect(normalizePhoneValue('0044').e164).toBeNull();
  });

  it('ignores an unknown caller country rather than guessing', () => {
    const result = normalizePhoneValue('0161 555 0134', { defaultCountry: 'ZZ' });
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('01615550134');
  });
});

describe('normalizeEmailValue', () => {
  it('lowercases and trims a valid address', () => {
    expect(normalizeEmailValue('  Zhang.San@Example.COM ')).toBe('zhang.san@example.com');
  });

  it('strips a mailto prefix', () => {
    expect(normalizeEmailValue('mailto:info@example.com')).toBe('info@example.com');
  });

  it('strips trailing punctuation', () => {
    expect(normalizeEmailValue('info@example.com,')).toBe('info@example.com');
  });

  it('rejects malformed addresses', () => {
    expect(normalizeEmailValue('not-an-email')).toBeNull();
    expect(normalizeEmailValue('a@b')).toBeNull();
    expect(normalizeEmailValue('a@@b.com')).toBeNull();
    expect(normalizeEmailValue('a@b..com')).toBeNull();
    expect(normalizeEmailValue('a@.com')).toBeNull();
    expect(normalizeEmailValue('a@b.com.')).toBeNull();
  });
});

describe('normalizePersonName', () => {
  it('strips a leading honorific', () => {
    expect(normalizePersonName('Mr. John Smith')).toBe('John Smith');
    expect(normalizePersonName('Dr. Li Wei')).toBe('Li Wei');
  });

  it('strips a trailing CJK honorific', () => {
    expect(normalizePersonName('张三先生')).toBe('张三');
    expect(normalizePersonName('李四女士')).toBe('李四');
  });

  it('collapses whitespace', () => {
    expect(normalizePersonName('  John    Smith  ')).toBe('John Smith');
  });

  it('strips enclosing punctuation', () => {
    expect(normalizePersonName('：张三，')).toBe('张三');
  });

  it('strips an honorific the document wrote without its dot', () => {
    // `Dr Imani Adeyemi` is an honorific and a name the same way `Dr.` is. The
    // prefix list used to require the dot, so the corpus document that opened
    // `Name: Dr Imani Adeyemi` kept a title the gold label does not have, and
    // the same person scored as one false positive and one false negative.
    expect(normalizePersonName('Dr Imani Adeyemi')).toBe('Imani Adeyemi');
    expect(normalizePersonName('Ms H. Duarte')).toBe('H. Duarte');
    expect(normalizePersonName('prof Ada Lovelace')).toBe('Ada Lovelace');
  });

  it('strips an academic title a German letterhead writes before the name', () => {
    expect(normalizePersonName('Dipl.-Kfm. Jonas Löffler')).toBe('Jonas Löffler');
    expect(normalizePersonName('Dipl.-Ing. Lena Brandt')).toBe('Lena Brandt');
  });

  it('strips stacked titles down to the name', () => {
    expect(normalizePersonName('Prof. Dr. Hans Meier')).toBe('Hans Meier');
    expect(normalizePersonName('Herr Dr. Jonas Löffler')).toBe('Jonas Löffler');
  });

  it('keeps a name that merely starts with the letters of an honorific', () => {
    // `Drake` is not `Dr` followed by a name, and the boundary is what says so:
    // the honorific has to end where the name begins.
    expect(normalizePersonName('Drake Bell')).toBe('Drake Bell');
    expect(normalizePersonName('Missy Elliott')).toBe('Missy Elliott');
  });

  it('returns an empty string for a title with no name behind it', () => {
    expect(normalizePersonName('Dr.')).toBe('');
    expect(normalizePersonName('Dipl.-Kfm.')).toBe('');
  });
});

describe('normalizeOrganization', () => {
  it('normalizes spacing around parentheses', () => {
    expect(normalizeOrganization('示例科技（北京）有限公司')).toBe('示例科技 (北京) 有限公司');
  });

  it('collapses whitespace and strips trailing punctuation', () => {
    expect(normalizeOrganization('  Acme   Corp.  ')).toBe('Acme Corp.');
  });

  it('keeps the first half of a bilingual name', () => {
    // A bilingual letterhead writes one organization twice, and the corpus
    // labels the head: `前海衡远资本  HENGYUAN CAPITAL` is one company whose
    // name is written first in one script and then in the other. Keeping both
    // scores as a value the document does not contain.
    expect(normalizeOrganization('前海衡远资本  HENGYUAN CAPITAL')).toBe('前海衡远资本');
    expect(normalizeOrganization('Riverside Gardens Management Office / 江畔花园管理处')).toBe(
      'Riverside Gardens Management Office',
    );
    expect(normalizeOrganization('中国银行 Bank of China')).toBe('中国银行');
  });

  it('leaves a parenthesised translation inside the name', () => {
    // `Acme Robotics (中国)` is one name with a gloss, not two names joined:
    // the parentheses already say which part is the name.
    expect(normalizeOrganization('Acme Robotics (中国)')).toBe('Acme Robotics (中国)');
  });

  it('leaves a single-script name alone', () => {
    expect(normalizeOrganization('Harwood & Fenn LLP')).toBe('Harwood & Fenn LLP');
    expect(normalizeOrganization('杭州顺捷供应链有限公司')).toBe('杭州顺捷供应链有限公司');
  });

  it('leaves a value whose first script is one character alone', () => {
    // `A 中国银行` has no name in front of the Chinese one: cutting at the
    // script change would leave a single letter where a value belongs.
    expect(normalizeOrganization('A 中国银行')).toBe('A 中国银行');
  });
});

describe('isScriptPair', () => {
  it('recognises one name written in two scripts', () => {
    expect(isScriptPair('Westgate International School', '上海西华国际学校')).toBe(true);
    expect(isScriptPair('江畔花园管理处', 'Riverside Gardens Management Office')).toBe(true);
  });

  it('does not pair a value with itself, a number or a mixed name', () => {
    expect(isScriptPair('Acme Robotics', 'Northwind Ltd')).toBe(false);
    expect(isScriptPair('Acme Robotics', 'Acme Robotics')).toBe(false);
    expect(isScriptPair('123', 'Acme Robots')).toBe(false);
    // A value that already holds both scripts is one value; pairing it with
    // either half would delete a name that was written once.
    expect(isScriptPair('前海衡远资本 HENGYUAN CAPITAL', '中国银行')).toBe(false);
  });
});

describe('isScriptJoin', () => {
  it('accepts the characters that join two halves of a name', () => {
    expect(isScriptJoin(' / ')).toBe(true);
    expect(isScriptJoin('  ')).toBe(true);
    expect(isScriptJoin(' — ')).toBe(true);
  });

  it('accepts a line break, which joins two halves on consecutive lines', () => {
    // `Westgate International School` above `上海西华国际学校` is one name on two
    // lines; nothing was written between them, so nothing separates them.
    expect(isScriptJoin('\n')).toBe(true);
  });

  it('rejects text, which is what separates two organizations', () => {
    expect(isScriptJoin(' invites families to visit our campus')).toBe(false);
    expect(isScriptJoin('，')).toBe(false);
  });
});

describe('looksMasked', () => {
  it('recognises a number the document partly hid', () => {
    // `138****1234` is not a telephone number, it is the shape of one. The
    // digits that survive are not enough to dial, and reporting `1381234` as
    // the field's value states a number the document never wrote.
    expect(looksMasked('138****1234')).toBe(true);
    expect(looksMasked('138××××1234')).toBe(true);
    expect(looksMasked('+1 (415) 555-01XX')).toBe(true);
    expect(looksMasked('020-####-5521')).toBe(true);
  });

  it('leaves a number that only looks unusual alone', () => {
    expect(looksMasked('138 0013 8000')).toBe(false);
    expect(looksMasked('+1 (415) 555-0142')).toBe(false);
    expect(looksMasked('0161 555 0134 ext 12')).toBe(false);
    expect(looksMasked('0755-8667 3120')).toBe(false);
  });
});

describe('normalizeDateValue', () => {
  it('accepts ISO dates', () => {
    expect(normalizeDateValue('2026-03-05')).toBe('2026-03-05');
  });

  it('accepts CJK dates', () => {
    expect(normalizeDateValue('2026年3月5日')).toBe('2026-03-05');
  });

  it('accepts slashed and dotted dates', () => {
    expect(normalizeDateValue('2026/03/05')).toBe('2026-03-05');
    expect(normalizeDateValue('2026.3.5')).toBe('2026-03-05');
  });

  it('accepts a leap day in a leap year', () => {
    expect(normalizeDateValue('2024-02-29')).toBe('2024-02-29');
  });

  it('rejects an impossible calendar date', () => {
    expect(normalizeDateValue('2026-02-30')).toBeNull();
    expect(normalizeDateValue('2025-02-29')).toBeNull();
  });

  it('rejects ambiguous month-first dates', () => {
    expect(normalizeDateValue('03/05/2026')).toBeNull();
  });

  it('rejects out-of-range months and days', () => {
    expect(normalizeDateValue('2026-13-01')).toBeNull();
    expect(normalizeDateValue('2026-00-10')).toBeNull();
    expect(normalizeDateValue('2026-01-00')).toBeNull();
  });

  it('rejects years outside the supported range', () => {
    expect(normalizeDateValue('0999-01-01')).toBeNull();
    expect(normalizeDateValue('3000-01-01')).toBeNull();
  });

  it('returns null when no date is present', () => {
    expect(normalizeDateValue('no date here')).toBeNull();
  });
});

describe('isValidUscc', () => {
  it('accepts a valid credit code', () => {
    expect(isValidUscc('91350100M000100Y43')).toBe(true);
  });

  it('accepts lowercase input', () => {
    expect(isValidUscc('91350100m000100y43')).toBe(true);
  });

  it('rejects a mutated checksum', () => {
    expect(isValidUscc('91350100M000100Y44')).toBe(false);
  });

  it('rejects the wrong length', () => {
    expect(isValidUscc('91350100M000100Y4')).toBe(false);
  });

  it('rejects characters outside the charset', () => {
    expect(isValidUscc('91350100M000100Y4I')).toBe(false);
  });
});

describe('isValidCnId', () => {
  it('accepts a valid identity number', () => {
    expect(isValidCnId('11010519491231002X')).toBe(true);
  });

  it('accepts lowercase x as checksum', () => {
    expect(isValidCnId('11010519491231002x')).toBe(true);
  });

  it('rejects a mutated checksum', () => {
    expect(isValidCnId('110105194912310021')).toBe(false);
  });

  it('rejects non-digit bodies', () => {
    expect(isValidCnId('1101051949123100XX')).toBe(false);
    expect(isValidCnId('1101051949123100')).toBe(false);
  });

  it('rejects an impossible birth month even when the checksum is valid', () => {
    // Body "11010519491331002" encodes month 13; its recomputed check digit is
    // "1", so the checksum alone accepts it. A resident ID must carry a real
    // YYYYMMDD birth date, not merely a checksum-valid 17-digit body.
    expect(isValidCnId('110105194913310021')).toBe(false);
  });

  it('rejects an impossible birth day even when the checksum is valid', () => {
    // 2024-02-30 never existed; the check digit still validates the body.
    expect(isValidCnId('110105202402300021')).toBe(false);
  });

  it('accepts a leap-day birth date with a valid checksum', () => {
    // Guard the fix: 2024-02-29 is a real date and must stay accepted.
    expect(isValidCnId('11010520240229002X')).toBe(true);
  });
});

describe('normalizePhoneValue — country inference', () => {
  it('does not attach a Chinese country code to a UK landline', () => {
    // 0161 555 0134 has the same shape as a Chinese landline (leading zero,
    // eleven digits) and used to be rewritten as +861615550134.
    const result = normalizePhoneValue('0161 555 0134');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('01615550134');
    expect(result.kind).toBe('landline');
  });

  it('keeps a mainland landline national, because its shape is shared', () => {
    // `0512 6688 7712` is Suzhou and `0161 555 0134` is Manchester: a leading
    // trunk zero plus a ten-digit subscriber number is not evidence of a
    // country. The digits are returned as written; a caller that knows the
    // region asks for E.164 explicitly.
    const result = normalizePhoneValue('0512-6688 7712');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('051266887712');
    expect(result.kind).toBe('landline');
  });

  it('converts a mainland landline when the caller names the region', () => {
    const result = normalizePhoneValue('0512-6688 7712', { defaultCountry: 'CN' });
    expect(result.e164).toBe('+8651266887712');
    expect(result.digits).toBe('51266887712');
    expect(result.kind).toBe('landline');
  });

  it('still recognises a mainland mobile', () => {
    expect(normalizePhoneValue('139 5718 6620').e164).toBe('+8613957186620');
  });

  it('leaves an explicitly international number alone', () => {
    expect(normalizePhoneValue('+48 512 447 908').e164).toBe('+48512447908');
  });

  it('does not read an unused prefix as a Chinese area code', () => {
    // "0111" is not allocated; treating it as Beijing would invent a country.
    const result = normalizePhoneValue('0111 555 0134');
    expect(result.e164).toBeNull();
    expect(result.digits).toBe('01115550134');
  });
});

describe('isMailDomainInDocument', () => {
  it('recognises a domain the document uses in an address', () => {
    expect(isMailDomainInDocument('brightlamp.design', 'write to o.kaya@brightlamp.design')).toBe(
      true,
    );
  });

  it('does not recognise a dotted name the document never puts after an @', () => {
    // The label list knows `io` and does not know `design`; the document knows
    // both. A value that is only dotted is a name until the text says otherwise.
    expect(isMailDomainInDocument('brightlamp.design', 'Brightlamp.design is the studio')).toBe(
      false,
    );
  });

  it('ignores values that are not domain-shaped', () => {
    expect(isMailDomainInDocument('Acme Ltd', 'a@acme.com')).toBe(false);
    expect(isMailDomainInDocument('acme', 'a@acme')).toBe(false);
  });

  it('has no answer without the document', () => {
    // The verification path can run without a document (a value checked on its
    // own); an absent text must not turn every dotted name into a domain.
    expect(isMailDomainInDocument('brightlamp.design', undefined)).toBe(false);
  });

  it('does not treat a prefix of the domain as the domain', () => {
    expect(isMailDomainInDocument('brightlamp.design', 'a@brightlamp.design.example')).toBe(false);
  });
});

describe('canonicalForm', () => {
  it('erases case, width, spacing and separator punctuation', () => {
    expect(canonicalForm('Unit 7, Kingsway Business Park')).toBe('unit7kingswaybusinesspark');
    expect(canonicalForm('ＵＮＩＴ　７，Kingsway')).toBe('unit7kingsway');
  });

  it('keeps characters that identify a value', () => {
    // A separator is not content; a mask, a letter or a digit is.
    expect(canonicalForm('138****1234')).toBe('138****1234');
    expect(canonicalForm('O’Brien')).not.toBe(canonicalForm('O Brien'));
  });

  /**
   * The documented hazard, asserted rather than left implicit: erasing
   * separators makes these two addresses equal, which is why a value is never
   * *deleted* on this key — see `dedupeKey`.
   */
  it('cannot tell a hyphenated number range from a joined one', () => {
    expect(canonicalForm('1-3 Main St')).toBe(canonicalForm('13 Main St'));
  });
});

describe('dedupeKey', () => {
  it('collapses spellings that differ only in case and spacing', () => {
    expect(dedupeKey('HARWOOD & FENN LLP')).toBe(dedupeKey('Harwood & Fenn  LLP'));
    expect(dedupeKey('Cedar Park Diagnostics')).toBe(dedupeKey('CEDAR PARK DIAGNOSTICS'));
  });

  it('keeps values that differ in punctuation apart', () => {
    expect(dedupeKey('1-3 Main St')).not.toBe(dedupeKey('13 Main St'));
    expect(dedupeKey('Zhang Wei')).not.toBe(dedupeKey('ZhangWei,'));
  });
});

describe('isValueSeparator', () => {
  it('classifies punctuation and whitespace as separators', () => {
    for (const ch of [' ', '\u3000', ',', '，', '、', '.', ':', '(', ')', '-', '/', '—']) {
      expect(isValueSeparator(ch)).toBe(true);
    }
  });

  it('does not classify a mask or a letter as a separator', () => {
    for (const ch of ['*', 'x', '5', '@', '+', 'ß']) {
      expect(isValueSeparator(ch)).toBe(false);
    }
  });
});

describe('looksLikeDeskLabel', () => {
  it('recognises a bare desk word or a department as not a title', () => {
    expect(looksLikeDeskLabel('客服')).toBe(true);
    expect(looksLikeDeskLabel('采购部')).toBe(true);
    expect(looksLikeDeskLabel('技术部')).toBe(true);
    expect(looksLikeDeskLabel('财务科')).toBe(true);
    expect(looksLikeDeskLabel('测试组')).toBe(true);
    expect(looksLikeDeskLabel('Delivery contact')).toBe(true);
    expect(looksLikeDeskLabel('Sales desk')).toBe(true);
    expect(looksLikeDeskLabel('Primary contact')).toBe(true);
    expect(looksLikeDeskLabel('Contact')).toBe(true);
    // A department in another language is still not a person's role.
    expect(looksLikeDeskLabel('Buchhaltung')).toBe(true);
    expect(looksLikeDeskLabel('Vertrieb')).toBe(true);
    expect(looksLikeDeskLabel('Comptabilité')).toBe(true);
    expect(looksLikeDeskLabel('Contabilidad')).toBe(true);
    expect(looksLikeDeskLabel('Sales department')).toBe(true);
  });

  it('leaves real roles alone', () => {
    expect(looksLikeDeskLabel('客服主管')).toBe(false);
    expect(looksLikeDeskLabel('渠道经理')).toBe(false);
    expect(looksLikeDeskLabel('销售总监')).toBe(false);
    expect(looksLikeDeskLabel('Delivery manager')).toBe(false);
    expect(looksLikeDeskLabel('Front desk supervisor')).toBe(false);
    expect(looksLikeDeskLabel('Customer service representative')).toBe(false);
    expect(looksLikeDeskLabel('Senior Backend Engineer')).toBe(false);
    expect(looksLikeDeskLabel('Head of Data Platform')).toBe(false);
    expect(looksLikeDeskLabel('Einkaufsleiterin')).toBe(false);
    expect(looksLikeDeskLabel('Buchhalter')).toBe(false);
    expect(looksLikeDeskLabel('Directeur commercial')).toBe(false);
    // A club name ends in 部 like a department, but it is an organization.
    expect(looksLikeDeskLabel('海港俱乐部')).toBe(false);
  });
});

describe('looksLikeRoleNickname', () => {
  it('recognises a desk word followed by 小 or 老 and a surname', () => {
    expect(looksLikeRoleNickname('客服小周')).toBe(true);
    expect(looksLikeRoleNickname('前台小李')).toBe(true);
    expect(looksLikeRoleNickname('财务老陈')).toBe(true);
  });

  it('recognises a bare 小/老/阿 nickname with no desk prefix', () => {
    expect(looksLikeRoleNickname('小周')).toBe(true);
    expect(looksLikeRoleNickname('老陈')).toBe(true);
    expect(looksLikeRoleNickname('阿明')).toBe(true);
  });

  it('leaves ordinary names and other shapes alone', () => {
    expect(looksLikeRoleNickname('王小明')).toBe(false);
    expect(looksLikeRoleNickname('周')).toBe(false);
    expect(looksLikeRoleNickname('客服部')).toBe(false);
    expect(looksLikeRoleNickname('客服周')).toBe(false);
    expect(looksLikeRoleNickname('小李子')).toBe(false);
    expect(looksLikeRoleNickname('Zhang San')).toBe(false);
  });
});

describe('preferLetterheadName', () => {
  it('folds a suffixed legal name to the suffix-less letterhead line', () => {
    const text =
      'GREYSTONE ARCHITECTS\n\nRe: application\n\nGreystone Architects LLP\n12 Colmore Row';
    expect(preferLetterheadName('Greystone Architects LLP', text)).toBe('Greystone Architects');
  });

  it('leaves a suffixed letterhead alone', () => {
    const text = 'HARWOOD & FENN LLP\nSolicitors\nHarwood & Fenn LLP';
    expect(preferLetterheadName('HARWOOD & FENN LLP', text)).toBe('HARWOOD & FENN LLP');
  });

  it('leaves a name alone when the letterhead is a different name', () => {
    const text = 'Northwind Ventures\nMeridian Ltd';
    expect(preferLetterheadName('Meridian Ltd', text)).toBe('Meridian Ltd');
  });

  it('ignores names without a legal suffix and missing text', () => {
    expect(preferLetterheadName('Greystone Architects', 'GREYSTONE ARCHITECTS\n')).toBe(
      'Greystone Architects',
    );
    expect(preferLetterheadName('Meridian Ltd', undefined)).toBe('Meridian Ltd');
  });

  it('leaves an empty document or a one-character stem alone', () => {
    expect(preferLetterheadName('Meridian Ltd', '   \n')).toBe('Meridian Ltd');
    expect(preferLetterheadName('A Ltd', 'A')).toBe('A Ltd');
  });
});

describe('addressDedupeKey', () => {
  it('folds line and comma separators for the same address', () => {
    expect(addressDedupeKey('14 rue des Lilas\n750 20 Paris')).toBe(
      addressDedupeKey('14 rue des Lilas, 750 20 Paris'),
    );
  });

  it('keeps a hyphen in a house number distinct', () => {
    expect(addressDedupeKey('1-3 Main St, Leeds')).not.toBe(addressDedupeKey('13 Main St, Leeds'));
  });
});

describe('looksLikeInternalUnit', () => {
  it('rejects generic English desks and departments as organizations', () => {
    expect(looksLikeInternalUnit('Facilities')).toBe(true);
    expect(looksLikeInternalUnit("Building manager's office")).toBe(true);
    expect(looksLikeInternalUnit('HR')).toBe(true);
    expect(looksLikeInternalUnit('Front desk')).toBe(true);
    expect(looksLikeInternalUnit('园区环保办')).toBe(true);
    expect(looksLikeInternalUnit('海港俱乐部')).toBe(false);
  });

  it('keeps names that carry a legal form or a real brand', () => {
    expect(looksLikeInternalUnit('Facilities Management Ltd')).toBe(false);
    expect(looksLikeInternalUnit('Office Depot')).toBe(false);
    expect(looksLikeInternalUnit('Northbridge Labs')).toBe(false);
    expect(looksLikeInternalUnit('Halstead & Rowe Accountants')).toBe(false);
  });
});
