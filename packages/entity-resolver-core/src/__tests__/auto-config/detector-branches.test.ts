/**
 * Detector branches that only real, messy columns reach: values that contradict
 * a specific field name, long free-text cells with and without delimiters, and
 * columns whose values repeat so often that the scorer has to be downgraded.
 */
import { describe, it, expect } from 'vitest';
import { autoConfigure, detectFields } from '../../auto-config/detector.js';

function column(name: string, values: readonly string[]): Record<string, unknown>[] {
  return values.map((v) => ({ [name]: v }));
}

/** Repeat `values` until `count` records exist.
 *
 *  Repetition matters: a column with one distinct value per record trips the
 *  near-unique cardinality guard, which reclassifies phone/postcode/address
 *  columns as identifiers and hides the branch under test. */
function repeated(name: string, values: readonly string[], count = 40): Record<string, unknown>[] {
  return Array.from({ length: count }, (_, i) => ({ [name]: values[i % values.length] }));
}

describe('blank columns', () => {
  it('classifies a column of empty cells as text without statistics', () => {
    const [field] = detectFields(column('note', ['', '', '']));
    expect(field?.semanticType).toBe('text');
    expect(field?.isNumeric).toBe(false);
    expect(field?.avgLength).toBe(0);
    expect(field?.nullRatio).toBe(1);
  });
});

describe('specific field names that contradict their values', () => {
  it('keeps the name-based phone type when values look like emails', () => {
    const records = repeated('phone', [
      'ann@example.com',
      'bob@example.com',
      'cara@example.com',
      'dan@example.com',
      'eve@example.com',
    ]);
    expect(detectFields(records)[0]?.semanticType).toBe('phone');
  });

  it('keeps the name-based email type when values look like phone numbers', () => {
    const records = repeated('email', [
      '+1 555 0100',
      '+1 555 0101',
      '+1 555 0102',
      '+1 555 0103',
      '+1 555 0104',
    ]);
    expect(detectFields(records)[0]?.semanticType).toBe('email');
  });

  it('keeps the name-based date type when values look numeric', () => {
    const records = column('birth_date', ['1', '2', '3', '4', '5']);
    expect(detectFields(records)[0]?.semanticType).toBe('date');
  });

  it('keeps the name-based postcode type when values look like emails', () => {
    const records = repeated('postcode', ['a@x.com', 'b@x.com', 'c@x.com', 'd@x.com', 'e@x.com']);
    expect(detectFields(records)[0]?.semanticType).toBe('postcode');
  });
});

describe('free-text columns', () => {
  it('marks a long delimited column as multi-valued and scores it with token_sort', () => {
    const long = 'Smith, John; 12 Main Street; Springfield, IL 62704, USA';
    const records = column('name', [long, long, long, long, long]);
    const [field] = detectFields(records);
    expect(field?.multiValue).toBe(true);

    const { config } = autoConfigure(records);
    const comparison = config.comparisons.find((c) => c.field === 'name');
    // Five identical values give a cardinality ratio below 0.5, so the
    // multi-value token_sort scorer is downgraded to jaro_winkler.
    expect(comparison?.scorerName).toBe('jaro_winkler');
  });

  it('leaves a long column without delimiters as a single value', () => {
    const long = 'a very long description of the same customer record kept as prose';
    const records = column('note', [long, long, long, long, long]);
    const [field] = detectFields(records);
    expect(field?.multiValue).toBeUndefined();
  });
});

describe('blocking strategies', () => {
  it('adds a soundex pass for a product-title column', () => {
    const records = Array.from({ length: 6 }, (_, i) => ({
      title: `Acme Widget ${String.fromCharCode(65 + i)}`,
      price: ['10.00', '11.00', '12.00', '13.00', '14.00', '15.00'][i],
    }));
    const { config } = autoConfigure(records);
    const productPass = config.blocking.passes?.find(
      (p) => p.fields.includes('title') && p.transforms.includes('soundex'),
    );
    expect(productPass).toBeDefined();
  });

  it('adds a strip-only pass for a date column', () => {
    const records = Array.from({ length: 6 }, (_, i) => ({
      signup_date: `2024-01-0${i + 1}`,
      email: `user${i}@example.com`,
    }));
    const { config } = autoConfigure(records);
    const datePass = config.blocking.passes?.find(
      (p) => p.fields.includes('signup_date') && p.transforms.join(',') === 'strip',
    );
    expect(datePass).toBeDefined();
  });
});

describe('address scorer selection', () => {
  it('keeps token_sort for an address column with many distinct values', () => {
    // 20 distinct addresses over 40 records: the cardinality ratio stays below
    // the near-unique guard, so the address type survives into the scorer map.
    const records = Array.from({ length: 40 }, (_, i) => ({
      address: `${(i % 20) + 1} Main Street Springfield`,
    }));
    const { config } = autoConfigure(records);
    const comparison = config.comparisons.find((c) => c.field === 'address');
    expect(comparison?.scorerName).toBe('token_sort');
  });
});
