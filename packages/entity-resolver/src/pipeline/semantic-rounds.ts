/**
 * Blueprint-style semantic execution rounds.
 *
 * The design step (rule distillation / blocking-key design) yields an identity
 * card and a small set of blocking-key functions. This module executes them in
 * two rounds without a per-pair gate: a record round over BM25 mutual-neighbour
 * candidate lists and an entity round over the shared selective blocking keys
 * of merged representatives. Every decision is an anchored model call over a
 * candidate list, it returns a subset of that list, and a merge is never
 * undone.
 *
 * Reference: Tang & Kejriwal, "Pseudonymized entity resolution with large
 * language models" (arXiv:2612.38044), Algorithm 1.
 */

import { LLMError, ValidationError } from '../errors/hierarchy.js';
import type { LLMProvider, LLMUsage } from '../llm/providers.js';
import type { RawRecord } from '../types/core.js';
import {
  parseBlockingKeys,
  projectRecord,
  pseudonymizeSample,
  repairJsonBackslashes,
  RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS,
  RULE_DISTILL_DEFAULT_MAX_PAYLOAD_CHARS,
  RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS,
  type BlockingKeySpec,
  type PseudonymizedPair,
  type RuleDistillationProjectionReport,
} from './rule-distill.js';

/** Default BM25 neighbour count of the record round. */
export const SEMANTIC_ROUNDS_DEFAULT_K = 20;
/** Default candidate-list cap (`c - 1`) of both rounds. */
export const SEMANTIC_ROUNDS_DEFAULT_CAP = 59;
/** Default selectivity ceiling (`s`) of the entity round, in units. */
export const SEMANTIC_ROUNDS_DEFAULT_SELECTIVITY = 50;
/** Default completion token cap of one anchored decision. */
export const SEMANTIC_ROUNDS_DEFAULT_MAX_TOKENS = 200;
/** Default number of random records in the blocking-key design evidence. */
export const BLOCKING_KEY_DESIGN_DEFAULT_RECORDS = 200;

/** Options of the BM25 record-round candidate generator. */
export interface NeighbourListOptions {
  /** Fields tokenized into the BM25 index, in a stable order. */
  readonly fields: readonly string[];
  /** Per-value code-point cap applied before tokenization. */
  readonly maxValueChars?: number;
  /** Neighbours kept per record (default 20). */
  readonly k?: number;
  readonly k1?: number;
  readonly b?: number;
}

/** Ordered BM25 neighbours and their scores per record index. */
export interface NeighbourLists {
  readonly neighbours: readonly (readonly number[])[];
  readonly scores: readonly (readonly number[])[];
}

function codePointLength(value: string): number {
  return Array.from(value).length;
}

function truncateCodePoints(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return Array.from(value).slice(0, maxChars).join('');
}

function textOf(value: unknown, maxValueChars: number): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : truncateCodePoints(trimmed, maxValueChars);
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

/** Lowercased Unicode letter/digit words of one text value. */
export function tokenizeForBlocking(text: string): string[] {
  const tokens: string[] = [];
  for (const match of text.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) tokens.push(match[0]);
  return tokens;
}

interface Bm25Document {
  readonly frequencies: ReadonlyMap<string, number>;
  readonly length: number;
}

function buildBm25Document(
  record: RawRecord,
  fields: readonly string[],
  maxValueChars: number,
): Bm25Document {
  const frequencies = new Map<string, number>();
  let length = 0;
  for (const field of fields) {
    const text = textOf(record[field], maxValueChars);
    if (text === undefined) continue;
    for (const token of tokenizeForBlocking(text)) {
      frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
      length++;
    }
  }
  return { frequencies, length };
}

/**
 * Top-k BM25 neighbours of every record over the listed fields.
 *
 * The query side uses the distinct terms of the record weighted by their
 * smoothed Robertson-Spärck Jones idf; the candidate side carries the usual
 * term-frequency saturation and document-length normalization. A record with
 * no tokens has no neighbours. Scores are rounded to six decimals and ties
 * resolve to the lower index so two runs over the same corpus agree.
 */
