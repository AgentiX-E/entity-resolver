/**
 * Active-learning edge cases: candidates that carry no usable score, labels for
 * pairs that are not in the candidate pool, and the convergence gate.
 */
import { describe, it, expect } from 'vitest';
import {
  applyLabels,
  createSession,
  selectDiverseUncertainPairs,
  trainLogisticClassifier,
} from '../../active-learning/learner.js';
import type { ScoredPair } from '../../types/core.js';

const POOL: ScoredPair[] = [
  { leftId: 0, rightId: 1, score: 0.5, probability: 0.5 },
  { leftId: 2, rightId: 3, score: 0.45, probability: 0.45 },
  { leftId: 4, rightId: 5, score: 0.9, probability: 0.9 },
];

describe('selectDiverseUncertainPairs', () => {
  it('returns nothing when every candidate score is unusable', () => {
    const nan = [
      { leftId: 0, rightId: 1, score: Number.NaN, probability: Number.NaN },
      { leftId: 2, rightId: 3, score: Number.NaN, probability: Number.NaN },
    ];
    expect(selectDiverseUncertainPairs(nan, 2)).toStrictEqual([]);
  });

  it('never repeats a pair inside one batch', () => {
    const selected = selectDiverseUncertainPairs(POOL, 3);
    expect(new Set(selected).size).toBe(selected.length);
  });

  it('stops at the available pairs when asked for more', () => {
    expect(selectDiverseUncertainPairs(POOL, 10)).toHaveLength(POOL.length);
  });
});

describe('trainLogisticClassifier', () => {
  it('uses the neutral feature when a labelled pair is not in the pool', () => {
    const classifier = trainLogisticClassifier(
      [
        { leftId: 0, rightId: 1, label: 1 },
        { leftId: 8, rightId: 9, label: 0 },
      ],
      POOL,
      { epochs: 5 },
    );
    // Two samples, both features available (one via the 0.5 fallback).
    expect(classifier.weights).toHaveLength(1);
    expect(classifier.accuracy).toBeGreaterThanOrEqual(0);
    expect(classifier.accuracy).toBeLessThanOrEqual(1);
  });

  it('falls back to the raw score when the pool entry has no probability', () => {
    const classifier = trainLogisticClassifier(
      [
        { leftId: 0, rightId: 1, label: 1 },
        { leftId: 2, rightId: 3, label: 0 },
      ],
      [
        { leftId: 0, rightId: 1, score: 0.8 },
        { leftId: 2, rightId: 3, score: 0.2 },
      ],
      { epochs: 50 },
    );
    expect(classifier.accuracy).toBeGreaterThanOrEqual(0.5);
  });

  it('reports the neutral classifier for a single label', () => {
    const classifier = trainLogisticClassifier([{ leftId: 0, rightId: 1, label: 1 }], POOL);
    expect(classifier.accuracy).toBe(0.5);
    expect(classifier.weights).toStrictEqual([0]);
  });
});

describe('applyLabels convergence', () => {
  it('converges once ten consistent labels are available', () => {
    const session = createSession(POOL);
    // One class only: the bias term separates it immediately, so the classifier
    // reports full accuracy and the convergence gate opens on the tenth label.
    const labels = Array.from({ length: 10 }, (_, i) => {
      const pair = POOL[i % POOL.length]!;
      return { leftId: pair.leftId, rightId: pair.rightId, label: 1 };
    });
    applyLabels(session, labels);
    expect(session.iteration).toBe(1);
    expect(session.classifier?.accuracy).toBe(1);
    expect(session.converged).toBe(true);
  });

  it('does not converge on a single label', () => {
    const session = createSession(POOL);
    applyLabels(session, [{ leftId: 0, rightId: 1, label: 1 }]);
    expect(session.converged).toBe(false);
  });
});
