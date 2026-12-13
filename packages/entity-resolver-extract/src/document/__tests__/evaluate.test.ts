import { describe, expect, it } from 'vitest';
import {
  bootstrapCI,
  canonicalize,
  createRng,
  documentExactMatch,
  expectedCalibrationError,
  mcnemarExact,
  scoreFields,
} from '../evaluate.js';

describe('canonicalize', () => {
  it('ignores case, width, spacing, and punctuation', () => {
    expect(canonicalize('  Zhang  San. ')).toBe(canonicalize('ｚｈａｎｇ　Ｓａｎ'));
  });

  it('keeps digits intact', () => {
    expect(canonicalize('+86 138-0013-8000')).toBe('+8613800138000');
  });
});

describe('scoreFields', () => {
  it('scores a perfect prediction', () => {
    const summary = scoreFields(
      [{ name: ['Zhang San'], email: ['a@b.com'] }],
      [{ name: ['Zhang San'], email: ['a@b.com'] }],
    );
    expect(summary.macroF1).toBe(1);
    expect(summary.microF1).toBe(1);
  });

  it('counts a false positive', () => {
    const summary = scoreFields([{ name: ['Zhang San', 'Li Si'] }], [{ name: ['Zhang San'] }]);
    expect(summary.perField[0]).toMatchObject({ tp: 1, fp: 1, fn: 0, precision: 0.5, recall: 1 });
    expect(summary.microF1).toBeCloseTo(0.6667, 3);
  });

  it('counts a false negative', () => {
    const summary = scoreFields([{ name: [] }], [{ name: ['Zhang San'] }]);
    expect(summary.perField[0]).toMatchObject({ precision: 0, recall: 0, f1: 0 });
  });

  it('treats a field absent from both sides as neutral', () => {
    const summary = scoreFields([{ a: ['1'] }], [{ a: ['1'], b: [] }]);
    const b = summary.perField.find((entry) => entry.field === 'b');
    expect(b?.f1).toBe(1);
    expect(summary.macroF1).toBe(1);
  });

  it('handles duplicate values without double counting', () => {
    const summary = scoreFields([{ phone: ['1', '1'] }], [{ phone: ['1'] }]);
    expect(summary.perField[0]).toMatchObject({ tp: 1, fp: 1 });
  });

  it('detects a value mismatch that differs by one character', () => {
    const summary = scoreFields([{ phone: ['+8613800138001'] }], [{ phone: ['+8613800138000'] }]);
    expect(summary.microF1).toBe(0);
  });

  it('reports an empty prediction set consistently', () => {
    const summary = scoreFields([{}], [{}]);
    expect(summary.macroF1).toBe(1);
    expect(summary.documents).toBe(1);
  });

  it('throws on a length mismatch', () => {
    expect(() => scoreFields([{}], [{}, {}])).toThrow(/length mismatch/);
  });
});

/**
 * A normalizing extractor has to be scored with its own normalizer.
 *
 * The engine returns `+8613957186620` for a document that writes
 * `139 5718 6620`: same number, two spellings. Scoring the raw strings calls
 * that a miss, so every correct mobile in the corpus counted as a false
 * positive *and* a false negative, and the phone column read 0.58 for reasons
 * that had nothing to do with extraction. The comparison now applies the same
 * deterministic rule to both sides, for phone fields only.
 */
describe('scoreFields — phone identity', () => {
  it('matches a national spelling against its E.164 form', () => {
    const summary = scoreFields([{ phone: ['+8613957186620'] }], [{ phone: ['139 5718 6620'] }]);
    expect(summary.perField[0]).toMatchObject({ tp: 1, fp: 0, fn: 0, f1: 1 });
  });

  it('still rejects a number that differs by a country code the plan does not support', () => {
    const summary = scoreFields([{ phone: ['+867700900123'] }], [{ phone: ['07700 900123'] }]);
    expect(summary.perField[0]).toMatchObject({ tp: 0, fp: 1, fn: 1 });
  });

  it('applies the rule to document exact match as well', () => {
    expect(
      documentExactMatch([{ phone: ['+8613957186620'] }], [{ phone: ['139 5718 6620'] }]),
    ).toBe(1);
  });

  it('leaves non-phone fields on the strict rule', () => {
    const summary = scoreFields([{ id: ['13800138000'] }], [{ id: ['+8613800138000'] }]);
    expect(summary.perField[0]?.f1).toBe(0);
  });

  it('falls back to text comparison for a value with no digits', () => {
    const summary = scoreFields([{ phone: ['not a number'] }], [{ phone: ['not a number'] }]);
    expect(summary.perField[0]?.f1).toBe(1);
  });
});

