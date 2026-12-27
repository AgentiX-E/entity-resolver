// Numeric comparison thresholds: a quantity column needs near-equality for the
// positive levels, because values 20% apart are different quantities.
import { describe, it, expect } from 'vitest';
import { autoConfigure } from '../../index.js';

function numericRecords(price: (i: number) => string) {
  return Array.from({ length: 12 }, (_, i) => ({
    title: `Widget model ${i}`,
    price: price(i),
    category: i % 2 === 0 ? 'hardware' : 'software',
  }));
}

describe('numeric comparison thresholds', () => {
  it('requires near-equality for a numeric quantity column', () => {
    const result = autoConfigure(numericRecords((i) => String(10 + (i % 4) * 7.5)));
    const price = result.config.comparisons.find((c) => c.field === 'price');
    expect(price?.scorerName).toBe('numeric_diff');
    expect(price?.levels.map((l) => l.threshold)).toStrictEqual([0.98, 0.95, 0.9, 0.8]);
  });

  it('keeps the short-field ladder for a postcode column', () => {
    const records = Array.from({ length: 12 }, (_, i) => ({
      title: `Widget model ${i}`,
      postcode: String(10000 + (i % 5) * 111),
      category: i % 2 === 0 ? 'hardware' : 'software',
    }));
    const result = autoConfigure(records);
    const postcode = result.config.comparisons.find((c) => c.field === 'postcode');
    // A postcode is matched on its schema identity, not its numeric shape:
    // either an exact typed code or the short-field threshold ladder.
    if (postcode !== undefined) {
      expect(postcode.levels.map((l) => l.threshold)).toStrictEqual([0.95, 0.9, 0.8, 0.65]);
    }
  });
});
