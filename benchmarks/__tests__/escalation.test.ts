/**
 * Escalation arithmetic: the B-cubed score at a fixed cut, the same-size
 * drop-by-score control, and the 2026 escalation price ladder.
 */
import { describe, expect, it } from 'vitest';
import { ESCALATION_LADDER_2026, bCubedAtCut, dropLowestAtCut } from '../lib/escalation.js';
import { bCubedScores, referenceAssignment } from '../lib/cluster-metrics.js';
import { renderEscalationMarkdown } from '../suites/escalation.js';
import type { EscalationRow } from '../suites/escalation.js';
import type { MatchPair } from '../lib/types.js';

const ids = ['a', 'b', 'c', 'd'];
const labels = new Map([
  ['a', 'E0'],
  ['b', 'E0'],
  ['c', 'E1'],
  ['d', 'E1'],
]);

describe('bCubedAtCut', () => {
  it('scores a perfect clustering at 1.0', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 2, rightId: 3, score: 0.9 },
    ];
    const scores = bCubedAtCut(pairs, 4, labels, ids, 0.5);
    expect(scores).toEqual({ precision: 1, recall: 1, f1: 1 });
  });

  it('penalises a merged cluster at the fixed cut and leaves sub-cut pairs out', () => {
    // The cross pair (1,2) sits below the cut: the clustering stays split.
    const split: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 2, rightId: 3, score: 0.9 },
      { leftId: 1, rightId: 2, score: 0.4 },
    ];
    expect(bCubedAtCut(split, 4, labels, ids, 0.5).f1).toBe(1);
    // Lowering the cut admits the cross pair and merges both entities.
    const merged = bCubedAtCut(split, 4, labels, ids, 0.3);
    // Predicted: one cluster of four. Reference: two clusters of two.
    // Each record: precision 2/4 = 0.5, recall 2/2 = 1.
    expect(merged.precision).toBeCloseTo(0.5, 12);
    expect(merged.recall).toBeCloseTo(1, 12);
    expect(merged.f1).toBeCloseTo(2 / 3, 12);
  });

  it('agrees with the raw assignment score on the same clustering', () => {
    const pairs: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.9 },
      { leftId: 1, rightId: 2, score: 0.8 },
    ];
    const reference = referenceAssignment(labels, ids);
    const assignment = new Int32Array([0, 0, 0, 1]);
    expect(bCubedAtCut(pairs, 4, labels, ids, 0.5)).toEqual(bCubedScores(assignment, reference, 4));
  });
});

describe('bCubedAtCut with mergePolicy', () => {
  it('keeps the partition layered under unique matching where closure would chain', () => {
    // Two true pairs and a bridge edge above the cut: closure merges all four
    // records into one cluster (B³ 2/3); unique matching accepts the two
    // true pairs and leaves the bridge unused (B³ 1.0).
    const bridge: MatchPair[] = [
      { leftId: 0, rightId: 1, score: 0.95 },
      { leftId: 2, rightId: 3, score: 0.9 },
      { leftId: 1, rightId: 2, score: 0.85 },
    ];
    expect(bCubedAtCut(bridge, 4, labels, ids, 0.8).f1).toBeCloseTo(2 / 3, 12);
    expect(bCubedAtCut(bridge, 4, labels, ids, 0.8, 'unique').f1).toBeCloseTo(1, 12);
  });
});

describe('runEscalationStudy', () => {
  it('rejects an unknown merge policy before touching the provider', async () => {
    const { runEscalationStudy } = await import('../suites/escalation.js');
    await expect(
      runEscalationStudy({
        datasets: ['WDC-Products-Multi-20cc-Unseen'],
        mergePolicy: 'greedy' as unknown as 'connected',
        dryRun: true,
      }),
    ).rejects.toThrow(/mergePolicy must be "connected" or "unique", got greedy/);
  });
});

