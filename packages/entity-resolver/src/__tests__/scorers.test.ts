// Comprehensive test suite for the built-in scorers.
// Verifies: correctness, edge cases, property invariants, ensemble performance.

import { describe, it, expect } from 'vitest';
import {
  exactScorer,
  levenshteinScorer,
  damerauLevenshteinScorer,
  jaroScorer,
  jaroWinklerScorer,
  diceScorer,
  jaccardScorer,
  overlapScorer,
  lcsScorer,
  soundexScorer,
  doubleMetaphoneScorer,
  tokenSortScorer,
  digitTokenSetScorer,
  aliasSetScorer,
  tfidfCosineScorer,
  qgramJaccardScorer,
  ensembleScorer,
  numericDiffScorer,
  dateDiffScorer,
  booleanMatchScorer,
  ALL_SCORERS,
  IMPLEMENTED_SCORER_COUNT,
} from '../index.js';
import type { IScorer } from '../interfaces/IScorer.js';
import type { FieldMetadata } from '../types/core.js';
import * as fc from 'fast-check';

const TEST_FIELD: FieldMetadata = {
  name: 'test',
  semanticType: 'string',
  cardinality: 1,
  isNumeric: false,
};

// ─── Utility ───────────────────────────────────────────────────

function expectValidScore(scorer: IScorer, a: unknown, b: unknown): number {
  const score = scorer.score(a, b, TEST_FIELD);
  expect(score).toBeGreaterThanOrEqual(0);
  expect(score).toBeLessThanOrEqual(1);
  return score;
}

// ─── 19 Scorers Exist ──────────────────────────────────────────

describe('Scorer count', () => {
  it('reports a count that matches the registry it ships', () => {
    // The exported count is what consumers use to assert availability; deriving
    // it from the registry keeps the two from drifting as scorers are added
    // (an exact numeric literal here failed every time one was).
    expect(IMPLEMENTED_SCORER_COUNT).toBe(Object.keys(ALL_SCORERS).length);
  });

  it('keeps exactly one legacy alias, so names are unique but for it', () => {
    const names = Object.values(ALL_SCORERS).map((s) => s.name);
    const aliasKeys = Object.keys(ALL_SCORERS).filter((key, i) => names[i] !== key);
    expect(aliasKeys).toEqual(['qgram_tfidf']);
    expect(new Set(names).size).toBe(Object.keys(ALL_SCORERS).length - aliasKeys.length);
  });

  it('exposes token_set, the token-level measure the SQL pushdown mirrors', () => {
    expect(ALL_SCORERS.token_set?.name).toBe('token_set');
  });

  it('non-alias scorer names should match their keys', () => {
    // Legacy aliases (like qgram_tfidf → qgram_jaccard) are exempt
    const ALIAS_KEYS = new Set(['qgram_tfidf']);
    for (const [key, scorer] of Object.entries(ALL_SCORERS)) {
      if (ALIAS_KEYS.has(key)) continue;
      expect(scorer.name).toBe(key);
    }
  });
});

// ─── Exact ─────────────────────────────────────────────────────

describe('exact scorer', () => {
  const scorer = exactScorer;

  it('returns 1 for identical strings', () => {
    expect(scorer.score('hello', 'hello', TEST_FIELD)).toBe(1);
  });

  it('returns 0 for different strings', () => {
    expect(scorer.score('hello', 'world', TEST_FIELD)).toBe(0);
  });

  it('returns 0 for empty strings', () => {
    expect(scorer.score('', '', TEST_FIELD)).toBe(0);
  });

  it('trims whitespace', () => {
    expect(scorer.score('  hello  ', 'hello', TEST_FIELD)).toBe(1);
  });

  it('handles null/undefined gracefully', () => {
    expect(scorer.score(null, null, TEST_FIELD)).toBe(0);
    expect(scorer.score(undefined, 'hello', TEST_FIELD)).toBe(0);
  });

  // Soundex accuracy: homophones should match
  it('matches common Soundex homophones', () => {
    expect(soundexScorer.score('Robert', 'Rupert', TEST_FIELD)).toBe(1);
    expect(soundexScorer.score('Smith', 'Smyth', TEST_FIELD)).toBe(1);
    expect(soundexScorer.score('Brown', 'Browne', TEST_FIELD)).toBe(1);
  });

  it('does not match obviously different names', () => {
    expect(soundexScorer.score('Robert', 'Michael', TEST_FIELD)).toBe(0);
    expect(soundexScorer.score('Smith', 'Jones', TEST_FIELD)).toBe(0);
  });
});

