/**
 * Gregorian month-length lookup shared by every numeric-date path in the
 * extract package: the schema type-coercion gate (this module's sibling),
 * the document value normalizer, and the temporal parser.
 *
 * JS `Date` silently rolls an impossible day forward — `new Date(2026, 1, 30)`
 * becomes 2 March — which would let a code path emit a date the source never
 * stated and that grounding cannot justify. Validating the day against the
 * real month length before constructing a Date keeps results faithful to the
 * text. Keeping a single definition prevents the three callers from diverging.
 */
export function daysInMonth(year: number, month: number): number {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  if (month === 2 && isLeap) return 29;
  return lengths[month - 1]!;
}
