/**
 * Auto-config on person-registration schemas with three name fields.
 *
 * A real voter-registration schema carries `first_name`, `middle_name` and
 * `last_name`. The blocking name strategy consumes the first two name fields,
 * and the third one — a middle name — was left in the fallback pool. The
 * fallback applies a Soundex transform, whose small code alphabet collapses a
 * large pool into blocks of hundreds of records and quadratically explodes the
 * candidate set (on the NCVR replica board it made a 30,000-record zero-config
 * run exceed the heap). Every name field must be marked as consumed so the
 * fallback lands on a field that can partition the corpus.
 */
import { describe, it, expect } from 'vitest';
import { autoConfigure } from '../../auto-config/detector.js';
import type { RawRecord } from '../../types/core.js';

const surnames: string[] = [];
const firsts: string[] = [];
for (let i = 0; i < 200; i++) {
  const a = String.fromCharCode(65 + (i % 26));
  const b = String.fromCharCode(65 + Math.floor(i / 26));
  surnames.push(`${a}${b}SON`);
  firsts.push(`${b}${a}LIA`);
}
const middleNames: string[] = [];
for (let i = 0; i < 150; i++) {
  middleNames.push(
    `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}X`,
  );
}

function person(i: number): RawRecord {
  return {
    last_name: surnames[i % surnames.length]!,
    first_name: firsts[i % firsts.length]!,
    middle_name: middleNames[i % middleNames.length]!,
    zip_code: String(27600 + (i % 100)),
    full_phone_number: String(9195550000 + (i % 100)),
    birth_year: String(1950 + (i % 6)),
  };
}

// Kept below the automatic ranked-pass threshold (500) so the test pins the
// deterministic fallback path; the ranked path is covered by
// `large-corpus.test.ts`.
const records: RawRecord[] = Array.from({ length: 400 }, (_, i) => person(i));

describe('auto-config with three name fields', () => {
  it('does not let an unused third name field become a Soundex blocking fallback', () => {
    const passes = autoConfigure(records).config.blocking.passes ?? [];
    for (const pass of passes) {
      expect(pass.fields).not.toContain('middle_name');
    }
  });

  it('keeps the phone and name passes and falls back to the postcode', () => {
    const passes = autoConfigure(records).config.blocking.passes ?? [];
    expect(passes.some((p) => p.fields.includes('full_phone_number'))).toBe(true);
    expect(passes.some((p) => p.fields.includes('last_name'))).toBe(true);
    expect(passes.some((p) => p.fields.includes('zip_code'))).toBe(true);
  });
});
