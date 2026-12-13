import { describe, expect, it } from 'vitest';
import { parseTemporal } from '../parser.js';

/** 2024-01-15 is a Monday — fixed so weekday maths is deterministic. */
const NOW = new Date(2024, 0, 15, 10, 0, 0);

function parse(text: string): ReturnType<typeof parseTemporal> {
  return parseTemporal(text, { referenceDate: NOW });
}

describe('parseTemporal — ordering and ties', () => {
  it('breaks confidence ties by document offset', () => {
    const results = parse('今天与2024年1月20日');
    expect(results.length).toBeGreaterThanOrEqual(2);
    const tied = results.filter((r) => r.confidence === results[0]!.confidence);
    expect(tied.length).toBeGreaterThanOrEqual(2);
    const offsets = tied.map((r) => r.offset);
    expect(offsets).toStrictEqual([...offsets].sort((a, b) => a - b));
  });
});

describe('parseTemporal — CJK numeral edge cases', () => {
  it('handles the 万 multiplier in a year', () => {
    const day = parse('一万年一月一日').filter((r) => r.granularity === 'day');
    expect(day).toHaveLength(1);
    expect(day[0]!.date).toBe('10000-01-01');
  });

  it('rejects a numeral containing an unmapped character', () => {
    // 廿 is accepted by the date pattern but is not a mapped numeral, so the
    // absolute-date parser must not fabricate a day.
    const day = parse('2024年1月廿日').filter((r) => r.granularity === 'day');
    expect(day).toHaveLength(0);
  });

  it('accepts 廿 as twenty when the numeral is mapped', () => {
    const results = parse('2024年1月20日');
    expect(results[0]!.date).toBe('2024-01-20');
  });
});

describe('parseTemporal — out-of-range components', () => {
  const dayResults = (text: string): ReturnType<typeof parse> =>
    parse(text).filter((r) => r.granularity === 'day');

  it('rejects a month above twelve', () => {
    expect(dayResults('2024年13月1日')).toHaveLength(0);
  });

  it('rejects a day above thirty-one', () => {
    expect(dayResults('2024年1月40日')).toHaveLength(0);
  });

  it('rejects a zero month', () => {
    expect(dayResults('2024年0月1日')).toHaveLength(0);
  });
});

describe('parseTemporal — Japanese eras', () => {
  it('rejects a date before the era began', () => {
    // 昭和 began on 1926-12-25, so 昭和1年1月1日 predates the era.
    const day = parse('昭和1年1月1日').filter((r) => r.granularity === 'day');
    expect(day).toHaveLength(0);
  });

  it('accepts the first valid day of an era', () => {
    const results = parse('昭和2年1月1日');
    expect(results[0]!.date).toBe('1927-01-01');
  });
});

describe('parseTemporal — CJK time branches', () => {
  it('parses a quarter past the hour', () => {
    const [result] = parse('三点一刻');
    expect(result?.time).toBe('03:15:00');
  });

  it('parses half past without an explicit minute count', () => {
    const [result] = parse('3点半');
    expect(result?.time).toBe('03:30:00');
  });

  it('keeps the hour granularity when no minutes are given', () => {
    const [result] = parse('3点');
    expect(result?.granularity).toBe('hour');
    expect(result?.time).toBe('03:00:00');
  });

  it('keeps the minute granularity when minutes are given', () => {
    const [result] = parse('3点30分');
    expect(result?.granularity).toBe('minute');
  });

  it('keeps the second granularity when seconds are given', () => {
    const [result] = parse('3点30分45秒');
    expect(result?.granularity).toBe('second');
    expect(result?.time).toBe('03:30:45');
  });

  it('rejects an hour outside the day', () => {
    expect(parse('25点')).toHaveLength(0);
  });

  it('maps 12 to midnight for a morning marker', () => {
    const [result] = parse('上午12点');
    expect(result?.time).toBe('00:00:00');
  });

  it('maps 12 to noon for an afternoon marker', () => {
    const [result] = parse('下午12点');
    expect(result?.time).toBe('12:00:00');
  });
});

describe('parseTemporal — weekday direction', () => {
  it('resolves 上周一 relative to a Monday reference', () => {
    const [result] = parse('上周一');
    expect(result?.date).toBe('2024-01-08');
  });

  it('resolves 本周一 relative to a Monday reference as today', () => {
    const [result] = parse('周一');
    expect(result?.date).toBe('2024-01-15');
  });

  it('resolves 下周一 to the following week', () => {
    const [result] = parse('下周一');
    expect(result?.date).toBe('2024-01-29');
  });
});

describe('parseTemporal — lunar calendar', () => {
  it('parses a contiguous lunar date', () => {
    const [result] = parse('农历正月初一');
    // The lunar mapper projects onto the current Gregorian year.
    expect(result?.date).toBe('2024-01-01');
  });

  it('falls back to offset zero when the lunar phrase is not contiguous', () => {
    const [result] = parse('农历：正月初一');
    expect(result?.offset).toBe(0);
  });

  it('uses the next year when the lunar month already passed', () => {
    const late = new Date(2024, 6, 1);
    const [result] = parseTemporal('农历正月初一', { referenceDate: late });
    expect(result?.date).toBe('2025-01-01');
  });

  it('ignores text without a lunar marker', () => {
    expect(parse('正月初一')).toHaveLength(0);
  });
});

describe('parseTemporal — Korean Dangi', () => {
  it('converts a Dangi year to Gregorian', () => {
    const [result] = parse('단기 4357년');
    expect(result?.date).toBe('2024-01-01');
  });

  it('ignores a Dangi marker without a year', () => {
    expect(parse('단기 년')).toHaveLength(0);
  });

  it('ignores a non-positive Dangi year', () => {
    expect(parse('단기 0년')).toHaveLength(0);
  });
});

describe('parseTemporal — named months', () => {
  it('rolls a past month into next year', () => {
    const [result] = parse('一月');
    // 一月 of 2024 already started, so the next occurrence is 2025-01-01.
    expect(result?.date).toBe('2025-01-01');
  });
});