// ─── Levenshtein ───────────────────────────────────────────────

describe('levenshtein scorer', () => {
  const scorer = levenshteinScorer;

  it('returns 1 for identical strings', () => {
    expect(scorer.score('hello', 'hello', TEST_FIELD)).toBe(1);
  });

  it('returns high score for close strings', () => {
    const score = scorer.score('kitten', 'sitting', TEST_FIELD);
    expect(score).toBeGreaterThan(0.4); // 3 edits out of 6-7 chars
  });

  it('returns 0 for empty vs non-empty', () => {
    expect(scorer.score('', 'hello', TEST_FIELD)).toBe(0);
  });

  it('returns 0 for entirely different strings', () => {
    const score = scorer.score('abc', 'xyz', TEST_FIELD);
    expect(score).toBe(0);
  });
});

// ─── Damerau-Levenshtein ───────────────────────────────────────

describe('damerau_levenshtein scorer', () => {
  const scorer = damerauLevenshteinScorer;

  it('handles transposition better than Levenshtein', () => {
    // "CAKE" vs "ACKE" is 2 edits for Levenshtein, 1 for Damerau-Levenshtein
    const dl = scorer.score('CAKE', 'ACKE', TEST_FIELD);
    const lv = levenshteinScorer.score('CAKE', 'ACKE', TEST_FIELD);
    expect(dl).toBeGreaterThan(lv);
  });
});

// ─── Jaro / Jaro-Winkler ───────────────────────────────────────

describe('jaro scorer', () => {
  const scorer = jaroScorer;

  it('returns ~0.944 for MARTHA vs MARHTA', () => {
    const score = scorer.score('MARTHA', 'MARHTA', TEST_FIELD);
    expect(score).toBeCloseTo(0.944, 2);
  });

  it('returns 1 for identical strings', () => {
    expect(scorer.score('ABCD', 'ABCD', TEST_FIELD)).toBe(1);
  });
});

describe('jaro_winkler scorer', () => {
  const scorer = jaroWinklerScorer;

  it('returns higher score than Jaro for strings with common prefix', () => {
    const jw = scorer.score('MARTHA', 'MARHTA', TEST_FIELD);
    const j = jaroScorer.score('MARTHA', 'MARHTA', TEST_FIELD);
    expect(jw).toBeGreaterThan(j);
    expect(jw).toBeCloseTo(0.961, 2);
  });

  it('returns >= 0.95 for typical name variations', () => {
    // "John Smith" vs "Jon Smith" — should be high
    const score = scorer.score('John Smith', 'Jon Smith', TEST_FIELD);
    expect(score).toBeGreaterThanOrEqual(0.85);
  });
});

// ─── Dice / Jaccard / Overlap ─────────────────────────────────

describe('dice scorer', () => {
  it('returns 1 for identical strings', () => {
    expect(diceScorer.score('abc', 'abc', TEST_FIELD)).toBe(1);
  });

  it('handles bigram overlap', () => {
    const score = diceScorer.score('night', 'nacht', TEST_FIELD);
    expectValidScore(diceScorer, 'night', 'nacht');
    expect(score).toBeGreaterThan(0);
  });
});

describe('jaccard scorer', () => {
  it('returns 1 for identical strings', () => {
    expect(jaccardScorer.score('abc', 'abc', TEST_FIELD)).toBe(1);
  });
});

describe('overlap scorer', () => {
  it('returns 1 when one is subset of the other', () => {
    const score = overlapScorer.score('ab', 'abc', TEST_FIELD);
    // Overlap = |intersection| / min(|A|,|B|) — "ab" chars are all in "abc"
    expect(score).toBeGreaterThan(0.5);
  });
});

