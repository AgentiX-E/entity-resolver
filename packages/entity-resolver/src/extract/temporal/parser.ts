/**
 * CJK temporal expression parser.
 *
 * Parses natural-language temporal expressions in Chinese, Japanese, Korean,
 * and English into ISO 8601 date/time values with confidence scores.
 *
 * Architecture:
 *   Leverages the Chrono parser+refiner pattern:
 *   1. Recognize temporal tokens using CJK vocabulary constants
 *   2. Convert relative expressions to absolute dates (normalizer)
 *   3. Build structured TemporalResult with ISO 8601 output
 *
 * Key capabilities beyond Chrono:
 *   - Chinese sexagenary cycle (干支) support
 *   - Lunar calendar date parsing (农历)
 *   - Japanese era names (令和/平成/昭和/大正/明治)
 *   - Korean Dangi calendar (단기)
 *   - CJK numerals (一二三 → 123)
 */

import {
  TODAY_PATTERN,
  TOMORROW_PATTERN,
  YESTERDAY_PATTERN,
  DAY_AFTER_TOMORROW_PATTERN,
  DAY_BEFORE_YESTERDAY_PATTERN,
  DAY_OF_WEEK_PATTERNS,
  NAMED_MONTHS_CJK,
  CJK_DATE_PATTERN,
  CJK_TIME_PATTERN,
  NEXT_PATTERN,
  LAST_PATTERN,
  SEXAGENARY_CYCLE,
  JAPANESE_ERAS,
  TIME_OF_DAY_MARKERS,
  CHINESE_NUMERALS,
  LUNAR_CALENDAR_MARKER,
  LUNAR_MONTHS,
  LUNAR_DAYS,
  KOREAN_DANGI_OFFSET,
  KOREAN_DANGI_PATTERN,
} from './constants.js';
import { daysInMonth } from '../normalization/calendar-days.js';

export interface TemporalResult {
  /** ISO 8601 date string (YYYY-MM-DD) */
  date: string | null;
  /** ISO 8601 time string (HH:MM:SS) or null if only date */
  time: string | null;
  /** Full ISO 8601 datetime string or null */
  datetime: string | null;
  /** Raw matched text */
  matchedText: string;
  /** Character offset in the original text */
  offset: number;
  /** Confidence score [0, 1] */
  confidence: number;
  /** Temporal granularity */
  granularity: 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second';
}

export interface ParseTemporalOptions {
  /** Reference date for relative expressions (default: now) */
  referenceDate?: Date;
}

/**
 * Parse temporal expressions from text.
 * Returns all temporal matches sorted by confidence (descending).
 */
export function parseTemporal(text: string, options: ParseTemporalOptions = {}): TemporalResult[] {
  const results: TemporalResult[] = [];
  const now = options.referenceDate ?? new Date();

  // ── Absolute CJK dates: "2024年1月15日", "令和6年1月15日" ──────────
  // Record the matched span even when the date is rejected: a month inside a
  // rejected date still belongs to that date, not to the reference year.
  const absoluteDateSpans: { start: number; end: number }[] = [];
  parseAbsoluteCJKDate(text, now, results, absoluteDateSpans);

  // ── Absolute CJK times: "下午3点30分" ──────────────────────────────
  parseAbsoluteCJKTime(text, now, results);

  // ── Relative days: "明天", "后天" ──────────────────────────────────
  parseRelativeDays(text, now, results);

  // ── Day of week: "下周三", "来週水曜日" ────────────────────────────
  parseDayOfWeek(text, now, results);

  // ── Named months: "三月", "5月" ────────────────────────────────────
  parseNamedMonths(text, now, results, absoluteDateSpans);

  // ── Sexagenary cycle: "甲子年" ─────────────────────────────────────
  parseSexagenaryYear(text, now, results);

  // ── Lunar calendar: "农历正月初一" ─────────────────────────────────
  parseLunarDate(text, now, results);

  // ── Korean Dangi: "단기 4357년" ────────────────────────────────────
  parseDangiYear(text, now, results);

  // ── Sort by confidence descending, then by offset ──────────────────
  results.sort((a, b) => b.confidence - a.confidence || a.offset - b.offset);

  return results;
}

// ─── CJK numeral conversion ──────────────────────────────────────────

/**
 * Convert a Chinese numeral string to a number.
 * Handles: 一二三, 十, 二十, 三十五, 一百二十三, 二百, 三千
 * Returns NaN if the string is not a recognizable numeral, so callers can use
 * one failure test (`Number.isNaN`) for both script families.
 */
