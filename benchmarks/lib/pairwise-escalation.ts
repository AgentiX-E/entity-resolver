// Second-opinion escalation of the per-pair LLM decision protocol.
//
// The per-pair arm can ask a second framing (`escalation`) about the pairs the
// first pass reads as "no match", and stores that answer per row as
// `secondOpinionScore`. The primary reading stays at its own threshold; this
// module asks the follow-up question on stored scores: with a second framing
// that defaults to a match unless it finds an explicit conflict, where should
// its cut sit so the false negatives the first pass leaves (mostly a confident
// score of 0) can be recovered without paying false positives on everything?
//
// The cut is chosen on a separate validation split only, over the same
// 0.01..0.99 grid as the calibration module, with ties going to the higher
// (more conservative) cut, and applied unchanged to the test boards. The
// per-board oracle cut is reported for reference and never shipped. A pair
// joins the escalated verdict when the second score clears the cut; a neutral
// second answer leaves the primary verdict untouched.
import { CALIBRATION_THRESHOLD_GRID } from './pairwise-calibration.js';
import {
  confusionAt,
  type PairwiseConfusion,
  type PairwiseScoreRow,
} from './pairwise-decision-arm.js';

/** One stored per-pair verdict plus the optional second-opinion score. */
export interface EscalatedScoreRow extends PairwiseScoreRow {
  readonly secondOpinionScore?: number;
}

/** The report shape the escalation reads. */
export interface EscalationStoredReading {
  readonly dataset: string;
  readonly promptStyle: string;
  readonly provider?: string;
  readonly model?: string;
  readonly threshold: number;
  readonly confusion: PairwiseConfusion;
  readonly scores: readonly EscalatedScoreRow[];
}

/**
 * Cut above every possible score: the "no escalation" candidate.
 *
 * The grid search includes it so the procedure can decide to drop the second
 * opinion entirely; with ties resolved toward the higher cut, a board where
 * escalation does not beat the primary reading keeps this candidate.
 */
export const ESCALATION_OFF_CUT = 1.01;

/** A named escalation report, as loaded for calibration or as a test board. */
export interface NamedEscalationReading {
  readonly name: string;
  readonly reading: EscalationStoredReading;
}

/** One cut of the second-opinion grid and the reading it produces. */
export interface EscalationChoice {
  readonly threshold: number;
  readonly confusion: PairwiseConfusion;
}

/** Rows whose second score cleared `threshold`, split by label. */
export interface EscalationPromotions {
  readonly promoted: number;
  readonly promotedTruePositive: number;
  readonly promotedFalsePositive: number;
}

/**
 * Confusion when a pair joins the escalated verdict if its second score is at
 * least `threshold`.
 *
 * The primary decision (score at 0.5, neutral counted as no match) is kept;
 * the second score can only turn a "no match" into a match, never the other
 * way, so a second framing that defaults to a match cannot demote pairs the
 * first pass accepted.
 */
export function escalationConfusion(
  rows: readonly EscalatedScoreRow[],
  threshold: number,
): PairwiseConfusion {
  const promoted = rows.map((row) =>
    row.secondOpinionScore !== undefined && row.secondOpinionScore >= threshold
      ? { ...row, score: Math.max(row.score, row.secondOpinionScore), neutral: false }
      : row,
  );
  return confusionAt(promoted, 0.5);
}

/** Count the rows the second score promotes at `threshold`, split by label. */
export function escalationPromotions(
  rows: readonly EscalatedScoreRow[],
  threshold: number,
): EscalationPromotions {
  let promotedTruePositive = 0;
  let promotedFalsePositive = 0;
  for (const row of rows) {
    if (row.score >= 0.5 && !row.neutral) continue;
    if (row.secondOpinionScore === undefined || row.secondOpinionScore < threshold) continue;
    if (row.positive) promotedTruePositive++;
    else promotedFalsePositive++;
  }
  return {
    promoted: promotedTruePositive + promotedFalsePositive,
    promotedTruePositive,
    promotedFalsePositive,
  };
}

