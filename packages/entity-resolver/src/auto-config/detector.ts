// Auto-configuration — zero-config semantic field detection and pipeline setup.
// Analyzes dataset structure and generates optimal blocking, comparison, and threshold configs.

import type { BlockingPass, BlockingTransform } from '../blocking/types.js';
import type { ComparisonSpec } from '../matching/comparison.js';
import type { PipelineConfig } from '../pipeline/runner.js';
import { getFieldString } from '../types/core.js';
import { ORGANIZATION_LEGAL_FORM_PATTERN } from '../matching/org-name.js';
import type { RawRecord } from '../types/core.js';

/** Semantic type inferred for a field. */
export type SemanticType =
  | 'email'
  | 'phone'
  | 'name'
  | 'surname'
  | 'address'
  | 'city'
  | 'postcode'
  | 'date'
  | 'company'
  | 'product'
  | 'numeric'
  | 'category'
  | 'identifier'
  | 'text';

/** Detected field metadata. */
export interface DetectedField {
  readonly name: string;
  readonly semanticType: SemanticType;
  readonly confidence: number;
  readonly cardinality: number;
  readonly nullRatio: number;
  readonly isNumeric: boolean;
  readonly avgLength: number;
  readonly sampleValues: readonly string[];
  /** Internal hint: alphanumeric short code, scored with q-grams. */
  readonly shortCode?: boolean;
  /**
   * Every value in the corpus is distinct.
   *
   * A surrogate key carries no entity signal: across two sources the two id
   * spaces do not overlap, and within one table no two rows share it. Comparing
   * it adds a column of noise to the match weight, so it is left out of the
   * comparisons while remaining available to callers.
   */
  readonly unique?: boolean;
  /** Internal hint: list-valued cell (bracket list, pipe list or delimited list). */
  readonly multiValue?: boolean;
  /**
   * Internal hint: a product catalogue title in which nearly every value
   * carries numeric runs — model numbers, capacities, dimensions — so a second
   * digit-token comparison adds evidence the word cosine averages away.
   */
  readonly modelCoded?: boolean;
  /**
   * Internal hint: the column name matched a schema pattern, so the detected
   * type is the schema author's declared intent rather than a guess from the
   * value distribution.
   */
  readonly nameMatched?: boolean;
  /**
   * Internal hint: a name or company column whose values systematically carry
   * a legal form (`Inc`, `Ltd`, `Corporation`, `GmbH`, ...), so it is an
   * organization list and compares on legal-form-stripped cores.
   */
  readonly organization?: boolean;
}

/** Complete auto-configuration result. */
export interface AutoConfigResult {
  readonly fields: readonly DetectedField[];
  readonly config: PipelineConfig;
  readonly confidence: number;
  readonly warnings: readonly string[];
}

// ═══════════════════════════════════════════════════════════════
// Field name pattern matching
// ═══════════════════════════════════════════════════════════════

const PATTERNS: Readonly<Record<SemanticType, readonly RegExp[]>> = {
  email: [/^email$/i, /^e_mail$/i, /^mail$/i, /^e-mail$/i],
  phone: [/^phone$/i, /^tel$/i, /^telephone$/i, /^mobile$/i, /^cell$/i, /^contact$/i],
  name: [
    /^name$/i,
    /^artist_name$/i,
    /^full_name$/i,
    /^fullname$/i,
    /^given_name$/i,
    /^given$/i,
    /^first_name$/i,
    /^firstname$/i,
    /^first$/i,
    /^forename$/i,
    /^fname$/i,
    /^middle$/i,
    // Credits beside the title in catalogues and storefronts.
    /^artist$/i,
    /^performer$/i,
    /^composer$/i,
  ],
  surname: [
    /^surname$/i,
    /^last_name$/i,
    /^lastname$/i,
    /^last$/i,
    /^family_name$/i,
    /^family$/i,
    /^middle_name$/i,
    /^lname$/i,
  ],
  address: [/^address$/i, /^addr$/i, /^street$/i, /^location$/i],
  city: [/^city$/i, /^town$/i, /^municipality$/i, /^state$/i, /^province$/i, /^region$/i],
  postcode: [/^zip$/i, /^zipcode$/i, /^zip_code$/i, /^postcode$/i, /^postal_code$/i, /^postal$/i],
  date: [
    /^date$/i,
    /^dob$/i,
    /^birth_date$/i,
    /^birthdate$/i,
    /^created$/i,
    /^updated$/i,
    /^timestamp$/i,
  ],
  company: [
    /^company$/i,
    /^brand$/i,
    /^manufacturer$/i,
    /^org$/i,
    /^organization$/i,
    /^organisation$/i,
    /^business$/i,
    /^employer$/i,
  ],
  product: [
    /^product$/i,
    /^item$/i,
    /^sku$/i,
    /^title$/i,
    /^description$/i,
    /^desc$/i,
    // Catalogue schemas name the title after the thing being sold. The music
    // catalogue is the common case: `Song_Name` and `Album_Name` are the
    // product title, and without these patterns a 62,830-record linkage got a
    // config with no title comparison at all.
    /^(song|track|album|product|item)_name$/i,
  ],
  numeric: [
    /^(price|cost|amount|quantity|age|count|number|num|id|rating|score)$/i,
    // Dimensioned quantities: `storage_gb`, `read_speed_mb_s`, `width_mm`,
    // `weight_g`. Their integer values are postcode-shaped by value alone, but
    // the unit suffix in the column name declares a continuous quantity whose
    // numeric tolerance (not exact equality) is the right comparison.
    /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*_(?:gb|mb|kb|tb|mm|cm|m|kg|g|mg|ms|s|hz|khz|mhz|ghz|w|kw|v|mah|px|dpi|fps|rpm)$/i,
  ],
  // Assigned from the value distribution, not from the column name: a short
  // low-cardinality code or descriptor (party, gender, county) is a category
  // regardless of what the schema author called it.
  category: [],
  identifier: [
    /^(id|uuid|guid|key|code|ref|reference)$/i,
    // Product model and part numbers are short shared codes: two sources list
    // the same SKU with the same spelling often enough that an exact
    // comparison is the strongest evidence a catalogue pair can carry.
    /^(?:model|part|manufacturer_part|item|product)_(?:no|num|number|id|code|sku)$/i,
    /^(?:mpn|asin|ean|upc|gtin|isbn)$/i,
  ],
  text: [/.*/], // fallback
};

