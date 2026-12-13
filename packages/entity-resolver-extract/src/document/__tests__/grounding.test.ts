import { describe, expect, it } from 'vitest';
import { alignEvidence, evidenceSupportsValue } from '../grounding.js';

const SOURCE = '联系人：张三\n邮箱：zhang.san@example.com\n电话：+86 138 0013 8000';

describe('alignEvidence', () => {
  it('returns offsets for an exact match', () => {
    const alignment = alignEvidence(SOURCE, '张三');
    expect(alignment.status).toBe('ok');
    expect(SOURCE.slice(alignment.charStart, alignment.charEnd)).toBe('张三');
  });

  it('matches across whitespace differences', () => {
    const alignment = alignEvidence(SOURCE, 'zhang.san@example.com\n电话: +86  138 0013 8000');
    expect(alignment.status).toBe('ok');
    expect(SOURCE.slice(alignment.charStart, alignment.charEnd)).toContain('+86 138');
  });

  it('matches case-insensitively and across full-width characters', () => {
    const alignment = alignEvidence('Email: ZHANG.SAN@EXAMPLE.COM', 'zhang.san@example.com');
    expect(alignment.status).toBe('ok');
  });

  it('reports empty evidence distinctly', () => {
    expect(alignEvidence(SOURCE, '').status).toBe('empty');
    expect(alignEvidence(SOURCE, null).status).toBe('empty');
    expect(alignEvidence(SOURCE, '   ').status).toBe('empty');
  });

  it('rejects paraphrased evidence', () => {
    expect(alignEvidence(SOURCE, 'Zhang San is the contact').status).toBe('unaligned');
  });

  it('returns -1 offsets when unaligned', () => {
    const alignment = alignEvidence(SOURCE, 'not present anywhere');
    expect(alignment).toEqual({ status: 'unaligned', charStart: -1, charEnd: -1 });
  });

  it('maps normalized offsets back to the original text', () => {
    const source = 'ｚｈａｎｇ．ｓａｎ＠ｅｘａｍｐｌｅ．ｃｏｍ';
    const alignment = alignEvidence(source, 'zhang.san@example.com');
    expect(alignment.status).toBe('ok');
    expect(alignment.charStart).toBe(0);
    expect(alignment.charEnd).toBe(source.length);
  });

  it('handles evidence that appears after repeated whitespace', () => {
    const alignment = alignEvidence('A     B     C', 'B C');
    expect(alignment.status).toBe('ok');
    expect('A     B     C'.slice(alignment.charStart, alignment.charEnd)).toBe('B     C');
  });
});

describe('evidenceSupportsValue', () => {
  it('accepts a value contained in the evidence', () => {
    expect(evidenceSupportsValue(SOURCE, '电话：+86 138 0013 8000', '13800138000')).toBe(true);
  });

  it('accepts digit-only model values for formatted evidence', () => {
    expect(evidenceSupportsValue(SOURCE, '+86 138 0013 8000', '13800138000')).toBe(true);
  });

  it('rejects a value that does not occur in the evidence', () => {
    expect(evidenceSupportsValue(SOURCE, '联系人：张三', '13800138000')).toBe(false);
  });

  it('rejects unaligned evidence', () => {
    expect(evidenceSupportsValue(SOURCE, '张三 is the contact', '张三')).toBe(false);
  });

  it('rejects short numeric fragments', () => {
    expect(evidenceSupportsValue(SOURCE, '电话：+86 138 0013 8000', '138')).toBe(false);
  });

  /**
   * Deleting characters from a span must not create a number.
   *
   * `138****1234` is a masked number: the digits that a model can read are
   * `138` and `1234`, and neither is the number. The old check stripped every
   * non-digit from the span and compared, which turned the mask into
   * `1381234` — a value the document never contained, accepted as grounded.
   */
  it('rejects a value that only exists after deleting mask characters', () => {
    expect(evidenceSupportsValue('联系电话：138****1234', '138****1234', '1381234')).toBe(false);
  });

  it('joins digit groups separated by grouping punctuation', () => {
    const source = `Northbridge Labs\n+1 (415) 555-0142\n1200 Folsom Street\n${SOURCE}`;
    expect(evidenceSupportsValue(source, '+1 (415) 555-0142', '14155550142')).toBe(true);
    expect(evidenceSupportsValue(source, '电话：+86 138 0013 8000', '8613800138000')).toBe(true);
  });
});
