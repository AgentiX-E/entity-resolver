// @vitest-environment jsdom
/**
 * Match weight histogram rendering.
 *
 * The chart is pure DOM/HTML, so the assertions read the rendered markup back
 * instead of mocking anything.
 */
import { describe, it, expect } from 'vitest';
import { renderMatchChart } from '../match-chart.js';

/** Counts rendered per bucket, read back from the bar labels. */
function bucketCounts(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll('div > span:last-child')).map((el) =>
    Number(el.textContent),
  );
}

describe('renderMatchChart', () => {
  it('renders a title and the pair count', () => {
    const container = document.createElement('div');
    renderMatchChart(container, [{ score: 0.5 }]);
    expect(container.innerHTML).toContain('Match Weight Distribution');
    expect(container.textContent).toContain('1 pairs');
  });

  it('buckets scores into the ten deciles', () => {
    const container = document.createElement('div');
    renderMatchChart(container, [
      { score: 0.05 },
      { score: 0.12 },
      { score: 0.12 },
      { score: 0.95 },
    ]);
    expect(bucketCounts(container)).toStrictEqual([1, 2, 0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it('places a perfect score in the top bucket', () => {
    const container = document.createElement('div');
    renderMatchChart(container, [{ score: 1 }, { score: 1 }]);
    const counts = bucketCounts(container);
    expect(counts[9]).toBe(2);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it('clamps out-of-range scores to the edge buckets', () => {
    const container = document.createElement('div');
    renderMatchChart(container, [{ score: -0.4 }, { score: 1.7 }]);
    const counts = bucketCounts(container);
    expect(counts[0]).toBe(1);
    expect(counts[9]).toBe(1);
  });

  it('ignores non-finite scores', () => {
    const container = document.createElement('div');
    renderMatchChart(container, [{ score: Number.NaN }, { score: Number.POSITIVE_INFINITY }]);
    expect(bucketCounts(container).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('renders ten empty buckets for an empty pair list', () => {
    const container = document.createElement('div');
    renderMatchChart(container, []);
    const counts = bucketCounts(container);
    expect(counts).toHaveLength(10);
    expect(counts.every((c) => c === 0)).toBe(true);
    expect(container.textContent).toContain('0 pairs');
  });

  it('scales the widest bar to 100%', () => {
    const container = document.createElement('div');
    renderMatchChart(container, [{ score: 0.35 }, { score: 0.35 }]);
    expect(container.innerHTML).toContain('width:100%');
  });

  it('labels every bucket with its range', () => {
    const container = document.createElement('div');
    renderMatchChart(container, [{ score: 0 }]);
    expect(container.textContent).toContain('0.0-0.1');
    expect(container.textContent).toContain('0.9-1.0');
  });
});