// ═══════════════════════════════════════════════════════════════
// Value-based type detection
// ═══════════════════════════════════════════════════════════════

function detectByValue(values: string[]): { type: SemanticType; ratio: number } | null {
  // `detectFields` only calls this with one value per record, so the array is
  // never empty; the sample can still be empty when every cell is blank.
  const sample = values.filter((v) => v.length > 0).slice(0, 100);

  if (sample.length === 0) return null;

  // Email detection
  const emailRatio = sample.filter((v) => /^[^@]+@[^@]+\.[^@]+$/.test(v)).length / sample.length;
  if (emailRatio > 0.8) return { type: 'email', ratio: emailRatio };

  // Date detection (YYYY-MM-DD, DD-MM-YYYY, DD-Mon-YY, "Mon DD, YYYY" — must
  // check before phone because date strings also match the loose phone regex,
  // and before postcode because `31-Mar-15` also matches `[\dA-Z\s-]{3,10}`)
  const dateRatio =
    sample.filter(
      (v) =>
        /^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}$/.test(v) ||
        /^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(v) ||
        /^\d{1,2}-[A-Za-z]{3,9}-\d{2,4}$/.test(v) ||
        /^[A-Za-z]{3,9}\s+\d{1,2}\s*,\s*\d{4}$/.test(v),
    ).length / sample.length;
  if (dateRatio > 0.8) return { type: 'date', ratio: dateRatio };

  // Phone detection (digits + common separators, at least 7 chars)
  // Exclude pure date strings (YYYY-MM-DD) already handled above, and a bare
  // run of more than 11 digits: a thirteen-digit integer amount such as
  // `3124900000000` matched the loose phone shape (digits only, seven or more
  // characters) and was typed as a phone with exact comparison. A number with
  // an explicit separator (`+`, spaces, dashes, parentheses) stays phone-shaped
  // up to the E.164 length; a telephone column with shorter bare digits also
  // stays phone.
  const phoneRatio =
    sample.filter((v) => /^[\d\s\-+().]{7,}$/.test(v) && (!/^\d+$/.test(v) || v.length <= 11))
      .length / sample.length;
  if (phoneRatio > 0.8) return { type: 'phone', ratio: phoneRatio };

  // Postcode detection — must contain at least one digit (excludes pure-alpha names)
  const postcodeRatio =
    sample.filter((v) => /^(?=.*\d)[\dA-Z\s\-]{3,10}$/i.test(v)).length / sample.length;
  if (postcodeRatio > 0.8 && sample[0]!.length <= 10)
    return { type: 'postcode', ratio: postcodeRatio };

  // Numeric detection — after postcode so a four-digit birth year stays a
  // postcode-shaped exact column, and after phone so a ten-digit bare phone
  // number stays a phone.
  const numericRatio = sample.filter((v) => /^\d+(\.\d+)?$/.test(v)).length / sample.length;
  if (numericRatio > 0.9) return { type: 'numeric', ratio: numericRatio };

  return null;
}

// ═══════════════════════════════════════════════════════════════
// Main detection + configuration
// ═══════════════════════════════════════════════════════════════

/**
 * Analyze a dataset and detect field semantics.
 * Uses combined name-pattern + value-distribution matching.
 */
