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

  it('treats a brand column as a company-like field', () => {
    const fields = detectFields([
      { brand: 'Canon', title: 'Camera' },
      { brand: 'Nikon', title: 'Camera body' },
    ]);
    expect(fields.find((f) => f.name === 'brand')?.semanticType).toBe('company');
  });
});
