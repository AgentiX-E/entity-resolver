// Pure JS scorer implementations — 19 scorers for entity-resolver.
// These implement the IScorer interface and are always available.
// The WASM module (scorers/wasm/) provides accelerated alternatives.

import type { IScorer } from '../../../interfaces/IScorer.js';
import type { FieldMetadata } from '../../../types/core.js';
import { comparisonTokens, foldComparisonText } from '../../tokenize.js';
import { organizationCore } from '../../org-name.js';
import { cjkOrganizationSimilarity, cjkPinyinSimilarity } from '../../../preprocessing/pinyin.js';
import {
  levenshteinSimilarity,
  damerauLevenshtein,
  jaro,
  jaroWinkler,
  dice,
  jaccard,
  overlap,
  lcsSimilarity,
  soundex,
  doubleMetaphone,
} from 'strsimkit';

// ─── Utility helpers ───────────────────────────────────────────

/** Ensure input is a string, returning empty string for non-strings. */
function toString(val: unknown): string {
  if (val == null) return '';
  // eslint-disable-next-line @typescript-eslint/no-base-to-string -- toString is the stringifier; its entire purpose is converting unknown to string
  return String(val);
}

/** Clamp a numeric value to [0, 1]. */
function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/** Normalize Damerau-Levenshtein distance to [0, 1] similarity. */
function damerauLevenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const dist = damerauLevenshtein(a, b);
  return clamp01(1 - dist / Math.max(a.length, b.length));
}

/** Tokenize a string into words.
 *
 * Delegates to the shared rule so that `token_set`, `token_sort` and the SQL
 * pushdown all split text the same way. They used to disagree: this function
 * kept punctuation attached ("(sd500)" stayed one token while the SQL side
 * produced "sd500"), so a config naming `token_set` compared different things
 * on the two backends.
 */
function tokenize(s: string): string[] {
  return comparisonTokens(s);
}

// ─── Scorer implementations ────────────────────────────────────

/**
 * Exact match: 1.0 if equal after trimming, 0.0 otherwise.
 * Best for: identifiers, emails, phone numbers (after normalization).
 */
export const exactScorer: IScorer = {
  name: 'exact',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    return sa === sb && sa !== '' ? 1 : 0;
  },
};

/**
 * Normalized Levenshtein similarity [0, 1].
 * Best for: general text with typos.
 */
export const levenshteinScorer: IScorer = {
  name: 'levenshtein',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    return levenshteinSimilarity(sa, sb);
  },
};

/**
 * Normalized Damerau-Levenshtein similarity (includes transpositions).
 * Best for: text with character-swap errors (e.g., "CAKE" vs "ACKE").
 */
export const damerauLevenshteinScorer: IScorer = {
  name: 'damerau_levenshtein',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return damerauLevenshteinSimilarity(toString(a).trim(), toString(b).trim());
  },
};

/**
 * Jaro similarity [0, 1].
 * Best for: short strings like ID numbers where character order matters less.
 */
export const jaroScorer: IScorer = {
  name: 'jaro',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return jaro(toString(a).trim(), toString(b).trim());
  },
};

/**
 * Jaro-Winkler similarity — Jaro with prefix bonus.
 * Best for: personal names (MARTHA vs MARHTA = 0.961).
 */
export const jaroWinklerScorer: IScorer = {
  name: 'jaro_winkler',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return jaroWinkler(toString(a).trim(), toString(b).trim());
  },
};

/**
 * Dice coefficient — bigram overlap [0, 1].
 * Best for: multi-word text, company names.
 */
export const diceScorer: IScorer = {
  name: 'dice',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return dice(toString(a).trim(), toString(b).trim());
  },
};

/**
 * Jaccard similarity — n-gram set overlap [0, 1].
 * Best for: sets, addresses split into tokens.
 */
export const jaccardScorer: IScorer = {
  name: 'jaccard',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return jaccard(toString(a).trim(), toString(b).trim());
  },
};

/**
 * Overlap coefficient [0, 1].
 * Best for: cases where subset/superset relationship matters.
 */
