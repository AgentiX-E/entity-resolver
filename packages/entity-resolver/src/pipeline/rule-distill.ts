/**
 * Blueprint-style rule distillation: separate the design of an entity
 * resolution from its execution.
 *
 * The design step sends *pseudonymized* records, never real ones, to a hosted
 * model and asks for a deterministic rule policy: an identity card plus an
 * ordered list of conditions over the shipped comparators (and the base
 * pipeline score). The execution step evaluates that policy locally with zero
 * queries, so the design cost is a handful of tokens once per dataset and
 * inference stays free and deterministic.
 *
 * The pseudonymization is form-preserving: every Unicode letter and decimal
 * digit is replaced by a synthetic character of the same class (script, case)
 * under a seeded derangement, so lengths, case, punctuation, shared prefixes
 * and character differences survive while no real token leaves the process. A
 * token-level validator rejects any outgoing payload that still carries an
 * original token.
 *
 * Reference: Tang & Kejriwal, "Pseudonymized entity resolution with large
 * language models" (arXiv:2612.38044).
 */

import { ValidationError } from '../errors/hierarchy.js';
import type { LLMProvider, LLMUsage } from '../llm/providers.js';
import { ALL_SCORERS } from '../matching/scorers/js/scorers.js';
import { getScorer } from '../matching/scorers/registry.js';
import type { FieldMetadata, RawRecord } from '../types/core.js';

/** Default number of pseudonymized records sent to the design model. */
export const RULE_DISTILL_DEFAULT_RECORDS = 400;
/** Default number of pseudonymized near-duplicate pairs sent to the model. */
export const RULE_DISTILL_DEFAULT_PAIRS = 100;
/** Default completion cap of the single design call. */
export const RULE_DISTILL_DEFAULT_MAX_TOKENS = 2000;
/** Largest rule list a policy may carry. */
export const RULE_DISTILL_MAX_RULES = 24;
/** Largest conjunction a single rule may carry. */
export const RULE_DISTILL_MAX_CONDITIONS = 4;
/** Largest identity card the validator accepts (characters). */
export const RULE_DISTILL_MAX_CARD_CHARS = 2000;
/** Largest blocking-key list a policy may carry. */
export const RULE_DISTILL_MAX_BLOCKING_KEYS = 8;
/** Largest entity-type list a policy may carry. */
export const RULE_DISTILL_MAX_ENTITY_TYPES = 12;
/** Largest pattern list one entity type may carry. */
export const RULE_DISTILL_MAX_TYPE_PATTERNS = 8;
/** Largest single classifier pattern accepted (characters). */
export const RULE_DISTILL_MAX_PATTERN_CHARS = 200;
/** Largest blocking-key width accepted (code points). */
export const RULE_DISTILL_MAX_KEY_WIDTH = 32;
/** Default per-value character cap of the design payload, in code points. */
export const RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS = 80;
/** Default per-array item cap of the design payload. */
export const RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS = 4;
/** Default serialized payload budget sent to the design model (characters). */
export const RULE_DISTILL_DEFAULT_MAX_PAYLOAD_CHARS = 160_000;

/** Projection applied to every record before it enters the design sample. */
export interface RecordProjectionOptions {
  /** Allowlist of fields to send; omitted keeps every field. */
  readonly fields?: readonly string[];
  /** Cap on a string value, in code points (default 80). */
  readonly maxValueChars?: number;
  /** Cap on an array value, in items (default 4). */
  readonly maxArrayItems?: number;
}

/** What the projection did to the design sample. */
export interface RuleDistillationProjectionReport {
  readonly fields: number | null;
  readonly maxValueChars: number;
  readonly maxArrayItems: number;
  readonly maxPayloadChars: number;
  readonly droppedRecords: number;
  readonly droppedPairs: number;
  readonly payloadCharacters: number;
  readonly withinBudget: boolean;
}

/** Comparison operator of one rule condition. */
export type RuleConditionOperator = '>=' | '>' | '<=' | '<';

/** One condition: a field comparison against a threshold. */
export interface RuleCondition {
  /** Record field name, or `'@base'` for the base pipeline probability. */
  readonly field: string;
  /** Shipped comparator name; `'score'` only for `'@base'`. */
  readonly comparator: string;
  readonly operator: RuleConditionOperator;
  readonly threshold: number;
}

/** Verdict a rule can return. */
export type IdentityVerdict = 'match' | 'no_match';

/** One ordered identity rule. */
export interface IdentityRule {
  readonly when: readonly RuleCondition[];
  readonly verdict: IdentityVerdict;
  /** Confidence in the verdict, in [0.5, 1]. */
  readonly confidence: number;
}

/** Verdict when no rule fires; `'pass'` keeps the base score. */
export type RuleDefaultVerdict = IdentityVerdict | 'pass';

/** How a blocking key is cut out of one field value. */
export type BlockingKeyMode = 'value' | 'digits' | 'token' | 'prefix' | 'suffix';

/**
 * One blocking-key function of the design step: a field and a shape-preserving
 * extraction mode. `prefix` and `suffix` take a `width` in code points; the
 * other modes read the whole value, its digit runs, or its first token.
 */
export interface BlockingKeySpec {
  readonly field: string;
  readonly mode: BlockingKeyMode;
  readonly width?: number;
}

/**
 * One entity-type classifier of the design step: a type name and shape-based
 * Unicode regular expressions tested against the record's string values.
 */
export interface EntityTypeSpec {
  readonly name: string;
  readonly patterns: readonly string[];
}

/** Deterministic policy produced by the design step. */
export interface DistilledRulePolicy {
  readonly identityCard: string;
  readonly rules: readonly IdentityRule[];
  readonly defaultVerdict: RuleDefaultVerdict;
  readonly defaultConfidence: number;
  /** Blocking-key functions of the design (`K`); absent when not requested. */
  readonly blockingKeys?: readonly BlockingKeySpec[];
  /** Shape-based entity-type classifiers of the design (`kappa`). */
  readonly entityTypes?: readonly EntityTypeSpec[];
}

/** Record pair used as design evidence. */
export interface PseudonymizedPair {
  readonly left: RawRecord;
  readonly right: RawRecord;
}

/** Pseudonymized design sample plus the replacement count. */
export interface PseudonymizedSample {
  readonly records: readonly RawRecord[];
  readonly pairs: readonly PseudonymizedPair[];
  readonly replacedValues: number;
  readonly leakFree: true;
  /** Number of derived seeds tried before the payload was leak-free. */
  readonly attempts: number;
  /** Effective seed of the accepted substitution tables. */
  readonly seed: number;
}

