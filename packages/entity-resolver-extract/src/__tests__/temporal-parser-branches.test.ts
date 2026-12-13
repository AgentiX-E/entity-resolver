/**
 * Temporal parsing paths that need a specific shape of input: a month written
 * as 十X (which exercises the implied-one rule for 十), a time-of-day marker,
 * a Japanese era prefix, and a relative weekday that wraps past today.
 */
import { describe, it, expect } from 'vitest';
import { parseTemporal } from '../temporal/parser.js';

const REFERENCE = new Date(2024, 4, 15, 10, 30, 0); // Wednesday 15 May 2024

function firstDate(text: string, referenceDate = REFERENCE) {
  return parseTemporal(text, { referenceDate })[0];
}

describe('parseTemporal — implied one before 十', () => {
  it('reads 十二月 as month twelve', () => {
    const result = firstDate('2024年十二月十日');
    expect(result?.date).toBe('2024-12-10');
  });

  it('reads 十二时 as twelve o’clock', () => {
    const result = firstDate('十二时');
    expect(result?.time).toMatch(/^12:00/);
  });
});

describe('parseTemporal — time-of-day markers', () => {
  it('shifts an afternoon hour past noon', () => {
    const result = firstDate('下午三点');
    expect(result?.time).toMatch(/^15:00/);
  });

  it('turns twelve at midnight into hour zero', () => {
    const result = firstDate('凌晨十二点');
    expect(result?.time).toMatch(/^00:00/);
  });
});

describe('parseTemporal — Japanese era', () => {
  it('converts a 令和 year to the Gregorian calendar', () => {
    const result = firstDate('令和三年五月十日');
    // Reiwa 3 === 2021.
    expect(result?.date).toBe('2021-05-10');
  });
});

describe('parseTemporal — relative weekdays', () => {
  it('rolls a weekday that already passed into the next week', () => {
    // Reference is a Wednesday; 周一 has passed, so it means next Monday.
    const result = firstDate('周一');
    expect(result?.date).toBe('2024-05-20');
  });
});