/**
 * The F1-maximising cut of the second-opinion grid on `rows`.
 *
 * Candidates are the 0.99..0.01 grid plus `ESCALATION_OFF_CUT`, scanned from
 * the highest down, and a point replaces the incumbent only on a strict
 * improvement, so a flat optimum resolves to the conservative high cut and an
 * unhelpful second opinion resolves to "off". A row set without any second
 * score has nothing to cut and is a configuration error rather than an empty
 * reading.
 */
export function bestEscalationThreshold(rows: readonly EscalatedScoreRow[]): EscalationChoice {
  if (rows.length === 0) {
    throw new Error('pairwise escalation: the validation report has no scored pairs');
  }
  if (!rows.some((row) => row.secondOpinionScore !== undefined)) {
    throw new Error(
      'pairwise escalation: the validation report has no second-opinion scores; re-run the arm with --blueprint-rounds-pairwise-escalation',
    );
  }
  let best: EscalationChoice | undefined;
  for (const threshold of [ESCALATION_OFF_CUT, ...[...CALIBRATION_THRESHOLD_GRID].reverse()]) {
    const confusion = escalationConfusion(rows, threshold);
    if (best === undefined || confusion.f1 > best.confusion.f1 + 1e-12) {
      best = { threshold, confusion };
    }
  }
  return best!;
}

/** The primary reading of `rows`: threshold 0.5, no second opinion. */
export function primaryConfusion(rows: readonly EscalatedScoreRow[]): PairwiseConfusion {
  return confusionAt(rows, 0.5);
}

/** One test board read at the fixed 0.5 cut and at the validation cut. */
export interface EscalationBoardRow {
  readonly name: string;
  readonly dataset: string;
  readonly promptStyle: string;
  readonly pairs: number;
  readonly positives: number;
  readonly escalated: number;
  readonly promotions: EscalationPromotions;
  /** The primary reading with no second opinion. */
  readonly primary: PairwiseConfusion;
  readonly atCut: PairwiseConfusion;
  /** F1 of the escalated reading minus the primary reading. */
  readonly deltaF1: number;
  /** Best cut on this board's own labels; reference upper bound, not shipped. */
  readonly oracle: EscalationChoice;
}

/** Escalation of one validation split and the boards it is applied to. */
export interface PairwiseEscalationReport {
  readonly validation: EscalationChoice & {
    readonly name: string;
    readonly dataset: string;
    readonly promptStyle: string;
    readonly pairs: number;
    readonly positives: number;
    readonly escalated: number;
    /** The primary reading with no second opinion. */
    readonly primary: PairwiseConfusion;
  };
  readonly boards: readonly EscalationBoardRow[];
  readonly generatedAt: string;
}

/** Choose the second-opinion cut on `validation` and apply it unchanged. */
export function escalateFromValidation(
  validation: NamedEscalationReading,
  boards: readonly NamedEscalationReading[],
  generatedAt: string = new Date().toISOString(),
): PairwiseEscalationReport {
  const scores = validation.reading.scores;
  const chosen = bestEscalationThreshold(scores);
  const escalatedIn = (rows: readonly EscalatedScoreRow[]): number =>
    rows.filter((row) => row.secondOpinionScore !== undefined).length;
  return {
    validation: {
      name: validation.name,
      dataset: validation.reading.dataset,
      promptStyle: validation.reading.promptStyle,
      pairs: scores.length,
      positives: scores.filter((row) => row.positive).length,
      escalated: escalatedIn(scores),
      threshold: chosen.threshold,
      confusion: chosen.confusion,
      primary: primaryConfusion(scores),
    },
    boards: boards.map(({ name, reading }) => {
      const primary = primaryConfusion(reading.scores);
      const atCut = escalationConfusion(reading.scores, chosen.threshold);
      return {
        name,
        dataset: reading.dataset,
        promptStyle: reading.promptStyle,
        pairs: reading.scores.length,
        positives: reading.scores.filter((row) => row.positive).length,
        escalated: escalatedIn(reading.scores),
        promotions: escalationPromotions(reading.scores, chosen.threshold),
        primary,
        atCut,
        deltaF1: atCut.f1 - primary.f1,
        oracle: bestEscalationThreshold(reading.scores),
      };
    }),
    generatedAt,
  };
}

