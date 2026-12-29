// Tests for second-opinion escalation: the OR rule at a chosen cut, the
// promotion counts, the F1 grid and its tie-break, report parsing (stored
// second-opinion scores required) and the validation-to-test transfer.
import { describe, it, expect } from 'vitest';
import {
  bestEscalationThreshold,
  ESCALATION_OFF_CUT,
  escalateFromValidation,
  escalationConfusion,
  escalationPromotions,
  parseEscalationReport,
  primaryConfusion,
  renderPairwiseEscalationMarkdown,
  type EscalatedScoreRow,
} from '../lib/pairwise-escalation.js';
import { confusionAt } from '../lib/pairwise-decision-arm.js';

const row = (
  score: number,
  positive: boolean,
  neutral = false,
  secondOpinionScore?: number,
): EscalatedScoreRow => ({
  score,
  positive,
  neutral,
  ...(secondOpinionScore === undefined ? {} : { secondOpinionScore }),
});

function stored(dataset: string, scores: readonly EscalatedScoreRow[]): string {
  return JSON.stringify({
    dataset,
    promptStyle: 'rule-guided',
    provider: 'deepseek',
    model: 'deepseek-chat',
    threshold: 0.5,
    confusion: confusionAt(scores, 0.5),
    scores,
  });
}

describe('escalationConfusion', () => {
  it('keeps the primary verdict when no second score clears the cut', () => {
    const scores = [
      row(0.9, true, false, 0.1),
      row(0.1, true, false, 0.1),
      row(0.1, false, false, 0.2),
    ];
    const reading = escalationConfusion(scores, 0.5);
    expect(reading).toEqual(confusionAt(scores, 0.5));
  });

  it('promotes a primary negative whose second score clears the cut', () => {
    // One false negative rescued, one true negative wrongly promoted.
    const scores = [
      row(0, true, false, 1),
      row(0, false, false, 0.9),
      row(0, false, false, 0.4),
      row(1, true, false, undefined),
    ];
    const reading = escalationConfusion(scores, 0.5);
    expect(reading).toMatchObject({ tp: 2, fp: 1, fn: 0, tn: 1 });
  });

  it('counts a neutral second answer as no escalation', () => {
    // The primary row is a neutral fail-closed non-match and stays one.
    const scores = [row(0, true, true, undefined)];
    expect(escalationConfusion(scores, 0.1)).toMatchObject({ tp: 0, fn: 1 });
  });

  it('lifts a neutral primary row when the second score clears the cut', () => {
    const scores = [row(0.95, true, true, 1)];
    expect(escalationConfusion(scores, 0.5)).toMatchObject({ tp: 1, fn: 0 });
  });
});

describe('escalationPromotions', () => {
  it('splits the promoted rows by label and ignores already-positive primaries', () => {
    const scores = [
      row(0, true, false, 1),
      row(0, false, false, 0.9),
      row(0, false, false, 0.2),
      row(0.9, true, false, 1),
    ];
    expect(escalationPromotions(scores, 0.5)).toEqual({
      promoted: 2,
      promotedTruePositive: 1,
      promotedFalsePositive: 1,
    });
  });
});

describe('bestEscalationThreshold', () => {
  it('picks the cut that maximises F1 and breaks ties toward the higher cut', () => {
    // The false negative's second score is 1, the true negatives sit at 0.2, so
    // every cut in 0.21..0.99 separates them and the tie resolves to 0.99.
    const scores = [
      row(0, true, false, 1),
      row(0, false, false, 0.2),
      row(0, false, false, 0.2),
      row(1, true, false, 1),
    ];
    const best = bestEscalationThreshold(scores);
    expect(best.threshold).toBe(0.99);
    expect(best.confusion.f1).toBe(1);
  });

  it('turns escalation off when no second score helps', () => {
    // The primary reading is already perfect; the second opinion adds only
    // false positives, so every cut ties at F1 0 and the off candidate wins.
    const scores = [row(1, true, false, 0.5), row(0, false, false, 0.5)];
    expect(primaryConfusion(scores).f1).toBe(1);
    const best = bestEscalationThreshold(scores);
    expect(best.threshold).toBe(ESCALATION_OFF_CUT);
    expect(best.confusion.f1).toBe(1);
  });

  it('rejects an empty list and a report with no second-opinion scores', () => {
    expect(() => bestEscalationThreshold([])).toThrow(/no scored pairs/);
    expect(() => bestEscalationThreshold([row(0.9, true)])).toThrow(/no second-opinion scores/);
  });
});