export function detectFields(records: readonly RawRecord[]): DetectedField[] {
  if (records.length === 0) return [];

  // Union of keys across the corpus, not only the first record: sparse or
  // heterogeneous records (JSON documents with optional fields, or two sources
  // projected onto different subsets of a shared schema) can omit a field from
  // the first row, and a field absent from `records[0]` used to vanish from the
  // generated configuration entirely.
  const fieldNames = new Set<string>();
  for (const record of records) {
    for (const key of Object.keys(record)) fieldNames.add(key);
  }
  const fields = [...fieldNames];
  const result: DetectedField[] = [];
  // Shape ratios over the whole column. `sampleValues` keeps the first five
  // values for display and thresholds; a column can be sparse in its first
  // rows (a source that writes only the primary name early and alias lists
  // later), so list shape is measured on every observed value instead.
  const shapes = new Map<string, { list: number; pipe: number; delimiters: number }>();

  for (const field of fields) {
    const values = records.map((r) => getFieldString(r, field));
    const nonNull = values.filter((v) => v.length > 0);
    if (nonNull.length > 0) {
      const list = nonNull.filter((v) => /^\s*\[.*\]\s*$/.test(v)).length / nonNull.length;
      const pipe = nonNull.filter((v) => v.includes(' | ')).length / nonNull.length;
      const delimiters =
        nonNull.filter((v) => (v.match(/[,;]/g)?.length ?? 0) >= 2).length / nonNull.length;
      shapes.set(field, { list, pipe, delimiters });
    }
    const nameType = detectByName(field);
    const valueResult = detectByValue(values);

    // Combined detection: name match + value match = higher confidence
    let semanticType: SemanticType;
    let confidence: number;

    if (nameType && valueResult?.type === nameType) {
      semanticType = nameType;
      confidence = 0.95;
    } else if (nameType) {
      // When value detection disagrees with high confidence (>0.9 ratio),
      // prefer value detection for generic name patterns (like 'code' matching 'identifier')
      if (
        valueResult?.ratio !== undefined &&
        valueResult.ratio > 0.9 &&
        !isSpecificNameMatch(field, nameType)
      ) {
        semanticType = valueResult.type;
        confidence = 0.85;
      } else {
        semanticType = nameType;
        confidence = 0.7;
      }
    } else if (valueResult) {
      semanticType = valueResult.type;
      confidence = 0.8;
    } else {
      semanticType = 'text';
      confidence = 0.5;
    }

    const cardinality = new Set(nonNull).size;
    const digitRatio =
      nonNull.length === 0 ? 0 : nonNull.filter((v) => /\d/.test(v)).length / nonNull.length;
    const avgDigitRuns =
      nonNull.length === 0
        ? 0
        : nonNull.reduce((sum, v) => sum + (v.match(/\d+/g)?.length ?? 0), 0) / nonNull.length;
    const avgLength = nonNull.reduce((s, v) => s + v.length, 0) / Math.max(nonNull.length, 1);
    // A column literally named `name` in a retail catalogue holds product
    // titles, not person names: the values are long and at least half the rows
    // carry digits. Typing it `name` scored it with the person-name ensemble,
    // which mixes phonetic matches into a field whose evidence is token identity
    // and model numbers; on the Abt-Buy catalogue the same pipeline scores
    // 0.4269 F1 typed as a name against 0.5236 typed as a product (0.6500 once
    // the digit ladder joins). Person names are short and virtually never
    // contain digits, so both guards keep them untouched.
    const sampleDelimited = nonNull
      .slice(0, 5)
      .filter((v) => (v.match(/[,;]/g)?.length ?? 0) >= 2).length;
    const looksMultiValue = sampleDelimited >= nonNull.slice(0, 5).length * 0.7;
    if (semanticType === 'name' && avgLength >= 24 && digitRatio >= 0.5 && !looksMultiValue) {
      semanticType = 'product';
      confidence = 0.8;
    }
    const orgSample = nonNull.slice(0, 200);
    const organizationRatio =
      orgSample.length === 0
        ? 0
        : orgSample.filter((v) => ORGANIZATION_LEGAL_FORM_PATTERN.test(v)).length /
          orgSample.length;
    result.push({
      name: field,
      semanticType,
      confidence,
      cardinality,
      nameMatched: nameType !== null,
      ...((semanticType === 'name' || semanticType === 'company') && organizationRatio >= 0.05
        ? { organization: true }
        : {}),
      unique: nonNull.length > 0 && cardinality === nonNull.length,
      ...(digitRatio >= 0.9 && avgDigitRuns >= 2 ? { modelCoded: true } : {}),
      nullRatio: (values.length - nonNull.length) / values.length,
      isNumeric: (() => {
        const sample = nonNull.slice(0, 100);
        if (sample.length === 0) return false;
        const numericCount = sample.filter((v) => /^\d+(\.\d+)?$/.test(v)).length;
        return numericCount / sample.length > 0.8;
      })(),
      avgLength,
      sampleValues: nonNull.slice(0, 5),
    });
  }

  // ── I36: Cardinality guard post-processing ──
  // Fields with near-unique values (≥95% cardinality) cannot be
  // phone/zip/numeric — they are identifiers. This mirrors GoldenMatch's
  // cardinality-based reclassification.
  const n = records.length;
  const cardinalityFloor = Math.max(0.95, 1 - 1 / Math.sqrt(n));
  const reclassifiableTypes = new Set<SemanticType>(['phone', 'postcode', 'numeric', 'address']);

  const reclassified = result.map((field): DetectedField => {
    const cardRatio = field.cardinality / n;
    if (reclassifiableTypes.has(field.semanticType) && cardRatio >= cardinalityFloor) {
      return { ...field, semanticType: 'identifier', confidence: 0.85 };
    }
    return field;
  });

  // ── Categorical code/descriptor detection ──
  // A short column whose distinct values cover at most one percent of the
  // corpus is a categorical attribute (party, gender, county, state code),
  // not free text. Typing it `text` left it out of the comparison vector, so
  // exact agreement on it carried no weight at all and the EM model could
  // only compare names, postcode and phone. `category` compares exact.
  const withCategories = reclassified.map((field): DetectedField => {
    if (!isCategoricalField(field, n)) return field;
    return { ...field, semanticType: 'category', confidence: 0.75 };
  });

  // ── I36: Short-code detection ──
  // Alphanumeric columns with 3-12 char length, ≥50% rows containing
  // both letters and digits → likely product codes or reference IDs
  // → use qgram scorer for substring matching.
  const withShortCode = withCategories.map((field): DetectedField => {
    if (field.semanticType !== 'text' && field.semanticType !== 'identifier') return field;
    if (field.avgLength < 3 || field.avgLength > 12) return field;
    const mixedCount = field.sampleValues.filter(
      (value) => /[a-zA-Z]/.test(value) && /\d/.test(value),
    ).length;
    if (mixedCount >= field.sampleValues.length * 0.5) {
      return { ...field, shortCode: true };
    }
    return field;
  });

  // ── Multi-value detection ──
  // A column of stringified arrays (`['Track One', 'Track Two']`) or pipe
  // lists (`Amir | Амир | amir`) declares its shape in every cell; comma or
  // semicolon lists need longer cells (average >30 chars) before they count,
  // because a short sentence may carry two commas without being a list.
  //
  // A column whose rows are predominantly pipe-separated lists is multi-valued
  // at any cell length. A name/surname/company column in that shape is an alias
  // list; the same shape in a code column (`pk | af`) is a multi-valued
  // attribute rather than a set of names, and left to the text filter so it
  // does not displace a stronger identity field. A column that mixes single
  // names with occasional lists stays single-valued: scoring a common first
  // name by any-alias-agrees turned every shared `mohammed` into evidence and
  // cost 1.1 F1 on the official OpenSanctions split.
  return withShortCode.map((field): DetectedField => {
    if (
      field.semanticType !== 'text' &&
      field.semanticType !== 'name' &&
      field.semanticType !== 'surname' &&
      field.semanticType !== 'company'
    ) {
      return field;
    }
    const shape = shapes.get(field.name);
    if (shape === undefined) return field;
    const isAliasType = field.semanticType !== 'text';
    if (shape.list >= 0.7 || (isAliasType && shape.pipe >= 0.7)) {
      return { ...field, multiValue: true };
    }
    if (field.avgLength <= 30) return field;
    if (shape.delimiters >= 0.7) return { ...field, multiValue: true };
    return field;
  });
}