/** Result of one rule-distillation design call. */
export interface RuleDistillationResult {
  readonly policy: DistilledRulePolicy;
  readonly usage: LLMUsage;
  readonly model: string;
  readonly finishReason?: string;
  readonly promptCharacters: number;
  readonly pseudonymization: {
    readonly records: number;
    readonly pairs: number;
    readonly replacedValues: number;
  };
  /** What the payload projection kept and dropped before the call. */
  readonly projection: RuleDistillationProjectionReport;
}

/** Options of the rule-distillation design call. */
export interface RuleDistillationOptions {
  /** Raw records drawn from the target dataset (identifying values). */
  readonly records: readonly RawRecord[];
  /** Raw near-duplicate evidence pairs; never required to be labelled. */
  readonly pairs?: readonly { readonly left: RawRecord; readonly right: RawRecord }[];
  readonly maxRecords?: number;
  readonly maxPairs?: number;
  readonly seed?: number;
  readonly maxTokens?: number;
  readonly temperature?: number;
  /** Allowlist of fields sent to the design call; omitted keeps every field. */
  readonly fields?: readonly string[];
  /** Cap on a string value sent to the design call, in code points. */
  readonly maxValueChars?: number;
  /** Cap on an array value sent to the design call, in items. */
  readonly maxArrayItems?: number;
  /** Serialized payload budget, in characters; excess pairs/records are dropped. */
  readonly maxPayloadChars?: number;
  /**
   * Identity-card shape the design call is asked for (default `sentence`): one
   * sentence, or a structured card with IDENTIFIES / HARMLESS / VARIANT /
   * SAME MEANS parts (at most 120 words).
   */
  readonly cardStyle?: IdentityCardStyle;
}

/** Shape of the identity card the design call returns. */
export type IdentityCardStyle = 'sentence' | 'structured';

const IDENTITY_CARD_STYLES: readonly IdentityCardStyle[] = ['sentence', 'structured'];

/** Outcome of evaluating a policy on one record pair. */
export interface RulePolicyEvaluation {
  /** Probability the pair is a match, in [0, 1]. */
  readonly probability: number;
  /** Index of the first firing rule, or `null` when none fired. */
  readonly firedRule: number | null;
  /** Verdict that decided the probability. */
  readonly verdict: RuleDefaultVerdict;
}

// ═══════════════════════════════════════════════════════════════
// Pseudonymization
// ═══════════════════════════════════════════════════════════════

interface CharacterClass {
  readonly name: string;
  readonly ranges: readonly (readonly [number, number])[];
  readonly kind: 'letter' | 'digit';
  readonly caseMode: 'upper' | 'lower' | 'other';
}

const CHARACTER_CLASSES: readonly CharacterClass[] = [
  { name: 'upper', ranges: [[0x41, 0x5a]], kind: 'letter', caseMode: 'upper' },
  { name: 'lower', ranges: [[0x61, 0x7a]], kind: 'letter', caseMode: 'lower' },
  { name: 'digit', ranges: [[0x30, 0x39]], kind: 'digit', caseMode: 'other' },
  { name: 'han', ranges: [[0x4e00, 0x9fff]], kind: 'letter', caseMode: 'other' },
  { name: 'hiragana', ranges: [[0x3041, 0x3096]], kind: 'letter', caseMode: 'other' },
  { name: 'katakana', ranges: [[0x30a1, 0x30fa]], kind: 'letter', caseMode: 'other' },
  { name: 'hangul', ranges: [[0xac00, 0xd7a3]], kind: 'letter', caseMode: 'other' },
];

/** Major Unicode script blocks substituted within their own alphabet. */
const SCRIPT_BLOCKS: readonly {
  readonly name: string;
  readonly ranges: readonly (readonly [number, number])[];
}[] = [
  {
    name: 'latin-extended',
    ranges: [
      [0x00c0, 0x024f],
      [0x1e00, 0x1eff],
    ],
  },
  {
    name: 'greek',
    ranges: [
      [0x0370, 0x03ff],
      [0x1f00, 0x1fff],
    ],
  },
  {
    name: 'cyrillic',
    ranges: [
      [0x0400, 0x052f],
      [0x2de0, 0x2dff],
      [0xa640, 0xa69f],
    ],
  },
  { name: 'armenian', ranges: [[0x0530, 0x058f]] },
  { name: 'hebrew', ranges: [[0x05d0, 0x05ea]] },
  {
    name: 'arabic',
    ranges: [
      [0x0620, 0x06ff],
      [0x0750, 0x077f],
      [0x08a0, 0x08ff],
    ],
  },
  { name: 'devanagari', ranges: [[0x0900, 0x097f]] },
  { name: 'bengali', ranges: [[0x0980, 0x09ff]] },
  { name: 'tamil', ranges: [[0x0b80, 0x0bff]] },
  { name: 'thai', ranges: [[0x0e00, 0x0e7f]] },
  { name: 'georgian', ranges: [[0x10a0, 0x10ff]] },
  { name: 'ethiopic', ranges: [[0x1200, 0x137f]] },
];

const LETTER_CLASS = /^\p{L}$/u;
const NUMERIC_CLASS = /^\p{N}$/u;
const FALLBACK_LETTER_RANGES: readonly (readonly [number, number])[] = [
  [0x00c0, 0x024f],
  [0x1e00, 0x1eff],
];
const FALLBACK_DIGIT_RANGES: readonly (readonly [number, number])[] = [
  [0x0660, 0x0669],
  [0x0966, 0x096f],
  [0x09e6, 0x09ef],
  [0x0e50, 0x0e59],
  [0x1040, 0x1049],
  [0xff10, 0xff19],
];

function inRanges(cp: number, ranges: readonly (readonly [number, number])[]): boolean {
  return ranges.some(([start, end]) => cp >= start && cp <= end);
}

function letterCase(char: string): 'upper' | 'lower' | 'other' {
  if (char !== char.toLowerCase()) return 'upper';
  if (char !== char.toUpperCase()) return 'lower';
  return 'other';
}