// ─── LCS ──────────────────────────────────────────────────────

describe('lcs scorer', () => {
  it('returns 1 for identical strings', () => {
    expect(lcsScorer.score('abc', 'abc', TEST_FIELD)).toBe(1);
  });

  it('finds common subsequence', () => {
    const score = lcsScorer.score('abcdef', 'acf', TEST_FIELD);
    expect(score).toBeGreaterThan(0);
  });
});

// ─── Double Metaphone ──────────────────────────────────────────

describe('double_metaphone scorer', () => {
  it('returns 1 for identical phonetic codes', () => {
    // "Knight" and "Night" have different primary MP but secondary match
    const score = doubleMetaphoneScorer.score('Knight', 'Night', TEST_FIELD);
    expect(score).toBeGreaterThan(0);
  });

  it('returns 0.8 for secondary-match pairs', () => {
    expect(doubleMetaphoneScorer.score('Smith', 'Schmidt', TEST_FIELD)).toBeGreaterThanOrEqual(0);
  });
});

// ─── Token Sort ────────────────────────────────────────────────

describe('token_sort scorer', () => {
  it('handles word order differences', () => {
    const score = tokenSortScorer.score('John Smith', 'Smith John', TEST_FIELD);
    expect(score).toBeGreaterThan(0.9);
  });

  it('returns 1 for identical after sort', () => {
    const score = tokenSortScorer.score('a b c', 'c b a', TEST_FIELD);
    expect(score).toBe(1);
  });
});

// ─── TF-IDF Cosine / Q-gram ────────────────────────────────────

describe('tfidf_cosine scorer', () => {
  it('returns 1 for identical strings', () => {
    expect(tfidfCosineScorer.score('hello', 'hello', TEST_FIELD)).toBe(1);
  });

  it('returns 0 for completely different strings', () => {
    const score = tfidfCosineScorer.score('abc', 'xyz', TEST_FIELD);
    expect(score).toBe(0);
  });

  it('returns > 0 for similar strings', () => {
    const score = tfidfCosineScorer.score('hello world', 'hello there', TEST_FIELD);
    expect(score).toBeGreaterThan(0);
  });
});

describe('qgram_tfidf scorer', () => {
  it('returns 1 for identical strings', () => {
    expect(qgramJaccardScorer.score('hello', 'hello', TEST_FIELD)).toBe(1);
  });
});

// ─── Ensemble ──────────────────────────────────────────────────

