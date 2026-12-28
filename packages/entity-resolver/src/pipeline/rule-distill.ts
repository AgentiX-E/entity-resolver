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
 * The pseudonymization is form-preserving: every letter, digit and CJK
 * character is replaced by a synthetic character of the same class under a
 * seeded derangement, so lengths, case, punctuation, shared prefixes and
 * character differences survive while no real token leaves the process. A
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

/** Deterministic policy produced by the design step. */
export interface DistilledRulePolicy {
  readonly identityCard: string;
  readonly rules: readonly IdentityRule[];
  readonly defaultVerdict: RuleDefaultVerdict;
  readonly defaultConfidence: number;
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
}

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
  readonly start: number;
  readonly end: number;
}

const CHARACTER_CLASSES: readonly CharacterClass[] = [
  { name: 'upper', start: 0x41, end: 0x5a },
  { name: 'lower', start: 0x61, end: 0x7a },
  { name: 'digit', start: 0x30, end: 0x39 },
  { name: 'han', start: 0x4e00, end: 0x9fff },
  { name: 'hiragana', start: 0x3041, end: 0x3096 },
  { name: 'katakana', start: 0x30a1, end: 0x30fa },
  { name: 'hangul', start: 0xac00, end: 0xd7a3 },
];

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
  private readonly tables = new Map<string, ReadonlyMap<number, number>>();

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
    return value;
  }

  private mapCodePoint(char: string): string {
    const cp = char.codePointAt(0)!;
    const classIndex = CHARACTER_CLASSES.findIndex((entry) => cp >= entry.start && cp <= entry.end);
    if (classIndex < 0) return char;
    const entry = CHARACTER_CLASSES[classIndex]!;
    return String.fromCodePoint(this.tableFor(classIndex, entry).get(cp)!);
  }

  private tableFor(index: number, entry: CharacterClass): ReadonlyMap<number, number> {
    const cached = this.tables.get(entry.name);
    if (cached !== undefined) return cached;
    const length = entry.end - entry.start + 1;
    const random = seededRandom(this.seed ^ Math.imul(index + 1, 0x9e3779b1));
    const order = derangement(length, random);
    const table = new Map<number, number>();
    for (let i = 0; i < length; i++) table.set(entry.start + i, entry.start + order[i]!);
    this.tables.set(entry.name, table);
    return table;
  }
}