describe('escalateFromValidation', () => {
  const validation = {
    name: 'valid',
    reading: {
      dataset: 'billiger-de-valid',
      promptStyle: 'rule-guided',
      threshold: 0.5,
      confusion: { tp: 0, fp: 0, fn: 0, tn: 0, precision: 0, recall: 0, f1: 0 },
      scores: [
        row(0, true, false, 1),
        row(0, false, false, 0.1),
        row(0, false, false, 0.1),
        row(1, true, false, 1),
      ],
    },
  };
  const testBoard = {
    name: 'de',
    reading: {
      dataset: 'billiger-de',
      promptStyle: 'rule-guided',
      threshold: 0.5,
      confusion: { tp: 0, fp: 0, fn: 0, tn: 0, precision: 0, recall: 0, f1: 0 },
      scores: [row(0, true, false, 1), row(0, false, false, 0.5), row(0, false, false, 0.05)],
    },
  };

  it('chooses the cut on validation and applies it unchanged to the boards', () => {
    const report = escalateFromValidation(validation, [testBoard], '2026-12-30T00:00:00.000Z');
    expect(report.validation.threshold).toBe(0.99);
    expect(report.validation.escalated).toBe(4);
    expect(report.validation.primary.f1).toBeCloseTo(2 / 3);
    expect(report.boards[0]!.atCut).toMatchObject({ tp: 1, fp: 0, fn: 0, tn: 2 });
    expect(report.boards[0]!.primary).toMatchObject({ tp: 0, fp: 0, fn: 1, tn: 2 });
    expect(report.boards[0]!.atCut.f1).toBe(1);
    expect(report.boards[0]!.deltaF1).toBeGreaterThan(0);
    expect(report.boards[0]!.escalated).toBe(3);
    expect(report.boards[0]!.promotions).toEqual({
      promoted: 1,
      promotedTruePositive: 1,
      promotedFalsePositive: 0,
    });
    expect(report.generatedAt).toBe('2026-12-30T00:00:00.000Z');
  });

  it('reports the board-level oracle cut for reference', () => {
    const report = escalateFromValidation(validation, [testBoard]);
    // Every cut above 0.05 and up to 0.99 promotes the same pair; the oracle
    // takes the highest of them.
    expect(report.boards[0]!.oracle.threshold).toBe(0.99);
    expect(report.boards[0]!.oracle.confusion.f1).toBe(1);
  });

  it('renders the validation, the boards and the delta in Markdown', () => {
    const markdown = renderPairwiseEscalationMarkdown(
      escalateFromValidation(validation, [testBoard], '2026-12-30T00:00:00.000Z'),
    );
    expect(markdown).toContain('Chosen cut: 0.99');
    expect(markdown).toContain('| de (billiger-de) | rule-guided | 3 | 3 |');
    expect(markdown).toContain('+');
    expect(markdown).toContain('Generated 2026-12-30T00:00:00.000Z.');
  });
});

describe('parseEscalationReport', () => {
  it('reads a report with stored scores and second-opinion scores', () => {
    const parsed = parseEscalationReport(stored('billiger-de', [row(0.9, true, false, 0.8)]));
    expect(parsed.dataset).toBe('billiger-de');
    expect(parsed.provider).toBe('deepseek');
    expect(parsed.scores[0]!.secondOpinionScore).toBe(0.8);
  });

  it('accepts a report whose rows carry no second-opinion score', () => {
    const parsed = parseEscalationReport(stored('billiger-de', [row(0.9, true)]));
    expect(parsed.scores[0]!.secondOpinionScore).toBeUndefined();
  });

  it('rejects a report written before scores were stored', () => {
    expect(() =>
      parseEscalationReport(JSON.stringify({ dataset: 'x', promptStyle: 'rule-guided' })),
    ).toThrow(/no stored per-pair scores/);
  });

  it('rejects a non-numeric second score and a non-JSON or non-object input', () => {
    const bad = JSON.stringify({
      dataset: 'x',
      promptStyle: 'rule-guided',
      threshold: 0.5,
      confusion: {},
      scores: [{ score: 0.9, positive: true, neutral: false, secondOpinionScore: 'high' }],
    });
    expect(() => parseEscalationReport(bad)).toThrow(/no stored per-pair scores/);
    expect(() => parseEscalationReport('not json')).toThrow(/not JSON/);
    expect(() => parseEscalationReport('[]')).toThrow(/not a JSON object/);
  });

  it('rejects a report missing dataset, promptStyle, threshold or confusion', () => {
    const noDataset = JSON.stringify({
      promptStyle: 'rule-guided',
      threshold: 0.5,
      confusion: {},
      scores: [],
    });
    expect(() => parseEscalationReport(noDataset)).toThrow(/missing dataset or promptStyle/);
    const noConfusion = JSON.stringify({
      dataset: 'x',
      promptStyle: 'rule-guided',
      scores: [],
    });
    expect(() => parseEscalationReport(noConfusion)).toThrow(/missing threshold or confusion/);
  });
});