/**
 * True when a free-text column behaves like a categorical attribute.
 *
 * The column must be plain text (a typed email/postcode/address already has a
 * scorer), at least two distinct values (a constant carries no evidence),
 * mostly observed (fewer than half blank, so the level is not dominated by
 * `missing`), short on average (codes and short descriptors, not prose), and
 * low-cardinality relative to the corpus (at most one percent distinct).
 */
function isCategoricalField(field: DetectedField, recordCount: number): boolean {
  if (field.semanticType !== 'text') return false;
  if (field.cardinality < 2) return false;
  if (field.nullRatio > 0.5) return false;
  if (field.avgLength > 16) return false;
  return field.cardinality / recordCount <= 0.01;
}

function detectByName(field: string): SemanticType | null {
  for (const [type, patterns] of Object.entries(PATTERNS)) {
    if (type === 'text') continue;
    for (const pattern of patterns) {
      if (pattern.test(field)) return type as SemanticType;
    }
  }
  return null;
}

/**
 * Check if a name-based type match is highly specific.
 * 'code' → 'identifier' is a generic match (many field names match /code/i).
 * 'email' → 'email' is specific.
 */
function isSpecificNameMatch(field: string, type: SemanticType): boolean {
  // Patterns where the field name is almost certainly the right type
  if (type === 'email') return PATTERNS.email.some((p) => p.test(field));
  if (type === 'phone') return PATTERNS.phone.some((p) => p.test(field));
  if (type === 'date') return PATTERNS.date.some((p) => p.test(field));
  if (type === 'postcode') return PATTERNS.postcode.some((p) => p.test(field));
  // A column explicitly named `price`, `amount`, `count` is a quantity even
  // when its integer values (a three-digit price) also match the postcode
  // shape.
  if (type === 'numeric') return PATTERNS.numeric.some((p) => p.test(field));
  return false;
}

// ═══════════════════════════════════════════════════════════════
// Scorer recommendations per semantic type
// ═══════════════════════════════════════════════════════════════

const SCORER_MAP: Readonly<Record<SemanticType, string>> = {
  email: 'exact',
  phone: 'exact',
  name: 'ensemble', // I35: GoldenMatch max(jw, ts, 0.8×sx) — catches typos+reordering+phonetic
  surname: 'ensemble', // I35: Same ensemble for surnames — handles spelling variants
  address: 'token_sort', // I35: noise-aware — upgraded to jaro_winkler if cardinality < 0.5
  city: 'levenshtein',
  // A postcode is a short code: one transposed or OCR-confused character still
  // leaves most of the code, so a graded similarity keeps evidence an exact
  // comparison would throw away. `generateComparisons` keeps `exact` for a
  // column that merely looks like a postcode (a four-digit birth year).
  postcode: 'jaro_winkler',
  date: 'date_diff',
  company: 'ensemble', // I35: Company names benefit from ensemble (abbreviations + reordering)
  // Product titles are the one field type where the measurement is unambiguous:
  // character similarity maxed over three measures lost 10.5 and 2.3 F1 points
  // to a corpus-weighted token cosine on the two public product corpora, because
  // titles are word-order-free and padded with marketing vocabulary. The
  // pipeline builds the corpus statistics this needs whenever a comparison names
  // it, so the default costs the caller nothing to use.
  product: 'idf_cosine',
  numeric: 'numeric_diff',
  category: 'exact',
  identifier: 'exact',
  text: 'tfidf_cosine',
};

