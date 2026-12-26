/**
 * OpenSanctions Pairs board: entity projection, pair parsing, report rendering
 * and the zero-config pairwise scoring path on a synthetic sample.
 */
import { describe, expect, it } from 'vitest';
import {
  OPEN_SANCTIONS_DATASET,
  OS_PUBLISHED_BASELINES,
  parseOpenSanctionsPairs,
  projectOpenSanctionsEntity,
  renderOpenSanctionsMarkdown,
  scoreOpenSanctionsPairs,
} from '../suites/opensanctions.js';

describe('OpenSanctions Pairs board registry', () => {
  it('pins the Hugging Face dataset and records the published baselines', () => {
    expect(OPEN_SANCTIONS_DATASET).toBe('sanctions-er-anon/opensanctions_pairs');
    expect(OS_PUBLISHED_BASELINES.length).toBeGreaterThanOrEqual(6);
    const rule = OS_PUBLISHED_BASELINES.find((row) => !row.usesLLM);
    expect(rule?.name).toContain('nomenklatura');
    expect(rule?.f1).toBeCloseTo(0.858, 3);
    for (const row of OS_PUBLISHED_BASELINES) {
      expect(row.f1).toBeGreaterThan(0.5);
      expect(row.f1).toBeLessThanOrEqual(1);
    }
  });
});

describe('projectOpenSanctionsEntity', () => {
  it('merges name and alias into a bracket-list and joins other arrays', () => {
    const record = projectOpenSanctionsEntity({
      caption: 'ignored when a name exists',
      properties: {
        name: ['John Smith'],
        alias: ['J. Smith', 'Johnny Smith'],
        birthDate: ['1970-01-02'],
        nationality: ['us', 'gb'],
        topics: ['sanction'],
      },
    });
    expect(record.name).toBe("['John Smith', 'J. Smith', 'Johnny Smith']");
    expect(record.birthDate).toBe('1970-01-02');
    expect(record.nationality).toBe('us | gb');
    expect(record.topics).toBe('sanction');
  });

  it('falls back to caption, escapes quotes and drops empty values', () => {
    const record = projectOpenSanctionsEntity({
      caption: "O'Connor Holdings",
      properties: { alias: [], note: ['', null, undefined] as unknown[] },
    });
    expect(record.name).toBe("['O\\'Connor Holdings']");
    expect(record.note).toBeUndefined();
  });

  it('accepts scalar property values and misses name when nothing supplies one', () => {
    const record = projectOpenSanctionsEntity({ properties: { registrationNumber: 12345 } });
    expect(record.name).toBeUndefined();
    expect(record.registrationNumber).toBe('12345');
  });
});

describe('parseOpenSanctionsPairs', () => {
  it('keeps positive and negative rows and skips unsure or malformed lines', () => {
    const text = [
      JSON.stringify({
        left: { properties: { name: ['A'] } },
        right: { properties: { name: ['A'] } },
        judgement: 'positive',
      }),
      '',
      JSON.stringify({
        left: { properties: { name: ['B'] } },
        right: { properties: { name: ['C'] } },
        judgement: 'negative',
      }),
      JSON.stringify({ left: {}, right: {}, judgement: 'unsure' }),
      JSON.stringify({ judgement: 'positive' }),
    ].join('\n');
    const pairs = parseOpenSanctionsPairs(text);
    expect(pairs).toHaveLength(2);
    expect(pairs.map((pair) => pair.judgement)).toStrictEqual(['positive', 'negative']);
  });
});

describe('scoreOpenSanctionsPairs', () => {
  const pairs = [
    {
      left: { name: "['John Smith']", birthDate: '1970-01-02', nationality: 'us' },
      right: { name: "['John Smith']", birthDate: '1970-01-02', nationality: 'us' },
      positive: true,
    },
    {
      left: { name: "['Mary Jones']", birthDate: '1981-03-04', nationality: 'us' },
      right: { name: "['Mary Jones']", birthDate: '1981-03-04', nationality: 'us' },
      positive: true,
    },
    {
      left: { name: "['Acme Corp']", registrationNumber: '111' },
      right: { name: "['Globex Ltd']", registrationNumber: '222' },
      positive: false,
    },
    {
      left: { name: "['Ivan Petrov']", birthDate: '1980-05-05', nationality: 'ru' },
      right: { name: "['Ivan Petrov']", birthDate: '1979-05-05', nationality: 'ru' },
      positive: false,
    },
  ];

  it('scores a synthetic sample with finite rankings and zero tokens', async () => {
    const reading = await scoreOpenSanctionsPairs(pairs, { randomPairs: 200 });
    expect(reading.pairs).toBe(4);
    expect(reading.positives).toBe(2);
    expect(reading.comparisons.some((name) => name.startsWith('name:'))).toBe(true);
    expect(reading.lambda).toBeGreaterThan(0);
    expect(reading.lambda).toBeLessThan(1);
    for (const value of [
      reading.bestF1,
      reading.bestPrecision,
      reading.bestRecall,
      reading.f1AtHalf,
      reading.precisionAtHalf,
      reading.recallAtHalf,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(reading.bestF1).toBeGreaterThanOrEqual(reading.f1AtHalf);
  });

  it('renders the markdown reading with the published baselines', async () => {
    const reading = await scoreOpenSanctionsPairs(pairs, { randomPairs: 200 });
    const markdown = renderOpenSanctionsMarkdown({ ...reading, sample: 'synthetic-4' });
    expect(markdown).toContain('Sample: synthetic-4');
    expect(markdown).toContain('| Best operating point (weight bits) |');
    expect(markdown).toContain('gpt-5.2-pro');
    expect(markdown).toContain('nomenklatura RegressionV1');
  });
});