export function buildNeighbourLists(
  records: readonly RawRecord[],
  options: NeighbourListOptions,
): NeighbourLists {
  if (options.fields.length === 0) {
    throw new ValidationError('neighbour lists need at least one field', {
      operation: 'buildNeighbourLists',
    });
  }
  if (options.fields.some((field) => field.trim().length === 0)) {
    throw new ValidationError('neighbour list fields must be non-empty', {
      operation: 'buildNeighbourLists',
    });
  }
  const k = options.k ?? SEMANTIC_ROUNDS_DEFAULT_K;
  const k1 = options.k1 ?? 1.2;
  const b = options.b ?? 0.75;
  const maxValueChars = options.maxValueChars ?? 200;
  if (!Number.isInteger(k) || k < 1) {
    throw new ValidationError('neighbour list k must be a positive integer', {
      operation: 'buildNeighbourLists',
    });
  }
  if (!Number.isInteger(maxValueChars) || maxValueChars < 1) {
    throw new ValidationError('neighbour list maxValueChars must be a positive integer', {
      operation: 'buildNeighbourLists',
    });
  }
  if (!Number.isFinite(k1) || k1 < 0) {
    throw new ValidationError('neighbour list k1 must be a finite non-negative number', {
      operation: 'buildNeighbourLists',
    });
  }
  if (!Number.isFinite(b) || b < 0 || b > 1) {
    throw new ValidationError('neighbour list b must be within [0, 1]', {
      operation: 'buildNeighbourLists',
    });
  }
  const documents = records.map((record) =>
    buildBm25Document(record, options.fields, maxValueChars),
  );
  const total = documents.length;
  const documentFrequency = new Map<string, number>();
  const postings = new Map<string, { readonly docs: number[]; readonly tfs: number[] }>();
  let totalLength = 0;
  let nonEmpty = 0;
  for (let index = 0; index < total; index++) {
    const document = documents[index]!;
    totalLength += document.length;
    if (document.length > 0) nonEmpty++;
    for (const [token, tf] of document.frequencies) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
      const posting = postings.get(token);
      if (posting === undefined) postings.set(token, { docs: [index], tfs: [tf] });
      else {
        posting.docs.push(index);
        posting.tfs.push(tf);
      }
    }
  }
  const averageLength = nonEmpty > 0 ? totalLength / nonEmpty : 1;
  const idf = (token: string): number => {
    const df = documentFrequency.get(token)!;
    return Math.log(1 + (total - df + 0.5) / (df + 0.5));
  };
  const neighbours: number[][] = [];
  const scores: number[][] = [];
  const accumulator = new Map<number, number>();
  for (let index = 0; index < total; index++) {
    const query = documents[index]!;
    accumulator.clear();
    for (const token of query.frequencies.keys()) {
      const posting = postings.get(token)!;
      const weight = idf(token);
      for (let position = 0; position < posting.docs.length; position++) {
        const candidate = posting.docs[position]!;
        if (candidate === index) continue;
        const tf = posting.tfs[position]!;
        const length = documents[candidate]!.length;
        const factor = (tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * length) / averageLength));
        accumulator.set(candidate, (accumulator.get(candidate) ?? 0) + weight * factor);
      }
    }
    const ranked = [...accumulator.entries()]
      .map(([candidate, score]) => ({
        candidate,
        score: Math.round(score * 1e6) / 1e6,
      }))
      .sort((left, right) => right.score - left.score || left.candidate - right.candidate)
      .slice(0, k);
    neighbours.push(ranked.map((entry) => entry.candidate));
    scores.push(ranked.map((entry) => entry.score));
  }
  return { neighbours, scores };
}