/**
 * Auto-generate a PipelineConfig from detected fields.
 */
export function autoConfigure(records: readonly RawRecord[]): AutoConfigResult {
  const detected = detectFields(records);

  if (detected.length === 0) {
    return {
      fields: detected,
      config: {
        blocking: { passes: [] },
        comparisons: [],
        matchThreshold: 0.7,
        autoConfigure: true,
      },
      confidence: 0,
      warnings: ['Empty dataset'],
    };
  }

  // Recommend blocking passes
  const passes = recommendBlockingPasses(detected, records.length);

  // Generate comparison specs
  const comparisons = generateComparisons(detected);

  // Auto-select threshold based on field types
  const matchThreshold = computeAutoThreshold(detected);

  // Confidence: average of individual field confidences
  const avgConfidence = detected.reduce((s, f) => s + f.confidence, 0) / detected.length;

  const warnings: string[] = [];
  for (const f of detected) {
    if (f.confidence < 0.7) {
      warnings.push(
        `Low confidence for field "${f.name}" (${f.semanticType}, ${f.confidence.toFixed(2)}). Consider manual review.`,
      );
    }
  }

  return {
    fields: detected,
    config: {
      blocking: { passes },
      comparisons,
      matchThreshold,
      autoConfigure: true,
    },
    confidence: avgConfidence,
    warnings,
  };
}

/**
 * Semantic types whose values are short human-readable words.
 *
 * Soundex maps a value to a four-character phonetic code. That is a useful
 * grouping for names — "Smith" and "Smyth" collide on purpose — but over an
 * email address, an identifier or a date the first letter is the only part that
 * survives, so every value in the corpus collapses onto a handful of codes and
 * one block swallows the whole dataset.
 */
const PHONETIC_TYPES: ReadonlySet<SemanticType> = new Set(['name', 'surname', 'company']);

/**
 * Corpus size from which a fully-unique column is recognised as unblockable.
 *
 * Below this size every column tends to be unique simply because the fixture is
 * tiny, and evaluating all pairs costs nothing — dropping the passes there would
 * trade a free full comparison for zero candidate pairs.
 */
const UNIQUENESS_MIN_RECORDS = 50;

/**
 * True when a fully-unique column is a surrogate key rather than a natural
 * attribute.
 *
 * A row id, UUID or short mixed code is unique by construction and carries no
 * cross-source identity: an exact key puts every record in its own block and
 * yields zero candidate pairs. Such a column is typed `identifier` (by name,
 * value or the near-unique cardinality guard) or falls back to `text`. A
 * catalogue title, product description or person name is also commonly unique
 * within one source — every product in a price list has its own name — yet its
 * tokens are exactly what a ranked pass links on across two sources. Applying
 * the surrogate rule by uniqueness alone retired those columns and left
 * Abt-Buy (whose name and description are distinct per row) blocked on price
 * only.
 */
function isUniqueKeyField(field: DetectedField): boolean {
  if (field.unique !== true) return false;
  return field.semanticType === 'identifier' || field.semanticType === 'text';
}

/**
 * Corpus size from which automatic blocking switches to a ranked top-k pass.
 *
 * Below this size deterministic passes are cheap and precise; at scale they
 * fail in both directions. Exact composite keys drop a record whose name was
 * corrupted, while Soundex and prefix keys collapse common names into blocks
 * that expand quadratically. A ranked pass over every informative column
 * scores the surviving shared tokens (including the numeric runs of a year or
 * postcode) and keeps each record's best neighbours, so recall is bounded by
 * the rank list rather than by any single deterministic key.
 */
const AUTO_TOPK_MIN_RECORDS = 500;

/** Neighbours kept per record by the automatic ranked pass. */
const AUTO_TOPK_NEIGHBOURS = 20;

/**
 * Neighbour budget of the automatic ranked pass.
 *
 * The pass keeps `topK` neighbours per record, so its candidate count is
 * bounded by `records x topK`. A fixed top-20 list was tuned on large corpora,
 * where that per-record cap is what bounds the cost. On a small two-table
 * catalogue the same cap leaves genuine counterparts just below the cut. The
 * MaDI-Bench products domain (1,438-1,624 records across both sources) is the
 * counter-example: 20 neighbours put 47/50, 41/50 and 45/50 positives in
 * the candidate set (macro best F1 0.7534), while 40-41 neighbours read
 * 0.7500 / 0.7288 / 0.8257 (macro best F1 0.7682) at a few thousand pairs.
 *
 * The deeper list is only spent when the schema carries a non-unique
 * `identifier` column. On identifier-free classic boards the extra neighbours
 * enlarge the EM candidate pool and cost recall (Abt-Buy 0.6342 -> 0.6272,
 * Walmart-Amazon 0.6647 -> 0.6624, Dn7 0.5734 -> 0.5704 at a flat 60/26/26),
 * while a keyed catalogue needs the deeper list precisely because generic
 * product words push the keyed counterpart below the top-20. The budget is
 * linear in the corpus (`ceil(64,000 / records)`), floored at 20 and capped at
 * 41: any corpus of 3,200 records or more keeps the old 20.
 */
const AUTO_TOPK_NEIGHBOUR_BUDGET = 64_000;
const AUTO_TOPK_MAX_NEIGHBOURS = 41;

