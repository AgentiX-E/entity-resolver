// Threshold calibration of the per-pair LLM decision protocol.
//
// The per-pair arm scores every labelled pair with one `{"score": 0..1}`
// answer and reports every reading at the fixed 0.5 cut. Billiger.de 80cc/100un
// showed that the cut is not always calibrated: the anchored reading reaches
// 0.6688 at 0.5 but 0.7320 at 0.9 (i156). Choosing the cut on the test labels
// would be fitting the test set, so this module chooses it on a separate
// validation split (the official Billiger.de Seen validation file, or any
// board the caller names) and applies the chosen cut unchanged to test scores
// stored in other reports.
//
// The rule: maximise F1 on the validation scores over the 0.01..0.99 grid;
// exact ties go to the higher threshold (the conservative side). A neutral
// verdict is counted as "no match" by the same rule as `confusionAt`. The
// board-level "oracle" cut is reported for reference only and is never the
// shipped calibration.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  confusionAt,
  type PairwiseConfusion,
  type PairwiseDecisionReading,
  type PairwiseScoreRow,
} from './pairwise-decision-arm.js';

/** Candidate cuts of the calibration grid: 0.01, 0.02, ..., 0.99. */
export const CALIBRATION_THRESHOLD_GRID: readonly number[] = Array.from(
  { length: 99 },
  (_, index) => (index + 1) / 100,
);

/** Confusion of stored per-pair verdicts at `threshold`. */
export function confusionFromScores(
  scores: readonly PairwiseScoreRow[],
  threshold: number,
): PairwiseConfusion {
  return confusionAt(scores, threshold);
}

/** The validation cut and its reading. */
export interface ChosenThreshold {
  readonly threshold: number;
  readonly confusion: PairwiseConfusion;
}

/**
 * Pick the threshold of the F1-maximising cut on `scores`.
 *
 * The grid is scanned from the highest cut down, and a point replaces the
 * incumbent only on a strict F1 improvement, so a flat optimum (scores
 * separated from the grid, as the anchored readings often are) resolves to
 * the conservative high cut.
 */
export function bestThreshold(scores: readonly PairwiseScoreRow[]): ChosenThreshold {
  if (scores.length === 0) {
    throw new Error('pairwise calibration: the validation report has no scored pairs');
  }
  let best: ChosenThreshold | undefined;
  for (const threshold of [...CALIBRATION_THRESHOLD_GRID].reverse()) {
    const confusion = confusionFromScores(scores, threshold);
    if (best === undefined || confusion.f1 > best.confusion.f1 + 1e-12) {
      best = { threshold, confusion };
    }
  }
  return best!;
}

/** Share of positive pairs among the scored rows (0 when there are none). */
export function positivesPrevalence(scores: readonly PairwiseScoreRow[]): number {
  if (scores.length === 0) return 0;
  return scores.filter((row) => row.positive).length / scores.length;
}

/** A threshold chosen on a reweighted objective with its unweighted reading. */
export interface WeightedThresholdChoice {
  readonly threshold: number;
  readonly weightedF1: number;
  readonly confusion: PairwiseConfusion;
}

/**
 * Choose the cut that maximises F1 after moving the labelled split's class
 * prior to `targetPrevalence`.
 *
 * Positives are weighted by `targetPrevalence / sourcePrevalence` and
 * negatives by `(1 - targetPrevalence) / (1 - sourcePrevalence)`: the exact
 * importance reweighting that turns a validation split's base rate into the
 * target board's base rate while leaving every score untouched. The reported
 * confusion is the unweighted reading of the resulting cut.
 */