/**
 * Two-way (mutual) candidate lists of the record round.
 *
 * A record receives its own `k` neighbours followed by the records whose list
 * names it, deduplicated in that order and capped at `cap` (59). A record whose
 * own neighbours name it back in at least one direction keeps its list; a
 * record with no mutual neighbour gets an empty list and no model call.
 */
export function mutualNeighbourLists(
  lists: NeighbourLists,
  options: { readonly cap?: number } = {},
): number[][] {
  const cap = options.cap ?? SEMANTIC_ROUNDS_DEFAULT_CAP;
  if (!Number.isInteger(cap) || cap < 1) {
    throw new ValidationError('mutual neighbour cap must be a positive integer', {
      operation: 'mutualNeighbourLists',
    });
  }
  const total = lists.neighbours.length;
  const reverse: number[][] = Array.from({ length: total }, () => []);
  for (let index = 0; index < total; index++) {
    for (const neighbour of lists.neighbours[index]!) {
      if (neighbour >= 0 && neighbour < total) reverse[neighbour]!.push(index);
    }
  }
  const result: number[][] = [];
  for (let index = 0; index < total; index++) {
    const forward = lists.neighbours[index]!;
    const backward = reverse[index]!;
    const mutual = forward.some((neighbour) => backward.includes(neighbour));
    if (!mutual) {
      result.push([]);
      continue;
    }
    const seen = new Set<number>();
    const candidates: number[] = [];
    for (const candidate of [...forward, ...backward]) {
      if (candidate === index || candidate < 0 || candidate >= total || seen.has(candidate)) {
        continue;
      }
      seen.add(candidate);
      candidates.push(candidate);
      if (candidates.length === cap) break;
    }
    result.push(candidates);
  }
  return result;
}

/**
 * Deterministic merged record of one cluster: for every field the most complete
 * value among its members (the longest non-empty string, ties to the earliest
 * member). Non-string values keep the first present value.
 */
export function mergeRepresentative(records: readonly RawRecord[]): RawRecord {
  if (records.length === 0) {
    throw new ValidationError('mergeRepresentative needs at least one record', {
      operation: 'mergeRepresentative',
    });
  }
  const fields = new Set<string>();
  for (const record of records) for (const field of Object.keys(record)) fields.add(field);
  const merged: RawRecord = {};
  for (const field of [...fields].sort()) {
    let bestString: string | undefined;
    let bestLength = -1;
    let firstOther: unknown;
    let hasOther = false;
    for (const record of records) {
      const value = record[field];
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.length === 0) continue;
        const length = codePointLength(trimmed);
        if (length > bestLength) {
          bestString = trimmed;
          bestLength = length;
        }
      } else if (value !== undefined && value !== null && !hasOther) {
        firstOther = value;
        hasOther = true;
      }
    }
    if (bestString !== undefined) merged[field] = bestString;
    else if (hasOther) merged[field] = firstOther;
  }
  return merged;
}

function renderDecisionRecord(record: RawRecord, maxValueChars: number): string {
  const projected: Record<string, string | number> = {};
  for (const field of Object.keys(record).sort()) {
    const text = textOf(record[field], maxValueChars);
    if (text !== undefined) projected[field] = text;
  }
  return JSON.stringify(projected);
}

/**
 * Prompt style of one anchored candidate-list decision: `plain` (short
 * principles), `codes` (`plain` plus the explicit model-code rule and optional
 * code signatures), or `full` (the complete anchored-decision rule set of the
 * Blueprint protocol with the identity card taking precedence).
 */
export type AnchoredPromptStyle = 'plain' | 'codes' | 'full';

const ANCHORED_PROMPT_STYLES: readonly AnchoredPromptStyle[] = ['plain', 'codes', 'full'];

/** Fields whose alphanumeric tokens form the model-code signature. */
export const ANCHORED_CODE_FIELDS: readonly string[] = ['title', 'brand'];

/**
 * Alphanumeric tokens that mix letters and digits (`5d`, `d700`, `55mm`), read
 * from the listed fields, lowercased, deduplicated and sorted.
 *
 * These tokens are the product/part/edition codes a record carries in its
 * title or brand; the codes prompt style compares them explicitly. Pure letter
 * words and pure digit runs (capacities, prices, years) are excluded, as are
 * one-character tokens.
 */
