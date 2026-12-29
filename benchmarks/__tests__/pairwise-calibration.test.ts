// Tests for per-pair threshold calibration: the F1 grid and its tie-break,
// neutral handling, report parsing (stored per-pair scores are required),
// the validation-to-test transfer and the CLI option parsing.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  bestThreshold,
  calibratePairwiseThresholds,
  calibrationOptionsFromArgs,
  confusionFromScores,
  loadNamedReport,
  parsePairwiseReport,
  renderPairwiseCalibrationMarkdown,
  reportLabel,
  CALIBRATION_THRESHOLD_GRID,
} from '../lib/pairwise-calibration.js';
import { confusionAt, type PairwiseScoreRow } from '../lib/pairwise-decision-arm.js';

const row = (score: number, positive: boolean, neutral = false): PairwiseScoreRow => ({
  score,
  positive,
  neutral,
});

function stored(dataset: string, promptStyle: string, scores: readonly PairwiseScoreRow[]): string {
  return JSON.stringify({
    dataset,
    promptStyle,
    provider: 'deepseek',
    model: 'deepseek-chat',
    threshold: 0.5,
    confusion: confusionAt(scores, 0.5),
    scores,
  });
}

describe('confusionFromScores', () => {
  it('matches confusionAt on the same verdicts', () => {
    const scores = [row(0.9, true), row(0.8, false), row(0.4, true), row(0.1, false)];
    expect(confusionFromScores(scores, 0.5)).toEqual(confusionAt(scores, 0.5));
  });
});

describe('bestThreshold', () => {
  it('covers the 0.01..0.99 grid in hundredths', () => {
    expect(CALIBRATION_THRESHOLD_GRID).toHaveLength(99);
    expect(CALIBRATION_THRESHOLD_GRID[0]).toBeCloseTo(0.01);
    expect(CALIBRATION_THRESHOLD_GRID[98]).toBeCloseTo(0.99);
  });

  it('breaks a flat optimum toward the higher cut', () => {
    // Both classes are separated for every grid cut in 0.21..0.80, so the
    // tie resolves to 0.80, the conservative high cut.
    const scores = [row(0.8, true), row(0.8, true), row(0.2, false), row(0.2, false)];
    const best = bestThreshold(scores);
    expect(best.threshold).toBeCloseTo(0.8);
    expect(best.confusion.f1).toBe(1);
  });

  it('counts a neutral verdict as no match', () => {
    const scores = [row(0.95, true, true), row(0.05, false)];
    const best = bestThreshold(scores);
    expect(best.confusion.tp).toBe(0);
    expect(best.confusion.fn).toBe(1);
    expect(best.confusion.f1).toBe(0);
  });

  it('rejects an empty score list', () => {
    expect(() => bestThreshold([])).toThrow(/no scored pairs/);
  });
});

describe('parsePairwiseReport', () => {
  it('reads a report with stored scores', () => {
    const reading = parsePairwiseReport(stored('wdc-products', 'anchored', [row(0.9, true)]));
    expect(reading.dataset).toBe('wdc-products');
    expect(reading.promptStyle).toBe('anchored');
    expect(reading.provider).toBe('deepseek');
    expect(reading.scores).toHaveLength(1);
  });

  it('rejects a report written before scores were stored', () => {
    const legacy = JSON.stringify({
      dataset: 'wdc-products',
      promptStyle: 'anchored',
      threshold: 0.5,
      confusion: { tp: 1, fp: 0, fn: 0, tn: 0, precision: 1, recall: 1, f1: 1 },
    });
    expect(() => parsePairwiseReport(legacy, 'legacy.json')).toThrow(/no stored per-pair scores/);
  });

  it('rejects malformed scores and non-object inputs', () => {
    expect(() => parsePairwiseReport('not json', 'bad.json')).toThrow(/not JSON/);
    expect(() => parsePairwiseReport('[]', 'arr.json')).toThrow(/not a JSON object/);
    const broken = JSON.stringify({
      dataset: 'wdc-products',
      promptStyle: 'anchored',
      threshold: 0.5,
      confusion: {},
      scores: [{ score: 'high', positive: true, neutral: false }],
    });
    expect(() => parsePairwiseReport(broken, 'broken.json')).toThrow(/no stored per-pair scores/);
  });
});

