import { describe, expect, it } from 'vitest';
import { autoConfigure, detectFields } from '../../auto-config/detector.js';

/** Twenty distinct records from one column, each value unique per row. */
function column(field: string, values: readonly string[]): Record<string, string>[] {
  return values.map((value, i) => ({ [field]: value, _row: String(i) }));
}

describe('organization-name detection', () => {
  it('flags a name column whose values carry legal forms', () => {
    const records = column('name', [
      'Acme Inc',
      'Beta Corp',
      'Gamma Ltd',
      'Delta GmbH',
      'Epsilon Corporation',
      'Zeta Inc',
      'Eta Ltd',
      'Theta Corp',
      'Iota Inc',
      'Kappa Ltd',
    ]);
    const [field] = detectFields(records);
    expect(field?.semanticType).toBe('name');
    expect(field?.organization).toBe(true);
    const { config } = autoConfigure(records);
    expect(config.comparisons.find((c) => c.field === 'name')?.scorerName).toBe('org_ensemble');
  });

  it('leaves a person-name column on the raw ensemble', () => {
    const records = column('name', [
      'Alice Smith',
      'Bob Jones',
      'Carol White',
      'David Brown',
      'Eve Black',
      'Frank Green',
      'Grace Hall',
      'Heidi King',
      'Ivan Lee',
      'Judy Moore',
    ]);
    const [field] = detectFields(records);
    expect(field?.semanticType).toBe('name');
    expect(field?.organization).toBeUndefined();
    const { config } = autoConfigure(records);
    expect(config.comparisons.find((c) => c.field === 'name')?.scorerName).toBe('ensemble');
  });

  it('applies the organization scorer to a company-typed column with legal forms', () => {
    const records = column('company', [
      'Acme Inc',
      'Beta Corp',
      'Gamma Ltd',
      'Delta GmbH',
      'Epsilon Corporation',
    ]);
    const { config } = autoConfigure(records);
    expect(config.comparisons.find((c) => c.field === 'company')?.scorerName).toBe('org_ensemble');
  });
});

describe('credit-name fields', () => {
  it('types artist as a name field and compares it', () => {
    const records = column('artist', [
      'John B',
      'Psychosis',
      'Lypid',
      'Petalpusher',
      'Sight Beyond',
      'Inner Sense',
    ]);
    const [field] = detectFields(records);
    expect(field?.semanticType).toBe('name');
    const { config } = autoConfigure(records);
    const cmp = config.comparisons.find((c) => c.field === 'artist');
    expect(cmp?.scorerName).toBe('ensemble');
  });
});

describe('catalogue code and quantity names', () => {
  it('types model_number as an identifier compared exactly', () => {
    const records = [
      { model_number: 'ST2000NM003300', price: '10' },
      { model_number: 'ST2000NM003300', price: '11' },
      { model_number: 'ST3400755SS00', price: '12' },
      { model_number: 'ST3400755SS00', price: '13' },
      { model_number: 'MZ76Q2T0BWA00', price: '14' },
      { model_number: 'MZ76Q2T0BWA00', price: '15' },
      { model_number: 'WDS500G2B0A00', price: '16' },
      { model_number: 'WDS500G2B0A00', price: '17' },
    ];
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'model_number')?.semanticType).toBe('identifier');
    const { config } = autoConfigure(records);
    expect(config.comparisons.find((c) => c.field === 'model_number')?.scorerName).toBe('exact');
  });

  it('keeps unit-suffixed quantity columns numeric even with integer values', () => {
    const records = [
      { storage_gb: '512', read_speed_mb_s: '5000' },
      { storage_gb: '1024', read_speed_mb_s: '550' },
      { storage_gb: '2000', read_speed_mb_s: '560' },
      { storage_gb: '512', read_speed_mb_s: '4400' },
      { storage_gb: '1024', read_speed_mb_s: '5000' },
      { storage_gb: '2000', read_speed_mb_s: '550' },
    ];
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'storage_gb')?.semanticType).toBe('numeric');
    expect(fields.find((f) => f.name === 'read_speed_mb_s')?.semanticType).toBe('numeric');
    const { config } = autoConfigure(records);
    expect(config.comparisons.find((c) => c.field === 'storage_gb')?.scorerName).toBe(
      'numeric_diff',
    );
  });
});

describe('stringified list fields', () => {
  it('marks bracket-list columns multi-valued and compares them with token_sort', () => {
    const records = Array.from({ length: 8 }, (_, i) => ({
      tracks: `['Track Number One ${i} Extended Version', 'Track Number Two', 'Track Number Three']`,
      name: `Album ${i}`,
    }));
    const fields = detectFields(records);
    const tracks = fields.find((f) => f.name === 'tracks');
    expect(tracks?.multiValue).toBe(true);
    const { config } = autoConfigure(records);
    const cmp = config.comparisons.find((c) => c.field === 'tracks');
    expect(cmp?.scorerName).toBe('token_sort');
  });
});