export function modelCodeTokens(
  record: RawRecord,
  fields: readonly string[] = ANCHORED_CODE_FIELDS,
): string[] {
  const codes = new Set<string>();
  for (const field of fields) {
    const value = record[field];
    if (typeof value !== 'string') continue;
    for (const match of value.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
      const token = match[0];
      if (Array.from(token).length < 2) continue;
      if (!/\p{L}/u.test(token) || !/\p{N}/u.test(token)) continue;
      codes.add(token);
    }
  }
  return [...codes].sort();
}

/** Built system and user messages of one anchored candidate-list decision. */
export interface AnchoredDecisionPrompt {
  readonly system: string;
  readonly user: string;
}

/** Options of one anchored candidate-list decision. */
export interface AnchoredDecisionOptions {
  /** Identity card that defines a match; must be non-empty. */
  readonly identityCard: string;
  /** Target record. */
  readonly target: RawRecord;
  /** Candidate records, in the order the decision indexes them. */
  readonly candidates: readonly RawRecord[];
  /** Per-value code-point cap when rendering records (default 80). */
  readonly maxValueChars?: number;
  /** Completion token cap (default 200). */
  readonly maxTokens?: number;
  readonly temperature?: number;
  /**
   * Prompt style (default `plain`). `codes` adds the model-code rule and, when
   * `codeHints` is on, the code signature of every rendered record. `full`
   * states the complete anchored-decision rule set (one-sided qualifiers,
   * asymmetrically weighted numerics, model codes, irreversible merges) and
   * gives the identity card precedence over the generic rules.
   */
  readonly promptStyle?: AnchoredPromptStyle;
  /** Append the code signature of each record in the `codes` style (default true). */
  readonly codeHints?: boolean;
  /**
   * Ask the model for the merged representative record in the same response
   * (default false): `rep` consolidates the target and its selected candidates
   * with the fullest correct value of every attribute, as in the Blueprint
   * protocol. The parser returns it truncated to `maxValueChars`.
   */
  readonly writeRepresentative?: boolean;
}

/** Result of one anchored candidate-list decision. */
export interface AnchoredDecisionResult {
  /** Zero-based candidate indexes the model selected, ascending and unique. */
  readonly selected: readonly number[];
  /** False when the completion carried no parseable selection. */
  readonly parsed: boolean;
  /** Model-written merged record; present only when requested and non-empty. */
  readonly representative?: Readonly<Record<string, string>>;
  readonly usage: LLMUsage;
  readonly model: string;
}

