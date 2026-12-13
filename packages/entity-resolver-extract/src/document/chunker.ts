/**
 * Document IR construction and chunking.
 *
 * Two invariants drive this module:
 *
 *   1. `doc.text.slice(chunk.charStart, chunk.charEnd) === chunk.text`
 *      Local coordinates are always convertible back to global offsets, so a
 *      span found inside a chunk can be reported against the original text.
 *   2. Chunks cover the whole document (with a bounded overlap). Nothing is
 *      silently truncated: a 40-page contract must be as searchable as a
 *      3-line business card.
 *
 * Chunk boundaries are snapped to paragraph, sentence, or word boundaries when
 * one is available nearby, because mid-word cuts measurably hurt extraction.
 */

import type { Chunk, DocumentIR, Page, TextBlock, TextItem } from './types.js';
import { joinItems, readingOrder } from './reading-order.js';

export interface PageInput {
  readonly page: number;
  readonly width: number;
  readonly height: number;
  readonly items: readonly TextItem[];
}

export interface ChunkOptions {
  /** Maximum characters per chunk. Default 1200. */
  readonly maxChars?: number;
  /** Characters repeated from the previous chunk. Default 120. */
  readonly overlapChars?: number;
  /** Minimum characters per chunk (except the tail). Default 40. */
  readonly minChars?: number;
}

const DEFAULT_MAX_CHARS = 1200;
const DEFAULT_OVERLAP = 120;
const DEFAULT_MIN_CHARS = 40;

/** Build an IR for plain text (a single synthetic page). */
export function irFromText(text: string): DocumentIR {
  const blocks: TextBlock[] = segmentBlocks(text).map((block, index) => ({
    id: `b${index}`,
    page: 1,
    text: block.text,
    charStart: block.charStart,
    charEnd: block.charEnd,
    order: index,
  }));
  return {
    text,
    pages: [
      {
        page: 1,
        width: 0,
        height: 0,
        items: text.length > 0 ? [{ text, bbox: { x0: 0, y0: 0, x1: 0, y1: 0 } }] : [],
      },
    ],
    blocks,
    source: 'plain',
  };
}

/**
 * Build an IR from positioned pages (parser or OCR output).
 *
 * Reading order is reconstructed per page before joining, so multi-column
 * layouts produce coherent blocks instead of interleaved text.
 */
export function irFromPages(
  pages: readonly PageInput[],
  source: 'pages' | 'pdf' = 'pages',
): DocumentIR {
  const orderedPages: Page[] = [];
  const blocks: TextBlock[] = [];
  let text = '';

  const sortedPages = [...pages].sort((a, b) => a.page - b.page);
  for (const input of sortedPages) {
    const ordered = readingOrder(input.items);
    orderedPages.push({
      page: input.page,
      width: input.width,
      height: input.height,
      items: ordered,
    });
    const pageText = joinItems(input.items);
    if (pageText.length === 0) continue;
    const pageBlocks = segmentBlocks(pageText);
    for (const block of pageBlocks) {
      const prefix = text.length > 0 ? '\n' : '';
      const charStart = text.length + prefix.length;
      text += prefix + block.text;
      blocks.push({
        id: `b${blocks.length}`,
        page: input.page,
        text: block.text,
        charStart,
        charEnd: charStart + block.text.length,
        order: blocks.length,
      });
    }
  }

  return { text, pages: orderedPages, blocks, source };
}

/** Segment text into paragraph blocks with offsets relative to `text`. */
function segmentBlocks(text: string): { text: string; charStart: number; charEnd: number }[] {
  const out: { text: string; charStart: number; charEnd: number }[] = [];
  const pattern = /\n[ \t]*\n+/g;
  let start = 0;
  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    pushBlock(out, text, start, match.index);
    start = match.index + match[0].length;
  }
  pushBlock(out, text, start, text.length);
  return out;
}

function pushBlock(
  out: { text: string; charStart: number; charEnd: number }[],
  text: string,
  start: number,
  end: number,
): void {
  const slice = text.slice(start, end);
  const trimmedStart = start + (slice.length - slice.trimStart().length);
  const trimmed = slice.trim();
  if (trimmed.length === 0) return;
  out.push({ text: trimmed, charStart: trimmedStart, charEnd: trimmedStart + trimmed.length });
}

/** True when `index` sits on a boundary character. */
function isBoundaryChar(ch: string): boolean {
  return (
    ch === '\n' ||
    ch === '。' ||
    ch === '！' ||
    ch === '？' ||
    ch === '.' ||
    ch === '!' ||
    ch === '?' ||
    ch === ';' ||
    ch === '；'
  );
}

/**
 * Search backwards from `to` for a boundary character, without crossing
 * `floor`. Returns the position after the boundary, or -1 when none is found.
 */
function snapBackward(text: string, from: number, to: number, floor: number): number {
  for (let i = to; i > floor && i > from; i--) {
    const ch = text[i - 1]!;
    if (isBoundaryChar(ch)) return i;
  }
  return -1;
}

/** Skip leading whitespace so a chunk does not start with blank space. */
function skipWhitespace(text: string, index: number, limit: number): number {
  let i = index;
  while (i < limit && /\s/.test(text[i]!)) i++;
  return i;
}

/**
 * Chunk a document for extraction.
 *
 * The returned chunks satisfy the slice invariant and cover every character of
 * the document at least once.
 */
export function chunkDocument(doc: DocumentIR, options: ChunkOptions = {}): Chunk[] {
  const maxChars = Math.max(1, options.maxChars ?? DEFAULT_MAX_CHARS);
  const overlapChars = Math.max(0, Math.min(options.overlapChars ?? DEFAULT_OVERLAP, maxChars - 1));
  const minChars = Math.max(0, Math.min(options.minChars ?? DEFAULT_MIN_CHARS, maxChars));

  const total = doc.text.length;
  if (total === 0) return [];
  if (total <= maxChars) {
    return [{ id: 'c0', text: doc.text, charStart: 0, charEnd: total, page: pageAt(doc, 0) }];
  }

  const chunks: Chunk[] = [];
  let start = 0;
  while (start < total) {
    let end = Math.min(start + maxChars, total);
    if (end < total) {
      const snapped = snapBackward(doc.text, start, end, start + minChars);
      if (snapped > start) end = snapped;
      else {
        // No boundary nearby: cut at the last whitespace to avoid splitting words.
        for (let i = end; i > start + minChars; i--) {
          if (/\s/.test(doc.text[i - 1]!)) {
            end = i;
            break;
          }
        }
      }
    }
    chunks.push({
      id: `c${chunks.length}`,
      text: doc.text.slice(start, end),
      charStart: start,
      charEnd: end,
      page: pageAt(doc, start),
    });
    if (end >= total) break;
    const nextStart = skipWhitespace(doc.text, Math.max(end - overlapChars, start + 1), end);
    start = nextStart >= end ? end : nextStart;
  }
  return chunks;
}

/** Page number containing a global offset, or null when unknown. */
export function pageAt(doc: DocumentIR, offset: number): number | null {
  let page: number | null = doc.blocks[0]?.page ?? null;
  for (const block of doc.blocks) {
    if (block.charStart <= offset) page = block.page;
    else break;
  }
  return page;
}

/** Fraction of document characters covered by at least one chunk. */
export function chunkCoverage(doc: DocumentIR, chunks: readonly Chunk[]): number {
  if (doc.text.length === 0) return 1;
  const covered = new Uint8Array(doc.text.length);
  for (const chunk of chunks) covered.fill(1, chunk.charStart, chunk.charEnd);
  let count = 0;
  for (const flag of covered) count += flag;
  return count / doc.text.length;
}