export function prevalenceWeightedThreshold(
  scores: readonly PairwiseScoreRow[],
  targetPrevalence: number,
): WeightedThresholdChoice {
  if (scores.length === 0) {
    throw new Error('pairwise calibration: no scored pairs to reweight');
  }
  if (!(targetPrevalence > 0 && targetPrevalence < 1)) {
    throw new Error('pairwise calibration: targetPrevalence must be strictly between 0 and 1');
  }
  const sourcePrevalence = positivesPrevalence(scores);
  if (sourcePrevalence <= 0 || sourcePrevalence >= 1) {
    throw new Error(
      'pairwise calibration: the validation split needs both classes to reweight prevalence',
    );
  }
  const positiveWeight = targetPrevalence / sourcePrevalence;
  const negativeWeight = (1 - targetPrevalence) / (1 - sourcePrevalence);
  let best: WeightedThresholdChoice | undefined;
  for (const threshold of [...CALIBRATION_THRESHOLD_GRID].reverse()) {
    const raw = confusionFromScores(scores, threshold);
    const tp = raw.tp * positiveWeight;
    const fn = raw.fn * positiveWeight;
    const fp = raw.fp * negativeWeight;
    const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const weightedF1 =
      precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
    if (best === undefined || weightedF1 > best.weightedF1 + 1e-12) {
      best = { threshold, weightedF1, confusion: raw };
    }
  }
  return best!;
}

/**
 * Cut that predicts the top `targetPrevalence` share of scores as matches.
 *
 * Labels of the target board are never read: the cut is the k-th highest
 * stored score, where k = round(targetPrevalence * scored). Ties are kept
 * whole, so the predicted share is at least the requested one.
 */
export function prevalenceMatchedThreshold(
  scores: readonly PairwiseScoreRow[],
  targetPrevalence: number,
): { readonly threshold: number; readonly confusion: PairwiseConfusion } {
  if (scores.length === 0) {
    throw new Error('pairwise calibration: no scored pairs to place the prevalence cut on');
  }
  if (!(targetPrevalence > 0 && targetPrevalence <= 1)) {
    throw new Error('pairwise calibration: targetPrevalence must be in (0, 1]');
  }
  const ranked = scores
    .filter((row) => !row.neutral)
    .map((row) => row.score)
    .sort((a, b) => b - a);
  if (ranked.length === 0) {
    throw new Error('pairwise calibration: every verdict is neutral, no prevalence cut exists');
  }
  const k = Math.min(ranked.length, Math.max(1, Math.round(targetPrevalence * scores.length)));
  const threshold = ranked[k - 1]!;
  return { threshold, confusion: confusionFromScores(scores, threshold) };
}

/** The minimal report shape the calibration reads. */
export interface PairwiseStoredReading {
  readonly dataset: string;
  readonly promptStyle: string;
  readonly provider?: string;
  readonly model?: string;
  readonly threshold: number;
  readonly confusion: PairwiseConfusion;
  readonly scores: readonly PairwiseScoreRow[];
}

function isScoreRow(value: unknown): value is PairwiseScoreRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.score === 'number' &&
    Number.isFinite(row.score) &&
    typeof row.positive === 'boolean' &&
    typeof row.neutral === 'boolean'
  );
}

/** Parse a per-pair report JSON, requiring the stored per-pair scores. */
export function parsePairwiseReport(text: string, source = 'report'): PairwiseStoredReading {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `pairwise calibration: ${source} is not JSON (${error instanceof Error ? error.message : String(error)})`,
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`pairwise calibration: ${source} is not a JSON object`);
  }
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.scores) || !record.scores.every(isScoreRow)) {
    throw new Error(
      `pairwise calibration: ${source} has no stored per-pair scores; re-run the arm with the current code`,
    );
  }
  if (typeof record.dataset !== 'string' || typeof record.promptStyle !== 'string') {
    throw new Error(`pairwise calibration: ${source} is missing dataset or promptStyle`);
  }
  if (typeof record.threshold !== 'number' || typeof record.confusion !== 'object') {
    throw new Error(`pairwise calibration: ${source} is missing threshold or confusion`);
  }
  return {
    dataset: record.dataset,
    promptStyle: record.promptStyle,
    ...(typeof record.provider === 'string' ? { provider: record.provider } : {}),
    ...(typeof record.model === 'string' ? { model: record.model } : {}),
    threshold: record.threshold,
    confusion: record.confusion as PairwiseConfusion,
    scores: record.scores,
  };
}