describe('calibratePairwiseThresholds', () => {
  const validation = {
    name: 'valid.json',
    reading: parsePairwiseReport(
      stored('billiger-de-valid', 'anchored', [
        row(0.9, true),
        row(0.8, true),
        row(0.3, false),
        row(0.2, false),
      ]),
    ),
  };
  const testBoard = {
    name: 'test.json',
    reading: parsePairwiseReport(
      stored('billiger-de-unseen', 'anchored', [
        row(0.9, true),
        row(0.4, true),
        row(0.6, false),
        row(0.1, false),
      ]),
    ),
  };

  it('chooses the cut on validation and applies it unchanged', () => {
    const report = calibratePairwiseThresholds(validation, [testBoard], '2026-12-29T00:00:00.000Z');
    expect(report.validation.threshold).toBeCloseTo(0.8);
    expect(report.validation.pairs).toBe(4);
    expect(report.validation.positives).toBe(2);
    expect(report.validation.atHalf.f1).toBe(1);
    const board = report.boards[0]!;
    expect(board.atHalf.f1).toBeCloseTo(0.5);
    expect(board.atCalibrated.f1).toBeCloseTo(2 / 3);
    expect(board.deltaF1).toBeCloseTo(2 / 3 - 0.5);
    expect(board.oracle.threshold).toBeCloseTo(0.4);
    expect(board.oracle.confusion.f1).toBeCloseTo(0.8);
    expect(report.generatedAt).toBe('2026-12-29T00:00:00.000Z');
  });

  it('renders the chosen cut, the delta and the oracle in Markdown', () => {
    const markdown = renderPairwiseCalibrationMarkdown(
      calibratePairwiseThresholds(validation, [testBoard], '2026-12-29T00:00:00.000Z'),
    );
    expect(markdown).toContain('Chosen cut: 0.8');
    expect(markdown).toContain('| test.json (billiger-de-unseen) | anchored | 4 |');
    expect(markdown).toContain('+16.67');
    expect(markdown).toContain('| 0.4 | 80.00 |');
  });

  it('labels a report by its dataset and style', () => {
    expect(reportLabel(testBoard.reading)).toBe('billiger-de-unseen anchored');
  });
});

describe('calibration CLI options', () => {
  const out = '/tmp/calibration-out';

  it('parses one validation report, comma-separated tests and an output stem', () => {
    const options = calibrationOptionsFromArgs(
      ['--validation=a.json', '--tests=b.json,c.json', '--tests=d.json', '--out=x/cal.json'],
      out,
    );
    expect(options.validation).toBe('a.json');
    expect(options.tests).toEqual(['b.json', 'c.json', 'd.json']);
    expect(options.out).toBe('x/cal.json');
  });

  it('defaults the output stem under the output directory', () => {
    expect(calibrationOptionsFromArgs(['--validation=a.json', '--tests=b.json'], out).out).toBe(
      '/tmp/calibration-out/pairwise-calibration-report',
    );
  });

  it('rejects a missing or repeated validation flag and missing tests', () => {
    expect(() => calibrationOptionsFromArgs(['--tests=b.json'], out)).toThrow(/exactly one/);
    expect(() =>
      calibrationOptionsFromArgs(['--validation=a.json', '--validation=b.json'], out),
    ).toThrow(/exactly one/);
    expect(() => calibrationOptionsFromArgs(['--validation=a.json'], out)).toThrow(/at least one/);
  });
});

describe('loadNamedReport', () => {
  it('reads a stored report from disk', () => {
    const dir = mkdtempSync(join(tmpdir(), 'calibration-'));
    try {
      const path = join(dir, 'report.json');
      writeFileSync(path, stored('wdc-products', 'similarity', [row(0.6, false)]), 'utf8');
      const named = loadNamedReport('report.json', path);
      expect(named.name).toBe('report.json');
      expect(named.reading.dataset).toBe('wdc-products');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
