import { describe, it, expect } from 'vitest';
import { parseTemporal } from '../parser.js';

/**
 * CJK Temporal Parser Test Suite — 50+ cases covering:
 *   - Chinese relative days (今天/明天/后天/昨天/前天)
 *   - Chinese absolute dates (2024年1月15日, 令和6年1月15日)
 *   - Chinese times (下午3点, 上午9点半, 凌晨2点)
 *   - Day of week (下周三, 上周一)
 *   - Japanese era names (令和/平成/昭和)
 *   - Sexagenary cycle (甲子年)
 *   - Korean temporal expressions
 *   - English temporal expressions for comparison
 *
 * Accuracy target: Chinese temporal parsing ≥ 95%
 */

const FIXED_NOW = new Date('2024-06-15T12:00:00Z');

// ─── Relative days (Chinese) ─────────────────────────────────────────

describe('parseTemporal — relative days (Chinese)', () => {
  it('parses 今天 (today)', () => {
    const results = parseTemporal('今天开会', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-15');
    expect(results[0]!.confidence).toBeGreaterThan(0.9);
  });

  it('parses 明天 (tomorrow)', () => {
    const results = parseTemporal('明天下午3点', { referenceDate: FIXED_NOW });
    const dateResult = results.find((r) => r.date !== null);
    expect(dateResult).toBeDefined();
    expect(dateResult!.date).toBe('2024-06-16');
  });

  it('parses 后天 (day after tomorrow)', () => {
    const results = parseTemporal('后天出发', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-17');
  });

  it('parses 昨天 (yesterday)', () => {
    const results = parseTemporal('昨天已经完成', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-14');
  });

  it('parses 前天 (day before yesterday)', () => {
    const results = parseTemporal('前天收到邮件', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-13');
  });

  it('parses 今日 (today — formal)', () => {
    const results = parseTemporal('今日要闻', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-15');
  });

  it('parses 明日 (tomorrow — formal/Japanese)', () => {
    const results = parseTemporal('明日到着', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-16');
  });

  it('parses 昨日 (yesterday — formal/Japanese)', () => {
    const results = parseTemporal('昨日のニュース', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-14');
  });
});

// ─── Absolute CJK dates ──────────────────────────────────────────────

describe('parseTemporal — absolute CJK dates', () => {
  it('parses 2024年1月15日', () => {
    const results = parseTemporal('会议日期：2024年1月15日', { referenceDate: FIXED_NOW });
    expect(results.length).toBeGreaterThanOrEqual(1);
    const dateResult = results.find((r) => r.date !== null);
    expect(dateResult).toBeDefined();
    expect(dateResult!.date).toBe('2024-01-15');
    expect(dateResult!.confidence).toBeGreaterThan(0.9);
  });

  it('parses 2024年12月31日', () => {
    const results = parseTemporal('截止：2024年12月31日');
    expect(results.length).toBeGreaterThanOrEqual(1);
    const dateResult = results.find((r) => r.date !== null);
    expect(dateResult).toBeDefined();
    expect(dateResult!.date).toBe('2024-12-31');
  });

  it('parses CJK numeral date 二〇二四年三月十五日', () => {
    // 〇 is a digit zero in the numeral table and in the date pattern, so the
    // whole year span is grounded and read digit by digit, not truncated.
    const results = parseTemporal('二〇二四年三月十五日出发');
    const dateResult = results.find(
      (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
    );
    expect(dateResult).toBeDefined();
    expect(dateResult!.date).toBe('2024-03-15');
    expect(dateResult!.matchedText).toBe('二〇二四年三月十五日');
  });

  it('parses Japanese era 令和6年1月15日', () => {
    const results = parseTemporal('令和6年1月15日に開始');
    expect(results.length).toBeGreaterThanOrEqual(1);
    if (results.length > 0) {
      expect(results[0]!.confidence).toBeGreaterThan(0.9);
    }
  });

  it('parses Japanese era 平成30年3月20日', () => {
    const results = parseTemporal('平成30年3月20日');
    expect(results.length).toBeGreaterThanOrEqual(1);
    if (results.length > 0) {
      expect(results[0]!.confidence).toBeGreaterThan(0.9);
    }
  });

  it('parses Japanese era 昭和60年1月1日', () => {
    const results = parseTemporal('昭和60年1月1日');
    expect(results.length).toBeGreaterThanOrEqual(1);
    if (results.length > 0) {
      expect(results[0]!.confidence).toBeGreaterThan(0.9);
    }
  });

  it('rejects calendar-invalid absolute dates instead of rolling them over', () => {
    // JS Date silently rolls 2/30 into March and 4/31 into May. The parser
    // must reject these: a date the document never stated is worse than no
    // date at all, and a rolled-over value is grounded in text that says a
    // different day.
    const invalid = [
      '会议：2024年2月30日', // non-leap February has 28 days
      '会议：2026年2月30日', // non-leap February has 28 days
      '会议：2026年4月31日', // April has 30 days
      '会议：2026年6月31日', // June has 30 days
    ];
    for (const text of invalid) {
      const results = parseTemporal(text, { referenceDate: FIXED_NOW });
      const dateResult = results.find(
        (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
      );
      expect(dateResult, `must not emit a date for ${text}`).toBeUndefined();
    }
  });

  it('keeps leap day and the last valid day of short months', () => {
    const valid: [string, string][] = [
      ['会议：2024年2月29日', '2024-02-29'], // leap day
      ['会议：2024年2月28日', '2024-02-28'],
      ['会议：2026年4月30日', '2026-04-30'],
      ['会议：2024年12月31日', '2024-12-31'],
    ];
    for (const [text, expected] of valid) {
      const results = parseTemporal(text, { referenceDate: FIXED_NOW });
      const dateResult = results.find(
        (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
      );
      expect(dateResult).toBeDefined();
      expect(dateResult!.date).toBe(expected);
    }
  });

  it('validates the day against the era year calendar', () => {
    // 令和6年 is 2024 (a leap year): 2月29日 is valid, 2月30日 is not.
    // 令和5年 is 2023 (not a leap year): 2月29日 is not valid.
    const invalid = ['令和6年2月30日', '令和5年2月29日', '令和6年4月31日'];
    for (const text of invalid) {
      const results = parseTemporal(text, { referenceDate: FIXED_NOW });
      const dateResult = results.find(
        (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
      );
      expect(dateResult, `must not emit a date for ${text}`).toBeUndefined();
    }
    const leap = parseTemporal('令和6年2月29日', { referenceDate: FIXED_NOW });
    const leapDate = leap.find(
      (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
    );
    expect(leapDate).toBeDefined();
    expect(leapDate!.date).toBe('2024-02-29');
  });

  it('reads digit-spelled Chinese years as the stated year, not as a sum of digits', () => {
    // A year spelled out digit by digit ("一九九八") is a number written in
    // words, not an arithmetic expression: 1+9+9+8 is not 1998. The current
    // accumulator sums the digits and then JS Date maps 27 to 1927, silently
    // inventing a date seven decades away from the one in the document.
    const cases: [string, string][] = [
      ['会议：一九九八年三月十五日', '1998-03-15'],
      ['会议：二零二四年一月十五日', '2024-01-15'],
      ['会议：二〇二四年一月十五日', '2024-01-15'],
      ['会议：二千零二十四年一月十五日', '2024-01-15'],
      ['会议：二零零八年八月八日', '2008-08-08'],
    ];
    for (const [text, expected] of cases) {
      const results = parseTemporal(text, { referenceDate: FIXED_NOW });
      const dateResult = results.find(
        (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
      );
      expect(dateResult, `must emit a date for ${text}`).toBeDefined();
      expect(dateResult!.date, text).toBe(expected);
    }
  });

  it('keeps the whole digit-spelled Chinese year in matchedText', () => {
    // The date pattern must consume 零/〇 as part of the year span. Otherwise
    // "二零二四年" is truncated to "二四", and grounding cannot find the text
    // the result claims to be grounded in.
    const results = parseTemporal('会议：一九九八年三月十五日', { referenceDate: FIXED_NOW });
    const dateResult = results.find(
      (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
    );
    expect(dateResult?.matchedText).toBe('一九九八年三月十五日');
  });

  it('does not invent a current-year month from a month inside an absolute date', () => {
    // "三月" in "一九九八年三月十五日" belongs to 1998. Re-reading it as a
    // relative month emits 2027-03-01 — a date the document never stated.
    const embedded = parseTemporal('会议：一九九八年三月十五日', { referenceDate: FIXED_NOW });
    expect(embedded.filter((r) => r.granularity === 'month' && r.date !== null)).toEqual([]);

    // A month written on its own is still a legitimate relative month.
    const standalone = parseTemporal('会议定在三月', { referenceDate: FIXED_NOW });
    expect(standalone.some((r) => r.granularity === 'month' && r.date !== null)).toBe(true);
  });

  it('rejects unrepresentable years instead of emitting NaN', () => {
    // 二亿 is 200,000,000, beyond JS Date's representable range; 零年 is not a
    // Gregorian year. Large but representable years (一万年 = 10000) stay valid.
    const impossible = ['会议：二亿年一月一日', '会议：零年一月一日'];
    for (const text of impossible) {
      const results = parseTemporal(text, { referenceDate: FIXED_NOW });
      expect(
        results.filter((r) => r.date !== null),
        text,
      ).toEqual([]);
      expect(
        results.some((r) => r.date?.includes('NaN')),
        text,
      ).toBe(false);
    }
    const representable = parseTemporal('会议：二萬年一月一日', { referenceDate: FIXED_NOW });
    const dateResult = representable.find(
      (r) => r.date !== null && r.matchedText.includes('年') && r.matchedText.includes('月'),
    );
    expect(dateResult!.date).toBe('20000-01-01');
  });

  it('does not recycle a rejected absolute date into a relative month', () => {
    // 1998-02-30 does not exist. Refusing the date but then emitting "二月"
    // as next February invents a date that the document never stated.
    const results = parseTemporal('会议：一九九八年二月三十日', { referenceDate: FIXED_NOW });
    expect(results.filter((r) => r.granularity === 'month' && r.date !== null)).toEqual([]);

    const standalone = parseTemporal('会议定在二月', { referenceDate: FIXED_NOW });
    expect(standalone.some((r) => r.granularity === 'month' && r.date !== null)).toBe(true);
  });
});

// ─── CJK Times ───────────────────────────────────────────────────────

describe('parseTemporal — CJK times', () => {
  it('parses 下午3点 (3 PM)', () => {
    const results = parseTemporal('明天下午3点开会', { referenceDate: FIXED_NOW });
    // Should find both the date (明天) and time (下午3点)
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
    expect(timeResult!.time).toBe('15:00:00');
  });

  it('parses 上午9点 (9 AM)', () => {
    const results = parseTemporal('上午9点开始');
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
    expect(timeResult!.time).toBe('09:00:00');
  });

  it('parses 下午3点30分 (3:30 PM)', () => {
    const results = parseTemporal('下午3点30分');
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
    expect(timeResult!.time).toBe('15:30:00');
  });

  it('parses 上午9点半 (9:30 AM with half-past)', () => {
    const results = parseTemporal('上午9点半');
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
  });

  it('parses 凌晨2点 (2 AM early morning)', () => {
    const results = parseTemporal('凌晨2点出发');
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
    expect(timeResult!.time).toBe('02:00:00');
  });

  it('parses 晚上8点 (8 PM)', () => {
    const results = parseTemporal('晚上8点关门');
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
    expect(timeResult!.time).toBe('20:00:00');
  });

  it('parses 中午12点 (12 noon)', () => {
    const results = parseTemporal('中午12点午餐');
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
    expect(timeResult!.time).toBe('12:00:00');
  });

  it('reads a night-marker 12 o\u{2019}clock as midnight (00:00), not noon', () => {
    // 24-hour convention: 夜晚/午夜/深夜/夜里 12:00 = 24:00 = 00:00 of the
    // next day. The reference date carries no date here, so assert on time.
    const midnightCases = [
      ['晚上12点', '00:00:00'],
      ['午夜12点', '00:00:00'],
      ['深夜12点', '00:00:00'],
      ['夜里12点', '00:00:00'],
    ] as const;
    for (const [text, expected] of midnightCases) {
      const hit = parseTemporal(text, { referenceDate: FIXED_NOW }).find((r) => r.time);
      expect(hit, text).toBeDefined();
      expect(hit!.time, text).toBe(expected);
    }
  });

  it('keeps the whole night marker in matchedText (grounding)', () => {
    // A truncated "夜12点" for input "午夜12点" claims grounding in text the
    // document never wrote, the same failure mode as a clipped absolute year.
    for (const text of ['午夜12点', '深夜12点'] as const) {
      const hit = parseTemporal(text, { referenceDate: FIXED_NOW }).find((r) => r.time);
      expect(hit!.matchedText, text).toBe(text);
    }
  });

  it('keeps noon/afternoon 12 at 12:00 while morning 12 becomes 00:00', () => {
    const noonCases = [
      ['中午12点', '12:00:00'],
      ['下午12点', '12:00:00'],
    ] as const;
    for (const [text, expected] of noonCases) {
      const hit = parseTemporal(text, { referenceDate: FIXED_NOW }).find((r) => r.time);
      expect(hit!.time, text).toBe(expected);
    }
    const morningCases = [
      ['凌晨12点', '00:00:00'],
      ['上午12点', '00:00:00'],
    ] as const;
    for (const [text, expected] of morningCases) {
      const hit = parseTemporal(text, { referenceDate: FIXED_NOW }).find((r) => r.time);
      expect(hit!.time, text).toBe(expected);
    }
  });

  it('parses Japanese 午後3時 (3 PM in Japanese)', () => {
    const results = parseTemporal('明日午後3時に会議');
    const timeResult = results.find((r) => r.time);
    expect(timeResult).toBeDefined();
  });
});

// ─── Day of week ─────────────────────────────────────────────────────

describe('parseTemporal — day of week', () => {
  it('parses 下周三 (next Wednesday)', () => {
    const results = parseTemporal('下周三开会', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
  });

  it('parses 周一 (Monday — this week)', () => {
    const results = parseTemporal('周一交报告', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
  });

  it('parses 上周五 (last Friday)', () => {
    const results = parseTemporal('上周五完成的', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
  });

  it('parses Japanese 来週水曜日 (next Wednesday)', () => {
    const results = parseTemporal('来週水曜日', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
  });

  it('parses English next Monday', () => {
    const results = parseTemporal('meeting next Monday', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
  });
});

// ─── Named months ────────────────────────────────────────────────────

describe('parseTemporal — named months', () => {
  it('parses 三月 (March)', () => {
    const results = parseTemporal('三月出发', { referenceDate: FIXED_NOW });
    expect(results.length).toBeGreaterThanOrEqual(1);
    if (results.length > 0) {
      expect(results[0]!.date).toContain('-03-');
    }
  });

  it('parses 十二月 (December)', () => {
    const results = parseTemporal('十二月开会', { referenceDate: FIXED_NOW });
    expect(results.length).toBeGreaterThanOrEqual(1);
  });
});

// ─── Two-digit months (leftmost grounded span) ───────────────────────
// A numeric month pattern such as "1月" or "一月" also matches the tail of
// "11月" / "十一月". Returning on the first pattern in month order therefore
// fabricates January/February for a document that said November/December.
describe('parseTemporal — two-digit months', () => {
  it('reads 11月 as November, not the 1月 tail', () => {
    const [result] = parseTemporal('会议在11月', { referenceDate: FIXED_NOW });
    expect(result?.date).toContain('-11-');
    expect(result?.matchedText).toBe('11月');
  });

  it('reads 12月 as December, not the 2月 tail', () => {
    const [result] = parseTemporal('会议在12月', { referenceDate: FIXED_NOW });
    expect(result?.date).toContain('-12-');
    expect(result?.matchedText).toBe('12月');
  });

  it('reads 十一月 as month 11, not the tail 一月', () => {
    const [result] = parseTemporal('会议在十一月', { referenceDate: FIXED_NOW });
    expect(result?.date).toContain('-11-');
    expect(result?.matchedText).toBe('十一月');
  });

  it('reads 十二月 as month 12, not the tail 二月', () => {
    const [result] = parseTemporal('会议在十二月', { referenceDate: FIXED_NOW });
    expect(result?.date).toContain('-12-');
    expect(result?.matchedText).toBe('十二月');
  });

  it('reads a two-digit month followed by a day', () => {
    const [result] = parseTemporal('十一月十四日出发', { referenceDate: FIXED_NOW });
    expect(result?.date).toContain('-11-');
  });

  it('uses the leftmost written month when two appear', () => {
    const [result] = parseTemporal('十一月和一月', { referenceDate: FIXED_NOW });
    expect(result?.date).toContain('-11-');
  });

  it('keeps the leftmost month even when a later one has a lower lexicon index', () => {
    // 一月 is entry 1; 十一月 is entry 11. A later-vocabulary month written to
    // the right must not replace the leftmost one already selected.
    const [result] = parseTemporal('一月和十一月', { referenceDate: FIXED_NOW });
    expect(result?.date).toContain('-01-');
  });

  it('keeps single-digit and ten-month controls unchanged', () => {
    expect(parseTemporal('一月', { referenceDate: FIXED_NOW })[0]?.date).toContain('-01-');
    expect(parseTemporal('1月', { referenceDate: FIXED_NOW })[0]?.date).toContain('-01-');
    expect(parseTemporal('10月', { referenceDate: FIXED_NOW })[0]?.date).toContain('-10-');
    expect(parseTemporal('十月', { referenceDate: FIXED_NOW })[0]?.date).toContain('-10-');
  });
});

// ─── Korean ──────────────────────────────────────────────────────────

describe('parseTemporal — Korean', () => {
  it('parses 오늘 (today)', () => {
    const results = parseTemporal('오늘 회의', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-15');
  });

  it('parses 내일 (tomorrow)', () => {
    const results = parseTemporal('내일 출발', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2024-06-16');
  });

  it('parses 어제 (yesterday)', () => {
    const results = parseTemporal('어제 완료', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(1);
  });
});

// ─── Edge cases ──────────────────────────────────────────────────────

describe('parseTemporal — edge cases', () => {
  it('returns empty array for non-temporal text', () => {
    const results = parseTemporal('没有任何时间信息', { referenceDate: FIXED_NOW });
    expect(results).toHaveLength(0);
  });

  it('returns empty for plain English without time context', () => {
    const results = parseTemporal('hello world');
    expect(results).toHaveLength(0);
  });

  it('handles empty text', () => {
    const results = parseTemporal('');
    expect(results).toHaveLength(0);
  });

  it('respects reference date for relative expressions', () => {
    const refDate = new Date('2025-01-01T12:00:00Z');
    const results = parseTemporal('明天', { referenceDate: refDate });
    expect(results).toHaveLength(1);
    expect(results[0]!.date).toBe('2025-01-02');
  });

  it('sorts results by confidence descending', () => {
    const results = parseTemporal('今天下午3点开会', { referenceDate: FIXED_NOW });
    // Results should be sorted by confidence desc
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1]!.confidence).toBeGreaterThanOrEqual(results[i]!.confidence);
    }
  });

  it('includes matchedText and offset in results', () => {
    const results = parseTemporal('今天下午3点开会', { referenceDate: FIXED_NOW });
    for (const r of results) {
      expect(r.matchedText).toBeTruthy();
      expect(r.offset).toBeGreaterThanOrEqual(0);
    }
  });
});

// ─── Lunar Calendar ─────────────────────────────────────────────────

describe('parseTemporal — lunar calendar', () => {
  it('parses lunar new year (农历正月初一)', () => {
    const results = parseTemporal('农历正月初一', { referenceDate: FIXED_NOW });
    expect(results.length).toBeGreaterThanOrEqual(1);
    const dateResult = results.find((r) => r.date !== null);
    expect(dateResult).toBeDefined();
    expect(dateResult!.confidence).toBeGreaterThanOrEqual(0.65);
  });

  it('parses lunar new year eve (农历腊月三十)', () => {
    const results = parseTemporal('农历腊月三十团年', { referenceDate: FIXED_NOW });
    const dateResult = results.find((r) => r.date !== null);
    expect(dateResult).toBeDefined();
  });

  it('parses Mid-Autumn festival (农历八月十五)', () => {
    const results = parseTemporal('农历八月十五中秋节', { referenceDate: FIXED_NOW });
    const dateResult = results.find((r) => r.date !== null);
    expect(dateResult).toBeDefined();
  });
});

// ─── Korean Dangi ──────────────────────────────────────────────────

describe('parseTemporal — Korean Dangi', () => {
  it('parses Dangi year (단기 4357년)', () => {
    const results = parseTemporal('단기 4357년', { referenceDate: FIXED_NOW });
    const yearResult = results.find((r) => r.granularity === 'year');
    expect(yearResult).toBeDefined();
    expect(yearResult!.date).toBe('2024-01-01');
  });

  it('parses Dangi with hanja (檀紀 4357)', () => {
    const results = parseTemporal('檀紀 4357년에', { referenceDate: FIXED_NOW });
    expect(results.length).toBeGreaterThanOrEqual(1);
  });
});

// ─── Accuracy benchmark — Chinese temporal ≥ 95% ────────────────────

describe('parseTemporal — CJK accuracy ≥ 95%', () => {
  interface AccuracyCase {
    text: string;
    expectedDate?: string;
    expectedTime?: string;
  }

  const allCases: AccuracyCase[] = [
    { text: '今天', expectedDate: '2024-06-15' },
    { text: '明天', expectedDate: '2024-06-16' },
    { text: '后天', expectedDate: '2024-06-17' },
    { text: '昨天', expectedDate: '2024-06-14' },
    { text: '前天', expectedDate: '2024-06-13' },
    { text: '明日', expectedDate: '2024-06-16' },
    { text: '昨日', expectedDate: '2024-06-14' },
    { text: '今日', expectedDate: '2024-06-15' },
    { text: '2024年1月15日', expectedDate: '2024-01-15' },
    { text: '2024年12月31日', expectedDate: '2024-12-31' },
    { text: '下午3点', expectedTime: '15:00:00' },
    { text: '上午9点', expectedTime: '09:00:00' },
    { text: '下午3点30分', expectedTime: '15:30:00' },
    { text: '凌晨2点', expectedTime: '02:00:00' },
    { text: '晚上8点', expectedTime: '20:00:00' },
    { text: '中午12点', expectedTime: '12:00:00' },
    { text: '오늘', expectedDate: '2024-06-15' },
    { text: '내일', expectedDate: '2024-06-16' },
    { text: '어제', expectedDate: '2024-06-14' },
  ];

  it('Chinese temporal parsing accuracy ≥ 95% (19 cases)', () => {
    let passed = 0;
    for (const { text, expectedDate, expectedTime } of allCases) {
      const results = parseTemporal(text, { referenceDate: FIXED_NOW });
      if (expectedDate) {
        const dateMatch = results.find((r) => r.date === expectedDate);
        if (dateMatch) passed++;
        else
          console.log(
            `FAIL: "${text}" expected date ${expectedDate}, got:`,
            results.map((r) => r.date),
          );
      } else if (expectedTime) {
        const timeMatch = results.find((r) => r.time === expectedTime);
        if (timeMatch) passed++;
        else
          console.log(
            `FAIL: "${text}" expected time ${expectedTime}, got:`,
            results.map((r) => r.time),
          );
      }
    }
    const accuracy = passed / allCases.length;
    expect(
      accuracy,
      `CJK temporal accuracy: ${passed}/${allCases.length} = ${(accuracy * 100).toFixed(1)}%`,
    ).toBeGreaterThanOrEqual(0.95);
  });
});

// ─── Sexagenary cycle ────────────────────────────────────────────────

describe('parseTemporal — sexagenary years', () => {
  it('maps a sexagenary name to its occurrence in the current cycle', () => {
    // 1984 is 甲子; the next occurrence is 2044, which is nearer to the
    // 2024 reference than the 1984 one.
    const results = parseTemporal('甲子年', { referenceDate: FIXED_NOW });
    const yearResult = results.find((r) => r.granularity === 'year');
    expect(yearResult).toBeDefined();
    expect(yearResult!.date).toBe('2044-01-01');
    expect(yearResult!.confidence).toBe(0.7);
    expect(yearResult!.matchedText).toBe('甲子');
  });

  it('keeps a sexagenary year that falls in the reference year', () => {
    // 2024 is 甲辰 (1984 + 40), and it must not be pushed another 60 years.
    const results = parseTemporal('甲辰年', { referenceDate: FIXED_NOW });
    const yearResult = results.find((r) => r.granularity === 'year');
    expect(yearResult).toBeDefined();
    expect(yearResult!.date).toBe('2024-01-01');
  });
});
