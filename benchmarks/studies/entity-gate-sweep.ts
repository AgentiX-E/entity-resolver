/**
 * Where does the entity-round coverage gate sit relative to its optimum?
 *
 * The gate skips the entity round when the key-based candidate coverage is
 * below 0.85. i154 produced the first two readings on the wrong side of the
 * sign (a kept Products seed at −0.34 and a skipped Block medium twin at
 * +0.69), so this study replays every blueprint-rounds report that carries
 * both a coverage reading and an observed entity-round delta, and asks which
 * threshold would have captured the most F1.
 *
 * The sweep is counterfactual: it assumes a skipped round would have earned
 * the delta its observed twin earned, which only the reports where the round
 * ran can supply. It is a zero-token analysis over committed reports.
 *
 * Run: `node --import tsx benchmarks/studies/entity-gate-sweep.ts`
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const OUTPUT_DIR = resolve(new URL('.', import.meta.url).pathname, '..', 'output');

/** One report's gate evidence: the coverage it read and the delta it earned. */
export interface GateSweepReading {
  readonly label: string;
  readonly coverage: number;
  readonly deltaF1: number;
}

/** One threshold's counterfactual outcome on the same readings. */
export interface GateSweepPoint {
  readonly threshold: number;
  readonly kept: number;
  readonly skipped: number;
  /** Sum of the deltas the threshold keeps (F1 points). */
  readonly capturedDelta: number;
  /** Sum of the deltas the threshold skips (F1 points). */
  readonly missedDelta: number;
}

/** Replay a list of readings against each threshold. */
export function sweepGateThreshold(
  readings: readonly GateSweepReading[],
  thresholds: readonly number[],
): GateSweepPoint[] {
  return thresholds.map((threshold) => {
    let kept = 0;
    let capturedDelta = 0;
    let missedDelta = 0;
    for (const reading of readings) {
      if (reading.coverage >= threshold) {
        kept++;
        capturedDelta += reading.deltaF1;
      } else {
        missedDelta += reading.deltaF1;
      }
    }
    return {
      threshold,
      kept,
      skipped: readings.length - kept,
      capturedDelta: Math.round(capturedDelta * 100) / 100,
      missedDelta: Math.round(missedDelta * 100) / 100,
    };
  });
}

/** Read the gate evidence from the committed blueprint-rounds reports. */
export function loadGateSweepReadings(dir: string = OUTPUT_DIR): GateSweepReading[] {
  const readings: GateSweepReading[] = [];
  for (const file of readdirSync(dir).sort()) {
    if (!file.includes('blueprint-rounds') || !file.endsWith('report.json')) continue;
    const report = JSON.parse(readFileSync(resolve(dir, file), 'utf8')) as {
      dataset?: string;
      entityRoundGate?: { candidateCoverage?: number; skipped?: boolean };
      entityRound?: { calls?: number };
      evaluation?: { f1?: number };
      evaluationAfterRecordRound?: { f1?: number };
    };
    const coverage = report.entityRoundGate?.candidateCoverage;
    const after = report.evaluation?.f1;
    const before = report.evaluationAfterRecordRound?.f1;
    // A skipped round observed no delta; only a round that ran has one.
    if (coverage === undefined || after === undefined || before === undefined) continue;
    if (report.entityRoundGate?.skipped === true) continue;
    if ((report.entityRound?.calls ?? 0) === 0) continue;
    readings.push({
      label: `${report.dataset ?? 'unknown'}:${file}`,
      coverage,
      deltaF1: Math.round((after - before) * 10000) / 100,
    });
  }
  return readings;
}

function main(): void {
  const readings = loadGateSweepReadings();
  const thresholds = [
    0.7, 0.75, 0.8, 0.8057, 0.82, 0.85, 0.88, 0.9, 0.9058, 0.91, 0.92, 0.93, 0.95,
  ];
  console.log(
    `Readings with a coverage value and an observed entity-round delta: ${readings.length}`,
  );
  for (const reading of readings) {
    console.log(
      `  ${reading.coverage.toFixed(4)}  ${reading.deltaF1 >= 0 ? '+' : ''}${reading.deltaF1.toFixed(2)}  ${reading.label}`,
    );
  }
  console.log('\n| Threshold | Kept | Skipped | Captured delta (F1 pts) | Missed delta (F1 pts) |');
  console.log('| ---: | ---: | ---: | ---: | ---: |');
  for (const point of sweepGateThreshold(readings, thresholds)) {
    console.log(
      `| ${point.threshold} | ${point.kept} | ${point.skipped} | ${point.capturedDelta >= 0 ? '+' : ''}${point.capturedDelta.toFixed(2)} | ${point.missedDelta >= 0 ? '+' : ''}${point.missedDelta.toFixed(2)} |`,
    );
  }
}

if (process.argv[1]?.endsWith('entity-gate-sweep.ts')) {
  main();
}
