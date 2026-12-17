/**
 * Severity grading for the field-correlation diagnostics.
 *
 * Cramér's V is a discrete function of the contingency table, so each severity
 * band is pinned with a table whose V is known: perfect association (1.0),
 * moderate (0.4) and weak (0.2). A constant field can produce no association at
 * all and must not divide by zero.
 */
import { describe, it, expect } from 'vitest';
import { analyzeFieldCorrelations } from '../../fellegi-sunter/field-independence.js';

/** Build two categorical columns from a 2×2 table of counts. */
function table(
  a: readonly [number, number],
  b: readonly [number, number],
): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  // Both columns are constant within a group, which produces the exact counts.
  for (let i = 0; i < a[0]; i++) rows.push({ x: 'a', y: 'p' });
  for (let i = 0; i < a[1]; i++) rows.push({ x: 'a', y: 'q' });
  for (let i = 0; i < b[0]; i++) rows.push({ x: 'b', y: 'p' });
  for (let i = 0; i < b[1]; i++) rows.push({ x: 'b', y: 'q' });
  return rows;
}

describe('analyzeFieldCorrelations — severity bands', () => {
  it('reports a high severity for a perfectly associated pair', () => {
    const report = analyzeFieldCorrelations(table([10, 0], [0, 10]), ['x', 'y']);
    expect(report.warnings).toHaveLength(1);
    expect(report.warnings[0]?.cramersV).toBeCloseTo(1, 6);
    expect(report.warnings[0]?.severity).toBe('high');
    expect(report.hasSevereViolations).toBe(true);
  });

  it('reports a medium severity around V = 0.4', () => {
    const report = analyzeFieldCorrelations(table([7, 3], [3, 7]), ['x', 'y']);
    expect(report.warnings[0]?.severity).toBe('medium');
    expect(report.hasSevereViolations).toBe(false);
  });

  it('reports a low severity around V = 0.2', () => {
    const report = analyzeFieldCorrelations(table([6, 4], [4, 6]), ['x', 'y']);
    expect(report.warnings[0]?.severity).toBe('low');
  });

  it('stays silent for independent fields', () => {
    const report = analyzeFieldCorrelations(table([5, 5], [5, 5]), ['x', 'y']);
    expect(report.warnings).toStrictEqual([]);
    expect(report.hasSevereViolations).toBe(false);
  });

  it('returns no association for a constant field', () => {
    const records = Array.from({ length: 10 }, (_, i) => ({ x: 'only', y: i % 2 ? 'p' : 'q' }));
    expect(analyzeFieldCorrelations(records, ['x', 'y']).warnings).toStrictEqual([]);
  });

  it('returns no association for an empty dataset', () => {
    expect(analyzeFieldCorrelations([], ['x', 'y']).warnings).toStrictEqual([]);
  });

  it('needs at least two fields to compare', () => {
    expect(analyzeFieldCorrelations(table([7, 3], [3, 7]), ['x']).warnings).toStrictEqual([]);
  });
});