export const overlapScorer: IScorer = {
  name: 'overlap',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return overlap(toString(a).trim(), toString(b).trim());
  },
};

/**
 * Longest Common Subsequence similarity [0, 1].
 * Best for: preserving order in long text comparisons.
 */
export const lcsScorer: IScorer = {
  name: 'lcs',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return lcsSimilarity(toString(a).trim(), toString(b).trim());
  },
};

/**
 * Soundex phonetic match: 1.0 if same Soundex code, 0.0 otherwise.
 * Best for: English surnames — Robert vs Rupert share R163.
 */
export const soundexScorer: IScorer = {
  name: 'soundex',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    if (sa === '' || sb === '') return 0;
    // strsimkit returns an empty code for input it cannot encode (any name
    // outside the Latin alphabet). Comparing two empty codes would report a
    // perfect phonetic match for two unrelated CJK names, so an empty code
    // means "no evidence" here.
    const codeA = soundex(sa);
    const codeB = soundex(sb);
    if (codeA === '' || codeB === '') return 0;
    return codeA === codeB ? 1 : 0;
  },
};

/**
 * Double Metaphone fuzzy phonetic match.
 * Best for: non-English names, complex phonetic variations.
 */
export const doubleMetaphoneScorer: IScorer = {
  name: 'double_metaphone',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    if (sa === '' || sb === '') return 0;
    const [pa, altA] = doubleMetaphone(sa);
    const [pb, altB] = doubleMetaphone(sb);
    // Both codes empty means strsimkit could not encode the input; without the
    // guard two unrelated non-Latin names would score 1 via the empty primary
    // code and 0.8 via the empty alternate.
    if (pa === '' && altA === '' && pb === '' && altB === '') return 0;
    if (pa === pb) return 1;
    if (pa === altB || altA === pb || altA === altB) return 0.8;
    return 0;
  },
};

/**
 * Pinyin / script-bridging similarity for Chinese names and organisations.
 *
 * Hanzi characters are transliterated to pinyin readings (with alternatives
 * for polyphonic characters) and compared against both Hanzi and Latin
 * spellings; see `preprocessing/pinyin.ts` for the two comparing keys. This is
 * a weak field-level signal by design: it links `张伟`, `張偉`, `Zhang Wei` and
 * `Wei Zhang`, and homophones such as `张玮`, while phone/email/organisation
 * evidence still separates two genuinely different people with the same
 * pronunciation.
 */
export const cjkPinyinScorer: IScorer = {
  name: 'cjk_pinyin',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return cjkPinyinSimilarity(a, b);
  },
};

/**
 * CJK organisation similarity: script bridge plus legal-form and abbreviation
 * handling. See `preprocessing/pinyin.ts` for the brand-core comparison.
 */
export const cjkOrganizationScorer: IScorer = {
  name: 'cjk_org',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    return cjkOrganizationSimilarity(a, b);
  },
};

/**
 * Token Sort Ratio: tokenize both strings, sort alphabetically, then
 * compute Jaro-Winkler on the joined sorted tokens.
 * Best for: word-order-independent comparisons (names, addresses).
 */
export const tokenSortScorer: IScorer = {
  name: 'token_sort',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    if (sa === sb) return 1;
    const tokensA = tokenize(sa).sort();
    const tokensB = tokenize(sb).sort();
    if (tokensA.length === 0 || tokensB.length === 0) return 0;
    return jaroWinkler(tokensA.join(' '), tokensB.join(' '));
  },
};

/**
 * Token Set Ratio: Jaccard index over the two token sets.
 *
 * Distinct from `token_sort`, which compares the joined sorted strings and so
 * still pays for length differences. `token_set` asks only how much of the
 * vocabulary is shared — the measure product titles need, where "Canon SD500"
 * and "SD500 Canon PowerShot" share one token out of three and score 0.33 here
 * but far higher by character similarity.
 *
 * The SQL pushdown implements exactly this formula, so a config that names
 * `token_set` means the same thing on both backends.
 */