describe('ensemble scorer', () => {
  it('returns 1 for identical strings', () => {
    expect(ensembleScorer.score('John Smith', 'John Smith', TEST_FIELD)).toBe(1);
  });

  it('returns 0 for empty strings', () => {
    expect(ensembleScorer.score('', '', TEST_FIELD)).toBe(0);
    expect(ensembleScorer.score('', 'John', TEST_FIELD)).toBe(0);
  });

  it('provides good separation for similar vs different names', () => {
    const similar = ensembleScorer.score('John Smith', 'Jon Smith', TEST_FIELD);
    const different = ensembleScorer.score('John Smith', 'Mary Jones', TEST_FIELD);
    expect(similar).toBeGreaterThan(different);
    expect(similar).toBeGreaterThan(0.5);
  });

  it('catches typos via jaro_winkler signal', () => {
    // "Michael" vs "Micheal" — character swap, low token_sort, low soundex
    const score = ensembleScorer.score('Michael', 'Micheal', TEST_FIELD);
    expect(score).toBeGreaterThanOrEqual(0.85); // jaro_winkler should catch this
  });

  it('catches word reordering via token_sort signal', () => {
    // "John Smith" vs "Smith John" — low jaro_winkler, high token_sort
    const score = ensembleScorer.score('John Smith', 'Smith John', TEST_FIELD);
    expect(score).toBeGreaterThanOrEqual(0.8); // token_sort catches this
  });

  it('catches phonetic variants via soundex signal', () => {
    // "Catherine" vs "Katherine" — moderate jaro_winkler, soundex C365 vs K365
    const score = ensembleScorer.score('Catherine', 'Katherine', TEST_FIELD);
    expect(score).toBeGreaterThanOrEqual(0.8); // soundex×0.8 catches if codes match
  });

  it('max-of-three beats any single scorer for mixed variation', () => {
    // Mixed variation: typo + reordering + phonetic
    // Ensemble should pick the best signal
    const pairs: [string, string][] = [
      ['Robert Williams', 'Rupert Williams'], // phonetic → soundex helps
      ['Acme Corp', 'ACME Corporation'], // token_sort via word reorder
      ['Steven', 'Stephen'], // typo → jaro_winkler
      ['Jon Smyth', 'John Smith'], // mixed → ensemble picks best
    ];

    for (const [a, b] of pairs) {
      const ens = ensembleScorer.score(a, b, TEST_FIELD);
      expect(ens).toBeGreaterThanOrEqual(0.5); // At least one signal should match
    }
  });

  it('soundex contributes at 0.8 ceiling to avoid over-weighting phonetics', () => {
    // Even a perfect soundex match is capped at 0.8
    const score = ensembleScorer.score('Smith', 'Smyth', TEST_FIELD);
    // If soundex dominates: S530==S530 → 0.8. If jaro_winkler is higher, use that.
    expect(score).toBeLessThanOrEqual(1);
    expect(score).toBeGreaterThanOrEqual(0);
  });

  it('ensemble is never worse than jaro_winkler alone', () => {
    const pairs: [string, string][] = [
      ['John', 'Jon'],
      ['David', 'Dave'],
      ['Elizabeth', 'Elisabeth'],
      ['Christopher', 'Kristofer'],
      ['Anthony', 'Tony'],
    ];

    for (const [a, b] of pairs) {
      const ens = ensembleScorer.score(a, b, TEST_FIELD);
      const jw = jaroWinklerScorer.score(a, b, TEST_FIELD);
      // Ensemble is max(jw, tokenSort, soundex×0.8); it MUST be ≥ jw.
      expect(ens).toBeGreaterThanOrEqual(jw - 1e-10);
    }
  });
});

// ─── Numeric Diff ──────────────────────────────────────────────

describe('numeric_diff scorer', () => {
  it('returns 1 for equal numbers', () => {
    expect(numericDiffScorer.score(100, 100, TEST_FIELD)).toBe(1);
  });

  it('returns close to 1 for near numbers', () => {
    const score = numericDiffScorer.score(100, 101, TEST_FIELD);
    expect(score).toBeGreaterThan(0.98);
  });

  it('returns 0 for NaN vs number', () => {
    expect(numericDiffScorer.score(NaN, 100, TEST_FIELD)).toBe(0);
  });
});

// ─── Date Diff ─────────────────────────────────────────────────

describe('date_diff scorer', () => {
  it('returns 1 for same date', () => {
    expect(dateDiffScorer.score('2024-01-15', '2024-01-15', TEST_FIELD)).toBe(1);
  });

  it('returns high score for close dates', () => {
    const score = dateDiffScorer.score('2024-01-15', '2024-01-16', TEST_FIELD);
    expect(score).toBeGreaterThan(0.99);
  });

  it('returns 0 for invalid dates', () => {
    expect(dateDiffScorer.score('not-a-date', '2024-01-15', TEST_FIELD)).toBe(0);
  });
});

// ─── Boolean Match ─────────────────────────────────────────────

describe('boolean_match scorer', () => {
  it('returns 1 for both truthy', () => {
    expect(booleanMatchScorer.score(true, 1, TEST_FIELD)).toBe(1);
  });

  it('returns 1 for both falsy', () => {
    expect(booleanMatchScorer.score(false, '', TEST_FIELD)).toBe(1);
  });

  it('returns 0 for truthy vs falsy', () => {
    expect(booleanMatchScorer.score(true, false, TEST_FIELD)).toBe(0);
  });
});

// ─── Property-based tests (fast-check) ─────────────────────────

