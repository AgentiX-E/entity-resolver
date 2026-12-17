/**
 * Term-frequency correction.
 *
 * The correction is evidence, so it is added to the log-odds weight — not
 * multiplied into the probability, which is what this code used to do: four
 * enabled fields at 0.4 turned a 0.99 match into 0.025 and a user with a fixed
 * threshold saw a confident match vanish. These tests pin the arithmetic, so a
 * future change to the formula has to change them deliberately.
 */
import { describe, it, expect } from 'vitest';
import {
  buildTermFrequencies,
  computeTermFrequencyCorrection,
  TFAdjustmentLookup,
} from '../../fellegi-sunter/tf-adjust.js';
import { runPipeline, type PipelineConfig } from '../../pipeline/runner.js';

const CONFIG: PipelineConfig = {
  comparisons: [
    {
      field: 'surname',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.99 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  blocking: { passes: [{ fields: ['surname'], transforms: ['lowercase'] }] },
  matchThreshold: 0.5,
};

/** Three records share the value, two are unique: mean frequency is 5/3. */
const CORPUS = [
  { surname: 'smith' },
  { surname: 'smith' },
  { surname: 'smith' },
  { surname: 'uniqua' },
  { surname: 'uniqub' },
];

describe('computeTermFrequencyCorrection', () => {
  it('earns nothing for a value at the field average', () => {
    expect(computeTermFrequencyCorrection(4, 4, 4)).toBe(0);
  });

  it('costs evidence when the value is more common than average', () => {
    // df 8 against a mean of 4 is four times the coincidence, i.e. 2 bits.
    expect(computeTermFrequencyCorrection(8, 8, 4)).toBeCloseTo(-2, 10);
  });

  it('earns evidence when the value is rarer than average', () => {
    expect(computeTermFrequencyCorrection(1, 1, 4)).toBeCloseTo(4, 10);
  });

  it('reads the two sides separately', () => {
    // A value common on the left and rare on the right is neither.
    expect(computeTermFrequencyCorrection(16, 1, 4)).toBeCloseTo(0, 10);
  });

  it('treats an unseen value as frequency one instead of dividing by zero', () => {
    expect(Number.isFinite(computeTermFrequencyCorrection(0, 0, 4))).toBe(true);
  });

  it('is inert when the field was never profiled', () => {
    expect(computeTermFrequencyCorrection(3, 3, 0)).toBe(0);
  });
});

describe('TFAdjustmentLookup', () => {
  it('reports document frequencies and the field mean', () => {
    const lookup = new TFAdjustmentLookup(buildTermFrequencies(CORPUS, ['surname']));

    expect(lookup.getFrequency('surname', 'smith')).toBe(3);
    expect(lookup.getFrequency('surname', 'nobody')).toBe(0);
    expect(lookup.meanFrequency('surname')).toBeCloseTo(5 / 3, 10);
    expect(lookup.meanFrequency('unprofiled')).toBe(0);
  });

  it('normalises case and padding before looking up', () => {
    const lookup = new TFAdjustmentLookup(buildTermFrequencies(CORPUS, ['surname']));

    expect(lookup.getFrequency('surname', '  SMITH ')).toBe(3);
  });
});

describe('runPipeline — correction is arithmetic on the weight', () => {
  it('adds exactly the correction for an agreed common value', async () => {
    const without = await runPipeline(CORPUS, { ...CONFIG, tfFields: [] });
    const withTf = await runPipeline(CORPUS, { ...CONFIG, tfFields: ['surname'] });

    const pair = (result: {
      scoredPairs: readonly { leftId: number; rightId: number; weight?: number }[];
    }) => result.scoredPairs.find((p) => p.leftId === 0 && p.rightId === 1)!;

    // `smith` occurs three times in five records; the mean is 5/3.
    const expected = computeTermFrequencyCorrection(3, 3, 5 / 3);
    expect(pair(withTf).weight! - pair(without).weight!).toBeCloseTo(expected, 10);
  });

  it('leaves a pair that agrees on nothing untouched', async () => {
    // Four distinct surnames, one shared blocking key: every pair is a
    // candidate and every pair disagrees, so no field earns anything.
    const corpus = [
      { surname: 'smith', grp: 'x' },
      { surname: 'jones', grp: 'x' },
      { surname: 'uniqua', grp: 'x' },
      { surname: 'uniqub', grp: 'x' },
    ];
    const blocking = { passes: [{ fields: ['grp'], transforms: [] }] };
    const without = await runPipeline(corpus, { ...CONFIG, blocking, tfFields: [] });
    const withTf = await runPipeline(corpus, { ...CONFIG, blocking, tfFields: ['surname'] });

    for (const pair of without.scoredPairs) {
      const other = withTf.scoredPairs.find(
        (p) => p.leftId === pair.leftId && p.rightId === pair.rightId,
      )!;
      expect(other.weight).toBeCloseTo(pair.weight!, 10);
    }
  });

  it('cannot bury a match below a threshold it already cleared', async () => {
    // The old implementation multiplied the probability by a factor below one
    // once per field, so a match could be pushed under any fixed threshold.
    const corpus = [
      { surname: 'smith' },
      { surname: 'smith' },
      { surname: 'smith' },
      { surname: 'smith' },
      { surname: 'smith' },
    ];
    const config: PipelineConfig = { ...CONFIG, tfFields: ['surname'] };

    const result = await runPipeline(corpus, config);

    for (const pair of result.scoredPairs) {
      expect(pair.probability).toBeGreaterThan(0.5);
    }
  });
});
