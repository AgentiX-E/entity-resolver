/**
 * XY-Cut reading order reconstruction.
 *
 * Parsers and OCR engines emit text items in an order that reflects their own
 * traversal, not human reading order. Multi-column documents are the classic
 * failure case: naive top-to-bottom sorting interleaves columns and destroys
 * the context a language model needs.
 *
 * This module implements recursive XY-Cut: split a region on the widest
 * whitespace gutter, recurse into the parts, and emit top-to-bottom /
 * left-to-right. Ties fall back to a stable line-preserving sort, so the
 * algorithm never loses items and never loops.
 *
 * The implementation is deliberately dependency-free and deterministic, which
 * makes it cheap to run on every page and trivial to test.
 */

import type { BBox, TextItem } from './types.js';

export interface ReadingOrderOptions {
  /**
   * Minimum gutter width as a fraction of the region's width (for vertical
   * cuts) or height (for horizontal cuts). Default 0.02.
   */
  readonly minGapRatio?: number;
  /**
   * Minimum vertical overlap (fraction of the shorter item) for two items to
   * be considered part of the same line. Default 0.5.
   */
  readonly lineOverlapRatio?: number;
}

const DEFAULT_MIN_GAP_RATIO = 0.02;
const DEFAULT_LINE_OVERLAP = 0.5;

/** Union bounding box of a non-empty item list. */
export function unionBBox(items: readonly TextItem[]): BBox {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const item of items) {
    x0 = Math.min(x0, item.bbox.x0);
    y0 = Math.min(y0, item.bbox.y0);
    x1 = Math.max(x1, item.bbox.x1);
    y1 = Math.max(y1, item.bbox.y1);
  }
  if (!Number.isFinite(x0)) return { x0: 0, y0: 0, x1: 0, y1: 0 };
  return { x0, y0, x1, y1 };
}

function verticalOverlap(a: BBox, b: BBox): number {
  const top = Math.max(a.y0, b.y0);
  const bottom = Math.min(a.y1, b.y1);
  const overlap = bottom - top;
  if (overlap <= 0) return 0;
  const shorter = Math.min(a.y1 - a.y0, b.y1 - b.y0);
  if (shorter <= 0) return 0;
  return overlap / shorter;
}

interface Gap {
  readonly index: number;
  readonly size: number;
}

/**
 * Find the widest vertical gutter: a gap between consecutive items (sorted by
 * x0) that no other item spans. Returns the split index (items before it go
 * left) and the gap size in page units.
 */
function findVerticalGutter(items: readonly TextItem[]): Gap | null {
  const sorted = [...items].sort((a, b) => a.bbox.x0 - b.bbox.x0);
  let maxRight = Number.NEGATIVE_INFINITY;
  let best: Gap | null = null;
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i]!;
    if (i > 0 && item.bbox.x0 - maxRight > 0) {
      const gap = item.bbox.x0 - maxRight;
      if (!best || gap > best.size) best = { index: i, size: gap };
    }
    maxRight = Math.max(maxRight, item.bbox.x1);
  }
  return best;
}

/** Same as {@link findVerticalGutter} on the vertical axis. */
function findHorizontalGutter(items: readonly TextItem[]): Gap | null {
  const sorted = [...items].sort((a, b) => a.bbox.y0 - b.bbox.y0);
  let maxBottom = Number.NEGATIVE_INFINITY;
  let best: Gap | null = null;
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i]!;
    if (i > 0 && item.bbox.y0 - maxBottom > 0) {
      const gap = item.bbox.y0 - maxBottom;
      if (!best || gap > best.size) best = { index: i, size: gap };
    }
    maxBottom = Math.max(maxBottom, item.bbox.y1);
  }
  return best;
}

/**
 * Split by a horizontal gutter. Items are partitioned by whether their
 * vertical center lies above the gutter, so items that straddle it (rare,
 * usually a badly segmented table) stay with the upper region.
 */
function splitAtHorizontalGutter(items: readonly TextItem[]): [TextItem[], TextItem[]] {
  const sorted = [...items].sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const gutter = findHorizontalGutter(sorted);
  if (!gutter) return [sorted, []];
  const above = sorted[gutter.index - 1]!;
  const below = sorted[gutter.index]!;
  const cut = (above.bbox.y1 + below.bbox.y0) / 2;
  const top: TextItem[] = [];
  const bottom: TextItem[] = [];
  for (const item of sorted) {
    const center = (item.bbox.y0 + item.bbox.y1) / 2;
    if (center < cut) top.push(item);
    else bottom.push(item);
  }
  return [top, bottom];
}