/** One test board read at both the fixed 0.5 cut and the validation cut. */
export interface CalibratedBoardRow {
  readonly name: string;
  readonly dataset: string;
  readonly promptStyle: string;
  readonly pairs: number;
  readonly positives: number;
  readonly atHalf: PairwiseConfusion;
  readonly atCalibrated: PairwiseConfusion;
  readonly deltaF1: number;
  /** Validation cut after moving the validation prior to this board's prevalence. */
  readonly priorCut: WeightedThresholdChoice;
  readonly atPriorCut: PairwiseConfusion;
  readonly deltaPriorF1: number;
  /** Unsupervised cut: the board's own top-prevalence share of scores. */
  readonly prevalenceCut: { readonly threshold: number; readonly confusion: PairwiseConfusion };
  readonly deltaPrevalenceF1: number;
  /** Best cut on this board's own labels; reference upper bound, not shipped. */
  readonly oracle: ChosenThreshold;
}

/** Calibration of one validation split and the boards it is applied to. */
export interface PairwiseCalibrationReport {
  readonly validation: ChosenThreshold & {
    readonly name: string;
    readonly dataset: string;
    readonly promptStyle: string;
    readonly pairs: number;
    readonly positives: number;
    readonly atHalf: PairwiseConfusion;
  };
  readonly boards: readonly CalibratedBoardRow[];
  readonly generatedAt: string;
}

export interface NamedReading {
  readonly name: string;
  readonly reading: PairwiseStoredReading;
}

/** Choose the cut on `validation` and apply it unchanged to every test board. */
export function calibratePairwiseThresholds(
  validation: NamedReading,
  boards: readonly NamedReading[],
  generatedAt: string = new Date().toISOString(),
): PairwiseCalibrationReport {
  const chosen = bestThreshold(validation.reading.scores);
  return {
    validation: {
      name: validation.name,
      dataset: validation.reading.dataset,
      promptStyle: validation.reading.promptStyle,
      pairs: validation.reading.scores.length,
      positives: validation.reading.scores.filter((row) => row.positive).length,
      threshold: chosen.threshold,
      confusion: chosen.confusion,
      atHalf: confusionFromScores(validation.reading.scores, 0.5),
    },
    boards: boards.map(({ name, reading }) => {
      const atHalf = confusionFromScores(reading.scores, 0.5);
      const atCalibrated = confusionFromScores(reading.scores, chosen.threshold);
      const positives = reading.scores.filter((row) => row.positive).length;
      const prevalence = positives / reading.scores.length;
      const priorCut = prevalenceWeightedThreshold(validation.reading.scores, prevalence);
      const atPriorCut = confusionFromScores(reading.scores, priorCut.threshold);
      const prevalenceCut = prevalenceMatchedThreshold(reading.scores, prevalence);
      return {
        name,
        dataset: reading.dataset,
        promptStyle: reading.promptStyle,
        pairs: reading.scores.length,
        positives,
        atHalf,
        atCalibrated,
        deltaF1: atCalibrated.f1 - atHalf.f1,
        priorCut,
        atPriorCut,
        deltaPriorF1: atPriorCut.f1 - atCalibrated.f1,
        prevalenceCut,
        deltaPrevalenceF1: prevalenceCut.confusion.f1 - atCalibrated.f1,
        oracle: bestThreshold(reading.scores),
      };
    }),
    generatedAt,
  };
}

const pct = (value: number): string => (value * 100).toFixed(2);