export const tokenSetScorer: IScorer = {
  name: 'token_set',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    if (sa === sb) return 1;
    const setA = new Set(tokenize(sa));
    const setB = new Set(tokenize(sb));
    if (setA.size === 0 || setB.size === 0) return 0;
    let shared = 0;
    for (const token of setA) if (setB.has(token)) shared++;
    return shared / (setA.size + setB.size - shared);
  },
};

/**
 * Digit token set ratio: Jaccard index over the runs of two or more digits.
 *
 * Product titles and catalogue codes carry model numbers beside the words
 * ("Tissot T111.417.37.441.05", "BB-MT800-PA"). A lexical scorer reads the
 * whole title as one token among many, so a one-character model difference
 * such as `.05` against `.06` still scores near 1.0 on character similarity and
 * the hard negative survives. Comparing only the numeric runs isolates the
 * identifier: the near miss drops to 3/7 while an exact model match is 1.0.
 *
 * Runs of one digit ("Size 5", "3M") are excluded because they are shared by
 * unrelated records and would add evidence for a match rather than against it.
 * The measure has no SQL expression; the SQL path patches it from the registry
 * through `requiresUdf`, the same way it patches the string scorers.
 */
export function digitTokens(value: unknown): string[] {
  const text = foldComparisonText(toString(value));
  return [...new Set(text.match(/\d{2,}/g) ?? [])];
}

export const digitTokenSetScorer: IScorer = {
  name: 'digit_token_set',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const setA = new Set(digitTokens(a));
    const setB = new Set(digitTokens(b));
    if (setA.size === 0 || setB.size === 0) return 0;
    let shared = 0;
    for (const token of setA) if (setB.has(token)) shared++;
    if (shared === setA.size && shared === setB.size) return 1;
    return shared / (setA.size + setB.size - shared);
  },
};

/**
 * TF-IDF Cosine similarity using character bigrams as tokens.
 * Best for: product names, short text where bigram patterns matter.
 */
export const tfidfCosineScorer: IScorer = {
  name: 'tfidf_cosine',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim().toLowerCase();
    const sb = toString(b).trim().toLowerCase();
    if (sa === sb) return 1;
    if (sa.length < 2 || sb.length < 2) return 0;

    // Build bigram frequency maps
    const bigramsA = new Map<string, number>();
    const bigramsB = new Map<string, number>();
    for (let i = 0; i < sa.length - 1; i++) {
      const bg = sa.slice(i, i + 2);
      bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
    }
    for (let i = 0; i < sb.length - 1; i++) {
      const bg = sb.slice(i, i + 2);
      bigramsB.set(bg, (bigramsB.get(bg) ?? 0) + 1);
    }

    // Cosine similarity on bigram frequency vectors
    let dotProduct = 0;
    let magA = 0;
    let magB = 0;

    for (const [bg, freqA] of bigramsA) {
      const freqB = bigramsB.get(bg) ?? 0;
      dotProduct += freqA * freqB;
      magA += freqA * freqA;
    }
    for (const freqB of bigramsB.values()) {
      magB += freqB * freqB;
    }

    // Both strings are >= 2 chars, so both bigram maps are non-empty and the
    // magnitudes are strictly positive.
    return clamp01(dotProduct / (Math.sqrt(magA) * Math.sqrt(magB)));
  },
};

/**
 * Q-gram TF-IDF: tokenize into q-grams and compute Jaccard on the sets.
 * Best for: pyJedAI-compatible token-based comparisons.
 */
// NOTE: This scorer computes pure Jaccard similarity on q-gram sets
// (|intersection| / |union|). There is no term-frequency or
// inverse-document-frequency weighting applied. The 'qgram_tfidf' name
// is kept as a legacy alias for pyJedAI compatibility.
// Use `qgram_jaccard` for the clearer name.
// For actual TF-IDF weighted comparison, use the `tfidfCosine` scorer.
export const qgramJaccardScorer: IScorer = {
  name: 'qgram_jaccard',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim().toLowerCase();
    const sb = toString(b).trim().toLowerCase();
    if (sa === sb) return 1;
    if (sa.length < 3 || sb.length < 3) return 0;

    const q = 3;
    const setA = new Set<string>();
    const setB = new Set<string>();
    for (let i = 0; i <= sa.length - q; i++) setA.add(sa.slice(i, i + q));
    for (let i = 0; i <= sb.length - q; i++) setB.add(sb.slice(i, i + q));

    // Both strings are >= 3 chars, so both q-gram sets are non-empty.
    const intersection = new Set([...setA].filter((x) => setB.has(x)));
    const union = new Set([...setA, ...setB]);
    return intersection.size / union.size;
  },
};

