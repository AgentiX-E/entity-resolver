// The gate-threshold sweep study: the pure replay function and the report
// loader (skipped rounds and reports without a coverage reading are dropped).
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadGateSweepReadings, sweepGateThreshold } from '../studies/entity-gate-sweep.js';

describe('sweepGateThreshold', () => {
  const readings = [
    { label: 'a', coverage: 0.8057, deltaF1: 0.69 },
    { label: 'b', coverage: 0.9058, deltaF1: -0.34 },
    { label: 'c', coverage: 0.9111, deltaF1: 1.61 },
  ];

  it('splits readings at the threshold and sums the deltas', () => {
    const [low, mid, high] = sweepGateThreshold(readings, [0.8, 0.85, 0.92]);
    expect(low).toEqual({
      threshold: 0.8,
      kept: 3,
      skipped: 0,
      capturedDelta: 1.96,
      missedDelta: 0,
    });
    expect(mid).toEqual({
      threshold: 0.85,
      kept: 2,
      skipped: 1,
      capturedDelta: 1.27,
      missedDelta: 0.69,
    });
    expect(high).toEqual({
      threshold: 0.92,
      kept: 0,
      skipped: 3,
      capturedDelta: 0,
      missedDelta: 1.96,
    });
  });

  it('treats a coverage equal to the threshold as kept', () => {
    const [point] = sweepGateThreshold([{ label: 'a', coverage: 0.85, deltaF1: 1 }], [0.85]);
    expect(point!.kept).toBe(1);
  });
});

describe('loadGateSweepReadings', () => {
  it('keeps only reports with a coverage reading and an observed round', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-sweep-'));
    writeFileSync(
      join(dir, 'a-blueprint-rounds-report.json'),
      JSON.stringify({
        dataset: 'wdc-products',
        entityRoundGate: { candidateCoverage: 0.9, skipped: false },
        entityRound: { calls: 10 },
        evaluation: { f1: 0.8 },
        evaluationAfterRecordRound: { f1: 0.78 },
      }),
    );
    writeFileSync(
      join(dir, 'b-blueprint-rounds-report.json'),
      JSON.stringify({
        dataset: 'wdc-block-m',
        entityRoundGate: { candidateCoverage: 0.79, skipped: true },
        entityRound: { calls: 0 },
        evaluation: { f1: 0.78 },
        evaluationAfterRecordRound: { f1: 0.78 },
      }),
    );
    writeFileSync(
      join(dir, 'c-blueprint-rounds-report.json'),
      JSON.stringify({ dataset: 'wdc-block-s', evaluation: { f1: 0.8 } }),
    );
    writeFileSync(join(dir, 'notes.md'), 'not a report');
    const readings = loadGateSweepReadings(dir);
    expect(readings).toHaveLength(1);
    expect(readings[0]!.coverage).toBe(0.9);
    expect(readings[0]!.deltaF1).toBeCloseTo(2);
  });
});