/** Render a calibration reading as Markdown. */
export function renderPairwiseCalibrationMarkdown(report: PairwiseCalibrationReport): string {
  const v = report.validation;
  const lines: string[] = [
    `# Per-pair threshold calibration — ${v.dataset} -> ${report.boards.length} board(s)`,
    '',
    `- Validation split: ${v.name} (${v.dataset}, ${v.promptStyle}), ${v.pairs} pairs, ${v.positives} positives`,
    `- Rule: maximise F1 over the 0.01..0.99 grid; ties go to the higher cut; a neutral verdict counts as no match`,
    `- Chosen cut: ${v.threshold} (validation F1 ${pct(v.confusion.f1)} at the cut vs ${pct(v.atHalf.f1)} at 0.5)`,
    `- The chosen cut is applied unchanged to every test board; the oracle columns are that board's own best cut, shown as an upper bound only`,
    `- Prior-weighted cut: the validation scores reweighted to the board's positive share before picking the F1-maximising cut`,
    `- Prevalence cut: the board's top-\`prevalence\` share of scores predicted as matches (no labels used)`,
    '',
    '| Test board | Style | Pairs | P @0.5 | R @0.5 | F1 @0.5 | F1 @cut | Delta F1 | Oracle cut | Oracle F1 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...report.boards.map(
      (board) =>
        `| ${board.name} (${board.dataset}) | ${board.promptStyle} | ${board.pairs} | ${pct(board.atHalf.precision)} | ${pct(board.atHalf.recall)} | ${pct(board.atHalf.f1)} | ${pct(board.atCalibrated.f1)} | ${board.deltaF1 >= 0 ? '+' : ''}${pct(board.deltaF1)} | ${board.oracle.threshold} | ${pct(board.oracle.confusion.f1)} |`,
    ),
    '',
    '| Test board | Prior-weighted cut | F1 @prior | Delta vs cut | Prevalence cut | F1 @prevalence | Delta vs cut |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...report.boards.map(
      (board) =>
        `| ${board.name} (${board.dataset}) | ${board.priorCut.threshold} | ${pct(board.atPriorCut.f1)} | ${board.deltaPriorF1 >= 0 ? '+' : ''}${pct(board.deltaPriorF1)} | ${board.prevalenceCut.threshold} | ${pct(board.prevalenceCut.confusion.f1)} | ${board.deltaPrevalenceF1 >= 0 ? '+' : ''}${pct(board.deltaPrevalenceF1)} |`,
    ),
    '',
    `Generated ${report.generatedAt}.`,
    '',
  ];
  return lines.join('\n');
}

/** CLI options of the calibration script. */
export interface CalibrationCliOptions {
  readonly validation: string;
  readonly tests: readonly string[];
  readonly out: string;
}

/** Parse `--validation`, repeated or comma-separated `--tests`, and `--out`. */
export function calibrationOptionsFromArgs(
  args: readonly string[],
  outputDir: string,
): CalibrationCliOptions {
  const flag = (name: string): string[] => {
    const prefix = `--${name}=`;
    return args.filter((arg) => arg.startsWith(prefix)).map((arg) => arg.slice(prefix.length));
  };
  const validation = flag('validation');
  if (validation.length !== 1) {
    throw new Error('calibration: exactly one --validation=<report.json> is required');
  }
  const tests = flag('tests')
    .flatMap((value) => value.split(','))
    .filter((value) => value.length > 0);
  if (tests.length === 0) {
    throw new Error('calibration: at least one --tests=<report.json[,report.json]> is required');
  }
  const out = flag('out')[0] ?? resolve(outputDir, 'pairwise-calibration-report');
  return { validation: validation[0]!, tests, out };
}

/** Load one named report from disk. */
export function loadNamedReport(name: string, path: string): NamedReading {
  const absolute = resolve(path);
  return { name, reading: parsePairwiseReport(readFileSync(absolute, 'utf8'), absolute) };
}

/** Names a test report by its dataset and prompt style, as shown in the table. */
export function reportLabel(reading: PairwiseStoredReading): string {
  return `${reading.dataset} ${reading.promptStyle}`;
}

export type { PairwiseDecisionReading };