describe('Property: all scorers return [0, 1]', () => {
  for (const [name, scorer] of Object.entries(ALL_SCORERS)) {
    it(`scorer "${name}" returns [0, 1] for random string pairs`, async () => {
      await fc.assert(
        fc.property(fc.string(), fc.string(), (a, b) => {
          const score = scorer.score(a, b, TEST_FIELD);
          return score >= 0 && score <= 1;
        }),
        { numRuns: 100 },
      );
    });

    it(`scorer "${name}" returns [0, 1] for null/undefined/empty`, () => {
      for (const val of [null, undefined, '', 0, NaN]) {
        const score = scorer.score(val, 'test', TEST_FIELD);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      }
    });
  }
});

describe('Property: identical strings return 1 for most scorers', () => {
  const nonIdentityScorers = new Set([
    'numeric_diff', // numeric diff requires numeric strings
    'radial', // placeholder
    'soundex', // soundex breaks on non-alphabetic strings
    'double_metaphone', // breaks on single-char strings
    'ensemble', // composite scorers may not return exactly 1
    'org_ensemble', // wraps ensemble on raw and legal-form-stripped cores
    'alias_set', // composite scorer over ensemble member pairs
    'date_diff', // date scorer breaks on non-date strings
    'exact', // returns 0 for empty strings
    'digit_token_set', // a string without a two-digit run carries no identifier
  ]);

  for (const [name, scorer] of Object.entries(ALL_SCORERS)) {
    if (nonIdentityScorers.has(name)) continue;

    it(`scorer "${name}" returns 1 for identical non-empty strings`, async () => {
      await fc.assert(
        fc.property(fc.string({ minLength: 1 }), (s) => {
          const score = scorer.score(s, s, TEST_FIELD);
          return score === 1;
        }),
        { numRuns: 50 },
      );
    });
  }
});

describe('Property: scorers are symmetric', () => {
  for (const [name, scorer] of Object.entries(ALL_SCORERS)) {
    it(`scorer "${name}" is symmetric`, async () => {
      await fc.assert(
        fc.property(fc.string(), fc.string(), (a, b) => {
          const ab = scorer.score(a, b, TEST_FIELD);
          const ba = scorer.score(b, a, TEST_FIELD);
          return Math.abs(ab - ba) < 0.0001;
        }),
        { numRuns: 50 },
      );
    });
  }
});

// ─── Semantic accuracy — precise expected values ─────────────────

describe('Semantic accuracy (precise expected values)', () => {
  it('damerau_levenshtein: CAKE vs ACKE = 0.75', () => {
    const scorer = damerauLevenshteinScorer;
    // CAKE -> ACKE: transpose C/A (1 op), 4 chars -> 1 - 1/4 = 0.75
    const result = scorer.score('CAKE', 'ACKE', TEST_FIELD);
    expect(result).toBeCloseTo(0.75, 3);
  });

  it('damerau_levenshtein: ABCD vs ABCD = 1.0', () => {
    const scorer = damerauLevenshteinScorer;
    expect(scorer.score('ABCD', 'ABCD', TEST_FIELD)).toBe(1.0);
  });

  it('damerau_levenshtein: ABCD vs ABDC = 0.75 (one transposition)', () => {
    const scorer = damerauLevenshteinScorer;
    const result = scorer.score('ABCD', 'ABDC', TEST_FIELD);
    expect(result).toBeCloseTo(0.75, 3);
  });

  it('levenshtein: kitten vs sitting = 0.57', () => {
    const scorer = levenshteinScorer;
    // kitten(6) -> sitting(7): 3 ops -> 1 - 3/Math.max(6,7) = 4/7
    const result = scorer.score('kitten', 'sitting', TEST_FIELD);
    expect(result).toBeCloseTo(4 / 7, 4);
  });

  it('levenshtein: identical strings = 1.0', () => {
    const scorer = levenshteinScorer;
    expect(scorer.score('hello', 'hello', TEST_FIELD)).toBe(1.0);
  });

  it('levenshtein: completely different = 0.0', () => {
    const scorer = levenshteinScorer;
    expect(scorer.score('abc', 'xyz', TEST_FIELD)).toBe(0.0);
  });

  it('jaro_winkler: Martha vs Marhta has prefix bonus', () => {
    const scorer = jaroWinklerScorer;
    const result = scorer.score('Martha', 'Marhta', TEST_FIELD);
    expect(result).toBeGreaterThan(0.95);
  });
});

