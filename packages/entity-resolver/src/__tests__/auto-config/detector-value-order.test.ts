// Regression tests for schema-union field discovery and value-type precedence.

import { describe, it, expect } from 'vitest';
import { autoConfigure, detectFields } from '../../index.js';

describe('detectFields across heterogeneous records', () => {
  it('keeps columns that the first record does not carry', () => {
    // Two schemas projected onto a shared target: the first record has only the
    // left-side attributes, the right-side attributes appear only later.
    const records = [
      { id: 'L1', name: 'Acme Corporation' },
      { id: 'L2', name: 'Globex Industries' },
      { id: 'R1', name: 'Acme Corp', founded: '1990-01-15', revenue: '420000000000' },
      { id: 'R2', name: 'Globex Inc', founded: '1985-06-20', revenue: '510000000000' },
    ];
    const fields = detectFields(records);
    const names = fields.map((f) => f.name);
    expect(names).toEqual(['id', 'name', 'founded', 'revenue']);
    // The later-only columns are still typed from their values.
    expect(fields.find((f) => f.name === 'founded')!.semanticType).toBe('date');
    expect(fields.find((f) => f.name === 'revenue')!.semanticType).toBe('numeric');
    const { config } = autoConfigure(records);
    expect(config.comparisons.map((c: any) => c.field)).toContain('founded');
    expect(config.comparisons.map((c: any) => c.field)).toContain('revenue');
  });

  it('reports a field that appears only in a later record with its null ratio', () => {
    const records = [
      { id: '1', name: 'Alpha' },
      { id: '2', name: 'Beta' },
      { id: '3', name: 'Gamma', nickname: 'G' },
    ];
    const fields = detectFields(records);
    const nickname = fields.find((f) => f.name === 'nickname');
    expect(nickname).toBeDefined();
    expect(nickname!.nullRatio).toBeCloseTo(2 / 3, 5);
  });
});

describe('value-type precedence for numeric columns', () => {
  it('types long integer amounts as numeric instead of phone', () => {
    // Twelve- and thirteen-digit amounts are pure decimal numbers; the loose
    // phone shape (digits only, at least seven characters) used to swallow them
    // and score them with exact matching.
    const records = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      company: `Company ${i}`,
      assets: String(3124900000000 + (i % 3) * 1000000),
      revenue: String(148700000000 + (i % 2) * 1000000),
    }));
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'assets')!.semanticType).toBe('numeric');
    expect(fields.find((f) => f.name === 'revenue')!.semanticType).toBe('numeric');
    const { config } = autoConfigure(records);
    const assets = config.comparisons.find((c: any) => c.field === 'assets');
    expect(assets?.scorerName).toBe('numeric_diff');
  });

  it('keeps a phone column phone even when its values are bare digits', () => {
    const records = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      name: `Person ${i}`,
      phone: String(5550000 + (i % 2)),
    }));
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'phone')!.semanticType).toBe('phone');
  });

  it('types a three-digit integer price as numeric rather than postcode', () => {
    // `100` is valid postcode-shaped text; a column named price whose values
    // are all decimal numbers must stay numeric and keep numeric_diff.
    const records = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      title: `Product number ${i}`,
      price: String(100 + (i % 4) * 50),
    }));
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'price')!.semanticType).toBe('numeric');
    const { config } = autoConfigure(records);
    const price = config.comparisons.find((c: any) => c.field === 'price');
    expect(price?.scorerName).toBe('numeric_diff');
  });

  it('keeps a zip column postcode-shaped via its name match', () => {
    const records = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      name: `Person ${i}`,
      zip: String(10000 + (i % 5)),
    }));
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'zip')!.semanticType).toBe('postcode');
  });
});
