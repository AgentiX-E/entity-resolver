// Large-corpus auto-configuration: ranked top-k blocking, category comparisons
// and the retirement of the default term-frequency layer.

import { describe, it, expect } from 'vitest';
import { autoConfigure, detectFields } from '../../index.js';
import type { RawRecord } from '../../types/core.js';

const surnames: string[] = [];
const firsts: string[] = [];
for (let i = 0; i < 300; i++) {
  const a = String.fromCharCode(65 + (i % 26));
  const b = String.fromCharCode(65 + Math.floor(i / 26));
  surnames.push(`${a}${b}SON`);
  firsts.push(`${b}${a}LIA`);
}
// High-cardinality city column, mirroring a state-wide registration schema:
// one city per 5 voters keeps it a free-text/high-cardinality field rather
// than a category.
const cities: string[] = [];
for (let i = 0; i < 200; i++) {
  cities.push(
    `CITY${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`,
  );
}
const parties = ['DEM', 'REP', 'UNA', 'LIB'];
const counties = ['WAKE', 'DURHAM', 'ORANGE', 'CHATHAM'];
const regionNotes = [
  'some long repeated regional note value',
  'another long repeated regional note value',
  'third long repeated regional note value',
];

function person(i: number): RawRecord {
  return {
    last_name: surnames[i % surnames.length]!,
    first_name: firsts[i % firsts.length]!,
    middle_name: String.fromCharCode(65 + (i % 26)),
    res_street_address: `${100 + (i % 40)} MAPLE AVENUE`,
    res_city_desc: cities[(i * 7) % cities.length]!,
    zip_code: String(27600 + (i % 40)),
    full_phone_number: String(9195550000 + (i % 100)),
    birth_year: String(1950 + (i % 60)),
    party_cd: parties[i % parties.length]!,
    gender_code: i % 2 === 0 ? 'F' : 'M',
    county_desc: counties[i % counties.length]!,
    race_code: ['W', 'B', 'A', 'O'][i % 4]!,
    precinct_desc: `PRECINCT ${String(i % 200).padStart(3, '0')}`,
  };
}

const records: RawRecord[] = Array.from({ length: 1000 }, (_, i) => person(i));