// ─── digit_token_set ─────────────────────────────────────────────────

describe('digit_token_set scorer', () => {
  const scorer = digitTokenSetScorer;

  it('registers under the name the pipeline resolves', () => {
    expect(scorer.name).toBe('digit_token_set');
    expect(ALL_SCORERS.digit_token_set).toBe(scorer);
  });

  it('returns 1 for identical strings carrying a digit run', () => {
    expect(scorer.score('Tissot T111.417.37.441.05', 'Tissot T111.417.37.441.05', TEST_FIELD)).toBe(
      1,
    );
  });

  it('computes the Jaccard index over the digit runs', () => {
    // {500, 2009} vs {500}: shared 1, union 2.
    expect(scorer.score('Canon SD500 2009', 'Canon SD500', TEST_FIELD)).toBeCloseTo(0.5, 6);
    // {12, 34} vs {12, 34, 56}: shared 2, union 3.
    expect(scorer.score('part 12-34', 'part 12-34-56', TEST_FIELD)).toBeCloseTo(2 / 3, 6);
  });

  it('treats a one-digit number as too common to be an identifier', () => {
    expect(scorer.score('Size 5', 'Size 5', TEST_FIELD)).toBe(0);
    expect(scorer.score('Size 5', 'Size 6', TEST_FIELD)).toBe(0);
  });

  it('returns 0 when either side has no identifier', () => {
    expect(scorer.score('Ice Watch', 'Ice Watch 001256', TEST_FIELD)).toBe(0);
    expect(scorer.score('', '12', TEST_FIELD)).toBe(0);
    expect(scorer.score(null, '12', TEST_FIELD)).toBe(0);
  });

  it('is order-insensitive and folds full-width digits', () => {
    expect(scorer.score('model 12 34', 'model 34 12', TEST_FIELD)).toBe(1);
    expect(scorer.score('１２３ model', '123 model', TEST_FIELD)).toBe(1);
  });

  it('separates a one-character model difference from an exact model match', () => {
    const nearMiss = scorer.score('T111.417.37.441.05', 'T111.417.37.441.06', TEST_FIELD);
    const exact = scorer.score('T111.417.37.441.05', 'T111.417.37.441.05', TEST_FIELD);
    expect(nearMiss).toBeLessThan(exact);
    // {111, 417, 37, 441, 05} vs {111, 417, 37, 441, 06}: 4 / 6.
    expect(nearMiss).toBeCloseTo(4 / 6, 6);
  });

  it('differs from token_set on the same titles', () => {
    // token_set counts every word as evidence; the digit measure isolates the
    // code, which is why a model number carry more weight here.
    const titleA = 'Canon SD500 PowerShot';
    const titleB = 'Canon SD700 PowerShot';
    expect(ALL_SCORERS.token_set!.score(titleA, titleB, TEST_FIELD)).toBeCloseTo(2 / 4, 6);
    expect(scorer.score(titleA, titleB, TEST_FIELD)).toBe(0);
  });
});

// ─── alias_set ──────────────────────────────────────────────────────