/** Split by a vertical gutter using horizontal centers. */
function splitAtVerticalGutter(items: readonly TextItem[]): [TextItem[], TextItem[]] {
  const sorted = [...items].sort((a, b) => a.bbox.x0 - b.bbox.x0);
  const gutter = findVerticalGutter(sorted);
  if (!gutter) return [sorted, []];
  const left = sorted[gutter.index - 1]!;
  const right = sorted[gutter.index]!;
  const cut = (left.bbox.x1 + right.bbox.x0) / 2;
  const lhs: TextItem[] = [];
  const rhs: TextItem[] = [];
  for (const item of sorted) {
    const center = (item.bbox.x0 + item.bbox.x1) / 2;
    if (center < cut) lhs.push(item);
    else rhs.push(item);
  }
  return [lhs, rhs];
}

/** Group items into visual lines, preserving left-to-right order per line. */
function groupLines(items: readonly TextItem[], overlapRatio: number): TextItem[][] {
  const sorted = [...items].sort((a, b) => {
    if (a.bbox.y0 !== b.bbox.y0) return a.bbox.y0 - b.bbox.y0;
    return a.bbox.x0 - b.bbox.x0;
  });
  const lines: TextItem[][] = [];
  for (const item of sorted) {
    const line = lines[lines.length - 1];
    const anchor = line?.[0];
    if (line && anchor && verticalOverlap(anchor.bbox, item.bbox) >= overlapRatio) {
      line.push(item);
    } else {
      lines.push([item]);
    }
  }
  for (const line of lines) line.sort((a, b) => a.bbox.x0 - b.bbox.x0);
  return lines;
}

function xyCut(items: readonly TextItem[], minGapRatio: number, overlapRatio: number): TextItem[] {
  if (items.length <= 1) return [...items];

  const box = unionBBox(items);
  const width = box.x1 - box.x0;
  const height = box.y1 - box.y0;

  const horizontal = findHorizontalGutter(items);
  const vertical = findVerticalGutter(items);

  const hGap = horizontal && height > 0 ? horizontal.size / height : 0;
  const vGap = vertical && width > 0 ? vertical.size / width : 0;

  // A gutter must be wide enough to be structural, not inter-word spacing.
  const useH = horizontal !== null && hGap >= minGapRatio;
  const useV = vertical !== null && vGap >= minGapRatio;

  if (useH || useV) {
    // Prefer the relatively wider gutter; horizontal wins ties (reading flow).
    if (useH && (!useV || hGap >= vGap)) {
      const [top, bottom] = splitAtHorizontalGutter(items);
      if (top.length === 0 || bottom.length === 0) return fallback(items, overlapRatio);
      return [
        ...xyCut(top, minGapRatio, overlapRatio),
        ...xyCut(bottom, minGapRatio, overlapRatio),
      ];
    }
    const [left, right] = splitAtVerticalGutter(items);
    if (left.length === 0 || right.length === 0) return fallback(items, overlapRatio);
    return [...xyCut(left, minGapRatio, overlapRatio), ...xyCut(right, minGapRatio, overlapRatio)];
  }

  return fallback(items, overlapRatio);
}

/** Line-preserving top-to-bottom, left-to-right order. */
function fallback(items: readonly TextItem[], overlapRatio: number): TextItem[] {
  const out: TextItem[] = [];
  for (const line of groupLines(items, overlapRatio)) out.push(...line);
  return out;
}

/**
 * Reconstruct reading order for a page's text items.
 *
 * The returned array is a permutation of the input: no item is dropped and no
 * item is duplicated, which callers rely on for offset bookkeeping.
 */
export function readingOrder(
  items: readonly TextItem[],
  options: ReadingOrderOptions = {},
): TextItem[] {
  if (items.length === 0) return [];
  const minGapRatio = options.minGapRatio ?? DEFAULT_MIN_GAP_RATIO;
  const overlapRatio = options.lineOverlapRatio ?? DEFAULT_LINE_OVERLAP;
  return xyCut(items, minGapRatio, overlapRatio);
}

/**
 * Join ordered items into page text.
 *
 * Items on the same visual line are separated by a single space; a new line
 * starts when the vertical position moves to a new line band. This keeps
 * hyphen-free word boundaries intact while preserving paragraph structure.
 */
export function joinItems(items: readonly TextItem[], options: ReadingOrderOptions = {}): string {
  const ordered = readingOrder(items, options);
  const overlapRatio = options.lineOverlapRatio ?? DEFAULT_LINE_OVERLAP;
  const lines = groupLines(ordered, overlapRatio);
  // groupLines re-sorts by y; restore the reading order produced by xyCut by
  // mapping each item to its ordinal and sorting lines by their first ordinal.
  const ordinal = new Map<TextItem, number>();
  ordered.forEach((item, index) => ordinal.set(item, index));
  lines.sort((a, b) => ordinal.get(a[0]!)! - ordinal.get(b[0]!)!);
  return lines
    .map((line) =>
      line
        .map((item) => item.text.trim())
        .filter((text) => text.length > 0)
        .join(' '),
    )
    .filter((text) => text.length > 0)
    .join('\n');
}