function isEscalatedRow(value: unknown): value is EscalatedScoreRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  const second = row['secondOpinionScore'];
  return (
    typeof row['score'] === 'number' &&
    Number.isFinite(row['score']) &&
    typeof row['positive'] === 'boolean' &&
    typeof row['neutral'] === 'boolean' &&
    (second === undefined || (typeof second === 'number' && Number.isFinite(second)))
  );
}

/** Parse a per-pair report JSON, requiring the stored per-pair scores. */
export function parseEscalationReport(text: string, source = 'report'): EscalationStoredReading {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `pairwise escalation: ${source} is not JSON (${error instanceof Error ? error.message : String(error)})`,
    );
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`pairwise escalation: ${source} is not a JSON object`);
  }
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record['scores']) || !record['scores'].every(isEscalatedRow)) {
    throw new Error(
      `pairwise escalation: ${source} has no stored per-pair scores; re-run the arm with the current code`,
    );
  }
  if (typeof record['dataset'] !== 'string' || typeof record['promptStyle'] !== 'string') {
    throw new Error(`pairwise escalation: ${source} is missing dataset or promptStyle`);
  }
  if (typeof record['threshold'] !== 'number' || typeof record['confusion'] !== 'object') {
    throw new Error(`pairwise escalation: ${source} is missing threshold or confusion`);
  }
  return {
    dataset: record['dataset'],
    promptStyle: record['promptStyle'],
    ...(typeof record['provider'] === 'string' ? { provider: record['provider'] } : {}),
    ...(typeof record['model'] === 'string' ? { model: record['model'] } : {}),
    threshold: record['threshold'],
    confusion: record['confusion'] as PairwiseConfusion,
    scores: record['scores'],
  };
}

const pct = (value: number): string => (value * 100).toFixed(2);

/** Render an escalation reading as Markdown. */
export function renderPairwiseEscalationMarkdown(report: PairwiseEscalationReport): string {
  const v = report.validation;
  const lines: string[] = [
    `# Second-opinion escalation — ${v.dataset} -> ${report.boards.length} board(s)`,
    '',
    `- Validation split: ${v.name} (${v.dataset}, ${v.promptStyle}), ${v.pairs} pairs, ${v.positives} positives, ${v.escalated} escalated`,
    `- Rule: a pair whose second score clears the cut joins the escalated verdict; maximise F1 over the 0.01..0.99 grid; ties go to the higher cut`,
    `- Chosen cut: ${v.threshold === ESCALATION_OFF_CUT ? 'none (escalation off)' : v.threshold} (validation F1 ${pct(v.confusion.f1)} at the cut vs ${pct(v.primary.f1)} for the primary reading; the grid includes an "off" candidate)`,
    `- The chosen cut is applied unchanged to every test board; the oracle column is that board's own best cut, shown as an upper bound only`,
    '',
    '| Test board | Style | Pairs | Escalated | P @primary | R @primary | F1 @primary | P @cut | R @cut | F1 @cut | Delta F1 | Promoted TP/FP | Oracle cut | Oracle F1 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |',
    ...report.boards.map(
      (board) =>
        `| ${board.name} (${board.dataset}) | ${board.promptStyle} | ${board.pairs} | ${board.escalated} | ${pct(board.primary.precision)} | ${pct(board.primary.recall)} | ${pct(board.primary.f1)} | ${pct(board.atCut.precision)} | ${pct(board.atCut.recall)} | ${pct(board.atCut.f1)} | ${board.deltaF1 >= 0 ? '+' : ''}${pct(board.deltaF1)} | ${board.promotions.promotedTruePositive}/${board.promotions.promotedFalsePositive} | ${board.oracle.threshold === ESCALATION_OFF_CUT ? 'off' : board.oracle.threshold} | ${pct(board.oracle.confusion.f1)} |`,
    ),
    '',
    `Generated ${report.generatedAt}.`,
    '',
  ];
  return lines.join('\n');
}
