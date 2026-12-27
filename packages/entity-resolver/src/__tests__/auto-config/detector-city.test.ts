// City comparison generation: a place-name column carries a second ensemble
// comparison, while two-letter subdivision codes stay on edit distance alone.
import { describe, it, expect } from 'vitest';
import { autoConfigure } from '../../index.js';

const cityRecords = [
  { company: 'Northwind Traders', city: 'New York', state: 'NY', industry: 'Retail' },
  { company: 'Contoso Books', city: 'Los Angeles', state: 'CA', industry: 'Media' },
  { company: 'Fabrikam Tools', city: 'Chicago', state: 'IL', industry: 'Hardware' },
  { company: 'Adventure Works', city: 'Houston', state: 'TX', industry: 'Outdoors' },
  { company: 'Wingtip Toys', city: 'New York', state: 'NY', industry: 'Toys' },
  { company: 'Litware Labs', city: 'Los Angeles', state: 'CA', industry: 'Labs' },
  { company: 'Proseware', city: 'Chicago', state: 'IL', industry: 'Software' },
  { company: 'VanArsdel Supply', city: 'Houston', state: 'TX', industry: 'Supply' },
];

describe('city comparison selection', () => {
  it('adds an ensemble comparison beside levenshtein for a place-name column', () => {
    const result = autoConfigure(cityRecords);
    const city = result.config.comparisons.filter((c) => c.field === 'city');
    expect(city.map((c) => c.scorerName)).toStrictEqual(['levenshtein', 'ensemble']);
    expect(city[1]!.name).toBe('city_ensemble');
    expect(city[1]!.levels.map((l) => l.label)).toStrictEqual([
      'exact_match',
      'strong_match',
      'moderate_match',
      'weak_match',
    ]);
    // The second comparison shares the field thresholds of the base one.
    expect(city[1]!.levels[0]!.threshold).toBe(city[0]!.levels[0]!.threshold);
  });

  it('keeps two-character subdivision codes on the single edit-distance comparison', () => {
    const result = autoConfigure(cityRecords);
    const state = result.config.comparisons.filter((c) => c.field === 'state');
    expect(state).toHaveLength(1);
    expect(state[0]!.scorerName).toBe('levenshtein');
  });
});