/** `topK` for a corpus of `recordCount` records, floored at 20 and capped at 41. */
function autoTopKNeighbours(recordCount: number): number {
  return Math.min(
    AUTO_TOPK_MAX_NEIGHBOURS,
    Math.max(AUTO_TOPK_NEIGHBOURS, Math.ceil(AUTO_TOPK_NEIGHBOUR_BUDGET / recordCount)),
  );
}

/** Columns the automatic ranked pass draws tokens from. */
function autoTopKFields(fields: readonly DetectedField[]): DetectedField[] {
  return fields.filter(
    (f) =>
      f.semanticType !== 'identifier' &&
      !isUniqueKeyField(f) &&
      f.cardinality > 1 &&
      f.nullRatio < 0.9,
  );
}

function recommendBlockingPasses(
  fields: readonly DetectedField[],
  recordCount: number,
): BlockingPass[] {
  const rankedFields = autoTopKFields(fields);
  if (recordCount >= AUTO_TOPK_MIN_RECORDS && rankedFields.length >= 3) {
    // A non-unique identifier column is an exact model/part key the ranked
    // pass cannot put in its token list; the deeper neighbour list recovers
    // the keyed counterpart without charging identifier-free boards.
    const hasIdentifierComparison = fields.some(
      (f) => f.semanticType === 'identifier' && f.unique !== true,
    );
    return [
      {
        fields: rankedFields.map((f) => f.name),
        transforms: ['lowercase'],
        strategy: 'topk',
        digitTokens: true,
        scoring: 'bm25',
        topK: hasIdentifierComparison ? autoTopKNeighbours(recordCount) : AUTO_TOPK_NEIGHBOURS,
      },
    ];
  }

  // Prefer high-cardinality fields for blocking.
  // For small datasets (<10 unique values total), relax cardinality threshold.
  const maxCardinality = Math.max(1, ...fields.map((f) => f.cardinality));
  const minCardinality = maxCardinality <= 5 ? 1 : 3;
  // A pass whose average block holds more than this share of the corpus prunes
  // almost nothing, yet still pays the quadratic cost of every block it forms.
  // Without the ceiling a constant column — a country, a state, a coarse
  // category — expands to n²/2 comparisons, which is both the slowest and the
  // least accurate thing a blocking strategy can do.
  const maxMeanBlockSize = Math.max(8, Math.ceil(recordCount * 0.02));

  const candidates = fields
    .filter((f) => {
      if (f.semanticType === 'text') return false;
      if (f.cardinality < minCardinality) return false;
      // A surrogate key — a row hash, a UUID, a short mixed code — puts every
      // record in its own block, so the pass yields zero candidate pairs while
      // costing a full scan. Detect that from the data rather than from the
      // semantic type: a *near*-unique column still blocks well, because the
      // duplicates it does contain are exactly the pairs worth comparing, and a
      // uniquely-valued natural attribute (a product name, a description) still
      // collides under the phonetic and prefix passes emitted for its type.
      if (recordCount >= UNIQUENESS_MIN_RECORDS && isUniqueKeyField(f)) return false;
      return recordCount / Math.max(1, f.cardinality) <= maxMeanBlockSize;
    })
    .sort((a, b) => b.cardinality - a.cardinality);

  const passes: BlockingPass[] = [];
  const used = new Set<string>();

  // ── Strategy 1: exact match on a strong identifier ──
  // An email, phone number or member id that repeats somewhere in the corpus is
  // the cheapest possible key: no transforms, and it groups exactly the records
  // that share it. A column whose values are all distinct is skipped — its only
  // block would hold one record, so the pass is pure cost.
  for (const f of candidates) {
    if (
      f.semanticType !== 'email' &&
      f.semanticType !== 'phone' &&
      f.semanticType !== 'identifier'
    ) {
      continue;
    }
    if (recordCount / Math.max(1, f.cardinality) <= 1) continue;
    passes.push({ fields: [f.name], transforms: ['strip', 'lowercase'] });
    used.add(f.name);
    break;
  }

  // ── Strategy 1: Name + surname combination ──
  // Most entity resolution datasets benefit from blocking on name fields.
  // Use exact+phonetic alternation for robustness against typos.
  const nameFields = candidates.filter(
    (f) => f.semanticType === 'name' || f.semanticType === 'surname',
  );
  if (nameFields.length >= 2) {
    // Two name fields: block on both (exact match)
    passes.push({
      fields: nameFields.slice(0, 2).map((f) => f.name),
      transforms: ['strip', 'lowercase'],
    });
    // Two typo-tolerance passes on the first name, because the two common
    // mutations need different keys: soundex collides on phonetic variants
    // ("Smith"/"Smyth"), while a short prefix collides on truncation and
    // suffix edits ("james"/"jame"), which soundex does *not* catch —
    // J520 and J500 are different codes.
    passes.push({
      fields: [nameFields[0]!.name],
      transforms: ['strip', 'lowercase', 'soundex'],
    });
    passes.push({
      fields: [nameFields[0]!.name],
      transforms: ['strip', 'lowercase', 'substring:0:3'],
    });
    // Every name field is consumed here: a third name field (a middle name,
    // a maiden name) left in `remaining` would become the blocking fallback
    // with a Soundex transform, whose small code alphabet collapses a 30,000
    // record pool into blocks of hundreds of records (quadratic candidate
    // explosion). Marking all of them keeps the fallback on a field that can
    // actually partition the corpus.
    nameFields.forEach((f) => used.add(f.name));
  } else if (nameFields.length === 1) {
    // Single name: exact + phonetic passes
    passes.push({ fields: [nameFields[0]!.name], transforms: ['strip', 'lowercase'] });
    passes.push({ fields: [nameFields[0]!.name], transforms: ['strip', 'lowercase', 'soundex'] });
    passes.push({
      fields: [nameFields[0]!.name],
      transforms: ['strip', 'lowercase', 'substring:0:3'],
    });
    used.add(nameFields[0]!.name);
  }

  // ── Strategy 2: Location fields ──
  // Cities and street addresses provide geographic blocking. Only fields that
  // passed the mean-block ceiling reach this point, so a column that is nearly
  // constant across the corpus is already excluded.
  for (const f of candidates) {
    if (used.has(f.name)) continue;
    if (f.semanticType === 'city' || f.semanticType === 'address') {
      passes.push({ fields: [f.name], transforms: ['strip', 'lowercase'] });
      used.add(f.name);
      break;
    }
  }

  // ── Strategy 3: Date blocking ──
  // A date groups records that share a day, which is a real signal for
  // birthdays and order dates. Only the raw value is used: applying a phonetic
  // or prefix transform to `1990-01-15` keeps the leading digit and merges
  // every record from the same decade into one block.
  for (const f of candidates) {
    if (used.has(f.name)) continue;
    if (f.semanticType === 'date') {
      passes.push({ fields: [f.name], transforms: ['strip'] });
      used.add(f.name);
      break;
    }
  }

  // ── Strategy 3: Product title blocking (for e-commerce) ──
  const productFields = candidates.filter((f) => f.semanticType === 'product' && !used.has(f.name));
  if (productFields.length > 0) {
    // Product titles repeat the leading brand word across retailers, so a
    // phonetic code on that word groups the same product line even when the
    // tail of the title differs.
    passes.push({
      fields: [productFields[0]!.name],
      transforms: ['strip', 'lowercase', 'soundex'],
    });
    used.add(productFields[0]!.name);
  }

  // ── Strategy 4: Remaining high-cardinality fields ──
  const remaining = candidates.filter((f) => !used.has(f.name));
  if (remaining.length > 0) {
    const fallback = remaining[0]!;
    // Free text and product names share leading words, so a short prefix is the
    // useful signal. Names take a phonetic code. Everything else — emails,
    // identifiers, dates, postcodes — is blocked on its exact value: any
    // lossy transform there merges the entire corpus into one block.
    let transforms: BlockingTransform[] = ['strip', 'lowercase'];
    if (PHONETIC_TYPES.has(fallback.semanticType)) {
      transforms = ['strip', 'lowercase', 'soundex'];
    } else if (fallback.semanticType === 'text' || fallback.semanticType === 'product') {
      transforms = ['strip', 'lowercase', 'substring:0:3'];
    }
    passes.push({ fields: [fallback.name], transforms });
    used.add(fallback.name);
  }

  // Strategy 4 already emits a pass for any remaining candidate, so `passes`
  // is non-empty whenever the corpus has a blockable column.
  return passes;
}