/** Resolve the substitution class of a code point, or undefined for symbols. */
function classFor(cp: number): CharacterClass | undefined {
  const fixed = CHARACTER_CLASSES.find((entry) => inRanges(cp, entry.ranges));
  if (fixed !== undefined) return fixed;
  const char = String.fromCodePoint(cp);
  if (LETTER_CLASS.test(char)) {
    const mode = letterCase(char);
    const block = SCRIPT_BLOCKS.find((entry) => inRanges(cp, entry.ranges));
    const ranges = block?.ranges ?? FALLBACK_LETTER_RANGES;
    return {
      name: `${block?.name ?? 'other'}-letter:${mode}`,
      ranges,
      kind: 'letter',
      caseMode: mode,
    };
  }
  if (NUMERIC_CLASS.test(char)) {
    const ranges = FALLBACK_DIGIT_RANGES;
    return { name: 'other-digit', ranges, kind: 'digit', caseMode: 'other' };
  }
  return undefined;
}

function hashName(name: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic 32-bit PRNG for building the substitution tables. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates permutation with every fixed point removed. */
function derangement(length: number, random: () => number): number[] {
  const order = Array.from({ length }, (_, index) => index);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  for (let i = 0; i < length; i++) {
    if (order[i] === i) {
      const j = (i + 1) % length;
      const tmp = order[i]!;
      order[i] = order[j]!;
      order[j] = tmp;
    }
  }
  return order;
}

/**
 * Form-preserving character substitution.
 *
 * The same source character always maps to the same synthetic character
 * within one instance, so two records that share a token still share its
 * pseudonym and the design model sees every equality and difference.
 */
export class Pseudonymizer {
  private readonly seed: number;
  private readonly tables = new Map<
    string,
    { readonly table: ReadonlyMap<number, number>; readonly pool: readonly number[] }
  >();

  constructor(seed = 0) {
    this.seed = seed >>> 0;
  }

  mapText(value: string): string {
    let out = '';
    for (const char of value) out += this.mapCodePoint(char);
    return out;
  }

  mapRecord(record: RawRecord): RawRecord {
    const mapped: RawRecord = {};
    for (const [field, value] of Object.entries(record)) {
      mapped[field] = this.mapValue(value);
    }
    return mapped;
  }

  private mapValue(value: unknown): unknown {
    if (typeof value === 'string') return this.mapText(value);
    if (typeof value === 'number' && Number.isFinite(value)) {
      const sign = value < 0 ? '-' : '';
      return Number(`${sign}${this.mapText(Math.abs(value).toString())}`);
    }
    if (Array.isArray(value)) return value.map((entry) => this.mapValue(entry));
    if (typeof value === 'object' && value !== null) {
      const nested: RawRecord = {};
      for (const [key, entry] of Object.entries(value)) nested[key] = this.mapValue(entry);
      return nested;
    }
    return value;
  }

  private mapCodePoint(char: string): string {
    const cp = char.codePointAt(0)!;
    const entry = classFor(cp);
    if (entry === undefined) return char;
    const { table, pool } = this.tableFor(entry);
    const mapped = table.get(cp);
    if (mapped !== undefined) return String.fromCodePoint(mapped);
    // A code point outside the substituted ranges (fallback class) rotates
    // deterministically into the pool of its own class.
    return String.fromCodePoint(pool[hashName(`${entry.name}:${cp}`) % pool.length]!);
  }

  private tableFor(entry: CharacterClass): {
    readonly table: ReadonlyMap<number, number>;
    readonly pool: readonly number[];
  } {
    const cached = this.tables.get(entry.name);
    if (cached !== undefined) return cached;
    const pool: number[] = [];
    for (const [start, end] of entry.ranges) {
      for (let cp = start; cp <= end; cp++) {
        const char = String.fromCodePoint(cp);
        if (entry.kind === 'letter') {
          if (!LETTER_CLASS.test(char)) continue;
          if (entry.caseMode !== 'other' && letterCase(char) !== entry.caseMode) continue;
        }
        pool.push(cp);
      }
    }
    const random = seededRandom(this.seed ^ hashName(entry.name));
    const order = derangement(pool.length, random);
    const table = new Map<number, number>();
    for (let i = 0; i < pool.length; i++) table.set(pool[i]!, pool[order[i]!]!);
    const result = { table, pool };
    this.tables.set(entry.name, result);
    return result;
  }
}

/** Tokenize values only (field names are structure, never data). */
function tokenSet(values: readonly unknown[]): Set<string> {
  const tokens = new Set<string>();
  const visit = (value: unknown): void => {
    if (typeof value === 'string' || typeof value === 'number') {
      for (const match of String(value)
        .toLowerCase()
        .matchAll(/[\p{L}\p{N}]+/gu)) {
        tokens.add(match[0]);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry);
      return;
    }
    if (typeof value === 'object' && value !== null) {
      for (const entry of Object.values(value)) visit(entry);
    }
  };
  for (const value of values) visit(value);
  return tokens;
}

/** Collect every token that could identify a value (4+ chars, or 3+ with a digit). */
function identifyingTokens(values: readonly unknown[]): Set<string> {
  const tokens = new Set<string>();
  for (const token of tokenSet(values)) {
    if (token.length >= 4 || (token.length >= 3 && /\p{N}/u.test(token))) {
      tokens.add(token);
    }
  }
  return tokens;
}

/**
 * Throw when an outgoing payload still carries an original identifying token
 * of the same unit (one record, or both sides of one pair). The check is
 * token-level (the intersection of the outgoing tokens with the identifying
 * tokens must be empty), runs on values only, and is case-insensitive: a
 * substring inside a longer synthetic token is not the original token. The
 * guarantee is unit-scoped as in the paper's Eq. (2); a synthetic token of one
 * record coinciding with a token of another record is not a leak of either.
 */
export function assertPseudonymizedLeakFree(
  originalValues: readonly unknown[],
  outgoingValues: readonly unknown[],
): void {
  const original = identifyingTokens(originalValues);
  if (original.size === 0) return;
  const outgoing = tokenSet(outgoingValues);
  for (const token of original) {
    if (outgoing.has(token)) {
      throw new ValidationError(
        `pseudonymized payload still carries an original token (${token.length} characters)`,
        { operation: 'pseudonymizeSample' },
      );
    }
  }
}

/** Maximum derived seeds tried before pseudonymization gives up. */
const PSEUDONYMIZATION_ATTEMPTS = 16;

/**
 * Pseudonymize a sample of records and pairs and validate the result. When a
 * synthetic token collides with an original identifying token under the given
 * seed, the next derived seed is tried; the accepted seed and attempt count
 * are returned with the sample.
 */
export function pseudonymizeSample(
  input: {
    readonly records: readonly RawRecord[];
    readonly pairs?: readonly PseudonymizedPair[];
  },
  seed = 0,
): PseudonymizedSample {
  const countChanged = (before: RawRecord, after: RawRecord): number => {
    let changed = 0;
    for (const field of Object.keys(before)) {
      if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) changed++;
    }
    return changed;
  };
  for (let attempt = 0; attempt < PSEUDONYMIZATION_ATTEMPTS; attempt++) {
    const attemptSeed = (seed + Math.imul(attempt, 0x9e3779b1)) >>> 0;
    const pseudonymizer = new Pseudonymizer(attemptSeed);
    let replacedValues = 0;
    const records = input.records.map((record) => {
      const mapped = pseudonymizer.mapRecord(record);
      replacedValues += countChanged(record, mapped);
      return mapped;
    });
    const pairs = (input.pairs ?? []).map((pair) => {
      const left = pseudonymizer.mapRecord(pair.left);
      const right = pseudonymizer.mapRecord(pair.right);
      replacedValues += countChanged(pair.left, left) + countChanged(pair.right, right);
      return { left, right };
    });
    try {
      input.records.forEach((record, index) => {
        assertPseudonymizedLeakFree(Object.values(record), Object.values(records[index]!));
      });
      (input.pairs ?? []).forEach((pair, index) => {
        const mapped = pairs[index]!;
        assertPseudonymizedLeakFree(
          [...Object.values(pair.left), ...Object.values(pair.right)],
          [...Object.values(mapped.left), ...Object.values(mapped.right)],
        );
      });
    } catch {
      continue;
    }
    return {
      records,
      pairs,
      replacedValues,
      leakFree: true,
      attempts: attempt + 1,
      seed: attemptSeed,
    };
  }
  throw new ValidationError(
    `pseudonymization could not remove every original token in ${PSEUDONYMIZATION_ATTEMPTS} attempts`,
    { operation: 'pseudonymizeSample' },
  );
}

