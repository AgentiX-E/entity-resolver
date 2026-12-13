import { describe, expect, it } from 'vitest';
import { builtinMatchers, registerBuiltins } from '../builtin-patterns.js';

describe('buildin phone matcher — digit floor', () => {
  const matcher = builtinMatchers.phone!;

  it('rejects a span with fewer than seven digits', () => {
    expect(matcher.extract('id 123')).toHaveLength(0);
  });

  it('accepts a formatted landline', () => {
    const [match] = matcher.extract('call (010) 1234-5678 now');
    expect(match?.matchedText).toBeDefined();
  });
});

describe('builtin date matcher — named months', () => {
  const matcher = builtinMatchers.date!;

  it('parses an ISO timestamp without seconds', () => {
    const [match] = matcher.extract('at 2024-01-15T10:30');
    expect(match?.value).toBeInstanceOf(Date);
    expect((match?.value as Date).toISOString()).toBe('2024-01-15T10:30:00.000Z');
  });

  it('parses MMM DD YYYY', () => {
    const [match] = matcher.extract('due Jan 15 2024');
    expect((match?.value as Date).toISOString()).toBe('2024-01-15T00:00:00.000Z');
  });

  it('parses DD MMM YYYY', () => {
    const [match] = matcher.extract('due 15 Jan 2024');
    expect((match?.value as Date).toISOString()).toBe('2024-01-15T00:00:00.000Z');
  });

  it('accepts an ordinal day suffix', () => {
    const [match] = matcher.extract('due January 15th, 2024');
    expect((match?.value as Date).toISOString()).toBe('2024-01-15T00:00:00.000Z');
  });

  it('ignores an impossible calendar day', () => {
    expect(matcher.extract('due Jan 40 2024')).toHaveLength(0);
  });
});

describe('registerBuiltins', () => {
  it('registers every matcher with priority zero', () => {
    const registered: { type: string; priority: number | undefined }[] = [];
    registerBuiltins({
      register(type: string, _matcher, priority?: number) {
        registered.push({ type, priority });
      },
    });
    expect(registered.map((entry) => entry.type).sort()).toStrictEqual(
      Object.keys(builtinMatchers).sort(),
    );
    expect(registered.every((entry) => entry.priority === 0)).toBe(true);
  });
});
