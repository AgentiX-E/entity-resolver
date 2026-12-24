// Tests for the preprocessing pipeline.

import { describe, it, expect } from 'vitest';
import {
  decodeHtmlEntities,
  repairUnicode,
  normalize,
  normalizeEmail,
  normalizePhone,
  preprocessRecords,
} from '../index.js';

describe('decodeHtmlEntities', () => {
  it('returns entity-free strings unchanged', () => {
    expect(decodeHtmlEntities('Hello World')).toBe('Hello World');
    expect(decodeHtmlEntities('')).toBe('');
  });

  it('decodes decimal and hexadecimal numeric references', () => {
    expect(decodeHtmlEntities('Per-&#197;ke')).toBe('Per-Åke');
    expect(decodeHtmlEntities('D&#252;llmann')).toBe('Düllmann');
    expect(decodeHtmlEntities('&#xE9;')).toBe('é');
    expect(decodeHtmlEntities('&#XE9;')).toBe('é');
    expect(decodeHtmlEntities('&#128512;')).toBe('\u{1F600}');
  });

  it('decodes named references, including typographic and latin entities', () => {
    expect(decodeHtmlEntities('A &amp; B')).toBe('A & B');
    expect(decodeHtmlEntities('&lt;tag&gt; &quot;q&quot; &apos;a&apos;')).toBe('<tag> "q" \'a\'');
    expect(decodeHtmlEntities('a&mdash;b&ndash;c&hellip;')).toBe('a\u2014b\u2013c\u2026');
    expect(decodeHtmlEntities('&nbsp;')).toBe('\u00A0');
    expect(decodeHtmlEntities('&eacute;&uuml;&szlig;&ntilde;')).toBe('éüßñ');
  });

  it('decodes a single pass so double-encoded references stay escaped', () => {
    expect(decodeHtmlEntities('&amp;lt;')).toBe('&lt;');
  });

  it('preserves unknown, malformed and out-of-range references', () => {
    expect(decodeHtmlEntities('&unknownname;')).toBe('&unknownname;');
    expect(decodeHtmlEntities('&constructor; &toString; &__proto__;')).toBe(
      '&constructor; &toString; &__proto__;',
    );
    expect(decodeHtmlEntities('&; &#; &#x; &amp')).toBe('&; &#; &#x; &amp');
    expect(decodeHtmlEntities('&#0; &#x0; &#x110000;')).toBe('&#0; &#x0; &#x110000;');
    expect(decodeHtmlEntities('&#55296; &#57343;')).toBe('&#55296; &#57343;');
  });

  it('joins hybrid content such as a title with an entity inside', () => {
    expect(decodeHtmlEntities('XML &amp; &#197;ngstr&#246;m &mdash; notes')).toBe(
      'XML & Ångström \u2014 notes',
    );
  });
});

describe('repairUnicode', () => {
  it('replaces smart quotes with straight quotes', () => {
    expect(repairUnicode('\u201CHello\u201D')).toBe('"Hello"');
    expect(repairUnicode('\u2018World\u2019')).toBe("'World'");
  });

  it('replaces en-dash and em-dash', () => {
    expect(repairUnicode('a\u2013b')).toBe('a-b');
    expect(repairUnicode('a\u2014b')).toBe('a--b');
  });

  it('replaces non-breaking space', () => {
    expect(repairUnicode('hello\u00A0world')).toBe('hello world');
  });

  it('removes zero-width spaces and BOM', () => {
    expect(repairUnicode('a\u200Bb\uFEFFc')).toBe('abc');
  });

  it('fixes common mojibake', () => {
    // UTF-8 "é" mis-decoded as Latin-1 = "Ã©"
    expect(repairUnicode('cafÃ©')).toBe('café');
  });

  it('removes control characters', () => {
    expect(repairUnicode('hello\u0000world')).toBe('helloworld');
  });

  it('trims whitespace', () => {
    expect(repairUnicode('  hello  ')).toBe('hello');
  });

  it('handles empty strings', () => {
    expect(repairUnicode('')).toBe('');
  });

  it('handles already-clean strings as identity', () => {
    expect(repairUnicode('Hello World 123')).toBe('Hello World 123');
  });

  it('decodes HTML entities before Unicode fixes', () => {
    expect(repairUnicode('Per-&#197;ke')).toBe('Per-Åke');
    expect(repairUnicode('Dirk D&#252;llmann')).toBe('Dirk Düllmann');
    expect(repairUnicode('a&mdash;b')).toBe('a--b');
    expect(repairUnicode('a&nbsp;b')).toBe('a b');
  });
});