// ═══════════════════════════════════════════════════════════════
// Design payload projection
// ═══════════════════════════════════════════════════════════════

function truncateString(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return Array.from(value).slice(0, maxChars).join('');
}

function truncateUnknown(value: unknown, maxValueChars: number, maxArrayItems: number): unknown {
  if (typeof value === 'string') return truncateString(value, maxValueChars);
  if (Array.isArray(value)) {
    return value
      .slice(0, maxArrayItems)
      .map((entry) => truncateUnknown(entry, maxValueChars, maxArrayItems));
  }
  if (typeof value === 'object' && value !== null) {
    const nested: RawRecord = {};
    for (const [key, entry] of Object.entries(value)) {
      nested[key] = truncateUnknown(entry, maxValueChars, maxArrayItems);
    }
    return nested;
  }
  return value;
}

/**
 * Project one record onto the bounded design payload: an optional field
 * allowlist, a per-string code-point cap and a per-array item cap. Numbers,
 * booleans and null pass through; truncation never cuts a surrogate pair.
 */
export function projectRecord(record: RawRecord, options: RecordProjectionOptions = {}): RawRecord {
  const maxValueChars = options.maxValueChars ?? RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS;
  const maxArrayItems = options.maxArrayItems ?? RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS;
  const fields = options.fields ?? Object.keys(record);
  const projected: RawRecord = {};
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(record, field)) continue;
    projected[field] = truncateUnknown(record[field], maxValueChars, maxArrayItems);
  }
  return projected;
}

function payloadFor(
  records: readonly RawRecord[],
  pairs: readonly PseudonymizedPair[],
): {
  readonly fields: readonly FieldProfile[];
  readonly records: readonly RawRecord[];
  readonly nearDuplicatePairs: readonly PseudonymizedPair[];
} {
  return { fields: profileFields(records), records, nearDuplicatePairs: pairs };
}

function trimToPayloadBudget(
  records: readonly RawRecord[],
  pairs: readonly PseudonymizedPair[],
  maxPayloadChars: number,
): {
  readonly records: readonly RawRecord[];
  readonly pairs: readonly PseudonymizedPair[];
  readonly payloadCharacters: number;
  readonly withinBudget: boolean;
} {
  let keptRecords = [...records];
  let keptPairs = [...pairs];
  let payloadCharacters = JSON.stringify(payloadFor(keptRecords, keptPairs)).length;
  while (payloadCharacters > maxPayloadChars && keptPairs.length > 0) {
    keptPairs = keptPairs.slice(0, -1);
    payloadCharacters = JSON.stringify(payloadFor(keptRecords, keptPairs)).length;
  }
  while (payloadCharacters > maxPayloadChars && keptRecords.length > 1) {
    keptRecords = keptRecords.slice(0, -1);
    payloadCharacters = JSON.stringify(payloadFor(keptRecords, keptPairs)).length;
  }
  return {
    records: keptRecords,
    pairs: keptPairs,
    payloadCharacters,
    withinBudget: payloadCharacters <= maxPayloadChars,
  };
}

// ═══════════════════════════════════════════════════════════════
// Design prompt
// ═══════════════════════════════════════════════════════════════

interface FieldProfile {
  readonly field: string;
  readonly present: number;
  readonly distinct: number;
  readonly avgLength: number;
  readonly examples: readonly string[];
}

function profileFields(records: readonly RawRecord[]): FieldProfile[] {
  const names = new Set<string>();
  for (const record of records) for (const field of Object.keys(record)) names.add(field);
  return [...names].sort().map((field) => {
    const values: string[] = [];
    for (const record of records) {
      const value = record[field];
      if (value === undefined || value === null) continue;
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      if (text.length === 0) continue;
      values.push(text);
    }
    const distinct: string[] = [];
    for (const value of values) if (!distinct.includes(value)) distinct.push(value);
    const totalLength = values.reduce((sum, value) => sum + value.length, 0);
    return {
      field,
      present: values.length,
      distinct: distinct.length,
      avgLength: values.length === 0 ? 0 : Number((totalLength / values.length).toFixed(1)),
      examples: distinct.slice(0, 3).map((value) => value.slice(0, 60)),
    };
  });
}

/** Built system and user messages of the design call. */
export interface RuleDistillationPrompt {
  readonly system: string;
  readonly user: string;
}

/** Options of the design prompt beyond the pseudonymized sample itself. */
export interface RuleDistillationPromptOptions {
  readonly cardStyle?: IdentityCardStyle;
}

/**
 * Build the design request: a field profile, pseudonymized records and
 * near-duplicate pairs, the comparator catalogue and the strict output schema.
 */
