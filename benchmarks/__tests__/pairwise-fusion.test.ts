import { describe, it, expect } from 'vitest';
import {
  FUSION_STRATEGIES,
  alignStyleScores,
  disagreementStats,
  evaluateFusion,
  fuseScore,
  type AlignedStyleScores,
} from '../lib/pairwise-fusion.js';
import type { PairwiseScoreRow } from '../lib/pairwise-decision-arm.js';
import { parsePairFlags } from '../fuse-pairwise-styles.js';

const row = (score: number, positive: boolean, neutral = false): PairwiseScoreRow => ({
  score,
  positive,
  neutral,
});

describe('pairwise score fusion', () => {
  it('aligns two score lists of the same pairs', () => {
    const aligned = alignStyleScores(
      [row(0.9, true), row(0.1, false)],
      [row(1, true), row(0, false)],
    );
    expect(aligned.anchored).toHaveLength(2);
    expect(aligned.ruleGuided).toHaveLength(2);
  });

  it('rejects a length mismatch', () => {
    expect(() => alignStyleScores([row(0.9, true)], [row(1, true), row(0, false)])).toThrow(
      /differ in length/,
    );
  });

  it('rejects a moved label', () => {
    expect(() => alignStyleScores([row(0.9, true)], [row(1, false)])).toThrow(/label of pair 0/);
  });

  it('combines one pair with every strategy', () => {
    expect(fuseScore(0.8, 0.2, 'anchored')).toBe(0.8);
    expect(fuseScore(0.8, 0.2, 'rule-guided')).toBe(0.2);
    expect(fuseScore(0.8, 0.2, 'max')).toBe(0.8);
    expect(fuseScore(0.8, 0.2, 'min')).toBe(0.2);
    expect(fuseScore(0.8, 0.2, 'mean')).toBeCloseTo(0.5);
    expect(fuseScore(0.8, 0.2, 'weighted-0.3')).toBeCloseTo(0.62);
    expect(fuseScore(0.8, 0.2, 'weighted-0.5')).toBeCloseTo(0.5);
    expect(fuseScore(0.8, 0.2, 'weighted-0.7')).toBeCloseTo(0.38);
    expect(fuseScore(0.8, 0.4, 'gate-uncertain')).toBe(0.8);
    expect(fuseScore(0.8, 1, 'gate-uncertain')).toBe(1);
    expect(fuseScore(0.8, 0, 'gate-uncertain')).toBe(0);
    expect(FUSION_STRATEGIES).toHaveLength(9);
  });

  it('scores every strategy over aligned rows', () => {
    const aligned: AlignedStyleScores = {
      anchored: [row(0.9, true), row(0.7, false), row(0.2, false)],
      ruleGuided: [row(1, true), row(0, false), row(1, false)],
    };
    const anchored = evaluateFusion(aligned, 'anchored');
    expect(anchored.tp).toBe(1);
    expect(anchored.fp).toBe(1);
    expect(anchored.tn).toBe(1);
    const rule = evaluateFusion(aligned, 'rule-guided');
    expect(rule.tp).toBe(1);
    expect(rule.fn).toBe(0);
    expect(rule.fp).toBe(1);
    expect(rule.tn).toBe(1);
  });

  it("keeps each style's own neutral flag and fails a combiner closed", () => {
    const aligned: AlignedStyleScores = {
      anchored: [row(0.9, true, true), row(0.1, false, false), row(0.9, true, false)],
      ruleGuided: [row(1, true, false), row(0.9, false, true), row(0.0, true, false)],
    };
    // The anchored-only reading keeps anchored's neutral row neutral.
    const anchored = evaluateFusion(aligned, 'anchored');
    expect(anchored.tp).toBe(1);
    expect(anchored.fn).toBe(1);
    // The rule-guided reading keeps the rule row's neutral flag.
    const rule = evaluateFusion(aligned, 'rule-guided');
    expect(rule.tp).toBe(1);
    expect(rule.tn).toBe(1);
    expect(rule.fp).toBe(0);
    // A neutral contribution is absent: max takes the rule side's 1; min = 0.
    const max = evaluateFusion(aligned, 'max');
    expect(max.tp).toBe(2);
    const min = evaluateFusion(aligned, 'min');
    expect(min.tp).toBe(0);
    expect(min.fp).toBe(0);
    // Both neutral is the only neutral combiner outcome.
    const bothNeutral: AlignedStyleScores = {
      anchored: [row(0.9, true, true)],
      ruleGuided: [row(0.9, true, true)],
    };
    expect(evaluateFusion(bothNeutral, 'mean').tp).toBe(0);
  });

  it('counts where the two styles decide differently at 0.5', () => {
    const aligned: AlignedStyleScores = {
      anchored: [row(0.9, true), row(0.2, false), row(0.9, true), row(0.1, false), row(0.9, false)],
      ruleGuided: [row(0, true), row(1, false), row(1, true), row(0, false), row(0.9, false)],
    };
    const stats = disagreementStats(aligned);
    expect(stats).toEqual({
      ruleOnly: 1,
      ruleOnlyTrue: 0,
      anchoredOnly: 1,
      anchoredOnlyTrue: 1,
      both: 2,
      bothTrue: 1,
    });
    const trueRuleOnly = disagreementStats({
      anchored: [row(0.2, true)],
      ruleGuided: [row(1, true)],
    });
    expect(trueRuleOnly).toEqual({
      ruleOnly: 1,
      ruleOnlyTrue: 1,
      anchoredOnly: 0,
      anchoredOnlyTrue: 0,
      both: 0,
      bothTrue: 0,
    });
    const falseAnchoredOnly = disagreementStats({
      anchored: [row(0.9, false)],
      ruleGuided: [row(0, false)],
    });
    expect(falseAnchoredOnly.anchoredOnly).toBe(1);
    expect(falseAnchoredOnly.anchoredOnlyTrue).toBe(0);
  });

  it('parses repeated pair flags and rejects malformed ones', () => {
    const parsed = parsePairFlags([
      '--pair=de=a.json:r.json',
      '--out=out',
      '--pair=en=a.json:r.json',
    ]);
    expect(parsed).toEqual([
      { label: 'de', anchored: 'a.json', rule: 'r.json' },
      { label: 'en', anchored: 'a.json', rule: 'r.json' },
    ]);
    expect(parsePairFlags(['--out=out'])).toEqual([]);
    expect(() => parsePairFlags(['--pair=nolabel'])).toThrow(/malformed/);
    expect(() => parsePairFlags(['--pair=label=onlyone'])).toThrow(/malformed/);
  });
});
