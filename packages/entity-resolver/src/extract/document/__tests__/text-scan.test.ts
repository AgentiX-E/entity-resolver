import { describe, expect, it } from 'vitest';
import {
  collapseCharRuns,
  collapseWhitespace,
  isWhitespaceChar,
  scanEmails,
  stripTrailingSlashes,
  trimLeadingSet,
  trimTrailingSet,
  trimTrailingWhere,
} from '../text-scan.js';

describe('text-scan helpers', () => {
  it('trims leading and trailing character sets', () => {
    expect(trimTrailingSet('a,,;', '.,;')).toBe('a');
    expect(trimTrailingSet('a', '.,;')).toBe('a');
    expect(trimTrailingSet('', ',')).toBe('');
    expect(trimLeadingSet('--x', '-')).toBe('x');
    expect(trimLeadingSet('x--', '-')).toBe('x--');
  });

  it('trims with a predicate', () => {
    expect(trimTrailingWhere('a \t', (ch) => ch === ' ' || ch === '\t')).toBe('a');
    expect(trimTrailingWhere('a', () => false)).toBe('a');
  });

  it('recognises ECMAScript whitespace characters', () => {
    expect(isWhitespaceChar(' ')).toBe(true);
    expect(isWhitespaceChar('\n')).toBe(true);
    expect(isWhitespaceChar('\u3000')).toBe(true);
    expect(isWhitespaceChar('a')).toBe(false);
  });

  it('collapses runs of selected characters and whitespace', () => {
    expect(collapseCharRuns('a \t b', ' \t')).toBe('a b');
    expect(collapseCharRuns('  a  ', ' ')).toBe(' a ');
    expect(collapseWhitespace('a \t\n b')).toBe('a b');
    expect(collapseWhitespace('abc')).toBe('abc');
  });

  it('strips trailing slashes', () => {
    expect(stripTrailingSlashes('http://x/v1///')).toBe('http://x/v1');
    expect(stripTrailingSlashes('/')).toBe('');
    expect(stripTrailingSlashes('x')).toBe('x');
  });

  it('scans emails with greedy local and dotted domains', () => {
    expect(scanEmails('write to a.b+c@ex-ample.co.uk now')).toEqual([
      { raw: 'a.b+c@ex-ample.co.uk', index: 9, local: 'a.b+c', domain: 'ex-ample.co.uk' },
    ]);
    expect(scanEmails('a@b')).toEqual([]);
    expect(scanEmails('a@b.c.')).toEqual([
      { raw: 'a@b.c', index: 0, local: 'a', domain: 'b.c' },
    ]);
    expect(scanEmails('no at signs here')).toEqual([]);
    expect(scanEmails('@b.c and a@')).toEqual([]);
    expect(scanEmails('x a@b.c y d@e.f')).toHaveLength(2);
  });
});