export function buildRuleDistillationPrompt(
  sample: PseudonymizedSample,
  options: RuleDistillationPromptOptions = {},
): RuleDistillationPrompt {
  const comparators = Object.keys(ALL_SCORERS).join(', ');
  const cardStyle = options.cardStyle ?? 'sentence';
  if (!IDENTITY_CARD_STYLES.includes(cardStyle)) {
    throw new ValidationError(`rule distillation cardStyle must be sentence or structured`, {
      operation: 'buildRuleDistillationPrompt',
    });
  }
  const cardDescription =
    cardStyle === 'structured'
      ? 'identity card of the main entity kind, at most 120 words in plain text with four labelled parts: IDENTIFIES: what identifies an entity of this kind (fields, codes, patterns; which are decisive alone, which need corroboration); HARMLESS: differences between records that do NOT change identity (word order, formatting, missing secondary fields, translation of generic words, reworded descriptions); VARIANT: attribute differences that make a DIFFERENT entity (size, capacity, colour, pack count, edition, generation, model suffix, version); SAME MEANS: one sentence stating what same means for this kind here'
      : 'one-sentence definition of when two records are the same entity';
  const system = [
    'You design deterministic entity-resolution rules from pseudonymized records.',
    'Every Unicode letter and numeric character of every value has been replaced by a synthetic character of the same script, case and class; lengths, punctuation, shared prefixes and differences are preserved. Field names are real. Long values, arrays and nested objects may be truncated to bound the payload. Reason about form and structure, never about real-world knowledge of the values.',
    `Available comparators (similarity in [0, 1]): ${comparators}.`,
    "The field '@base' with comparator 'score' is the base pipeline probability.",
    'Return one JSON object only (no markdown, no prose) with this exact shape:',
    `{"identityCard":"${cardDescription}",` +
      '"rules":[{"when":[{"field":"name","comparator":"token_set","operator":">=","threshold":0.8}],' +
      '"verdict":"match","confidence":0.95}],' +
      '"defaultVerdict":"pass","defaultConfidence":0.5,' +
      '"blockingKeys":[{"field":"title","mode":"prefix","width":4}],' +
      '"entityTypes":[{"name":"product","patterns":["^\\p{L}+\\s\\p{N}+$"]}]}',
    'blockingKeys are deterministic blocking-key functions over one field; mode is one of value, digits, token, prefix, suffix; prefix and suffix require an integer width in [1, ' +
      String(RULE_DISTILL_MAX_KEY_WIDTH) +
      '] and the other modes take no width. At most ' +
      String(RULE_DISTILL_MAX_BLOCKING_KEYS) +
      ' keys and at most ' +
      String(RULE_DISTILL_MAX_ENTITY_TYPES) +
      ' entity types, each with at most ' +
      String(RULE_DISTILL_MAX_TYPE_PATTERNS) +
      ' patterns of at most ' +
      String(RULE_DISTILL_MAX_PATTERN_CHARS) +
      ' characters.',
    'entityTypes patterns are JavaScript Unicode regular expressions compiled with the u flag and tested against every string value of a record. Because values are pseudonymized, a pattern must describe shape only (character classes such as \\p{L} and \\p{N}, lengths, separators, case); literal words never match.',
    'Rules are evaluated in order; the first rule whose conditions all hold decides. A condition on a field fails when either record lacks the field or holds an empty string.',
    'verdict is "match" or "no_match"; confidence is in [0.5, 1] and a no_match verdict yields probability 1 - confidence.',
    `At most ${RULE_DISTILL_MAX_RULES} rules, each with at most ${RULE_DISTILL_MAX_CONDITIONS} conditions; operators are >=, >, <=, <; thresholds are in [0, 1].`,
    'defaultVerdict is "pass" (keep the base probability), "match" or "no_match"; defaultConfidence is in [0.5, 1].',
  ].join('\n');
  const payload = payloadFor(sample.records, sample.pairs);
  const user = [
    'Design the rule policy for this dataset. The near-duplicate pairs were selected by lexical similarity and carry no labels.',
    JSON.stringify(payload),
  ].join('\n');
  return { system, user };
}

// ═══════════════════════════════════════════════════════════════
// Policy validation and evaluation
// ═══════════════════════════════════════════════════════════════

const OPERATORS: readonly RuleConditionOperator[] = ['>=', '>', '<=', '<'];
const COMPARATOR_NAMES = new Set(Object.keys(ALL_SCORERS));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new ValidationError(`rule policy ${path}: ${message}`);
}

function requireString(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(path, 'must be a string');
  return value;
}

function requireNumberInRange(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    fail(path, `must be a number in [${min}, ${max}]`);
  }
  return value;
}

const BLOCKING_KEY_MODES: readonly BlockingKeyMode[] = [
  'value',
  'digits',
  'token',
  'prefix',
  'suffix',
];

export function parseBlockingKeys(raw: unknown): BlockingKeySpec[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) fail('blockingKeys', 'must be an array');
  if (raw.length > RULE_DISTILL_MAX_BLOCKING_KEYS) {
    fail('blockingKeys', `must hold at most ${RULE_DISTILL_MAX_BLOCKING_KEYS} keys`);
  }
  return raw.map((entry, index) => {
    const path = `blockingKeys[${index}]`;
    if (!isRecord(entry)) fail(path, 'must be an object');
    const field = requireString(entry.field, `${path}.field`);
    if (field.trim().length === 0) fail(`${path}.field`, 'must not be empty');
    const mode = requireString(entry.mode, `${path}.mode`);
    if (!BLOCKING_KEY_MODES.includes(mode as BlockingKeyMode)) {
      fail(`${path}.mode`, `must be one of ${BLOCKING_KEY_MODES.join(', ')}`);
    }
    if (mode === 'prefix' || mode === 'suffix') {
      const width = entry.width;
      if (
        typeof width !== 'number' ||
        !Number.isInteger(width) ||
        width < 1 ||
        width > RULE_DISTILL_MAX_KEY_WIDTH
      ) {
        fail(`${path}.width`, `must be an integer in [1, ${RULE_DISTILL_MAX_KEY_WIDTH}]`);
      }
      return { field, mode: mode as BlockingKeyMode, width };
    }
    // A redundant width on another mode is dropped rather than rejected: a
    // whole design call would otherwise be lost over one unused field.
    return { field, mode: mode as BlockingKeyMode };
  });
}

