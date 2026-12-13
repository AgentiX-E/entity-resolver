import { describe, expect, it } from 'vitest';
import { joinItems, readingOrder, unionBBox } from '../reading-order.js';
import type { TextItem } from '../types.js';

function item(text: string, x0: number, y0: number, x1: number, y1: number): TextItem {
  return { text, bbox: { x0, y0, x1, y1 } };
}

describe('unionBBox', () => {
  it('computes the bounding box of several items', () => {
    const box = unionBBox([
      item('a', 0, 0, 10, 10),
      item('b', 20, 5, 30, 15),
    ]);
    expect(box).toEqual({ x0: 0, y0: 0, x1: 30, y1: 15 });
  });

  it('returns a zero box for an empty list', () => {
    expect(unionBBox([])).toEqual({ x0: 0, y0: 0, x1: 0, y1: 0 });
  });
});

describe('readingOrder', () => {
  it('keeps single-column text top to bottom', () => {
    const items = [
      item('third', 0, 100, 100, 110),
      item('first', 0, 0, 100, 10),
      item('second', 0, 50, 100, 60),
    ];
    expect(readingOrder(items).map((entry) => entry.text)).toEqual(['first', 'second', 'third']);
  });

  it('orders words inside a line left to right', () => {
    const items = [
      item('World', 60, 0, 100, 10),
      item('Hello', 0, 0, 50, 10),
    ];
    expect(readingOrder(items).map((entry) => entry.text)).toEqual(['Hello', 'World']);
  });

  it('reads multi-column pages column by column', () => {
    // Two columns: left x in [0, 100], right x in [300, 400].
    const items = [
      item('left-1', 0, 0, 100, 10),
      item('right-1', 300, 0, 400, 10),
      item('left-2', 0, 20, 100, 30),
      item('right-2', 300, 20, 400, 30),
      item('left-3', 0, 40, 100, 50),
      item('right-3', 300, 40, 400, 50),
    ];
    expect(readingOrder(items).map((entry) => entry.text)).toEqual([
      'left-1',
      'left-2',
      'left-3',
      'right-1',
      'right-2',
      'right-3',
    ]);
  });

  it('reads a header spanning both columns before the columns', () => {
    const items = [
      item('left-1', 0, 100, 100, 110),
      item('right-1', 300, 100, 400, 110),
      item('header', 0, 0, 400, 20),
    ];
    expect(readingOrder(items).map((entry) => entry.text)).toEqual(['header', 'left-1', 'right-1']);
  });

  it('never drops or duplicates items', () => {
    const items = [
      item('a', 0, 0, 10, 10),
      item('b', 15, 0, 25, 10),
      item('c', 0, 40, 10, 50),
      item('d', 500, 25, 510, 35),
    ];
    const ordered = readingOrder(items);
    expect(ordered).toHaveLength(items.length);
    expect(new Set(ordered).size).toBe(items.length);
  });

  it('returns an empty array for empty input', () => {
    expect(readingOrder([])).toEqual([]);
  });

  it('is deterministic across runs', () => {
    const items = [
      item('x', 300, 0, 340, 10),
      item('y', 0, 0, 40, 10),
      item('z', 150, 0, 190, 10),
    ];
    const first = readingOrder(items).map((entry) => entry.text);
    const second = readingOrder(items).map((entry) => entry.text);
    expect(first).toEqual(second);
  });

  it('handles overlapping items without looping', () => {
    const items = [
      item('a', 0, 0, 100, 100),
      item('b', 10, 10, 90, 90),
      item('c', 20, 20, 80, 80),
    ];
    expect(readingOrder(items)).toHaveLength(3);
  });
});

describe('joinItems', () => {
  it('joins words with a space and lines with a newline', () => {
    const items = [
      item('Hello', 0, 0, 40, 10),
      item('world', 50, 0, 90, 10),
      item('Second', 0, 20, 40, 30),
    ];
    expect(joinItems(items)).toBe('Hello world\nSecond');
  });

  it('skips empty text items', () => {
    const items = [
      item('   ', 0, 0, 40, 10),
      item('Body', 0, 20, 40, 30),
    ];
    expect(joinItems(items)).toBe('Body');
  });

  it('returns an empty string for no items', () => {
    expect(joinItems([])).toBe('');
  });
});