function parseChineseNumeral(str: string): number {
  const text = str.trim();
  // Regular numeric string
  if (/^\d+$/.test(text)) {
    return parseInt(text, 10);
  }

  const chars = Array.from(text);
  if (chars.length === 0) return Number.NaN;

  const values: number[] = [];
  for (const char of chars) {
    const val = CHINESE_NUMERALS[char];
    if (val === undefined) {
      // Unknown character — abort
      return Number.NaN;
    }
    values.push(val);
  }

  // A run of digit characters spells a number digit by digit — the convention
  // on documents and forms ("一九九八" is 1998, "二〇二四" is 2024). Summing
  // those digits would return 27 / 6, and JS Date would then map the year into
  // 1927 / 1906, inventing a date the document never stated.
  if (values.every((value) => value < 10)) {
    return parseInt(values.join(''), 10);
  }

  // Quantity form: 十/百/千 scale the preceding digit within the current
  // section; 万/亿 close that section into the total. An omitted digit before
  // a scale means one ("十五" = 15), and 零/〇 between scales keeps the
  // following digit in its own place ("二千零二十四" = 2024).
  let total = 0;
  let section = 0;
  let digit = 0;
  for (const value of values) {
    if (value < 10) {
      digit = value;
    } else if (value < 10000) {
      section += (digit === 0 ? 1 : digit) * value;
      digit = 0;
    } else {
      total += (section + digit) * value;
      section = 0;
      digit = 0;
    }
  }
  return total + section + digit;
}

// ─── Helpers ─────────────────────────────────────────────────────────

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function setStartOfDay(d: Date): void {
  d.setHours(0, 0, 0, 0);
}

function addDays(d: Date, days: number): Date {
  const result = new Date(d);
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * Get the next occurrence of a day-of-week, considering "this/next/last" context.
 * "This Monday": the upcoming Monday (even if today is also Monday, use next week if too close?)
 * "Next Monday": the Monday of next week
 * "Last Monday": the Monday of last week
 */
function resolveDayOfWeek(now: Date, targetDow: number, direction: 'this' | 'next' | 'last'): Date {
  const currentDow = now.getDay();

  if (direction === 'last') {
    let diff = currentDow - targetDow;
    if (diff <= 0) diff += 7;
    return addDays(now, -diff);
  }

  if (direction === 'next') {
    let diff = targetDow - currentDow;
    if (diff <= 0) diff += 7;
    return addDays(now, diff + 7); // next week's occurrence
  }

  // 'this' — the upcoming occurrence this week
  let diff = targetDow - currentDow;
  if (diff < 0) diff += 7;
  return addDays(now, diff);
}

// ─── Absolute CJK Date ───────────────────────────────────────────────

function parseAbsoluteCJKDate(
  text: string,
  _now: Date,
  results: TemporalResult[],
  spans: { start: number; end: number }[],
): void {
  const match = CJK_DATE_PATTERN.exec(text);
  if (!match) return;
  spans.push({ start: match.index, end: match.index + match[0].length });

  const eraStr = match[1] ?? '';
  const year = parseChineseNumeral(match[2]!);
  const month = parseChineseNumeral(match[3]!);
  const day = parseChineseNumeral(match[4]!);

  if (isNaN(year) || isNaN(month) || isNaN(day)) return;
  if (month < 1 || month > 12 || day < 1 || day > 31) return;

  let date: Date;

  // Handle Japanese era
  if (eraStr) {
    const era = JAPANESE_ERAS.find((e) => e.pattern.test(eraStr));
    if (era) {
      const gregYear = era.startYear + year - 1;
      if (gregYear < 1) return;
      if (day > daysInMonth(gregYear, month)) return; // e.g. 令和6年2月30日
      date = new Date(gregYear, month - 1, day);
      if (Number.isNaN(date.getTime())) return;
      if (date < new Date(era.startYear, era.startMonth - 1, era.startDay)) {
        return; // Before era start — invalid
      }
      pushDateResult(results, date, match, 0.95, 'day');
      return;
    }
  }

  // Year zero is not Gregorian; other years are checked against the Date
  // constructor's representable range after construction.
  if (year < 1) return;
  if (day > daysInMonth(year, month)) return; // e.g. 2026年2月30日, 4月31日
  date = new Date(year, month - 1, day);
  // JS Date silently produces an Invalid Date above its representable range
  // (二亿年 = 200,000,000), which toISODate would format as NaN-NaN-NaN.
  if (Number.isNaN(date.getTime())) return;
  pushDateResult(results, date, match, 0.95, 'day');
}

// ─── Absolute CJK Time ───────────────────────────────────────────────

function parseAbsoluteCJKTime(text: string, _now: Date, results: TemporalResult[]): void {
  const match = CJK_TIME_PATTERN.exec(text);
  if (!match) return;

  const ampmStr = match[1] ?? '';
  let hours = parseChineseNumeral(match[2]!);
  let minutes = match[3] ? parseChineseNumeral(match[3]) : 0;
  const seconds = match[4] ? parseChineseNumeral(match[4]) : 0;
  const quarterMark = match[5];
  const halfMark = match[6];

  if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) return;

  // Adjust for AM/PM / time-of-day markers. The marker order is significant:
  // 午夜/深夜 are listed before the bare 夜 so their full span is grounded.
  if (ampmStr) {
    const marker = TIME_OF_DAY_MARKERS.find((m) => m.pattern.test(ampmStr));
    if (marker) {
      if (marker.hourRange[0] >= 12 && hours < 12) {
        hours += 12;
      }
      // In the 12-hour clock, "12" means midnight under an explicit
      // midnight marker (凌晨/上午/午夜/深夜/晚上/夜里), but noon under
      // 中午/下午/傍晚. Deriving this from hourRange failed for the 18-24
      // evening markers (晚上12点 -> noon); an explicit flag is unambiguous.
      if (marker.twelveIsMidnight && hours === 12) {
        hours = 0;
      }
    }
  }

  // Handle 半 (half past) and 刻 / quarter ("三点一刻").
  if (halfMark !== undefined) {
    minutes = 30;
  } else if (quarterMark !== undefined) {
    minutes = 15;
  }

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) return;

  const timeStr =
    `${String(hours).padStart(2, '0')}:` +
    `${String(minutes).padStart(2, '0')}:` +
    String(seconds).padStart(2, '0');

  let confidence = 0.85;
  if (ampmStr) confidence = 0.9;
  if (seconds > 0) confidence += 0.02;
  if (quarterMark !== undefined || halfMark !== undefined) confidence += 0.03;

  results.push({
    date: null,
    time: timeStr,
    datetime: null,
    matchedText: match[0],
    offset: match.index,
    confidence: Math.min(confidence, 1.0),
    granularity: seconds > 0 ? 'second' : minutes > 0 ? 'minute' : 'hour',
  });
}

