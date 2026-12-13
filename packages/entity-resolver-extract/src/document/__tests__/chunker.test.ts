import { describe, expect, it } from 'vitest';
import {
  chunkCoverage,
  chunkDocument,
  irFromPages,
  irFromText,
  pageAt,
} from '../chunker.js';
import type { TextItem } from '../types.js';

const PARAGRAPH_A =
  'Contact details for the procurement team are listed below. ' +
  'Please route all correspondence through the shared mailbox.';
const PARAGRAPH_B =
  'Invoice settlement follows the standard thirty day cycle. ' +
  'Late payments accrue interest at the contractual rate.';

function longText(paragraphs: number): string {
  const body: string[] = [];
  for (let i = 0; i < paragraphs; i++) {
    body.push(`Paragraph ${i}. ${PARAGRAPH_A} ${PARAGRAPH_B}`);
  }
  return body.join('\n\n');
}

describe('irFromText', () => {
  it('creates a single synthetic page and paragraph blocks', () => {
    const doc = irFromText('First paragraph.\n\nSecond paragraph.');
    expect(doc.source).toBe('plain');
    expect(doc.pages).toHaveLength(1);
    expect(doc.blocks).toHaveLength(2);
    expect(doc.blocks[0]?.text).toBe('First paragraph.');
    expect(doc.blocks[1]?.text).toBe('Second paragraph.');
  });

  it('records block offsets that map back to the document text', () => {
    const doc = irFromText('Alpha.\n\nBeta.');
    for (const block of doc.blocks) {
      expect(doc.text.slice(block.charStart, block.charEnd)).toBe(block.text);
    }
  });

  it('handles empty input', () => {
    const doc = irFromText('');
    expect(doc.blocks).toHaveLength(0);
    expect(doc.pages[0]?.items).toHaveLength(0);
  });
});

describe('irFromPages', () => {
  const page = (pageNumber: number, items: TextItem[]): Parameters<typeof irFromPages>[0][number] => ({
    page: pageNumber,
    width: 595,
    height: 842,
    items,
  });

  it('orders pages and reconstructs reading order', () => {
    const doc = irFromPages([
      page(2, [
        { text: 'Page two body', bbox: { x0: 0, y0: 0, x1: 100, y1: 10 } },
      ]),
      page(1, [
        { text: 'Page one body', bbox: { x0: 0, y0: 0, x1: 100, y1: 10 } },
      ]),
    ]);
    expect(doc.pages.map((entry) => entry.page)).toEqual([1, 2]);
    expect(doc.text).toBe('Page one body\nPage two body');
    expect(doc.blocks.map((block) => block.page)).toEqual([1, 2]);
  });

  it('skips empty pages without shifting offsets', () => {
    const doc = irFromPages([
      page(1, []),
      page(2, [{ text: 'Only page', bbox: { x0: 0, y0: 0, x1: 100, y1: 10 } }]),
    ]);
    expect(doc.text).toBe('Only page');
    expect(doc.blocks).toHaveLength(1);
  });

  it('marks the source as pdf when requested', () => {
    const doc = irFromPages([page(1, [{ text: 'x', bbox: { x0: 0, y0: 0, x1: 1, y1: 1 } }])], 'pdf');
    expect(doc.source).toBe('pdf');
  });
});

describe('chunkDocument', () => {
  it('returns a single chunk for short documents', () => {
    const doc = irFromText('Short document.');
    const chunks = chunkDocument(doc);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text).toBe('Short document.');
  });

  it('returns no chunks for empty documents', () => {
    expect(chunkDocument(irFromText(''))).toEqual([]);
  });

  it('preserves the slice invariant for every chunk', () => {
    const doc = irFromText(longText(30));
    const chunks = chunkDocument(doc, { maxChars: 240, overlapChars: 40 });
    for (const chunk of chunks) {
      expect(doc.text.slice(chunk.charStart, chunk.charEnd)).toBe(chunk.text);
    }
  });

  it('covers the whole document', () => {
    const doc = irFromText(longText(20));
    const chunks = chunkDocument(doc, { maxChars: 200, overlapChars: 30 });
    expect(chunkCoverage(doc, chunks)).toBe(1);
  });

  it('respects the maximum chunk size', () => {
    const doc = irFromText(longText(20));
    const chunks = chunkDocument(doc, { maxChars: 200, overlapChars: 20 });
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(200);
    }
  });

  it('overlaps consecutive chunks', () => {
    const doc = irFromText(longText(10));
    const chunks = chunkDocument(doc, { maxChars: 300, overlapChars: 60 });
    expect(chunks.length).toBeGreaterThan(1);
    for (let i = 1; i < chunks.length; i++) {
      const previous = chunks[i - 1]!;
      const current = chunks[i]!;
      expect(current.charStart).toBeLessThan(previous.charEnd);
    }
  });

  it('clamps an overlap larger than the window', () => {
    const doc = irFromText(longText(5));
    const chunks = chunkDocument(doc, { maxChars: 100, overlapChars: 500 });
    expect(chunks.length).toBeGreaterThan(0);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(100);
    }
  });

  it('splits text without sentence boundaries at whitespace', () => {
    const words = Array.from({ length: 400 }, (_, index) => `word${index}`).join(' ');
    const doc = irFromText(words);
    const chunks = chunkDocument(doc, { maxChars: 100, overlapChars: 0, minChars: 10 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.text.startsWith('word')).toBe(true);
    }
  });

  it('produces paths for CJK sentence boundaries', () => {
    const text = `${'这是一个测试句子。'.repeat(60)}结束。`;
    const doc = irFromText(text);
    const chunks = chunkDocument(doc, { maxChars: 80, overlapChars: 10 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(80);
    }
  });

  it('assigns the page that contains the chunk start', () => {
    const doc = irFromPages([
      {
        page: 1,
        width: 100,
        height: 100,
        items: [{ text: 'A'.repeat(500), bbox: { x0: 0, y0: 0, x1: 10, y1: 10 } }],
      },
      {
        page: 2,
        width: 100,
        height: 100,
        items: [{ text: 'B'.repeat(500), bbox: { x0: 0, y0: 0, x1: 10, y1: 10 } }],
      },
    ]);
    const chunks = chunkDocument(doc, { maxChars: 100, overlapChars: 0 });
    expect(chunks[0]?.page).toBe(1);
    expect(chunks[chunks.length - 1]?.page).toBe(2);
  });
});

describe('pageAt', () => {
  it('returns null for a document without blocks', () => {
    expect(pageAt(irFromText(''), 0)).toBeNull();
  });

  it('returns the page of the containing block', () => {
    const doc = irFromText('One.\n\nTwo.');
    expect(pageAt(doc, 0)).toBe(1);
    expect(pageAt(doc, doc.text.length - 1)).toBe(1);
  });
});

describe('chunkCoverage', () => {
  it('returns 1 for empty documents', () => {
    expect(chunkCoverage(irFromText(''), [])).toBe(1);
  });

  it('reports partial coverage', () => {
    const doc = irFromText('abcdefghij');
    expect(chunkCoverage(doc, [{ id: 'c0', text: 'abcde', charStart: 0, charEnd: 5, page: 1 }])).toBe(0.5);
  });
});
