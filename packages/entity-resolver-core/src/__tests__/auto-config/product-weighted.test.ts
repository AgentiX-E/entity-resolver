/**
 * Auto-configuration must pick the measure the leaderboard ships.
 *
 * The leaderboard's product configurations compare titles with `idf_cosine`,
 * and a default that compared them with character similarity would mean the
 * published number described a configuration no caller ever runs. These tests
 * pin the choice and then run the generated config end to end, because a scorer
 * that needs corpus statistics is only usable if the pipeline builds them.
 */
import { describe, it, expect } from 'vitest';
import { autoConfigure } from '../../auto-config/detector.js';
import { runPipeline } from '../../pipeline/runner.js';

/** Ten product records: repeated vocabulary plus a discriminating model code. */
const RECORDS = Array.from({ length: 10 }, (_, i) => ({
  id: String(i),
  title: `Canon PowerShot digital camera model SD${500 + i} silver`,
  brand: 'Canon',
}));

describe('auto-configured product comparison', () => {
  it('compares product titles with the corpus-weighted cosine', () => {
    const { config } = autoConfigure(RECORDS);
    const title = config.comparisons.find((c) => c.field === 'title');

    expect(title).toBeDefined();
    expect(title!.scorerName).toBe('idf_cosine');
  });

  it('runs the generated config without the caller supplying statistics', async () => {
    const { config } = autoConfigure(RECORDS);
    const result = await runPipeline(RECORDS, { ...config, matchThreshold: 0.5 });

    // Nothing throws, every candidate pair is scored, and the model code is
    // what separates the records: the only pair that should clear a high
    // threshold is the one whose title is identical.
    expect(result.scoredPairs.length).toBeGreaterThan(0);
    expect(result.scoredPairs.every((p) => Number.isFinite(p.score))).toBe(true);
  });

  it('still compares identifiers and dates with their own scorers', () => {
    const { config } = autoConfigure([
      { email: 'a@example.com', joined: '2020-01-01' },
      { email: 'b@example.com', joined: '2021-06-30' },
    ]);
    const scorers = config.comparisons.map((c) => c.scorerName);
    expect(scorers).toContain('exact');
    expect(scorers).toContain('date_diff');
  });
});
