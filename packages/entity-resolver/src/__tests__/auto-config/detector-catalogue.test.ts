/**
 * Auto-configuration on catalogue schemas.
 *
 * The music and retail catalogues name their fields after the thing being sold
 * (`Song_Name`, `Album_Name`, `modelno`, `brand`) and format their dates as
 * `31-Mar-15` / `September 16 , 2014`. Before these patterns, a 62,830-record
 * music linkage got a configuration with no title comparison at all, a date
 * column classified as a postcode, and a surrogate `id` compared with a
 * q-gram measure. Each test pins one of those detections.
 */
import { describe, it, expect } from 'vitest';
import { autoConfigure, detectFields } from '../../auto-config/detector.js';

const MUSIC = [
  {
    id: 'L0',
    Song_Name: 'Runaway Train',
    Artist_Name: 'Cam',
    Album_Name: 'Welcome to Cam Country - EP',
    Released: '31-Mar-15',
  },
  {
    id: 'L1',
    Song_Name: 'Saxophone Stomp',
    Artist_Name: 'Rusko',
    Album_Name: 'Volume 2',
    Released: 'September 16 , 2014',
  },
  {
    id: 'L2',
    Song_Name: 'Saxophone Stomp',
    Artist_Name: 'Rusko',
    Album_Name: 'Volume 2',
    Released: 'September 16 , 2014',
  },
];

describe('catalogue field detection', () => {
  it('classifies song and album titles as product fields', () => {
    const fields = detectFields(MUSIC);
    const byName = Object.fromEntries(fields.map((f) => [f.name, f.semanticType]));
    expect(byName.Song_Name).toBe('product');
    expect(byName.Album_Name).toBe('product');
    expect(byName.Artist_Name).toBe('name');
  });

  it('recognises day-month-name and month-name dates before postcode', () => {
    const fields = detectFields(MUSIC);
    const released = fields.find((f) => f.name === 'Released');
    expect(released?.semanticType).toBe('date');
  });

  it('marks a column whose values are all distinct as unique', () => {
    const fields = detectFields(MUSIC);
    expect(fields.find((f) => f.name === 'id')?.unique).toBe(true);
    expect(fields.find((f) => f.name === 'Song_Name')?.unique).toBe(false);
  });

  it('compares the catalogue titles and artist but not the surrogate id', () => {
    const { config } = autoConfigure(MUSIC);
    const compared = config.comparisons.map((c) => c.field);
    expect(compared).toContain('Song_Name');
    expect(compared).toContain('Artist_Name');
    expect(compared).toContain('Album_Name');
    expect(compared).not.toContain('id');
  });

  it('keeps a repeating identifier in the comparisons', () => {
    const records = [
      { code: 'A1', title: 'widget' },
      { code: 'A1', title: 'widget deluxe' },
      { code: 'B2', title: 'gadget' },
    ];
    const { config } = autoConfigure(records);
    expect(config.comparisons.map((c) => c.field)).toContain('code');
  });

  it('types a long digit-bearing name column as a product title', () => {
    const fields = detectFields([
      { name: 'Sony Turntable - PSLX350H', price: '120' },
      { name: 'Canon PowerShot - SD500', price: '220' },
      { name: 'Bose Speaker System - AM53BK', price: '320' },
      { name: 'KitchenAid Roller - KPRA', price: '420' },
    ]);
    expect(fields.find((f) => f.name === 'name')?.semanticType).toBe('product');
  });

  it('does not retype short or digit-free person names as products', () => {
    const fields = detectFields([
      { name: 'John Smith', age: '30' },
      { name: 'Mary Jane Watson', age: '41' },
      { name: 'Robert Downey Junior', age: '55' },
    ]);
    expect(fields.find((f) => f.name === 'name')?.semanticType).toBe('name');
  });

  it('adds a digit-token comparison for model-coded product titles', () => {
    const records = [
      { title: 'Weber Performer 22-1/2 Charcoal Grill - 841001', price: '299' },
      { title: 'Weber Performer 22-1/2 Charcoal Grill - 848001', price: '319' },
      { title: 'Sony CDP-CE375 5 Disc CD Player Changer', price: '149' },
    ];
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'title')?.modelCoded).toBe(true);
    const { config } = autoConfigure(records);
    const names = config.comparisons.map((c) => c.name ?? c.field);
    expect(names).toContain('title');
    expect(names).toContain('title_digits');
    const digits = config.comparisons.find((c) => c.name === 'title_digits');
    expect(digits?.scorerName).toBe('digit_token_set');
    expect(digits?.field).toBe('title');
  });

  it('leaves a digit-free product title with a single comparison', () => {
    const records = [
      { title: 'blue ceramic coffee mug', price: '12' },
      { title: 'green ceramic tea cup', price: '14' },
      { title: 'red stoneware dinner plate', price: '18' },
    ];
    const fields = detectFields(records);
    expect(fields.find((f) => f.name === 'title')?.modelCoded).toBeUndefined();
    const { config } = autoConfigure(records);
    expect(config.comparisons.map((c) => c.name ?? c.field)).not.toContain('title_digits');
  });

  it('treats a brand column as a company-like field', () => {
    const fields = detectFields([
      { brand: 'Canon', title: 'Camera' },
      { brand: 'Nikon', title: 'Camera body' },
    ]);
    expect(fields.find((f) => f.name === 'brand')?.semanticType).toBe('company');
  });
});
