/**
 * Linear-time string scanning helpers.
 *
 * Several extractor normalizers strip punctuation, collapse whitespace or find
 * email addresses in document text. Equivalent regular expressions such as
 * `/[.,;:]+$/` or `/[A-Za-z0-9._%+-]+@.../g` backtrack polynomially on long
 * runs of characters that never complete a match, so the hot paths use these
 * explicit scanners instead: every helper reads each character a bounded
 * number of times and has no nested quantifiers.
 */

/** Remove every trailing character contained in `chars`. */
export function trimTrailingSet(value: string, chars: string): string {
  let end = value.length;
  while (end > 0 && chars.includes(value[end - 1]!)) end--;
  return value.slice(0, end);
}

/** Remove every leading character contained in `chars`. */
export function trimLeadingSet(value: string, chars: string): string {
  let start = 0;
  while (start < value.length && chars.includes(value[start]!)) start++;
  return value.slice(start);
}

/** True for the ECMAScript `\s` character class. */
export function isWhitespaceChar(ch: string): boolean {
  return (
    ch === ' ' ||
    ch === '\t' ||
    ch === '\n' ||
    ch === '\r' ||
    ch === '\f' ||
    ch === '\v' ||
    ch === '\u00a0' ||
    ch === '\u1680' ||
    ch === '\u2028' ||
    ch === '\u2029' ||
    ch === '\u202f' ||
    ch === '\u205f' ||
    ch === '\u3000' ||
    ch === '\ufeff' ||
    (ch >= '\u2000' && ch <= '\u200a')
  );
}

/** Remove every trailing character satisfying `predicate`. */
export function trimTrailingWhere(value: string, predicate: (ch: string) => boolean): string {
  let end = value.length;
  while (end > 0 && predicate(value[end - 1]!)) end--;
  return value.slice(0, end);
}

/** Collapse runs of characters in `chars` into a single space. */
export function collapseCharRuns(value: string, chars: string): string {
  const out: string[] = [];
  let inRun = false;
  for (const ch of value) {
    if (chars.includes(ch)) {
      if (!inRun) out.push(' ');
      inRun = true;
    } else {
      out.push(ch);
      inRun = false;
    }
  }
  return out.join('');
}

/** Collapse runs of ECMAScript whitespace into a single space. */
export function collapseWhitespace(value: string): string {
  const out: string[] = [];
  let inRun = false;
  for (const ch of value) {
    if (isWhitespaceChar(ch)) {
      if (!inRun) out.push(' ');
      inRun = true;
    } else {
      out.push(ch);
      inRun = false;
    }
  }
  return out.join('');
}

/** Remove trailing '/' characters without a backtracking regex. */
export function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') end--;
  return value.slice(0, end);
}

/** One email address located by {@link scanEmails}. */
export interface ScannedEmail {
  readonly raw: string;
  readonly index: number;
  readonly local: string;
  readonly domain: string;
}

function isEmailLocalChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return true; // 0-9
  if (code >= 65 && code <= 90) return true; // A-Z
  if (code >= 97 && code <= 122) return true; // a-z
  return ch === '.' || ch === '_' || ch === '%' || ch === '+' || ch === '-';
}

function isDomainLabelChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return true;
  if (code >= 65 && code <= 90) return true;
  if (code >= 97 && code <= 122) return true;
  return ch === '-';
}

/**
 * Find email addresses the way `/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g` does:
 * leftmost non-overlapping matches, greedy local part and greedy dotted
 * domain, in linear time.
 */
export function scanEmails(text: string): ScannedEmail[] {
  const out: ScannedEmail[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const at = text.indexOf('@', cursor);
    if (at < 0) break;
    let start = at;
    while (start > cursor && isEmailLocalChar(text[start - 1]!)) start--;
    if (start === at) {
      cursor = at + 1;
      continue;
    }
    // Domain: at least two labels separated by dots, greedily extended.
    let end = at + 1;
    let labelEnd = end;
    while (labelEnd < text.length && isDomainLabelChar(text[labelEnd]!)) labelEnd++;
    if (labelEnd === end) {
      cursor = at + 1;
      continue;
    }
    end = labelEnd;
    let sawDot = false;
    while (end < text.length && text[end] === '.') {
      let nextLabel = end + 1;
      while (nextLabel < text.length && isDomainLabelChar(text[nextLabel]!)) nextLabel++;
      if (nextLabel === end + 1) break;
      sawDot = true;
      end = nextLabel;
    }
    // Trailing dots were consumed only as part of a label; a dangling dot is
    // left outside the match by the greedy loop above.
    if (!sawDot) {
      cursor = at + 1;
      continue;
    }
    out.push({
      raw: text.slice(start, end),
      index: start,
      local: text.slice(start, at),
      domain: text.slice(at + 1, end),
    });
    cursor = end;
  }
  return out;
}