describe('dropLowestAtCut', () => {
  const pairs: MatchPair[] = [
    { leftId: 0, rightId: 1, score: 0.9 },
    { leftId: 2, rightId: 3, score: 0.7 },
    { leftId: 0, rightId: 2, score: 0.6 },
    { leftId: 1, rightId: 3, score: 0.2 },
  ];

  it('drops the requested number of lowest-ranked pairs at or above the cut', () => {
    const kept = dropLowestAtCut(pairs, 0.5, 1);
    expect(kept.map((pair) => `${pair.leftId}:${pair.rightId}`)).toEqual(['0:1', '2:3', '1:3']);
  });

  it('never touches pairs below the cut and returns a copy at count 0', () => {
    const kept = dropLowestAtCut(pairs, 0.5, 0);
    expect(kept).toEqual(pairs);
    expect(kept).not.toBe(pairs);
    const all = dropLowestAtCut(pairs, 0.5, 10);
    expect(all.map((pair) => `${pair.leftId}:${pair.rightId}`)).toEqual(['1:3']);
  });

  it('breaks score ties on the pair key so a rerun drops the same pairs', () => {
    const tied: MatchPair[] = [
      { leftId: 1, rightId: 1, score: 0.8 },
      { leftId: 0, rightId: 2, score: 0.8 },
      { leftId: 0, rightId: 1, score: 0.8 },
    ];
    const kept = dropLowestAtCut(tied, 0.5, 1);
    expect(kept.map((pair) => `${pair.leftId}:${pair.rightId}`)).toEqual(['1:1', '0:2']);
  });
});

describe('ESCALATION_LADDER_2026', () => {
  it('lists the three published prices in descending order', () => {
    expect(ESCALATION_LADDER_2026).toHaveLength(3);
    const prices = ESCALATION_LADDER_2026.map((entry) => entry.usdPer1000Pairs);
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
    expect(ESCALATION_LADDER_2026[0]!.usdPer1000Pairs).toBe(3.95);
    for (const entry of ESCALATION_LADDER_2026) {
      expect(entry.f1).toBeGreaterThan(0.8);
      expect(entry.usdPer1000Pairs).toBeGreaterThan(0);
    }
  });
});

describe('renderEscalationMarkdown', () => {
  it('renders the row with both deltas and names the ladder prices', () => {
    const metrics = { f1: 0.75, precision: 0.8, recall: 0.7 };
    const row: EscalationRow = {
      dataset: 'WDC-Products-Multi-20cc-Unseen',
      mergePolicy: 'connected',
      pairs: 17617,
      cut: 3.2941,
      selected: 200,
      pairsPerRun: 200,
      baselineBest: { ...metrics, threshold: 3.2941 },
      baselineAtCut: metrics,
      gatedBest: { ...metrics, f1: 0.76, threshold: 3.2941 },
      gatedAtCut: { ...metrics, f1: 0.755 },
      controlBest: { ...metrics, f1: 0.751, threshold: 3.2941 },
      controlAtCut: metrics,
      deltaBestF1: 0.01,
      deltaAtCutF1: 0.005,
      controlDeltaBestF1: 0.001,
      verdicts: {
        accepted: 180,
        rejected: 12,
        neutral: 8,
        unparseable: 1,
        circuitOpen: 0,
        requestFailed: 0,
        declined: 7,
      },
      stoppedForBudget: false,
      tokens: { prompt: 30000, completion: 4000, total: 34000, perPair: 170 },
      cost: { usd: 0.00532, cny: 0.038, usdPer1000Pairs: 0.0266 },
      elapsedMs: 1200,
    };
    const md = renderEscalationMarkdown([row]);
    expect(md).toContain(
      '| Dataset | Merge | Cap | Pairs | Sent | Baseline B³ | Gated B³ | Δ best | Δ at cut | Control B³ | Rejected / neutral | Tokens | USD/1k pairs |',
    );
    expect(md).toContain(
      '| WDC-Products-Multi-20cc-Unseen | connected | 200 | 17617 | 200 | 0.7500 | 0.7600 | +0.0100 | +0.0050 | 0.7510 | 12 / 8 | 34000 | 0.03 |',
    );
    expect(md).toContain('Gate reads at most 200 boundary pairs per cell');
    expect(md).toContain('Claude Sonnet 4.6 $3.95');
    expect(md).toContain('Gemini 2.5 Flash-Lite $0.09');
  });
});