/**
 * Ensemble scorer: GoldenMatch-inspired max-of-three for name matching.
 *
 * Instead of weighted averaging (which can be pulled down by one weak signal),
 * this picks the BEST matching signal across three independent dimensions:
 *   - jaro_winkler: catches typos and character swaps
 *   - token_sort:    catches word reordering
 *   - soundex:       catches phonetic variants (weighted at 0.8 to prevent
 *                     false positives from common phonetic collisions)
 *
 * Best for: name, surname, company, and product fields where different
 *           types of variation benefit from different similarity measures.
 *
 * Reference: GoldenMatch's ensemble strategy in goldenmatch/scoring.py
 */
export const ensembleScorer: IScorer = {
  name: 'ensemble',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    if (sa === sb && sa !== '') return 1;
    if (sa === '' || sb === '') return 0;

    // Three independent similarity signals
    const jw = jaroWinkler(sa, sb);
    const ts = tokenSortScorer.score(a, b, _field);
    const sx = soundex(sa) === soundex(sb) ? 0.8 : 0; // 0.8 weight prevents phonetic FP

    // MAX: best signal wins — a strong match on any dimension is a strong match
    return clamp01(Math.max(jw, ts, sx));
  },
};

/**
 * Organization-name ensemble: the name ensemble over both the raw values and
 * their legal-form-stripped cores.
 *
 * `Wistron Corporation` vs `Wistron` differ by a suffix that carries no
 * identity, and `UPM (company)` vs `UPM Kymmene` carries a parenthetical
 * gloss; the raw ensemble pays for both. Scoring the stripped cores recovers
 * the brand match while the raw score keeps a guard for names whose core
 * normalization would over-collapse (punctuation-only differences such as
 * `AT&T`). The maximum of the two retains every signal the ensemble had.
 */
export const orgEnsembleScorer: IScorer = {
  name: 'org_ensemble',
  kernelized: false,
  score(a: unknown, b: unknown, field: FieldMetadata): number {
    const base = ensembleScorer.score(a, b, field);
    if (base === 1) return 1;
    const coreA = organizationCore(toString(a));
    const coreB = organizationCore(toString(b));
    if (coreA === '' || coreB === '') return base;
    return Math.max(base, ensembleScorer.score(coreA, coreB, field));
  },
};

/** Organization-name similarity as a plain function, for SQL scalar registration. */
export function organizationEnsembleSimilarity(a: unknown, b: unknown): number {
  return orgEnsembleScorer.score(a, b, {
    name: '',
    semanticType: 'company',
    cardinality: 0,
    isNumeric: false,
  });
}

/**
 * Numeric difference scorer: 1.0 if equal, linear relative decay otherwise.
 *
 * Uses RELATIVE normalization: score = 1 - |a-b| / max(|a|, |b|, 1).
 * This means a difference of 1 is large for small numbers (1 vs 2 → 0.5)
 * but negligible for large numbers (100 vs 101 → 0.99). This is the
 * standard approach for price, quantity, and other magnitude-sensitive
 * fields — a $1 difference matters more on a $2 item than a $200 item.
 *
 * For absolute-threshold comparisons (e.g., "within 5 units"), use
 * comparison levels with explicit thresholds instead.
 *
 * Best for: numeric fields (age, quantity, price).
 */
export const numericDiffScorer: IScorer = {
  name: 'numeric_diff',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isNaN(na) || Number.isNaN(nb)) return 0;
    if (na === nb) return 1;
    const maxAbs = Math.max(Math.abs(na), Math.abs(nb), 1);
    const diff = Math.abs(na - nb);
    return clamp01(1 - diff / maxAbs);
  },
};