/** Build the anchored decision request for one candidate list. */
export function buildAnchoredDecisionPrompt(
  options: AnchoredDecisionOptions,
): AnchoredDecisionPrompt {
  const maxValueChars = options.maxValueChars ?? 80;
  const promptStyle = options.promptStyle ?? 'plain';
  if (!ANCHORED_PROMPT_STYLES.includes(promptStyle)) {
    throw new ValidationError('anchored decision promptStyle must be plain, codes or full', {
      operation: 'buildAnchoredDecisionPrompt',
    });
  }
  const codeHints = options.codeHints ?? true;
  const card = options.identityCard.trim();
  const system =
    promptStyle === 'full'
      ? [
          'You are an entity resolution expert.',
          'You are given one TARGET item and a numbered list of CANDIDATE items from its candidate block. Select every candidate that denotes the same real-world entity as the target. Only candidates in the list can be selected.',
          'Rules:',
          "- For a candidate to be selected, its identity-bearing attributes must refer to the same thing as the target's; surface variance in form is fine (spelling, accents, abbreviation, word order, punctuation, truncation, formatting, missing values).",
          '- Do NOT select a candidate when a qualifier, edition, part, model, size, quantity, version or sub-type appears on one side only or differs.',
          '- Agreement on a common value is weak evidence; agreement on a rare value is strong.',
          '- Weigh numeric attributes (price, size, duration, count) asymmetrically: close agreement supports a match, and a large gap raises the bar and needs additional agreeing evidence.',
          '- If one item states a model, part or product code that the other lacks or contradicts, do not select unless the rest of the record makes the identity certain.',
          '- A wrong match cannot be undone later; a missed match can be repaired in a later round.',
          '- When genuinely unsure, do not select.',
          'Identity card (apply it; where it conflicts with the rules above, it takes precedence):',
          card,
        ]
      : [
          'You resolve entity records by applying an identity card.',
          'Decide which candidates refer to the same real-world entity as the target. Only candidates in the list can be selected.',
          `Identity card: ${card}`,
          'Principles:',
          '- Superficial differences (case, punctuation, word order, abbreviations) do not change identity.',
          '- A difference in a qualifier (edition, size, version, capacity) changes identity.',
          '- Agreement on a rare value is stronger evidence than agreement on a common value.',
          '- An uncertain candidate is not selected.',
        ];
  if (promptStyle === 'codes') {
    system.push(
      'Model-code rule:',
      '- Alphanumeric model codes (tokens of the title or brand that mix letters and digits, such as 5d, d700 or 55mm) are the strongest identity evidence.',
      '- When the code signatures of the target and a candidate are both non-empty and differ, the candidate is not the same entity, even if brand, series and title words agree.',
      '- A shared brand or series never outweighs a differing model code.',
    );
    if (codeHints) {
      system.push(
        '- Each record line ends with ` | codes=` and its code signature when it has one.',
      );
    }
  }
  if (options.writeRepresentative === true) {
    system.push(
      "If you select at least one candidate, also write one canonical representative record consolidating the target and the selected candidates: the fullest correct value of every attribute, in standardized form (normalize casing, punctuation and spacing; drop obvious junk). If you select none, copy the target's values into the representative.",
      'Return one JSON object only (no markdown, no prose): {"selected":[candidate indexes],"rep":{"<attribute>":"...", ...}}',
    );
  } else {
    system.push(
      'Return one JSON object only (no markdown, no prose): {"selected":[candidate indexes]}',
    );
  }
  const renderLine = (record: RawRecord): string => {
    const json = renderDecisionRecord(record, maxValueChars);
    if (promptStyle !== 'codes' || !codeHints) return json;
    const codes = modelCodeTokens(record);
    return codes.length === 0 ? json : `${json} | codes=${codes.join(',')}`;
  };
  const lines: string[] = [`Target: ${renderLine(options.target)}`];
  lines.push('Candidates:');
  options.candidates.forEach((candidate, index) => {
    lines.push(`[${index}] ${renderLine(candidate)}`);
  });
  return { system: system.join('\n'), user: lines.join('\n') };
}

/**
 * Ask the model which candidates of one list refer to the same entity as the
 * target. An unparseable completion is an empty selection, as in the paper's
 * protocol; an index outside the list is dropped.
 */