describe('large-corpus blocking', () => {
  it('replaces deterministic name passes with one ranked top-k pass', () => {
    const { config } = autoConfigure(records);
    const passes = config.blocking.passes ?? [];
    expect(passes).toHaveLength(1);
    const [pass] = passes;
    expect(pass!.strategy).toBe('topk');
    expect(pass!.scoring).toBe('bm25');
    // No identifier column: the classic 20-neighbour list stays untouched.
    expect(pass!.topK).toBe(20);
    expect(pass!.digitTokens).toBe(true);
    expect(pass!.transforms).toEqual(['lowercase']);
    for (const field of [
      'last_name',
      'first_name',
      'middle_name',
      'res_street_address',
      'res_city_desc',
      'zip_code',
      'full_phone_number',
      'birth_year',
      'party_cd',
      'gender_code',
      'county_desc',
    ]) {
      expect(pass!.fields).toContain(field);
    }
    // No lossy Soundex or prefix pass survives on a corpus where it would
    // collapse into huge blocks; the ranked pass handles malformed names.
    expect(pass!.transforms).not.toContain('soundex');
    expect(passes.some((p) => p.transforms.some((t) => t.startsWith('substring')))).toBe(false);
  });

  it('scales the ranked-pass neighbour budget only for keyed catalogues', () => {
    // Budget: ceil(64,000 / records), floored at 20 and capped at 41, spent
    // only when a non-unique identifier column is compared.
    const catalogue = (n: number) =>
      Array.from({ length: n }, (_, i) => person(i)).map((r, i) => ({
        ...r,
        model_number: `ST2000NM${String(i % 40).padStart(4, '0')}`,
      }));
    expect(autoConfigure(catalogue(2000)).config.blocking.passes?.[0]?.topK).toBe(32);
    expect(autoConfigure(catalogue(1600)).config.blocking.passes?.[0]?.topK).toBe(40);
    expect(autoConfigure(catalogue(600)).config.blocking.passes?.[0]?.topK).toBe(41);
    expect(autoConfigure(catalogue(4000)).config.blocking.passes?.[0]?.topK).toBe(20);
    const large = Array.from({ length: 4000 }, (_, i) => person(i));
    expect(autoConfigure(large).config.blocking.passes?.[0]?.topK).toBe(20);
  });

  it('keeps uniquely-valued natural attributes in the ranked pass', () => {
    const catalogue = Array.from({ length: 600 }, (_, i) => ({
      id: `SKU-${i}`,
      name: `Acme Widget Model ${1000 + i} Deluxe Edition`,
      title: `Acme Widget Deluxe Catalogue Entry ${1000 + i}`,
      description: `A uniquely worded long description for widget number ${1000 + i} with details`,
    }));
    const { config, fields } = autoConfigure(catalogue);
    const pass = config.blocking.passes?.[0];
    expect(pass?.strategy).toBe('topk');
    expect(pass?.fields).toContain('name');
    expect(pass?.fields).toContain('title');
    expect(pass?.fields).toContain('description');
    expect(pass?.fields).not.toContain('id');
    expect(fields.find((f) => f.name === 'name')?.unique).toBe(true);
  });

  it('excludes unique identifiers, near-constant and mostly-empty columns', () => {
    const withExtras = records.map((r, i) => ({
      ...r,
      row_id: `ROW-${i}-${String(r.zip_code)}`,
      country_cd: 'US',
      rarely_filled: Number(r.birth_year) % 100 === 0 ? 'yes' : '',
      region_note: regionNotes[i % regionNotes.length]!,
    }));
    const { config } = autoConfigure(withExtras);
    const pass = config.blocking.passes?.[0];
    expect(pass!.fields).not.toContain('row_id');
    expect(pass!.fields).not.toContain('country_cd');
    expect(pass!.fields).not.toContain('rarely_filled');
  });
});

describe('categorical comparisons', () => {
  it('types short low-cardinality text codes as category', () => {
    const fields = detectFields(records);
    const byName = new Map(fields.map((f) => [f.name, f]));
    for (const name of ['party_cd', 'gender_code', 'county_desc', 'race_code']) {
      expect(byName.get(name)!.semanticType).toBe('category');
    }
    // High-cardinality text and near-constant columns stay as they were.
    expect(byName.get('res_street_address')!.semanticType).toBe('text');
    expect(byName.get('precinct_desc')!.semanticType).toBe('text');
  });

  it('compares every category column as exact beyond the former six-field cap', () => {
    const { config } = autoConfigure(records);
    const comparisons = config.comparisons;
    expect(comparisons.length).toBeGreaterThan(6);
    expect(comparisons.length).toBeLessThanOrEqual(10);
    for (const name of ['party_cd', 'gender_code', 'county_desc', 'race_code']) {
      const comparison = comparisons.find((c) => c.field === name);
      expect(comparison?.scorerName).toBe('exact');
    }
  });
});

describe('term-frequency default', () => {
  it('leaves tfFields unset so EM levels are not double-counted', () => {
    const withCompany = records.map((r) => ({
      ...r,
      company: ['ACME', 'GLOBEX'][Number(r.zip_code) % 2]!,
    }));
    const { config } = autoConfigure(withCompany);
    expect(config.tfFields).toBeUndefined();
  });
});

describe('graded postcode comparison', () => {
  it('grades a schema-named postcode with jaro_winkler', () => {
    const { config } = autoConfigure(records);
    const zip = config.comparisons.find((c) => c.field === 'zip_code');
    expect(zip?.scorerName).toBe('jaro_winkler');
  });

  it('keeps an exact comparison for a value-detected postcode column (a year)', () => {
    const { config, fields } = autoConfigure(records);
    const year = fields.find((f) => f.name === 'birth_year');
    expect(year?.semanticType).toBe('postcode');
    const comparison = config.comparisons.find((c) => c.field === 'birth_year');
    expect(comparison?.scorerName).toBe('exact');
  });
});