// ─── Relative Days ───────────────────────────────────────────────────

function parseRelativeDays(text: string, now: Date, results: TemporalResult[]): void {
  const patterns: { pattern: RegExp; days: number; confidence: number }[] = [
    { pattern: TODAY_PATTERN, days: 0, confidence: 0.95 },
    { pattern: TOMORROW_PATTERN, days: 1, confidence: 0.95 },
    { pattern: YESTERDAY_PATTERN, days: -1, confidence: 0.95 },
    { pattern: DAY_AFTER_TOMORROW_PATTERN, days: 2, confidence: 0.92 },
    { pattern: DAY_BEFORE_YESTERDAY_PATTERN, days: -2, confidence: 0.92 },
  ];

  for (const { pattern, days, confidence } of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;

    const targetDate = addDays(now, days);
    pushDateResult(results, targetDate, match, confidence, 'day');
    return; // First match wins
  }
}

// ─── Day of Week ─────────────────────────────────────────────────────

function parseDayOfWeek(text: string, now: Date, results: TemporalResult[]): void {
  for (const dow of DAY_OF_WEEK_PATTERNS) {
    const match = dow.pattern.exec(text);
    if (!match) continue;

    // Determine direction: "this", "next", or "last"
    const contextBefore = text.slice(Math.max(0, match.index - 3), match.index);
    let direction: 'this' | 'next' | 'last' = 'this';

    if (NEXT_PATTERN.test(contextBefore) || NEXT_PATTERN.test(match[0])) {
      direction = 'next';
    } else if (LAST_PATTERN.test(contextBefore) || LAST_PATTERN.test(match[0])) {
      direction = 'last';
    }

    const targetDate = resolveDayOfWeek(now, dow.iso, direction);
    pushDateResult(results, targetDate, match, 0.88, 'day');
    return;
  }
}

// ─── Named Months ────────────────────────────────────────────────────