/** Collect every token that could identify a value (4+ chars, or 3+ with a digit). */
function identifyingTokens(values: readonly unknown[]): Set<string> {
  const tokens = new Set<string>();
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(/[\p{L}\p{N}]+/gu)) {
        const token = match[0];
        if (token.length >= 4 || (token.length >= 3 && /\d/.test(token))) {
          tokens.add(token.toLowerCase());
        }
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

/**
 * Throw when any original identifying token still appears in the outgoing
 * payload. The check runs on values only (field names are structure, not
 * data), so a field literally named after a value never trips it.
 */
export function assertPseudonymizedLeakFree(
  originalValues: readonly unknown[],
  outgoingValues: readonly unknown[],
): void {
  const tokens = identifyingTokens(originalValues);
  if (tokens.size === 0) return;
  const outgoing = JSON.stringify(outgoingValues).toLowerCase();
  for (const token of tokens) {
    if (outgoing.includes(token)) {
      throw new ValidationError(
        `pseudonymized payload still carries an original token (${token.length} characters)`,
        { operation: 'pseudonymizeSample' },
      );
    }
  }
}

/** Pseudonymize a sample of records and pairs and validate the result. */
export function pseudonymizeSample(
  input: {
    readonly records: readonly RawRecord[];
    readonly pairs?: readonly PseudonymizedPair[];
  },
  seed = 0,
): PseudonymizedSample {
  const pseudonymizer = new Pseudonymizer(seed);
  let replacedValues = 0;
  const countChanged = (before: RawRecord, after: RawRecord): number => {
    let changed = 0;
    for (const field of Object.keys(before)) {
      if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) changed++;
    }
    return changed;
  };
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

  const originalValues = [
    ...input.records.map((record) => Object.values(record)),
    ...(input.pairs ?? []).flatMap((pair) => [Object.values(pair.left), Object.values(pair.right)]),
  ];
  const outgoingValues = [
    ...records.map((record) => Object.values(record)),
    ...pairs.flatMap((pair) => [Object.values(pair.left), Object.values(pair.right)]),
  ];
  assertPseudonymizedLeakFree(originalValues, outgoingValues);
  return { records, pairs, replacedValues, leakFree: true };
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

/**
 * Build the design request: a field profile, pseudonymized records and
 * near-duplicate pairs, the comparator catalogue and the strict output schema.
 */
export function buildRuleDistillationPrompt(sample: PseudonymizedSample): RuleDistillationPrompt {
  const comparators = Object.keys(ALL_SCORERS).join(', ');
  const system = [
    'You design deterministic entity-resolution rules from pseudonymized records.',
    'Every letter, digit and CJK character of every value has been replaced by a synthetic character of the same class; lengths, case, punctuation, shared prefixes and differences are preserved. Field names are real. Reason about form and structure, never about real-world knowledge of the values.',
    `Available comparators (similarity in [0, 1]): ${comparators}.`,
    "The field '@base' with comparator 'score' is the base pipeline probability.",
    'Return one JSON object only (no markdown, no prose) with this exact shape:',
    '{"identityCard":"one-sentence definition of when two records are the same entity",' +
      '"rules":[{"when":[{"field":"name","comparator":"token_set","operator":">=","threshold":0.8}],' +
      '"verdict":"match","confidence":0.95}],' +
      '"defaultVerdict":"pass","defaultConfidence":0.5}',
    'Rules are evaluated in order; the first rule whose conditions all hold decides. A condition on a field fails when either record lacks the field or holds an empty string.',
    'verdict is "match" or "no_match"; confidence is in [0.5, 1] and a no_match verdict yields probability 1 - confidence.',
    `At most ${RULE_DISTILL_MAX_RULES} rules, each with at most ${RULE_DISTILL_MAX_CONDITIONS} conditions; operators are >=, >, <=, <; thresholds are in [0, 1].`,
    'defaultVerdict is "pass" (keep the base probability), "match" or "no_match"; defaultConfidence is in [0.5, 1].',
  ].join('\n');
  const payload = {
    fields: profileFields(sample.records),
    records: sample.records,
    nearDuplicatePairs: sample.pairs,
  };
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
  return { identityCard, rules, defaultVerdict, defaultConfidence };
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
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new ValidationError('rule policy completion is not valid JSON', {
      operation: 'distillRulePolicy',
    });
  }
  return parseRulePolicy(parsed);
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
): RulePolicyEvaluation {
  const base = Math.min(1, Math.max(0, baseProbability));
  for (let index = 0; index < policy.rules.length; index++) {
    const rule = policy.rules[index]!;
    if (rule.when.every((condition) => conditionHolds(condition, left, right, base))) {
      return {
        probability: rule.verdict === 'match' ? rule.confidence : 1 - rule.confidence,
        firedRule: index,
        verdict: rule.verdict,
      };
    }
  }
  switch (policy.defaultVerdict) {
    case 'pass':
      return { probability: base, firedRule: null, verdict: 'pass' };
    case 'match':
      return { probability: policy.defaultConfidence, firedRule: null, verdict: 'match' };
    default:
      return {
        probability: 1 - policy.defaultConfidence,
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
  const seed = options.seed ?? 1;
  const sampled = sampleRecords(options.records, maxRecords, seed);
  const pairs = (options.pairs ?? []).slice(0, maxPairs);
  const sample = pseudonymizeSample({ records: sampled, pairs }, seed);
  const prompt = buildRuleDistillationPrompt(sample);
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
      records: sample.records.length,
      pairs: sample.pairs.length,
      replacedValues: sample.replacedValues,
    },
  };
}