describe('normalize', () => {
  it('lowercases and collapses whitespace', () => {
    expect(normalize('  Hello   World  ')).toBe('hello world');
  });

  it('repairs Unicode before normalizing', () => {
    expect(normalize('\u00A0Hello\u2019s World\u201D')).toBe('hello\'s world"');
  });

  it('handles null and undefined', () => {
    expect(normalize(null)).toBe('');
    expect(normalize(undefined)).toBe('');
  });

  it('converts non-strings to strings', () => {
    expect(normalize(123)).toBe('123');
    expect(normalize(true)).toBe('true');
  });

  it('normalizes entity-encoded and literal diacritics to the same key', () => {
    expect(normalize('Bj&#246;rn Þór J&#243;nsson')).toBe(normalize('Björn Þór Jónsson'));
    expect(normalize('Dirk D&#252;llmann')).toBe('dirk düllmann');
  });
});

describe('normalizeEmail', () => {
  it('lowercases and strips whitespace', () => {
    expect(normalizeEmail('  User@Example.COM  ')).toBe('user@example.com');
  });

  it('removes dots from Gmail local part', () => {
    expect(normalizeEmail('first.last@gmail.com')).toBe('firstlast@gmail.com');
  });

  it('returns non-email strings as-is', () => {
    expect(normalizeEmail('hello')).toBe('hello');
  });
});

describe('normalizePhone', () => {
  it('strips all non-digit characters', () => {
    expect(normalizePhone('+1 (555) 123-4567')).toBe('15551234567');
  });

  it('handles empty input', () => {
    expect(normalizePhone('')).toBe('');
  });
});

describe('preprocessRecords', () => {
  it('preprocesses a batch of records in-place', () => {
    const records = [
      { name: '  John  Smith\u2019s  ', email: '  USER@Example.COM  ', age: 30 },
      { name: 'Jane\u00A0Doe', email: 'Jane@Example.COM', age: 25 },
    ];

    preprocessRecords(records, {
      emailFields: ['email'],
    });

    expect(records[0]!.name).toBe("john smith's");
    expect(records[0]!.email).toBe('user@example.com');
    expect(records[0]!.age).toBe(30); // non-string field unchanged
    expect(records[1]!.name).toBe('jane doe');
    expect(records[1]!.email).toBe('jane@example.com');
  });

  it('decodes HTML character references before lowercasing', () => {
    const records = [
      { authors: 'Per-&#197;ke Larson, Bj&#246;rn J&#243;nsson' },
      { authors: 'Per-Åke Larson, Björn Jónsson' },
    ];
    preprocessRecords(records);
    expect(records[0]!.authors).toBe(records[1]!.authors);
    expect(records[0]!.authors).toBe('per-åke larson, björn jónsson');
  });
});

describe('preprocessing edge cases', () => {
  it('repairUnicode removes replacement characters', () => {
    // \uFFFD is the Unicode replacement character
    expect(repairUnicode('test\uFFFDstring')).toBe('teststring');
    expect(repairUnicode('\uFFFD\uFFFD\uFFFD')).toBe('');
  });

  it('repairUnicode fixes trademark and registered symbols', () => {
    expect(repairUnicode('Brand\u2122')).toBe('Brand(TM)');
    expect(repairUnicode('Name\u00AE')).toBe('Name(R)');
  });

  it('repairUnicode handles soft hyphen removal', () => {
    expect(repairUnicode('hy\u00ADphen')).toBe('hyphen');
  });

  it('normalizeEmail handles null gracefully', () => {
    expect(normalizeEmail(null)).toBe('');
  });

  it('normalizePhone handles null gracefully', () => {
    expect(normalizePhone(null)).toBe('');
  });

  it('preprocessRecords handles empty options', () => {
    const records = [{ name: 'Test' }];
    preprocessRecords(records);
    expect(records[0]!.name).toBe('test');
  });

  it('preprocessRecords with phone normalization', () => {
    const records = [{ phone: '+1 (555) 123-4567' }];
    preprocessRecords(records, { phoneFields: ['phone'] });
    expect(records[0]!.phone).toBe('15551234567');
  });
});