export async function resolveAnchoredCandidates(
  provider: LLMProvider,
  options: AnchoredDecisionOptions,
): Promise<AnchoredDecisionResult> {
  if (options.identityCard.trim().length === 0) {
    throw new LLMError("anchored decision requires a non-empty 'identityCard'", {
      operation: 'resolveAnchoredCandidates',
    });
  }
  if (options.candidates.length === 0) {
    throw new ValidationError('anchored decision needs at least one candidate', {
      operation: 'resolveAnchoredCandidates',
    });
  }
  const maxValueChars = options.maxValueChars ?? 80;
  const maxTokens = options.maxTokens ?? SEMANTIC_ROUNDS_DEFAULT_MAX_TOKENS;
  if (!Number.isInteger(maxValueChars) || maxValueChars < 1) {
    throw new ValidationError('anchored decision maxValueChars must be a positive integer', {
      operation: 'resolveAnchoredCandidates',
    });
  }
  if (!Number.isInteger(maxTokens) || maxTokens < 1) {
    throw new ValidationError('anchored decision maxTokens must be a positive integer', {
      operation: 'resolveAnchoredCandidates',
    });
  }
  const prompt = buildAnchoredDecisionPrompt({ ...options, maxValueChars });
  const response = await provider.complete({
    system: prompt.system,
    user: prompt.user,
    maxTokens,
    temperature: options.temperature ?? 0,
  });
  const text = response.content.trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  let selected: number[] = [];
  let parsed = false;
  let representative: Record<string, string> | undefined;
  if (start !== -1 && end > start) {
    try {
      const body: unknown = JSON.parse(text.slice(start, end + 1));
      if (typeof body === 'object' && body !== null && !Array.isArray(body)) {
        const raw = (body as { selected?: unknown }).selected;
        if (Array.isArray(raw)) {
          parsed = true;
          const kept = new Set<number>();
          for (const entry of raw) {
            if (
              typeof entry === 'number' &&
              Number.isInteger(entry) &&
              entry >= 0 &&
              entry < options.candidates.length
            ) {
              kept.add(entry);
            }
          }
          selected = [...kept].sort((left, right) => left - right);
        }
        if (options.writeRepresentative === true) {
          const rep = (body as { rep?: unknown }).rep;
          if (typeof rep === 'object' && rep !== null && !Array.isArray(rep)) {
            const keptRep: Record<string, string> = {};
            for (const [field, value] of Object.entries(rep as Record<string, unknown>)) {
              const textValue = textOf(value, maxValueChars);
              if (textValue !== undefined) keptRep[field] = textValue;
            }
            if (Object.keys(keptRep).length > 0) representative = keptRep;
          }
        }
      }
    } catch {
      parsed = false;
    }
  }
  return {
    selected,
    parsed,
    ...(representative === undefined ? {} : { representative }),
    usage: response.usage,
    model: response.model,
  };
}

/** Options of the blocking-key design call (the second hosted design call). */
export interface BlockingKeyDesignOptions {
  /** Random records shown as evidence. */
  readonly records: readonly RawRecord[];
  /** One most-divergent pair per merged cluster, with its differing fields. */
  readonly mergedPairs?: readonly {
    readonly left: RawRecord;
    readonly right: RawRecord;
    readonly differingFields?: readonly string[];
  }[];
  /** Candidate pairs the record round kept apart (most similar and random). */
  readonly keptApartPairs?: readonly { readonly left: RawRecord; readonly right: RawRecord }[];
  readonly seed?: number;
  readonly maxTokens?: number;
  readonly temperature?: number;
  /** Allowlist of fields sent to the design call; omitted keeps every field. */
  readonly fields?: readonly string[];
  readonly maxValueChars?: number;
  readonly maxArrayItems?: number;
  readonly maxPayloadChars?: number;
}

/** Result of one blocking-key design call. */
export interface BlockingKeyDesignResult {
  readonly blockingKeys: readonly BlockingKeySpec[];
  readonly usage: LLMUsage;
  readonly model: string;
  readonly finishReason?: string;
  readonly promptCharacters: number;
  readonly pseudonymization: {
    readonly records: number;
    readonly pairs: number;
    readonly replacedValues: number;
  };
  readonly projection: RuleDistillationProjectionReport;
}

/** Built system and user messages of the blocking-key design call. */
export interface BlockingKeyDesignPrompt {
  readonly system: string;
  readonly user: string;
}

function blockingKeySchemaLine(): string {
  return [
    'Return one JSON object only (no markdown, no prose) with this exact shape:',
    '{"blockingKeys":[{"field":"title","mode":"prefix","width":4}]}',
    'mode is one of value, digits, token, prefix, suffix; prefix and suffix require an integer width in [1, 32] and the other modes take no width.',
    'Return 3 to 4 key functions. No key string may be shared by more than about 500 records.',
  ].join('\n');
}