/**
 * Date difference scorer: similarity based on days between two dates.
 * Best for: date of birth, event dates.
 */
export const dateDiffScorer: IScorer = {
  name: 'date_diff',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const sa = toString(a).trim();
    const sb = toString(b).trim();
    if (sa === sb && sa !== '') return 1;

    const da = Date.parse(sa);
    const db = Date.parse(sb);
    if (Number.isNaN(da) || Number.isNaN(db)) return 0;

    const diffMs = Math.abs(da - db);
    const diffDays = diffMs / (1000 * 60 * 60 * 24);

    // Full score for same day, decay to 0 at 365 days
    return clamp01(1 - diffDays / 365);
  },
};

/**
 * Boolean match: 1.0 if both truthy or both falsy.
 * Best for: binary flags, yes/no fields.
 */
export const booleanMatchScorer: IScorer = {
  name: 'boolean_match',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const ba = Boolean(a);
    const bb = Boolean(b);
    return ba === bb ? 1 : 0;
  },
};

/**
 * Radial (geospatial) scorer — Haversine distance.
 * Expects values in "lat,lng" or "lat, lng" format.
 * Returns similarity in [0, 1] where 1 = same point, 0 = very far.
 */
export const radialScorer: IScorer = {
  name: 'radial',
  kernelized: false,
  score(a: unknown, b: unknown, _field: FieldMetadata): number {
    const coordA = parseCoordinates(a);
    const coordB = parseCoordinates(b);
    if (!coordA || !coordB) return 0;

    const distanceKm = haversineDistance(coordA.lat, coordA.lng, coordB.lat, coordB.lng);
    // Convert distance to similarity: 0 km → 1.0, 1000+ km → ~0
    // Using exponential decay: similarity = exp(-distance / 50)
    return Math.max(0, Math.exp(-distanceKm / 50));
  },
};

// ─── Aggregated scorer map ─────────────────────────────────────

/**
 * All built-in scorers in a name-indexed map.
 *
 * 25 entries, 24 distinct measures: `qgram_tfidf` is the legacy name for
 * `qgram_jaccard`. Use {@link IMPLEMENTED_SCORER_COUNT} rather than restating
 * the number.
 */
export const ALL_SCORERS: Readonly<Record<string, IScorer>> = Object.freeze({
  exact: exactScorer,
  levenshtein: levenshteinScorer,
  damerau_levenshtein: damerauLevenshteinScorer,
  jaro: jaroScorer,
  jaro_winkler: jaroWinklerScorer,
  dice: diceScorer,
  jaccard: jaccardScorer,
  overlap: overlapScorer,
  lcs: lcsScorer,
  soundex: soundexScorer,
  double_metaphone: doubleMetaphoneScorer,
  token_sort: tokenSortScorer,
  token_set: tokenSetScorer,
  digit_token_set: digitTokenSetScorer,
  cjk_pinyin: cjkPinyinScorer,
  cjk_org: cjkOrganizationScorer,
  tfidf_cosine: tfidfCosineScorer,
  qgram_tfidf: qgramJaccardScorer, // legacy alias — use qgram_jaccard for clarity
  qgram_jaccard: qgramJaccardScorer,
  ensemble: ensembleScorer,
  org_ensemble: orgEnsembleScorer,
  numeric_diff: numericDiffScorer,
  date_diff: dateDiffScorer,
  boolean_match: booleanMatchScorer,
  radial: radialScorer,
});

/** Number of fully implemented scorers — runtime-computed. */
export const IMPLEMENTED_SCORER_COUNT = Object.keys(ALL_SCORERS).length;

// ─── Geospatial helpers ──────────────────────────────────────────

interface Coordinates {
  lat: number;
  lng: number;
}

/** Parse "lat,lng" or "lat, lng" string into coordinates. */
function parseCoordinates(value: unknown): Coordinates | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s/g, '');
  const parts = cleaned.split(',');
  if (parts.length < 2) return null;
  const lat = parseFloat(parts[0]!);
  const lng = parseFloat(parts[1]!);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/**
 * Haversine formula — great-circle distance between two points on Earth.
 * Returns distance in kilometers.
 */
function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