function generateComparisons(fields: readonly DetectedField[]): ComparisonSpec[] {
  return (
    fields
      .filter((f) => f.semanticType !== 'text' || f.confidence > 0.6 || f.multiValue === true)
      // A column whose values are all distinct is a surrogate key, not an
      // attribute: comparing it adds noise to the weight and cannot agree across
      // two sources that number their rows independently.
      .filter((f) => !(f.semanticType === 'identifier' && f.unique === true))
      // Keep up to ten fields: person-registration schemas carry name,
      // address, postcode, phone, birth year and several categorical codes,
      // and cutting at six dropped the category comparisons that carry
      // independent evidence.
      .slice(0, 10)
      .flatMap((f): ComparisonSpec[] => {
        // `SCORER_MAP` covers every semantic type exhaustively.
        let scorer = SCORER_MAP[f.semanticType];

        // A schema-named postcode is a typed code whose single-character edits
        // are evidence; a column only guessed to be one from its shape (a year,
        // a small count) is an exact value, because a neighbouring number is a
        // different fact rather than a typo.
        if (f.semanticType === 'postcode' && f.nameMatched !== true) {
          scorer = 'exact';
        }

        // ── Organization-name selection ──
        // A name or company column whose values regularly carry a legal form is
        // a registry of organizations: compare the legal-form-stripped cores as
        // well as the raw strings so `Wistron Corporation` and `Wistron` read
        // as the same name rather than as one suffix apart.
        if (
          (f.semanticType === 'name' || f.semanticType === 'company') &&
          f.organization === true
        ) {
          scorer = 'org_ensemble';
        }

        // ── Short-code scorer selection (I36) ──
        if (f.shortCode) {
          scorer = 'qgram_jaccard';
        }

        // ── Multi-value scorer selection ──
        // A multi-valued name (or company) column is an alias list: the two
        // records carry the names different sources recorded for the same
        // entity. `alias_set` compares the best matching alias pair by token
        // Jaccard, so a primary name contained in a long translated alias list
        // reads as an exact match, while `token_sort` charged for every extra
        // alias and `token_set` diluted a contained name across the union.
        // The character-level ensemble was measured and rejected here: its
        // prefix credit inflated partial names on the official splits (0.9240
        // against 0.9432 with the token measure). Other multi-value columns
        // are not alias sets of one identity and keep `token_sort`.
        if (f.multiValue) {
          scorer =
            f.semanticType === 'name' ||
            f.semanticType === 'surname' ||
            f.semanticType === 'company'
              ? 'alias_set'
              : 'token_sort';
        }

        // ── Noise-aware scorer upgrade (I35) ──
        // A low-cardinality token comparison (a handful of distinct lists over
        // the whole sample) carries almost no discriminative range; fall back to
        // character similarity for both token scorers.
        if (
          (scorer === 'token_sort' || scorer === 'token_set' || scorer === 'alias_set') &&
          f.cardinality / f.sampleValues.length < 0.5
        ) {
          scorer = 'jaro_winkler';
        }

        const thresholds = computeFieldThresholds(f);

        const base: ComparisonSpec = {
          field: f.name,
          scorerName: scorer,
          levels: [
            { label: 'exact_match', threshold: thresholds.exact },
            { label: 'strong_match', threshold: thresholds.strong },
            { label: 'moderate_match', threshold: thresholds.moderate },
            { label: 'weak_match', threshold: thresholds.weak },
          ],
        };
        const extra: ComparisonSpec[] = [];
        // A place-name column gets a second comparison over the same values.
        // `levenshtein` is an unforgiving edit distance on multi-word or
        // abbreviated city names ("ST LOUIS" vs "SAINT LOUIS" is one edit away
        // from a near miss on a short string), while `ensemble` keeps the best
        // of Jaro-Winkler, token-sort and a weighted Soundex match. Measuring
        // both as separate pieces of evidence lets the model weight how much a
        // place-name agreement is worth on the corpus at hand. Two-character
        // subdivision codes (state/province abbreviations) stay on the single
        // edit distance: a phonetic or prefix credit on a two-letter code is
        // noise. Measured zero-config on the TGTM company-matching board:
        // accuracy 0.8269 -> 0.8481, best F1 0.8346 -> 0.8523.
        if (f.semanticType === 'city' && f.avgLength >= 3) {
          extra.push({
            field: f.name,
            name: `${f.name}_ensemble`,
            scorerName: 'ensemble',
            levels: [
              { label: 'exact_match', threshold: thresholds.exact },
              { label: 'strong_match', threshold: thresholds.strong },
              { label: 'moderate_match', threshold: thresholds.moderate },
              { label: 'weak_match', threshold: thresholds.weak },
            ],
          });
        }
        // A model-number-heavy title gets a second comparison over the digit
        // runs alone. The word cosine averages a shared long title over the one
        // mismatched model number ("Weber ... 841001" vs "... 848001" reads as
        // near-identical), while digit-token overlap separates it. Measured
        // zero-config on Abt-Buy: 0.5236 → 0.6500 F1.
        if (f.semanticType === 'product' && f.modelCoded === true) {
          extra.push({
            field: f.name,
            name: `${f.name}_digits`,
            scorerName: 'digit_token_set',
            levels: [
              { label: 'same_codes', threshold: 0.98 },
              { label: 'mostly_shared_codes', threshold: 0.75 },
              { label: 'some_shared_codes', threshold: 0.5 },
              { label: 'one_shared_code', threshold: 0.25 },
            ],
          });
        }
        return extra.length === 0 ? [base] : [base, ...extra];
      })
  );
}