function buildBlockingKeyDesignPrompt(
  records: readonly RawRecord[],
  mergedPairs: readonly {
    readonly left: RawRecord;
    readonly right: RawRecord;
    readonly differingFields: readonly string[];
  }[],
  keptApartPairs: readonly PseudonymizedPair[],
): BlockingKeyDesignPrompt {
  const system = [
    'You design deterministic blocking-key functions from pseudonymized records.',
    'Every Unicode letter and numeric character of every value has been replaced by a synthetic character of the same script, case and class; lengths, punctuation, shared prefixes and differences are preserved. Field names are real. Reason about form and structure, never about real-world knowledge of the values.',
    'A blocking key function maps a record to a key string; two records that share a key string become candidates. Recall alone is the target: the matching decision rejects false candidates. Each key must be a general rule over record attributes, never a list of values seen in the evidence.',
    blockingKeySchemaLine(),
  ].join('\n');
  const user = [
    'Design the blocking keys for this dataset.',
    'mergedPairs are pairs known to be the same entity, annotated with the fields that differ (keys must tolerate these differences).',
    'keptApartPairs are similar pairs judged different. records are a random sample.',
    JSON.stringify({ records, mergedPairs, keptApartPairs }),
  ].join('\n');
  return { system, user };
}

/** Built request and evidence metadata of one blocking-key design call. */
export interface PreparedBlockingKeyDesign {
  readonly prompt: BlockingKeyDesignPrompt;
  readonly payloadCharacters: number;
  readonly records: number;
  readonly mergedPairs: number;
  readonly keptApartPairs: number;
  readonly replacedValues: number;
  readonly droppedRecords: number;
  readonly droppedPairs: number;
  readonly withinBudget: boolean;
}

/**
 * Project, pseudonymize and bound the evidence of the blocking-key design
 * call. Exported so the benchmark arm can report the exact payload it paid for.
 */
export function prepareBlockingKeyDesign(
  options: BlockingKeyDesignOptions,
): PreparedBlockingKeyDesign {
  const fields = options.fields;
  if (fields !== undefined && (fields.length === 0 || fields.some((f) => f.trim().length === 0))) {
    throw new ValidationError('blocking-key design fields must be non-empty names', {
      operation: 'designBlockingKeys',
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
        operation: 'designBlockingKeys',
      });
    }
  }
  const projectionOptions = {
    ...(fields === undefined ? {} : { fields }),
    maxValueChars,
    maxArrayItems,
  };
  const merged = options.mergedPairs ?? [];
  const keptApart = options.keptApartPairs ?? [];
  const mappedRecords = options.records.map((record) => projectRecord(record, projectionOptions));
  const mappedPairs = [...merged, ...keptApart].map((pair) => ({
    left: projectRecord(pair.left, projectionOptions),
    right: projectRecord(pair.right, projectionOptions),
  }));
  const sample = pseudonymizeSample(
    { records: mappedRecords, pairs: mappedPairs },
    options.seed ?? 1,
  );
  const payloadCharactersFor = (
    records: readonly RawRecord[],
    mergedPairs: readonly {
      left: RawRecord;
      right: RawRecord;
      differingFields: readonly string[];
    }[],
    keptApartPairs: readonly PseudonymizedPair[],
  ): number => JSON.stringify({ records, mergedPairs, keptApartPairs }).length;
  const annotated = merged.map((pair, index) => ({
    left: sample.pairs[index]!.left,
    right: sample.pairs[index]!.right,
    differingFields: [...(pair.differingFields ?? [])].sort(),
  }));
  let keptRecords = [...sample.records];
  let keptAnnotated = [...annotated];
  let keptApartMapped = sample.pairs.slice(merged.length);
  let payloadCharacters = payloadCharactersFor(keptRecords, keptAnnotated, keptApartMapped);
  while (payloadCharacters > maxPayloadChars && keptApartMapped.length > 0) {
    keptApartMapped = keptApartMapped.slice(0, -1);
    payloadCharacters = payloadCharactersFor(keptRecords, keptAnnotated, keptApartMapped);
  }
  while (payloadCharacters > maxPayloadChars && keptAnnotated.length > 0) {
    keptAnnotated = keptAnnotated.slice(0, -1);
    payloadCharacters = payloadCharactersFor(keptRecords, keptAnnotated, keptApartMapped);
  }
  while (payloadCharacters > maxPayloadChars && keptRecords.length > 1) {
    keptRecords = keptRecords.slice(0, -1);
    payloadCharacters = payloadCharactersFor(keptRecords, keptAnnotated, keptApartMapped);
  }
  const prompt = buildBlockingKeyDesignPrompt(keptRecords, keptAnnotated, keptApartMapped);
  return {
    prompt,
    payloadCharacters,
    records: keptRecords.length,
    mergedPairs: keptAnnotated.length,
    keptApartPairs: keptApartMapped.length,
    replacedValues: sample.replacedValues,
    droppedRecords: options.records.length - keptRecords.length,
    droppedPairs: merged.length + keptApart.length - keptAnnotated.length - keptApartMapped.length,
    withinBudget: payloadCharacters <= maxPayloadChars,
  };
}