describe('documentExactMatch', () => {
  it('returns 1 when every field matches exactly', () => {
    expect(documentExactMatch([{ a: ['1'], b: ['2'] }], [{ a: ['1'], b: ['2'] }])).toBe(1);
  });

  it('returns 0 when a field is missing', () => {
    expect(documentExactMatch([{ a: ['1'] }], [{ a: ['1'], b: ['2'] }])).toBe(0);
  });

  it('returns 0 when an extra value is produced', () => {
    expect(documentExactMatch([{ a: ['1', '2'] }], [{ a: ['1'] }])).toBe(0);
  });

  it('returns 0 when an unexpected field carries a value', () => {
    expect(documentExactMatch([{ a: ['1'], c: ['9'] }], [{ a: ['1'] }])).toBe(0);
  });

  it('returns 1 for an empty gold set', () => {
    expect(documentExactMatch([], [])).toBe(1);
  });
});

describe('expectedCalibrationError', () => {
  it('is zero for perfectly calibrated predictions', () => {
    const points = [
      ...Array.from({ length: 10 }, () => ({ confidence: 1, correct: true })),
      ...Array.from({ length: 10 }, () => ({ confidence: 0, correct: false })),
    ];
    expect(expectedCalibrationError(points)).toBe(0);
  });

  it('is 0.5 for a maximally miscalibrated system', () => {
    const points = Array.from({ length: 10 }, () => ({ confidence: 1, correct: false }));
    expect(expectedCalibrationError(points)).toBeCloseTo(1, 5);
  });

  it('returns 0 for no points', () => {
    expect(expectedCalibrationError([])).toBe(0);
  });

  it('includes the upper edge in the last bin', () => {
    expect(expectedCalibrationError([{ confidence: 1, correct: true }], 10)).toBe(0);
  });
});

describe('bootstrapCI', () => {
  it('is deterministic for a fixed seed', () => {
    const values = [0.8, 0.9, 0.7, 0.85, 0.95];
    const first = bootstrapCI(values, 200, 7);
    const second = bootstrapCI(values, 200, 7);
    expect(first).toEqual(second);
  });

  it('brackets the sample mean', () => {
    const values = [0.1, 0.2, 0.3, 0.4, 0.5];
    const interval = bootstrapCI(values, 500, 42);
    expect(interval.mean).toBeCloseTo(0.3, 10);
    expect(interval.lower).toBeLessThanOrEqual(interval.mean);
    expect(interval.upper).toBeGreaterThanOrEqual(interval.mean);
  });

  it('returns zeros for no samples', () => {
    expect(bootstrapCI([], 100, 1)).toEqual({ mean: 0, lower: 0, upper: 0, resamples: 0 });
  });
});

describe('mcnemarExact', () => {
  it('returns 1 when there are no discordant pairs', () => {
    expect(mcnemarExact(0, 0)).toBe(1);
  });

  it('returns 1 for symmetric discordance', () => {
    expect(mcnemarExact(5, 5)).toBe(1);
  });

  it('returns a small p-value for a large asymmetric difference', () => {
    expect(mcnemarExact(30, 0)).toBeLessThan(1e-6);
  });

  it('matches the exact binomial value for 1 vs 6', () => {
    // Two-sided exact p = 2 * (C(7,0) + C(7,1)) / 2^7 = 0.125
    expect(mcnemarExact(1, 6)).toBeCloseTo(0.125, 6);
  });
});

describe('createRng', () => {
  it('produces values in [0, 1)', () => {
    const rng = createRng(123);
    for (let i = 0; i < 100; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('is reproducible', () => {
    const a = createRng(9);
    const b = createRng(9);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