/** Compute per-field threshold levels based on field statistics. */
interface FieldThresholds {
  exact: number;
  strong: number;
  moderate: number;
  weak: number;
}

function computeFieldThresholds(f: DetectedField): FieldThresholds {
  // A numeric column is a quantity, not prose: values 20% apart are different
  // quantities, not spelling variants. The graded levels stay for the rounding
  // differences a quantity carries across sources (2000 vs 2000.0, 6 vs 6.0),
  // while a 20-40% difference lands in `not_match` instead of scoring as a
  // weak match. Measured on the MaDI-Bench products domain: macro best F1
  // 0.7776 -> 0.7801 and validation-calibrated test F1 0.7660 -> 0.7686, where
  // look-alike products sharing brand and title differ in one specification
  // (storage 14000 vs 10000, vram 24 vs 8). The looser ladder let those pairs
  // collect positive evidence from every differing specification.
  if (f.semanticType === 'numeric') {
    return { exact: 0.98, strong: 0.95, moderate: 0.9, weak: 0.8 };
  }
  // Short fields (avg < 5 chars): tighter thresholds — small differences matter more
  // Very short fields (avg < 3 chars): use exact-only matching
  if (f.avgLength < 3 || f.semanticType === 'postcode') {
    return { exact: 0.95, strong: 0.9, moderate: 0.8, weak: 0.65 };
  }
  // Medium-length name/address fields: standard thresholds
  if (f.avgLength < 8 || f.semanticType === 'name' || f.semanticType === 'surname') {
    return { exact: 0.95, strong: 0.85, moderate: 0.7, weak: 0.5 };
  }
  // Long text/product fields: relaxed thresholds — large strings can differ significantly
  return { exact: 0.95, strong: 0.8, moderate: 0.6, weak: 0.35 };
}

function computeAutoThreshold(fields: readonly DetectedField[]): number {
  const avgConf = fields.reduce((s, f) => s + f.confidence, 0) / Math.max(fields.length, 1);

  if (avgConf > 0.8) return 0.7;
  if (avgConf > 0.6) return 0.5;
  return 0.3;
}