/**
 * Extract the first JSON object of a completion and parse the blocking keys.
 * Unescaped regex backslashes are repaired the same way as in rule policy
 * parsing; a completion without a `blockingKeys` array yields no keys.
 */
export function parseBlockingKeyResponse(content: string): BlockingKeySpec[] {
  const text = content.trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new ValidationError('blocking-key design completion is not valid JSON', {
      operation: 'designBlockingKeys',
    });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    try {
      parsed = JSON.parse(repairJsonBackslashes(text.slice(start, end + 1)));
    } catch {
      throw new ValidationError('blocking-key design completion is not valid JSON', {
        operation: 'designBlockingKeys',
      });
    }
  }
  const raw = (parsed as { blockingKeys?: unknown }).blockingKeys;
  if (raw === undefined) return [];
  return parseBlockingKeys(raw)!;
}

/**
 * Second hosted design call: the model reads record-round evidence (merged
 * clusters' most divergent pairs, kept-apart pairs and random records, all
 * pseudonymized) and returns 3–4 executable blocking-key functions.
 */
export async function designBlockingKeys(
  provider: LLMProvider,
  options: BlockingKeyDesignOptions,
): Promise<BlockingKeyDesignResult> {
  const prepared = prepareBlockingKeyDesign(options);
  const response = await provider.complete({
    system: prepared.prompt.system,
    user: prepared.prompt.user,
    maxTokens: options.maxTokens ?? 1200,
    temperature: options.temperature ?? 0,
  });
  const blockingKeys = parseBlockingKeyResponse(response.content);
  return {
    blockingKeys,
    usage: response.usage,
    model: response.model,
    ...(response.finishReason === undefined ? {} : { finishReason: response.finishReason }),
    promptCharacters: prepared.prompt.system.length + prepared.prompt.user.length,
    pseudonymization: {
      records: prepared.records,
      pairs: prepared.mergedPairs + prepared.keptApartPairs,
      replacedValues: prepared.replacedValues,
    },
    projection: {
      fields: options.fields === undefined ? null : options.fields.length,
      maxValueChars: options.maxValueChars ?? RULE_DISTILL_DEFAULT_MAX_VALUE_CHARS,
      maxArrayItems: options.maxArrayItems ?? RULE_DISTILL_DEFAULT_MAX_ARRAY_ITEMS,
      maxPayloadChars: options.maxPayloadChars ?? RULE_DISTILL_DEFAULT_MAX_PAYLOAD_CHARS,
      payloadCharacters: prepared.payloadCharacters,
      droppedRecords: prepared.droppedRecords,
      droppedPairs: prepared.droppedPairs,
      withinBudget: prepared.withinBudget,
    },
  };
}