function parseEntityTypes(raw: unknown): EntityTypeSpec[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) fail('entityTypes', 'must be an array');
  if (raw.length > RULE_DISTILL_MAX_ENTITY_TYPES) {
    fail('entityTypes', `must hold at most ${RULE_DISTILL_MAX_ENTITY_TYPES} types`);
  }
  return raw.map((entry, index) => {
    const path = `entityTypes[${index}]`;
    if (!isRecord(entry)) fail(path, 'must be an object');
    const name = requireString(entry.name, `${path}.name`);
    if (name.trim().length === 0) fail(`${path}.name`, 'must not be empty');
    const rawPatterns = entry.patterns;
    if (!Array.isArray(rawPatterns) || rawPatterns.length === 0) {
      fail(`${path}.patterns`, 'must be a non-empty array');
    }
    if (rawPatterns.length > RULE_DISTILL_MAX_TYPE_PATTERNS) {
      fail(`${path}.patterns`, `must hold at most ${RULE_DISTILL_MAX_TYPE_PATTERNS} patterns`);
    }
    const patterns = rawPatterns.map((rawPattern, patternIndex) => {
      const patternPath = `${path}.patterns[${patternIndex}]`;
      const pattern = requireString(rawPattern, patternPath);
      if (pattern.length === 0) fail(patternPath, 'must not be empty');
      if (pattern.length > RULE_DISTILL_MAX_PATTERN_CHARS) {
        fail(patternPath, `must be at most ${RULE_DISTILL_MAX_PATTERN_CHARS} characters`);
      }
      try {
        new RegExp(pattern, 'u');
      } catch {
        fail(patternPath, 'must be a valid Unicode regular expression');
      }
      return pattern;
    });
    return { name, patterns };
  });
}

/**
 * Validate an untrusted value as a rule policy. Unknown keys are ignored so
 * a chatty model cannot break parsing; every known key is checked strictly.
 */
export function parseRulePolicy(raw: unknown): DistilledRulePolicy {
  if (!isRecord(raw)) fail('$', 'must be a JSON object');
  const identityCard = requireString(raw.identityCard, 'identityCard');
  if (identityCard.trim().length === 0) fail('identityCard', 'must not be empty');
  if (identityCard.length > RULE_DISTILL_MAX_CARD_CHARS) {
    fail('identityCard', `must be at most ${RULE_DISTILL_MAX_CARD_CHARS} characters`);
  }
  const rawRules = raw.rules;
  if (!Array.isArray(rawRules)) fail('rules', 'must be an array');
  if (rawRules.length > RULE_DISTILL_MAX_RULES) {
    fail('rules', `must hold at most ${RULE_DISTILL_MAX_RULES} rules`);
  }
  const rules: IdentityRule[] = rawRules.map((rawRule, ruleIndex) => {
    const path = `rules[${ruleIndex}]`;
    if (!isRecord(rawRule)) fail(path, 'must be an object');
    const when = rawRule.when;
    if (!Array.isArray(when) || when.length === 0) {
      fail(`${path}.when`, 'must be a non-empty array');
    }
    if (when.length > RULE_DISTILL_MAX_CONDITIONS) {
      fail(`${path}.when`, `must hold at most ${RULE_DISTILL_MAX_CONDITIONS} conditions`);
    }
    const conditions = when.map((rawCondition, conditionIndex) => {
      const conditionPath = `${path}.when[${conditionIndex}]`;
      if (!isRecord(rawCondition)) fail(conditionPath, 'must be an object');
      const field = requireString(rawCondition.field, `${conditionPath}.field`);
      if (field.trim().length === 0) fail(`${conditionPath}.field`, 'must not be empty');
      const comparator = requireString(rawCondition.comparator, `${conditionPath}.comparator`);
      if (field === '@base') {
        if (comparator !== 'score') {
          fail(`${conditionPath}.comparator`, 'must be "score" for the @base field');
        }
      } else if (!COMPARATOR_NAMES.has(comparator)) {
        fail(`${conditionPath}.comparator`, `unknown comparator "${comparator}"`);
      }
      const operator = requireString(rawCondition.operator, `${conditionPath}.operator`);
      if (!OPERATORS.includes(operator as RuleConditionOperator)) {
        fail(`${conditionPath}.operator`, `must be one of ${OPERATORS.join(', ')}`);
      }
      const threshold = requireNumberInRange(
        rawCondition.threshold,
        `${conditionPath}.threshold`,
        0,
        1,
      );
      return {
        field,
        comparator,
        operator: operator as RuleConditionOperator,
        threshold,
      };
    });
    const verdict = requireString(rawRule.verdict, `${path}.verdict`);
    if (verdict !== 'match' && verdict !== 'no_match') {
      fail(`${path}.verdict`, 'must be "match" or "no_match"');
    }
    const confidence = requireNumberInRange(rawRule.confidence, `${path}.confidence`, 0.5, 1);
    return { when: conditions, verdict, confidence };
  });
  const defaultVerdict = requireString(raw.defaultVerdict, 'defaultVerdict');
  if (defaultVerdict !== 'pass' && defaultVerdict !== 'match' && defaultVerdict !== 'no_match') {
    fail('defaultVerdict', 'must be "pass", "match" or "no_match"');
  }
  const defaultConfidence = requireNumberInRange(
    raw.defaultConfidence,
    'defaultConfidence',
    0.5,
    1,
  );
  const blockingKeys = parseBlockingKeys(raw.blockingKeys);
  const entityTypes = parseEntityTypes(raw.entityTypes);
  return {
    identityCard,
    rules,
    defaultVerdict,
    defaultConfidence,
    ...(blockingKeys === undefined ? {} : { blockingKeys }),
    ...(entityTypes === undefined ? {} : { entityTypes }),
  };
}

const VALID_JSON_ESCAPES = new Set(['"', '\\', '/', 'b', 'f', 'n', 'r', 't']);

/**
 * Repair raw backslashes inside JSON strings. The policy carries Unicode
 * regular expressions, and models routinely write `\p{L}` or `\d` there
 * instead of the JSON-escaped `\\p{L}` / `\\d`; those are invalid JSON
 * escapes but unambiguous to repair: a backslash that does not start a valid
 * JSON escape is doubled so the parsed string keeps the intended character.
 * Valid escapes (`\n`, `\"`, `\\`, `\uXXXX`) are copied unchanged.
 */
export function repairJsonBackslashes(text: string): string {
  let repaired = '';
  let inString = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    if (!inString) {
      if (char === '"') inString = true;
      repaired += char;
      continue;
    }
    if (char === '"') {
      inString = false;
      repaired += char;
      continue;
    }
    if (char !== '\\') {
      repaired += char;
      continue;
    }
    const next = text.charAt(index + 1);
    if (next === 'u') {
      const hex = text.slice(index + 2, index + 6);
      if (/^[0-9a-fA-F]{4}$/.test(hex)) {
        repaired += `\\u${hex}`;
        index += 5;
        continue;
      }
      repaired += '\\\\';
      continue;
    }
    if (VALID_JSON_ESCAPES.has(next)) {
      repaired += `\\${next}`;
      index += 1;
      continue;
    }
    repaired += '\\\\';
  }
  return repaired;
}