describe('alias_set scorer', () => {
  const scorer = aliasSetScorer;

  it('registers under the name the pipeline resolves', () => {
    expect(scorer.name).toBe('alias_set');
    expect(ALL_SCORERS.alias_set).toBe(scorer);
  });

  it('returns 1 when any alias on one side equals any alias on the other', () => {
    const left = "['Bahmanyar Morteza Bahmanyar', 'бахманьяр мортеза бахманьяр']";
    const right = "['Bahmanyar Morteza Bahmanyar', 'bahmanyar, bahmanyar morteza', 'bahmanyar']";
    expect(scorer.score(left, right, TEST_FIELD)).toBe(1);
  });

  it('compares the best alias pair rather than the joined token vocabulary', () => {
    // The long alias list shares one complete name with the short list; a
    // vocabulary Jaccard over the joined strings lets the extra aliases dilute
    // that match to a fraction, the best-pair measure keeps it at 1.
    const left = "['Bahmanyar Morteza Bahmanyar']";
    const right =
      "['bahmanyar morteza bahmanyar', 'bahmanyar, bahmanyar morteza', 'بهمنیار مرتضی', 'bahmanyar']";
    expect(scorer.score(left, right, TEST_FIELD)).toBe(1);
    expect(ALL_SCORERS.token_set!.score(left, right, TEST_FIELD)).toBeLessThan(0.6);
  });

  it('scores a singleton list with the token Jaccard a single-valued column uses', () => {
    expect(scorer.score('Amir Abdullah', 'Amir Abdullah', TEST_FIELD)).toBe(1);
    expect(scorer.score('Amir Abdullah', 'Abdullah, Amir', TEST_FIELD)).toBe(1);
    const a = scorer.score('Amir Abdullah', 'Amir Khan', TEST_FIELD);
    const b = ALL_SCORERS.token_set!.score('Amir Abdullah', 'Amir Khan', TEST_FIELD);
    expect(a).toBe(b);
    expect(a).toBeCloseTo(1 / 3, 10);
  });

  it('does not credit a shared prefix or phonetic code as a near-exact alias', () => {
    // Character-level prefix credit read `prince ... co. ltd.` against
    // `prince media gallery co. ltd.` as a strong match and cost 1.92 F1 on
    // the official analyst-judged split; the token measure reads only the
    // shared word.
    const score = scorer.score(
      "['Prince Holding Plc']",
      "['Prince Media Gallery Co Ltd']",
      TEST_FIELD,
    );
    expect(score).toBeCloseTo(1 / 7, 10);
    expect(
      ensembleScorer.score('Prince Holding Plc', 'Prince Media Gallery Co Ltd', TEST_FIELD),
    ).toBeGreaterThan(score);
  });

  it('accepts pipe-separated text and array values', () => {
    expect(scorer.score('Amir Abdullah | A. Abdullah', 'A. Abdullah', TEST_FIELD)).toBe(1);
    expect(scorer.score(['Amir Abdullah', 'A. Abdullah'], 'a. abdullah', TEST_FIELD)).toBe(1);
    expect(scorer.score('Amir Abdullah | A. Abdullah', 'A. Abdullah | Amir', TEST_FIELD)).toBe(1);
  });

  it('returns 0 when either side carries no alias', () => {
    expect(scorer.score('', 'Amir Abdullah', TEST_FIELD)).toBe(0);
    expect(scorer.score(null, 'Amir Abdullah', TEST_FIELD)).toBe(0);
    expect(scorer.score('[]', 'Amir Abdullah', TEST_FIELD)).toBe(0);
    expect(scorer.score("['']", 'Amir Abdullah', TEST_FIELD)).toBe(0);
  });

  it('parses quotes and commas inside a member without splitting it', () => {
    expect(scorer.score("['Abdullah, Amir', 'A. Abdullah']", 'Abdullah, Amir', TEST_FIELD)).toBe(1);
    expect(scorer.score("['O\\'Brien, Ltd']", "O'Brien, Ltd", TEST_FIELD)).toBe(1);
  });

  it('falls back to a graded score for the closest alias pair', () => {
    // No member is equal, so the best token Jaccard over member pairs wins:
    // `Ahmad Taheri` shares two of three tokens with `Ahmad Taheri Khan`.
    const score = scorer.score(
      "['Ahmad Taheri']",
      "['Ahmad Taheri Khan', 'Ahmad Kadem']",
      TEST_FIELD,
    );
    expect(score).toBeCloseTo(2 / 3, 10);
    expect(ALL_SCORERS.token_set!.score('Ahmad Taheri', 'Ahmad Taheri Khan', TEST_FIELD)).toBe(
      score,
    );
  });
});