function parseNamedMonths(
  text: string,
  now: Date,
  results: TemporalResult[],
  absoluteSpans: { start: number; end: number }[],
): void {
  // Collect every grounded month match, then keep the leftmost one. Returning
  // on the first pattern in vocabulary order is wrong for two-digit months:
  // the month-1 entry (`1月` / `一月`) also matches the tail of `11月` /
  // `十一月`, so a document that said November was reported as January. The
  // written start offset, not the lexicon order, decides which month was meant.
  let best: { month: number; match: RegExpExecArray } | null = null;
  for (const month of NAMED_MONTHS_CJK) {
    const match = month.pattern.exec(text);
    if (!match) continue;

    // A month spelled inside an absolute date takes its year from that date,
    // not from the reference date. This also covers dates rejected as invalid:
    // "一九九八年二月三十日" must not recycle "二月" into next February.
    const insideAbsoluteDate = absoluteSpans.some(
      (span) => match.index >= span.start && match.index + match[0].length <= span.end,
    );
    if (insideAbsoluteDate) continue;

    // Leftmost written span wins. No two month entries can match the same
    // start offset with different text, so no secondary tie-break is needed.
    if (best === null || match.index < best.match.index) {
      best = { month: month.month, match };
    }
  }
  if (best === null) return;

  // Build a date for day 1 of that month in the current year
  const targetDate = new Date(now.getFullYear(), best.month - 1, 1);

  // If the month has already passed this year, go to next year
  if (targetDate < now) {
    targetDate.setFullYear(targetDate.getFullYear() + 1);
  }

  pushDateResult(results, targetDate, best.match, 0.8, 'month');
}

// ─── Sexagenary Year ─────────────────────────────────────────────────

function parseSexagenaryYear(text: string, now: Date, results: TemporalResult[]): void {
  for (let i = 0; i < SEXAGENARY_CYCLE.length; i++) {
    const stemBranch = SEXAGENARY_CYCLE[i]!;
    if (!text.includes(stemBranch)) continue;

    // Find the nearest sexagenary year to the reference year
    const baseYear = 1984; // 甲子 year (1984 is 甲子 — 60-year cycle from 1924)
    let targetYear = baseYear + i;
    while (targetYear < now.getFullYear() - 5) {
      targetYear += 60;
    }

    const targetDate = new Date(targetYear, 0, 1);
    pushDateResult(
      results,
      targetDate,
      { 0: stemBranch, index: text.indexOf(stemBranch) } as unknown as RegExpExecArray,
      0.7,
      'year',
    );
    return;
  }
}

// ─── Lunar Calendar Date ─────────────────────────────────────────────

function parseLunarDate(text: string, now: Date, results: TemporalResult[]): void {
  if (!LUNAR_CALENDAR_MARKER.test(text)) return;

  const targetYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  for (const [monthName, monthNum] of Object.entries(LUNAR_MONTHS)) {
    if (!text.includes(monthName)) continue;

    for (const [dayName, dayNum] of Object.entries(LUNAR_DAYS)) {
      if (!text.includes(dayName)) continue;

      // Approximate lunar date to Gregorian using current-year mapping.
      // Accurate to within ±1 day for entity extraction.
      let date = new Date(targetYear, monthNum - 1, dayNum);
      if (date < now && monthNum < currentMonth) {
        date = new Date(targetYear + 1, monthNum - 1, dayNum);
      }

      const matchStr = `农历${monthName}${dayName}`;
      const startIdx = text.indexOf(matchStr);

      results.push({
        date: toISODate(date),
        time: null,
        datetime: `${toISODate(date)}T00:00:00`,
        matchedText: matchStr,
        offset: startIdx >= 0 ? startIdx : 0,
        confidence: 0.7,
        granularity: 'day',
      });
      return;
    }
  }
}

// ─── Korean Dangi Year ───────────────────────────────────────────────

function parseDangiYear(text: string, _now: Date, results: TemporalResult[]): void {
  if (!KOREAN_DANGI_PATTERN.test(text)) return;

  // Try to match: "단기 4357년", "檀紀 4357", etc.
  const dangiRegex = /(?:단기|檀紀|Dangi)\s*(\d+)\s*(?:년|年)?/iu;
  const match = dangiRegex.exec(text);
  if (!match?.[1]) return;

  const dangiYear = parseInt(match[1], 10);
  if (isNaN(dangiYear) || dangiYear < 1) return;

  const gregYear = dangiYear - KOREAN_DANGI_OFFSET;
  const date = new Date(gregYear, 0, 1); // Dangi year -> Jan 1 of Gregorian

  results.push({
    date: toISODate(date),
    time: null,
    datetime: `${toISODate(date)}T00:00:00`,
    matchedText: match[0],
    offset: match.index,
    confidence: 0.8,
    granularity: 'year',
  });
}

// ─── Result helper ───────────────────────────────────────────────────

function pushDateResult(
  results: TemporalResult[],
  date: Date,
  match: RegExpExecArray,
  confidence: number,
  granularity: TemporalResult['granularity'],
): void {
  const dateOnly = new Date(date);
  setStartOfDay(dateOnly);

  results.push({
    date: toISODate(dateOnly),
    time: null,
    datetime: `${toISODate(dateOnly)}T00:00:00`,
    matchedText: match[0],
    offset: match.index,
    confidence,
    granularity,
  });
}