/** Extract the first JSON object from a completion and validate it as a policy. */
export function parseRulePolicyResponse(content: string): DistilledRulePolicy {
  let text = content.trim();
  if (text.startsWith('```')) {
    const firstNewline = text.indexOf('\n');
    text = firstNewline < 0 ? text.slice(3) : text.slice(firstNewline + 1);
    if (text.endsWith('```')) text = text.slice(0, -3).trimEnd();
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) {
    throw new ValidationError('rule policy completion contains no JSON object', {
      operation: 'distillRulePolicy',
    });
  }
  const body = text.slice(start, end + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    try {
      parsed = JSON.parse(repairJsonBackslashes(body));
    } catch {
      throw new ValidationError('rule policy completion is not valid JSON', {
        operation: 'distillRulePolicy',
      });
    }
  }
  return parseRulePolicy(parsed);
}

/**
 * Read one scalar field of a record as a trimmed, non-empty string. Objects,
 * booleans and null yield undefined so a blocking key never depends on JSON
 * serialization details.
 */
function fieldText(record: RawRecord, field: string): string | undefined {
  const value = record[field];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

/**
 * Derive the blocking key of one record under one key spec. Returns undefined
 * when the field is missing, empty, non-scalar or carries no key material
 * (for example `digits` on a value without a digit).
 */
export function blockingKeyFor(record: RawRecord, spec: BlockingKeySpec): string | undefined {
  const text = fieldText(record, spec.field);
  if (text === undefined) return undefined;
  switch (spec.mode) {
    case 'value':
      return text.toLowerCase();
    case 'digits': {
      const runs = /\p{N}+/gu;
      const found = runs.exec(text);
      if (found === null) return undefined;
      const parts = [found[0]];
      for (let next = runs.exec(text); next !== null; next = runs.exec(text)) parts.push(next[0]);
      return parts.join('-').toLowerCase();
    }
    case 'token': {
      const token = /[\p{L}\p{N}]+/u.exec(text)?.[0];
      return token === undefined ? undefined : token.toLowerCase();
    }
    case 'prefix':
    case 'suffix': {
      const points = Array.from(text);
      const width = spec.width ?? 0;
      const slice =
        spec.mode === 'prefix' ? points.slice(0, width) : points.slice(points.length - width);
      return slice.length === 0 ? undefined : slice.join('').toLowerCase();
    }
  }
}

/**
 * Derive every blocking key of a record under a policy. Keys are prefixed
 * with their field and mode so two specs cannot collide in one index.
 */
export function blockingKeysFor(
  record: RawRecord,
  policy: { readonly blockingKeys?: readonly BlockingKeySpec[] | undefined },
): string[] {
  const keys: string[] = [];
  for (const spec of policy.blockingKeys ?? []) {
    const key = blockingKeyFor(record, spec);
    if (key !== undefined) keys.push(`${spec.field}:${spec.mode}:${key}`);
  }
  return keys;
}

function recordTextValues(record: RawRecord): string[] {
  const values: string[] = [];
  for (const value of Object.values(record)) {
    if (typeof value === 'string') values.push(value);
    else if (typeof value === 'number' && Number.isFinite(value)) values.push(String(value));
  }
  return values;
}

/**
 * Names of the entity types whose patterns match any string value of a
 * record. Patterns were validated at parse time, so compilation cannot throw.
 */
export function classifyRecord(
  record: RawRecord,
  policy: { readonly entityTypes?: readonly EntityTypeSpec[] | undefined },
): string[] {
  const values = recordTextValues(record);
  const matched: string[] = [];
  for (const type of policy.entityTypes ?? []) {
    const hit = type.patterns.some((pattern) => {
      const regex = new RegExp(pattern, 'u');
      return values.some((value) => regex.test(value));
    });
    if (hit) matched.push(type.name);
  }
  return matched;
}

/**
 * Whether two classified record types can still be the same entity: an
 * unclassified side never blocks a merge, and two classified sides are
 * compatible when they share at least one type name.
 */
export function typesCompatible(left: readonly string[], right: readonly string[]): boolean {
  if (left.length === 0 || right.length === 0) return true;
  return left.some((name) => right.includes(name));
}

function metadataFor(field: string): FieldMetadata {
  return { name: field, semanticType: 'text', cardinality: 0, isNumeric: false };
}

function conditionHolds(
  condition: RuleCondition,
  left: RawRecord,
  right: RawRecord,
  baseProbability: number,
): boolean {
  let value: number;
  if (condition.field === '@base') {
    value = baseProbability;
  } else {
    const leftValue = left[condition.field];
    const rightValue = right[condition.field];
    if (
      leftValue === undefined ||
      leftValue === null ||
      leftValue === '' ||
      rightValue === undefined ||
      rightValue === null ||
      rightValue === ''
    ) {
      return false;
    }
    value = getScorer(condition.comparator).score(
      leftValue,
      rightValue,
      metadataFor(condition.field),
    );
  }
  switch (condition.operator) {
    case '>=':
      return value >= condition.threshold;
    case '>':
      return value > condition.threshold;
    case '<=':
      return value <= condition.threshold;
    default:
      return value < condition.threshold;
  }
}

/** How a rule verdict combines with the base probability. */
export type RuleBlend = 'override' | 'monotone' | 'logodds';

/** Options of {@link evaluateRulePolicy}. */
export interface RulePolicyEvaluationOptions {
  /**
   * `logodds` (default, the measured best blend) treats the verdict as an
   * independent log-likelihood ratio and adds it to the base log-odds (a
   * confidence of 0.5 adds no evidence, and a confident base stays
   * confident); `override` replaces the base probability with the rule
   * confidence; `monotone` only moves the base probability in the direction
   * of the verdict (a match rule can raise it, a no_match rule can lower it,
   * never the reverse).
   */
  readonly blend?: RuleBlend;
}

/**
 * Evaluate a distilled policy on one pair. Rules run in order; the first rule
 * whose conditions all hold decides. A missing or empty field fails its
 * condition (an absent attribute is not evidence of agreement).
 */
export function evaluateRulePolicy(
  policy: DistilledRulePolicy,
  left: RawRecord,
  right: RawRecord,
  baseProbability = 0.5,
  options: RulePolicyEvaluationOptions = {},
): RulePolicyEvaluation {
  const base = Math.min(1, Math.max(0, baseProbability));
  const blend = options.blend ?? 'logodds';
  const clampOdds = (value: number): number => Math.min(1 - 1e-12, Math.max(1e-12, value));
  const resolveVerdict = (verdict: 'match' | 'no_match', confidence: number): number => {
    const probability = verdict === 'match' ? confidence : 1 - confidence;
    if (blend === 'override') return probability;
    if (blend === 'monotone') {
      return verdict === 'match' ? Math.max(base, probability) : Math.min(base, probability);
    }
    const baseLogit = Math.log(clampOdds(base) / (1 - clampOdds(base)));
    const ruleProbability = clampOdds(probability);
    const ruleLogit = Math.log(ruleProbability / (1 - ruleProbability));
    return 1 / (1 + Math.exp(-(baseLogit + ruleLogit)));
  };
  for (let index = 0; index < policy.rules.length; index++) {
    const rule = policy.rules[index]!;
    if (rule.when.every((condition) => conditionHolds(condition, left, right, base))) {
      return {
        probability: resolveVerdict(rule.verdict, rule.confidence),
        firedRule: index,
        verdict: rule.verdict,
      };
    }
  }
  switch (policy.defaultVerdict) {
    case 'pass':
      return { probability: base, firedRule: null, verdict: 'pass' };
    case 'match':
      return {
        probability: resolveVerdict('match', policy.defaultConfidence),
        firedRule: null,
        verdict: 'match',
      };
    default:
      return {
        probability: resolveVerdict('no_match', policy.defaultConfidence),
        firedRule: null,
        verdict: 'no_match',
      };
  }
}

// ═══════════════════════════════════════════════════════════════
// Design call
// ═══════════════════════════════════════════════════════════════

/** Deterministic subsample of unique records, keyed by full content. */
function sampleRecords(records: readonly RawRecord[], limit: number, seed: number): RawRecord[] {
  const seen = new Set<string>();
  const unique: RawRecord[] = [];
  for (const record of records) {
    const key = JSON.stringify(record);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(record);
  }
  if (unique.length <= limit) return unique;
  const random = seededRandom(seed);
  const order = unique.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  return order.slice(0, limit).map((index) => unique[index]!);
}

/**
 * Run the design call: sample and pseudonymize, build the prompt, ask the
 * provider once and validate the returned policy strictly.
 */
export async function distillRulePolicy(
  provider: LLMProvider,
  options: RuleDistillationOptions,
): Promise<RuleDistillationResult> {
  if (options.records.length === 0) {
    throw new ValidationError('rule distillation needs at least one record', {
      operation: 'distillRulePolicy',
    });
  }
  const maxRecords = options.maxRecords ?? RULE_DISTILL_DEFAULT_RECORDS;
  const maxPairs = options.maxPairs ?? RULE_DISTILL_DEFAULT_PAIRS;
  if (!Number.isInteger(maxRecords) || maxRecords < 1) {
    throw new ValidationError('maxRecords must be a positive integer', {
      operation: 'distillRulePolicy',
    });
  }
  if (!Number.isInteger(maxPairs) || maxPairs < 1) {
    throw new ValidationError('maxPairs must be a positive integer', {
      operation: 'distillRulePolicy',
    });
  }
  const maxValueChars = options.maxValueChars ?? RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS;
  const maxArrayItems = options.maxArrayItems ?? RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS;
  const maxPayloadChars = options.maxPayloadChars ?? RULE_DISTILL_DEFAULT_MAX_PAYLOAD_CHARS;
  for (const [name, value] of [
    ['maxValueChars', maxValueChars],
    ['maxArrayItems', maxArrayItems],
    ['maxPayloadChars', maxPayloadChars],
  ] as const) {
    if (!Number.isInteger(value) || value < 1) {
      throw new ValidationError(`${name} must be a positive integer`, {
        operation: 'distillRulePolicy',
      });
    }
  }
  const fields = options.fields;
  if (fields !== undefined) {
    if (fields.length === 0) {
      throw new ValidationError('fields must list at least one field name', {
        operation: 'distillRulePolicy',
      });
    }
    if (fields.some((field) => field.trim().length === 0)) {
      throw new ValidationError('fields must contain non-empty field names', {
        operation: 'distillRulePolicy',
      });
    }
  }
  const projectionOptions: RecordProjectionOptions = {
    ...(fields === undefined ? {} : { fields }),
    maxValueChars,
    maxArrayItems,
  };
  const seed = options.seed ?? 1;
  const sampled = sampleRecords(options.records, maxRecords, seed).map((record) =>
    projectRecord(record, projectionOptions),
  );
  const pairs = (options.pairs ?? []).slice(0, maxPairs).map((pair) => ({
    left: projectRecord(pair.left, projectionOptions),
    right: projectRecord(pair.right, projectionOptions),
  }));
  const sample = pseudonymizeSample({ records: sampled, pairs }, seed);
  const trimmed = trimToPayloadBudget(sample.records, sample.pairs, maxPayloadChars);
  const prompt = buildRuleDistillationPrompt(
    {
      ...sample,
      records: trimmed.records,
      pairs: trimmed.pairs,
    },
    { ...(options.cardStyle === undefined ? {} : { cardStyle: options.cardStyle }) },
  );
  const response = await provider.complete({
    system: prompt.system,
    user: prompt.user,
    maxTokens: options.maxTokens ?? RULE_DISTILL_DEFAULT_MAX_TOKENS,
    temperature: options.temperature ?? 0,
  });
  const policy = parseRulePolicyResponse(response.content);
  return {
    policy,
    usage: response.usage,
    model: response.model,
    ...(response.finishReason === undefined ? {} : { finishReason: response.finishReason }),
    promptCharacters: prompt.system.length + prompt.user.length,
    pseudonymization: {
      records: trimmed.records.length,
      pairs: trimmed.pairs.length,
      replacedValues: sample.replacedValues,
    },
    projection: {
      fields: fields === undefined ? null : fields.length,
      maxValueChars,
      maxArrayItems,
      maxPayloadChars,
      droppedRecords: sample.records.length - trimmed.records.length,
      droppedPairs: sample.pairs.length - trimmed.pairs.length,
      payloadCharacters: trimmed.payloadCharacters,
      withinBudget: trimmed.withinBudget,
    },
  };
}
