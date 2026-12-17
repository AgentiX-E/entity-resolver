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

  it('reports separator-only evidence as empty', () => {
    // A model that answers `"evidence": ", "` said nothing; reporting it as a
    // hallucination would blame it for an absence.
    expect(alignEvidence(SOURCE, ' , ').status).toBe('empty');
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

  /**
   * The document breaks an address across two lines; the model writes it on
   * one. Nothing about the value changed — one comma appeared — and the old
   * grounder called it an invention while the scorer called it a match.
   */
  it('aligns a value that differs only in the punctuation between its parts', () => {
    const source = 'Studio Lumen\n14 rue des Lilas\n750 20 Paris';
    const alignment = alignEvidence(source, '14 rue des Lilas, 750 20 Paris');
    expect(alignment.status).toBe('ok');
    expect(source.slice(alignment.charStart, alignment.charEnd)).toBe(
      '14 rue des Lilas\n750 20 Paris',
    );
  });

  it('aligns across full-width and half-width separators', () => {
    const source = '地址：上海市浦东新区世纪大道１００号';
    expect(alignEvidence(source, '上海市浦东新区世纪大道100号').status).toBe('ok');
    expect(alignEvidence('西湖区，文三路 100 号', '西湖区, 文三路100号').status).toBe('ok');
  });

  it('rejects a value whose letters differ from the source', () => {
    expect(
      alignEvidence('14 rue des Lilas, 750 20 Paris', '14 rue des Lils, 750 20 Paris').status,
    ).toBe('unaligned');
  });

  it('rejects a value whose digits differ', () => {
    expect(alignEvidence('Order 4821 shipped', 'Order 4822 shipped').status).toBe('unaligned');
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

  it('accepts a value the quote separates differently from the document', () => {
    const source = 'Unit 7, Kingsway Business Park\nBristol BS1 6QH';
    expect(
      evidenceSupportsValue(
        source,
        'Unit 7 Kingsway Business Park Bristol BS1 6QH',
        'Unit 7, Kingsway Business Park, Bristol BS1 6QH',
      ),
    ).toBe(true);
  });

  it('rejects a value made only of separators', () => {
    expect(evidenceSupportsValue(SOURCE, '电话：+86 138 0013 8000', ' , ')).toBe(false);
  });

  it('does not accept a value that a separator deletion would manufacture', () => {
    // Erasing separators must not turn two distinct values into one: the
    // characters still have to be there, in order.
    const source = 'Unit 7a, Kingsway Business Park, Bristol BS1 6QH';
    expect(
      evidenceSupportsValue(
        source,
        'Unit 7a, Kingsway Business Park',
        'Unit 7 Kingsway Business Park',
      ),
    ).toBe(false);
  });

  it('does not manufacture a multi-word name out of a mail domain', () => {
    // hd-024: the page prints `REGIONAL TRANSPORT FORUM`; the address is
    // `o.blake@yorktransportforum.org`. Erasing separators made the invented
    // name `York Transport Forum` a substring of the domain.
    const source = 'Forum secretariat — contact Owen Blake, o.blake@yorktransportforum.org.';
    expect(alignEvidence(source, 'York Transport Forum').status).toBe('unaligned');
    expect(
      evidenceSupportsValue(source, 'o.blake@yorktransportforum.org', 'York Transport Forum'),
    ).toBe(false);
    expect(alignEvidence('Contact Northbridge Labs today', 'Northbridge Labs').status).toBe('ok');
  });
});
