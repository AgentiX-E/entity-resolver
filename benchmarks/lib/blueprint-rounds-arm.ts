import { designRetryTemperature, withDesignRetry } from './design-retry.js';
/**
 * Blueprint-style two-round execution arm on WDC Block small.
 *
 * Implements Algorithm 1 of Tang & Kejriwal (arXiv:2612.38044) over the
 * 5,000 x 5,000 pair corpus:
 *
 * 1. DesignRules: one hosted call over pseudonymized records yields the
 *    identity card.
 * 2. Record round: BM25 k=20 mutual-neighbour candidate lists (cap 59), one
 *    anchored decision per list, merges never undone, clusters by transitive
 *    closure, merged representative per cluster.
 * 3. DesignKeys: one hosted call over the record-round evidence (most
 *    divergent pair per merged cluster stratified by differing fields,
 *    20 most-similar + 20 random kept-apart pairs, 200 random records)
 *    yields 3-4 blocking-key functions.
 * 4. Entity round: units are clusters with representatives; non-selective key
 *    strings (held by more than s=50 units) are dropped; candidate lists are
 *    capped at 59 and decided by anchored calls; final partition is the
 *    transitive closure of both rounds.
 * 5. Scoring: precision, recall and F1 on the official 4,500 labelled pairs
 *    (500 positives) and reach (candidate-list pair completeness), next to the
 *    zero-token Fellegi-Sunter base on the same pairs.
 *
 * A strict token budget bounds every call; a call is only launched when its
 * estimated prompt plus completion reserve fits in the remaining budget.
 */

import { performance } from 'node:perf_hooks';
import { scorePairwisePairs, type PairwiseBoardReading } from '../suites/pairwise-board.js';
import { BLOCKING_EXCLUDED_FIELDS, strideSample } from './blueprint-blocking-arm.js';

/** Content fields of the WDC Block tables that may reach prompts and keys. */
export const ROUNDS_CONTENT_FIELDS: readonly string[] = ['brand', 'description', 'title'];
/** BM25 fields of the record round (Table 4 of the Blueprint paper). */
export const ROUNDS_BM25_FIELDS: readonly string[] = ['title', 'brand', 'description'];
/** Maximum description characters the BM25 index and prompts read. */
export const ROUNDS_DESCRIPTION_CHARS = 200;

/**
 * Entity-round candidate coverage (share of record-round units with at least
 * one shared-key candidate) below which the `auto` entity-round gate skips the
 * entity round.
 *
 * The gate reads the key-based candidate structure, which costs no tokens
 * beyond the DesignKeys call that produced the keys. When the keys cover only a
 * minority of units they mostly form isolated lists whose merges are false
 * pairs; when they cover nearly every unit the second round has real evidence
 * to act on. Observed across 17 recorded two-round runs: WDC Block small (ten
 * runs, coverage 0.63-0.80, entity round -1.6 to -8.2 F1), a 1,000-per-side
 * Block slice (coverage 0.71, entity round -9.7 F1) and WDC Products 80cc/50cc/
 * 20cc (six runs, coverage 0.90-0.91, entity round +2.2 to +4.2 F1).
 */
export const ENTITY_GATE_MIN_CANDIDATE_COVERAGE = 0.85;

/** Boards the two-round arm can read. */
export type RoundsDatasetKind =
  | 'wdc-block-s'
  | 'wdc-block-m'
  | 'wdc-products'
  | 'wdc-products-50cc'
  | 'wdc-products-20cc'
  | 'wdc-products-multi'
  | 'wdc-products-80cc-unseen'
  | 'wdc-products-80cc-halfseen'
  | 'wdc-products-50cc-halfseen'
  | 'wdc-products-20cc-halfseen'
  | 'wdc-products-50cc-unseen'
  | 'wdc-products-20cc-unseen'
  | 'billiger-de'
  | 'billiger-de-20cc'
  | 'billiger-de-50cc'
  | 'billiger-de-unseen'
  | 'billiger-de-en-unseen'
  | 'billiger-de-valid'
  | 'billiger-de-cross-deen'
  | 'billiger-de-cross-ende'
  | 'billiger-de-cross-enen'
  | 'billiger-de-cross-random';

export interface BlueprintRoundsArmOptions {
  readonly apiKey: string;
  /** Board the run reads, used for the report title only (default `wdc-block-s`). */
  readonly dataset?: RoundsDatasetKind;
  readonly provider?: 'deepseek' | 'zhipu';
  readonly model?: string;
  readonly baseUrl?: string;
  /** Records kept per side (default: every record of both tables). */
  readonly recordsPerSide?: number;
  /**
   * Keep every record a labelled pair names in the corpus, then fill the
   * slice with evenly spaced records (default off).
   */
  readonly includeLabelledRecords?: boolean;
  /** BM25 neighbours per record in the record round (default 20). */
  readonly neighbourK?: number;
  /** Candidate-list cap of both rounds (default 59). */
  readonly candidateCap?: number;
  /** Key strings held by more than this many units are dropped (default 50). */
  readonly selectivity?: number;
  readonly recordRound?: boolean;
  readonly entityRound?: boolean;
  /**
   * Entity-round gate (default `always`): `auto` skips the entity-round
   * decisions when the key-based candidate coverage (share of record-round
   * units with a shared-key candidate) is below
   * `ENTITY_GATE_MIN_CANDIDATE_COVERAGE`.
   */
  readonly entityRoundGate?: 'always' | 'auto';
  /** Hard ceiling on prompt + completion tokens of every call (default 30M). */
  readonly tokenBudget?: number;
  /**
   * Hard ceiling on the estimated USD spend of the whole run (default none).
   *
   * The token ceiling is blind to price: 30M tokens of a cached prompt and
   * 30M tokens of an uncached one differ by an order of magnitude, and a
   * multi-round arm multiplies the bill by the writes it asks for. This cap
   * gates every launch on the provider's own price list, so a dispatch can
   * never cost more than the operator named.
   */
  readonly maxCostUSD?: number;
  /** In-flight anchored decisions (default 12). */
  readonly concurrency?: number;
  /** Completion token cap per anchored decision (default 200). */
  readonly decisionMaxTokens?: number;
  /** Per-value code-point cap of anchored decision prompts (default 80). */
  readonly decisionMaxValueChars?: number;
  /** Anchored decision prompt style (default `plain`). */
  readonly promptStyle?: 'plain' | 'codes' | 'full';
  /** Ask the design call for the structured four-part identity card (default false). */
  readonly structuredCard?: boolean;
  /**
   * Ask the record-round decisions for the merged representative `rep` and use
   * the model-written record as the entity-round unit (default false keeps the
   * deterministic longest-value merge).
   */
  readonly writeRepresentative?: boolean;
  /** Append code signatures in the `codes` style (default true). */
  readonly codeHints?: boolean;
  /** Decide every unordered record pair once from the first list that names it (default false). */
  readonly pairDedupe?: boolean;
  /** Random records shown in the blocking-key evidence (default 200). */
  readonly designRecords?: number;
  /** Cap on the merged-cluster pairs of the blocking-key evidence (default 1000). */
  readonly designMergedPairCap?: number;
  /** Design call completion cap (default 1200). */
  readonly designMaxTokens?: number;
  /** Design payload value cap (default 80). */
  readonly designMaxValueChars?: number;
  readonly designSeed?: number;
  readonly seed?: number;
}

export interface RoundUsage {
  readonly calls: number;
  readonly parsed: number;
  readonly failed: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly cacheHitTokens: number;
  readonly costUSD: number;
  readonly stoppedForBudget: boolean;
}

export interface RoundClusterReading extends RoundUsage {
  readonly lists: number;
  readonly candidatePairs: number;
  readonly merges: number;
  readonly units: number;
}

export interface BlockingKeyDesignReading {
  /** True when the entity round was disabled and the hosted design call was skipped. */
  readonly skipped: boolean;
  readonly blockingKeys: readonly {
    readonly field: string;
    readonly mode: string;
    readonly width?: number;
  }[];
  readonly ignoredBlockingKeys: readonly {
    readonly field: string;
    readonly mode: string;
    readonly width?: number;
  }[];
  readonly selectedKeys: number;
  readonly mergedPairs: number;
  readonly keptApartPairs: number;
  readonly randomRecords: number;
  readonly strata: number;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly cacheHitTokens: number;
  readonly costUSD: number;
  readonly payloadCharacters: number;
  readonly replacedValues: number;
  readonly droppedDesignPairs: number;
  readonly droppedDesignRecords: number;
  readonly leakFree: true;
}

export interface EntityRoundReading extends RoundClusterReading {
  readonly selectiveKeys: number;
  readonly droppedKeys: number;
  readonly mergedUnits: number;
}

/** One accepted entity-round merge edge with the zero-token evidence around it. */
export interface EntityMergeEdge {
  readonly left: number;
  readonly right: number;
  /** Selective blocking keys shared by the two unit representatives. */
  readonly sharedKeys: number;
  /** Strongest record-round BM25 score over member pairs of the two units. */
  readonly blockerScore: number;
  /** Token Jaccard of the two unit representatives' titles. */
  readonly titleJaccard: number;
}

/** One accepted record-round merge edge with the zero-token evidence around it. */
export interface RecordMergeEdge {
  readonly left: number;
  readonly right: number;
  /** Position of the candidate in the selecting record's neighbour list (0 = best). */
  readonly rank: number;
  /** BM25 score of the record pair. */
  readonly score: number;
  /** Token Jaccard of the two titles. */
  readonly titleJaccard: number;
  /** Selected from both records' anchored lists (false when only one direction selected it). */
  readonly mutual: boolean;
}

/** One merge gate: keeps the accepted edges that satisfy its rule. */
export interface MergeGateRule<Edge> {
  readonly name: string;
  readonly keep: (edge: Edge) => boolean;
}

export type EntityMergeGateRule = MergeGateRule<EntityMergeEdge>;
export type RecordMergeGateRule = MergeGateRule<RecordMergeEdge>;

/** Confusion of one gated partition on the labelled pairs. */
export interface MergeGateReading extends RoundsPartitionReading {
  readonly name: string;
  readonly acceptedEdges: number;
  readonly clusters: number;
}

/** Confusion of one partition on the labelled pairs. */
export interface RoundsPartitionReading {
  readonly tp: number;
  readonly fp: number;
  readonly fn: number;
  readonly tn: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly accuracy: number;
}

export interface RoundsEvaluationReading {
  readonly pairs: number;
  readonly skippedPairs: number;
  readonly positives: number;
  readonly tp: number;
  readonly fp: number;
  readonly fn: number;
  readonly tn: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly accuracy: number;
  readonly reach: number;
  readonly reachHits: number;
  readonly reachRecordRound: number;
  readonly reachRecordRoundHits: number;
  readonly reachEntityRound: number;
  readonly reachEntityRoundHits: number;
}

/** Where the entity-round unit representatives come from. */
export interface RepresentativeReading {
  readonly policy: 'deterministic' | 'model';
  /** Clusters whose representative is the model-written `rep`. */
  readonly modelWritten: number;
  /** Clusters that fell back to the deterministic longest-value merge. */
  readonly deterministicFallback: number;
}

/** Label-free gate that decides whether the entity round is worth running. */
export interface EntityRoundGateReading {
  readonly mode: 'always' | 'auto';
  /** Record-round clusters per corpus record (diagnostic, not the gate). */
  readonly unitDensity: number;
  /** Share of record-round units with at least one shared-key candidate. */
  readonly candidateCoverage: number;
  /** Coverage below which `auto` skips the entity round. */
  readonly threshold: number;
  /** True when the coverage alone would skip the entity round. */
  readonly wouldSkip: boolean;
  /** True when the gate actually skipped the entity-round decisions. */
  readonly skipped: boolean;
}

export interface BlueprintRoundsReading {
  readonly provider: string;
  readonly model: string;
  readonly identityCard: string;
  readonly corpusRecords: number;
  readonly leftRecords: number;
  readonly rightRecords: number;
  readonly recordsPerSide: number;
  readonly neighbourK: number;
  readonly candidateCap: number;
  readonly selectivity: number;
  readonly anchoredPrompt: {
    readonly style: 'plain' | 'codes' | 'full';
    readonly codeHints: boolean;
    readonly maxValueChars: number;
    readonly cardStyle: 'sentence' | 'structured';
  };
  readonly pairDedupe: boolean;
  /** Where the entity-round unit representatives come from. */
  readonly representative: RepresentativeReading;
  /** Label-free gate on the entity round. */
  readonly entityRoundGate: EntityRoundGateReading;
  readonly recordRound: RoundClusterReading;
  readonly design: BlockingKeyDesignReading;
  readonly entityRound: EntityRoundReading;
  readonly clustersAfterRecordRound: number;
  readonly clustersAfterEntityRound: number;
  readonly evaluation: RoundsEvaluationReading;
  /** Same labelled pairs scored on the record-round partition alone (entity round off). */
  readonly evaluationAfterRecordRound: RoundsPartitionReading;
  /** Record-round merge gates scored on the same decisions and pairs (zero extra tokens). */
  readonly recordMergeGates: readonly MergeGateReading[];
  /** Entity-round merge gates scored on the same decisions and pairs (zero extra tokens). */
  readonly entityMergeGates: readonly MergeGateReading[];
  readonly base: {
    readonly bestF1: number;
    readonly bestPrecision: number;
    readonly bestRecall: number;
    readonly f1AtHalf: number;
    readonly precisionAtHalf: number;
    readonly recallAtHalf: number;
    readonly comparisons: readonly string[];
  };
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly cacheHitTokens: number;
  readonly costUSD: number;
  readonly design1CostUSD: number;
  readonly stoppedForBudget: boolean;
  /** Board this run read. */
  readonly dataset: RoundsDatasetKind;
  /** UTC start time of this run, so a ledger can place the cost on a day. */
  readonly generatedAt: string;
  readonly wallMs: number;
}

export interface BlueprintRoundsOutcome {
  readonly reading: BlueprintRoundsReading;
  /** Final cluster id of every corpus record, in corpus order. */
  readonly clusterOf: readonly number[];
}

let cachedCore: Promise<any> | undefined;

/** Load the built product once; benchmark arms call the shipped functions. */
function loadCore(): Promise<any> {
  cachedCore ??= import(
    new URL('../../packages/entity-resolver/dist/index.js', import.meta.url).href
  ) as Promise<any>;
  return cachedCore;
}

interface CorpusRecord {
  readonly index: number;
  readonly side: 'A' | 'B';
  readonly id: string;
  readonly content: Record<string, string>;
}

function truncateCodePoints(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return Array.from(value).slice(0, maxChars).join('');
}

/** Clean content record of one raw row: annotation and id columns excluded. */
export function contentRecord(row: Record<string, unknown>): Record<string, string> {
  const content: Record<string, string> = {};
  for (const field of ROUNDS_CONTENT_FIELDS) {
    const value = row[field];
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.length > 0) {
        content[field] =
          field === 'description' ? truncateCodePoints(trimmed, ROUNDS_DESCRIPTION_CHARS) : trimmed;
      }
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      content[field] = String(value);
    }
  }
  return content;
}

/** Evenly spaced record positions, or every position when the table fits. */
export function strideIndices(length: number, limit: number): number[] {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error('strideIndices: limit must be a positive integer');
  }
  if (length <= limit) return Array.from({ length }, (_, index) => index);
  const stride = length / limit;
  return Array.from({ length: limit }, (_, index) => Math.floor(index * stride));
}

/**
 * Corpus positions of one table: every record a labelled pair names, then
 * evenly spaced records until the slice is full.
 *
 * A plain stride slice of a very large table (Block medium: 5,000 x 200,000)
 * misses almost every labelled pair — a 1,000-per-side slice held 4 of 4,500
 * pairs. Anchoring the slice on the labelled endpoints keeps the whole test
 * set in the corpus while the background still comes from the same stride.
 */
export function anchoredIndices(
  rows: readonly Record<string, unknown>[],
  limit: number,
  requiredIds: ReadonlySet<string>,
): number[] {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error('anchoredIndices: limit must be a positive integer');
  }
  if (rows.length <= limit) return Array.from({ length: rows.length }, (_, index) => index);
  const chosen = new Set<number>();
  for (let index = 0; index < rows.length && chosen.size < limit; index++) {
    const id = String(rows[index]!.id ?? index);
    if (requiredIds.has(id)) chosen.add(index);
  }
  for (const position of strideIndices(rows.length, limit)) {
    if (chosen.size >= limit) break;
    chosen.add(position);
  }
  return [...chosen].sort((a, b) => a - b);
}

/** Union-find over integer ids with path compression and union by size. */
export class DisjointSet {
  private readonly parent: Int32Array;
  private readonly size: Int32Array;

  constructor(count: number) {
    this.parent = new Int32Array(count);
    this.size = new Int32Array(count).fill(1);
    for (let index = 0; index < count; index++) this.parent[index] = index;
  }

  find(value: number): number {
    let root = value;
    while (this.parent[root] !== root) root = this.parent[root]!;
    let current = value;
    while (this.parent[current] !== root) {
      const next = this.parent[current]!;
      this.parent[current] = root;
      current = next;
    }
    return root;
  }

  union(left: number, right: number): boolean {
    let a = this.find(left);
    let b = this.find(right);
    if (a === b) return false;
    if (this.size[a]! < this.size[b]!) {
      const swap = a;
      a = b;
      b = swap;
    }
    this.parent[b] = a;
    this.size[a] = this.size[a]! + this.size[b]!;
    return true;
  }
}

/** Clusters of a partition, each sorted ascending, in ascending root order. */
export function partitionClusters(
  count: number,
  pairs: readonly (readonly [number, number])[],
): number[][] {
  const set = new DisjointSet(count);
  for (const [left, right] of pairs) set.union(left, right);
  const groups = new Map<number, number[]>();
  for (let index = 0; index < count; index++) {
    const root = set.find(index);
    const bucket = groups.get(root);
    if (bucket === undefined) groups.set(root, [index]);
    else bucket.push(index);
  }
  return [...groups.values()];
}

/**
 * Rank the units sharing a selective blocking key with the target unit the
 * way Blueprint's entity round does: more shared keys first, then the
 * stronger record-round blocker score (the maximum BM25 score over member
 * pairs of the two units), then the lower unit index.
 */
export function rankUnitCandidates(
  shared: ReadonlyMap<number, number>,
  blockerScores: ReadonlyMap<number, number>,
  cap: number,
): number[] {
  return [...shared.entries()]
    .map(([other, sharedCount]) => ({
      other,
      sharedCount,
      blockerScore: blockerScores.get(other) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.sharedCount - a.sharedCount || b.blockerScore - a.blockerScore || a.other - b.other,
    )
    .slice(0, cap)
    .map((entry) => entry.other);
}

function differingFields(
  left: Record<string, string>,
  right: Record<string, string>,
  fields: readonly string[],
): string[] {
  const differing: string[] = [];
  for (const field of fields) {
    const a = (left[field] ?? '').trim().toLowerCase();
    const b = (right[field] ?? '').trim().toLowerCase();
    if (a.length > 0 && b.length > 0 && a !== b) differing.push(field);
  }
  return differing;
}

export interface BlockingEvidence {
  readonly randomRecords: readonly Record<string, string>[];
  readonly mergedPairs: readonly {
    readonly left: Record<string, string>;
    readonly right: Record<string, string>;
    readonly differingFields: readonly string[];
  }[];
  readonly keptApartPairs: readonly {
    readonly left: Record<string, string>;
    readonly right: Record<string, string>;
  }[];
  readonly strata: number;
  readonly mergedClusters: number;
}

/**
 * Build the DesignKeys evidence from the record-round result: the most
 * divergent pair of each merged cluster (stratified by differing fields with
 * at least 8 per stratum where available, capped at `mergedPairCap`), 20 most
 * similar and 20 random kept-apart candidate pairs, and a stride sample of
 * random records.
 */
export function buildBlockingEvidence(
  records: readonly Record<string, string>[],
  clusters: readonly (readonly number[])[],
  candidatePairs: ReadonlyMap<string, number>,
  options: {
    readonly fields: readonly string[];
    readonly designRecords: number;
    readonly mergedPairCap: number;
    readonly seed?: number;
  },
): BlockingEvidence {
  const clusterOf = new Int32Array(records.length).fill(-1);
  clusters.forEach((cluster, clusterIndex) => {
    for (const member of cluster) clusterOf[member] = clusterIndex;
  });
  const strata = new Map<string, { left: number; right: number; differingFields: string[] }[]>();
  let mergedClusters = 0;
  for (const cluster of clusters) {
    if (cluster.length < 2) continue;
    mergedClusters++;
    const pairs: { left: number; right: number; differingFields: string[] }[] = [];
    for (let a = 0; a < cluster.length; a++) {
      for (let b = a + 1; b < cluster.length; b++) {
        const left = cluster[a]!;
        const right = cluster[b]!;
        pairs.push({
          left,
          right,
          differingFields: differingFields(records[left]!, records[right]!, options.fields),
        });
      }
    }
    const best = pairs.reduce((chosen, pair) =>
      pair.differingFields.length > chosen.differingFields.length ? pair : chosen,
    );
    const key = best.differingFields.length === 0 ? '(identical)' : best.differingFields.join('+');
    const bucket = strata.get(key);
    if (bucket === undefined) strata.set(key, [best]);
    else bucket.push(best);
  }
  const mergedPairs: { left: number; right: number; differingFields: string[] }[] = [];
  for (const key of [...strata.keys()].sort()) {
    const bucket = strata.get(key)!;
    mergedPairs.push(...(bucket.length <= 8 ? bucket : strideSample(bucket, 8)));
  }
  const cappedMerged =
    mergedPairs.length <= options.mergedPairCap
      ? mergedPairs
      : strideSample(mergedPairs, options.mergedPairCap);

  const keptApartCandidates: { left: number; right: number; score: number }[] = [];
  for (const [key, score] of candidatePairs) {
    const [leftRaw, rightRaw] = key.split(':');
    const left = Number(leftRaw);
    const right = Number(rightRaw);
    if (clusterOf[left] === clusterOf[right]) continue;
    keptApartCandidates.push({ left, right, score });
  }
  keptApartCandidates.sort((a, b) => b.score - a.score || a.left - b.left || a.right - b.right);
  const mostSimilar = keptApartCandidates.slice(0, 20);
  const rest = keptApartCandidates.slice(20);
  const randomKept = rest.length === 0 ? [] : strideSample(rest, Math.min(20, rest.length));
  const keptApart = [...mostSimilar, ...randomKept];

  return {
    randomRecords: strideSample(records, options.designRecords),
    mergedPairs: cappedMerged.map((pair) => ({
      left: records[pair.left]!,
      right: records[pair.right]!,
      differingFields: pair.differingFields,
    })),
    keptApartPairs: keptApart.map((pair) => ({
      left: records[pair.left]!,
      right: records[pair.right]!,
    })),
    strata: strata.size,
    mergedClusters,
  };
}

interface CallUsageTotals {
  calls: number;
  parsed: number;
  failed: number;
  promptTokens: number;
  completionTokens: number;
  cacheHitTokens: number;
  stoppedForBudget: boolean;
}

function emptyUsage(): CallUsageTotals {
  return {
    calls: 0,
    parsed: 0,
    failed: 0,
    promptTokens: 0,
    completionTokens: 0,
    cacheHitTokens: 0,
    stoppedForBudget: false,
  };
}

function addUsage(
  target: CallUsageTotals,
  usage: { promptTokens: number; completionTokens: number; cacheHitTokens?: number },
): void {
  target.promptTokens += usage.promptTokens;
  target.completionTokens += usage.completionTokens;
  target.cacheHitTokens += usage.cacheHitTokens ?? 0;
}

/** Rethrow a round's fatal error, if any. */
function failOnFatal(run: { readonly fatalError?: unknown }): void {
  if (run.fatalError !== undefined) throw run.fatalError;
}

interface DecisionTask {
  readonly target: Record<string, string>;
  readonly candidates: readonly Record<string, string>[];
  readonly onSelected: (
    selected: readonly number[],
    representative?: Readonly<Record<string, string>>,
  ) => void;
}

/**
 * Run anchored decision calls with bounded concurrency and a strict token
 * budget. A task is launched only when its estimated prompt plus the
 * completion cap fits the budget; the first task that does not fit stops all
 * later launches and records `stoppedForBudget`.
 */
async function resolveTasks(
  core: any,
  provider: any,
  identityCard: string,
  tasks: readonly DecisionTask[],
  options: {
    readonly tokenBudget: number;
    readonly maxCostUSD?: number;
    readonly pricing: {
      readonly inputPerMillionUsd: number;
      readonly outputPerMillionUsd: number;
      readonly cacheInputPerMillionUsd?: number;
    };
    readonly concurrency: number;
    readonly maxTokens: number;
    readonly maxValueChars: number;
    readonly promptStyle: 'plain' | 'codes' | 'full';
    readonly codeHints: boolean;
    readonly writeRepresentative?: boolean;
  },
): Promise<{ usage: CallUsageTotals; fatalError?: unknown }> {
  const usage = emptyUsage();
  if (tasks.length === 0) return { usage };
  const budget = options.tokenBudget;
  const maxCostUSD = options.maxCostUSD;
  const pricing = options.pricing;
  const accruedCost = (): number =>
    maxCostUSD === undefined
      ? 0
      : (core.estimateCostUsd(
          {
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            ...(usage.cacheHitTokens > 0 ? { cacheHitTokens: usage.cacheHitTokens } : {}),
          },
          pricing,
        ) as number);
  let spent = usage.promptTokens + usage.completionTokens;
  let reserved = 0;
  let reservedCost = 0;
  let next = 0;
  let stop = false;
  let fatalError: unknown;
  const concurrency = Math.max(1, Math.min(options.concurrency, tasks.length));
  const worker = async (): Promise<void> => {
    for (;;) {
      if (fatalError !== undefined) return;
      if (stop || next >= tasks.length) return;
      const task = tasks[next++]!;
      const prompt = core.buildAnchoredDecisionPrompt({
        identityCard,
        target: task.target,
        candidates: task.candidates,
        maxValueChars: options.maxValueChars,
        promptStyle: options.promptStyle,
        codeHints: options.codeHints,
        writeRepresentative: options.writeRepresentative === true,
      });
      const promptTokens = core.estimateTokens(prompt.system) + core.estimateTokens(prompt.user);
      const estimate = promptTokens + options.maxTokens;
      if (spent + reserved + estimate > budget) {
        stop = true;
        usage.stoppedForBudget = true;
        return;
      }
      // Price the projected call at the full input rate (no cache discount):
      // a gate that assumes a discount can overspend when the prefix misses.
      const projectedCost =
        maxCostUSD === undefined
          ? 0
          : (promptTokens / 1_000_000) * pricing.inputPerMillionUsd +
            (options.maxTokens / 1_000_000) * pricing.outputPerMillionUsd;
      if (maxCostUSD !== undefined && accruedCost() + reservedCost + projectedCost > maxCostUSD) {
        stop = true;
        usage.stoppedForBudget = true;
        return;
      }
      reserved += estimate;
      reservedCost += projectedCost;
      usage.calls += 1;
      try {
        const result = await core.resolveAnchoredCandidates(provider, {
          identityCard,
          target: task.target,
          candidates: task.candidates,
          maxValueChars: options.maxValueChars,
          maxTokens: options.maxTokens,
          promptStyle: options.promptStyle,
          codeHints: options.codeHints,
          writeRepresentative: options.writeRepresentative === true,
        });
        addUsage(usage, result.usage);
        spent += result.usage.promptTokens + result.usage.completionTokens;
        if (result.parsed) usage.parsed += 1;
        task.onSelected(result.selected, result.representative);
        if (maxCostUSD !== undefined && accruedCost() >= maxCostUSD) {
          stop = true;
          usage.stoppedForBudget = true;
        }
      } catch (error) {
        usage.failed += 1;
        if (usage.failed >= 20 && usage.parsed === 0) {
          fatalError = error;
          return;
        }
      } finally {
        reserved -= estimate;
        reservedCost -= projectedCost;
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { usage, ...(fatalError === undefined ? {} : { fatalError }) };
}

function addUsageCost(
  core: any,
  providerKind: string,
  usage: CallUsageTotals,
): { costUSD: number; reading: RoundUsage } {
  const pricing = core.PROVIDER_PRESETS[providerKind].pricing;
  const costUSD = core.estimateCostUsd(
    {
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      ...(usage.cacheHitTokens > 0 ? { cacheHitTokens: usage.cacheHitTokens } : {}),
    },
    pricing,
  ) as number;
  return {
    costUSD,
    reading: {
      calls: usage.calls,
      parsed: usage.parsed,
      failed: usage.failed,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      cacheHitTokens: usage.cacheHitTokens,
      costUSD,
      stoppedForBudget: usage.stoppedForBudget,
    },
  };
}

/** Confusion of one partition on the evaluated labelled pairs. */
function partitionConfusion(
  pairs: readonly { readonly left: number; readonly right: number; readonly positive: boolean }[],
  same: (left: number, right: number) => boolean,
): RoundsPartitionReading {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const pair of pairs) {
    const predicted = same(pair.left, pair.right);
    if (pair.positive) {
      if (predicted) tp++;
      else fn++;
    } else if (predicted) fp++;
    else tn++;
  }
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return {
    tp,
    fp,
    fn,
    tn,
    precision,
    recall,
    f1,
    accuracy: pairs.length === 0 ? 0 : (tp + tn) / pairs.length,
  };
}

const TITLE_TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;

/** Case-folded alphanumeric token Jaccard of two strings (0 when either has no token). */
export function tokenJaccard(left: string | undefined, right: string | undefined): number {
  const leftTokens = new Set((left ?? '').toLowerCase().match(TITLE_TOKEN_PATTERN) ?? []);
  const rightTokens = new Set((right ?? '').toLowerCase().match(TITLE_TOKEN_PATTERN) ?? []);
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;
  let shared = 0;
  for (const token of leftTokens) if (rightTokens.has(token)) shared++;
  return shared / (leftTokens.size + rightTokens.size - shared);
}

/** Order statistic of a value list, or +Infinity for an empty list. */
function orderStatistic(values: readonly number[], fraction: number): number {
  if (values.length === 0) return Number.POSITIVE_INFINITY;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))]!;
}

/**
 * Label-free entity-merge gates derived from the accepted edges alone. The
 * blocker-score thresholds are order statistics of those edges, so no label
 * or evaluation pair enters their choice; every gate is scored on the same
 * decisions, which costs zero extra tokens.
 */
export function entityMergeGateRules(edges: readonly EntityMergeEdge[]): EntityMergeGateRule[] {
  const scores = edges.map((edge) => edge.blockerScore);
  const median = orderStatistic(scores, 0.5);
  const upperQuartile = orderStatistic(scores, 0.75);
  return [
    { name: 'all accepted edges', keep: () => true },
    { name: 'shared keys >= 2', keep: (edge) => edge.sharedKeys >= 2 },
    { name: 'shared keys >= 3', keep: (edge) => edge.sharedKeys >= 3 },
    {
      name: `blocker score >= ${median.toFixed(2)} (accepted median)`,
      keep: (edge) => edge.blockerScore >= median,
    },
    {
      name: `blocker score >= ${upperQuartile.toFixed(2)} (accepted upper quartile)`,
      keep: (edge) => edge.blockerScore >= upperQuartile,
    },
    { name: 'title Jaccard >= 0.5', keep: (edge) => edge.titleJaccard >= 0.5 },
    {
      name: 'shared keys >= 2 or title Jaccard >= 0.5',
      keep: (edge) => edge.sharedKeys >= 2 || edge.titleJaccard >= 0.5,
    },
    {
      name: 'shared keys >= 2 and title Jaccard >= 0.5',
      keep: (edge) => edge.sharedKeys >= 2 && edge.titleJaccard >= 0.5,
    },
  ];
}

/**
 * Label-free record-merge gates derived from the accepted edges alone, the
 * same way as the entity gates: BM25 thresholds are order statistics of the
 * accepted edges and no label enters their choice.
 */
export function recordMergeGateRules(edges: readonly RecordMergeEdge[]): RecordMergeGateRule[] {
  const scores = edges.map((edge) => edge.score);
  const median = orderStatistic(scores, 0.5);
  const upperQuartile = orderStatistic(scores, 0.75);
  return [
    { name: 'all accepted edges', keep: () => true },
    { name: 'selected by both directions', keep: (edge) => edge.mutual },
    { name: 'title Jaccard >= 0.3', keep: (edge) => edge.titleJaccard >= 0.3 },
    { name: 'title Jaccard >= 0.5', keep: (edge) => edge.titleJaccard >= 0.5 },
    { name: 'title Jaccard >= 0.7', keep: (edge) => edge.titleJaccard >= 0.7 },
    {
      name: `BM25 score >= ${median.toFixed(2)} (accepted median)`,
      keep: (edge) => edge.score >= median,
    },
    {
      name: `BM25 score >= ${upperQuartile.toFixed(2)} (accepted upper quartile)`,
      keep: (edge) => edge.score >= upperQuartile,
    },
    { name: 'rank <= 5', keep: (edge) => edge.rank <= 5 },
    {
      name: 'title Jaccard >= 0.5 or BM25 score >= upper quartile',
      keep: (edge) => edge.titleJaccard >= 0.5 || edge.score >= upperQuartile,
    },
    {
      name: 'title Jaccard >= 0.5 and BM25 score >= median',
      keep: (edge) => edge.titleJaccard >= 0.5 && edge.score >= median,
    },
    {
      name: 'selected by both directions or title Jaccard >= 0.5',
      keep: (edge) => edge.mutual || edge.titleJaccard >= 0.5,
    },
  ];
}

/** Score merge gates on one node partition; `nodeOf` maps records to nodes when nested. */
function scoreMergeGates<Edge extends { readonly left: number; readonly right: number }>(
  nodeCount: number,
  nodeOf: Int32Array | undefined,
  edges: readonly Edge[],
  pairs: readonly { readonly left: number; readonly right: number; readonly positive: boolean }[],
  rules: readonly MergeGateRule<Edge>[],
): MergeGateReading[] {
  return rules.map((rule) => {
    const set = new DisjointSet(nodeCount);
    let acceptedEdges = 0;
    for (const edge of edges) {
      if (!rule.keep(edge)) continue;
      acceptedEdges++;
      set.union(edge.left, edge.right);
    }
    const rootByNode = new Int32Array(nodeCount);
    for (let node = 0; node < nodeCount; node++) rootByNode[node] = set.find(node);
    const clusters = new Set(rootByNode).size;
    const rootOf = (record: number): number =>
      rootByNode[nodeOf === undefined ? record : nodeOf[record]!]!;
    const confusion = partitionConfusion(pairs, (left, right) => rootOf(left) === rootOf(right));
    return { name: rule.name, acceptedEdges, clusters, ...confusion };
  });
}

/** Score every entity-merge gate on the same entity decisions and labelled pairs. */
export function evaluateEntityMergeGates(
  unitCount: number,
  unitOf: Int32Array,
  edges: readonly EntityMergeEdge[],
  pairs: readonly { readonly left: number; readonly right: number; readonly positive: boolean }[],
  rules: readonly EntityMergeGateRule[],
): MergeGateReading[] {
  return scoreMergeGates(unitCount, unitOf, edges, pairs, rules);
}

/** Score every record-merge gate on the same record decisions and labelled pairs. */
export function evaluateRecordMergeGates(
  recordCount: number,
  edges: readonly RecordMergeEdge[],
  pairs: readonly { readonly left: number; readonly right: number; readonly positive: boolean }[],
  rules: readonly RecordMergeGateRule[],
): MergeGateReading[] {
  return scoreMergeGates(recordCount, undefined, edges, pairs, rules);
}

/**
 * Run the two-round Blueprint execution arm on the WDC Block plain tables.
 * Only the labelled pairs are read for scoring; no label drives selection.
 */
/**
 * Decide every unordered record pair once. Lists are scanned in record order
 * and, within a list, in rank order; a candidate already claimed by an earlier
 * list is dropped, so each unordered pair is submitted to the model exactly
 * once instead of from both of its lists. Returns a new list per record and
 * never mutates the input.
 */
export function dedupeCandidateLists(candidates: readonly (readonly number[])[]): number[][] {
  const width = candidates.length;
  const seen = new Set<number>();
  const result: number[][] = [];
  for (let index = 0; index < width; index++) {
    const kept: number[] = [];
    for (const candidate of candidates[index]!) {
      const low = index < candidate ? index : candidate;
      const high = index < candidate ? candidate : index;
      const key = low * width + high;
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push(candidate);
    }
    result.push(kept);
  }
  return result;
}

export async function runBlueprintRoundsArm(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  labelledPairs: readonly {
    readonly leftId: string;
    readonly rightId: string;
    readonly positive: boolean;
  }[],
  options: BlueprintRoundsArmOptions,
): Promise<BlueprintRoundsOutcome> {
  if (options.apiKey.length === 0) throw new Error('blueprint rounds arm: apiKey is required');
  const core = await loadCore();
  const providerKind = options.provider ?? 'deepseek';
  const model = options.model ?? (providerKind === 'deepseek' ? 'deepseek-chat' : 'glm-4.7-flash');
  const neighbourK = options.neighbourK ?? 20;
  const candidateCap = options.candidateCap ?? 59;
  const selectivity = options.selectivity ?? 50;
  const tokenBudget = options.tokenBudget ?? 30_000_000;
  const dataset = options.dataset ?? 'wdc-block-s';
  const maxCostUSD = options.maxCostUSD;
  if (maxCostUSD !== undefined && (!Number.isFinite(maxCostUSD) || maxCostUSD <= 0)) {
    throw new Error('blueprint rounds arm: maxCostUSD must be a positive number');
  }
  const concurrency = options.concurrency ?? 12;
  const writeRepresentative = options.writeRepresentative === true;
  const decisionMaxTokens = options.decisionMaxTokens ?? (writeRepresentative ? 400 : 200);
  const decisionMaxValueChars = options.decisionMaxValueChars ?? 80;
  const promptStyle = options.promptStyle ?? 'plain';
  if (promptStyle !== 'plain' && promptStyle !== 'codes' && promptStyle !== 'full') {
    throw new Error(
      `blueprint rounds arm: promptStyle must be plain, codes or full, got "${promptStyle}"`,
    );
  }
  const codeHints = options.codeHints ?? true;
  const cardStyle = options.structuredCard === true ? 'structured' : 'sentence';
  const pairDedupe = options.pairDedupe ?? false;
  const designRecords = options.designRecords ?? 200;
  const designMergedPairCap = options.designMergedPairCap ?? 1000;
  const designMaxTokens = options.designMaxTokens ?? 2000;
  const designMaxValueChars = options.designMaxValueChars ?? 80;
  const seed = options.seed ?? 20261228;
  const recordRoundEnabled = options.recordRound !== false;
  const entityRoundRequested = options.entityRound !== false;
  const entityRoundGate = options.entityRoundGate ?? 'always';
  if (entityRoundGate !== 'always' && entityRoundGate !== 'auto') {
    throw new Error(
      `blueprint rounds arm: entityRoundGate must be always or auto, got "${entityRoundGate}"`,
    );
  }
  for (const [name, value] of [
    ['neighbourK', neighbourK],
    ['candidateCap', candidateCap],
    ['selectivity', selectivity],
    ['tokenBudget', tokenBudget],
    ['concurrency', concurrency],
    ['decisionMaxTokens', decisionMaxTokens],
    ['decisionMaxValueChars', decisionMaxValueChars],
    ['designRecords', designRecords],
    ['designMergedPairCap', designMergedPairCap],
    ['designMaxTokens', designMaxTokens],
    ['designMaxValueChars', designMaxValueChars],
  ] as const) {
    if (!Number.isInteger(value) || value < 1) {
      throw new Error(`blueprint rounds arm: ${name} must be a positive integer`);
    }
  }
  const started = performance.now();
  const generatedAt = new Date().toISOString();
  const provider = core.createLLMProvider({
    kind: providerKind,
    model,
    apiKey: options.apiKey,
    ...(options.baseUrl === undefined ? {} : { baseUrl: options.baseUrl }),
  });

  // 1. Corpus: clean content records only, ids namespaced per side.
  const leftLimit = options.recordsPerSide ?? left.length;
  const rightLimit = options.recordsPerSide ?? right.length;
  const leftPositions = options.includeLabelledRecords
    ? anchoredIndices(left, leftLimit, new Set(labelledPairs.map((pair) => pair.leftId)))
    : strideIndices(left.length, leftLimit);
  const rightPositions = options.includeLabelledRecords
    ? anchoredIndices(right, rightLimit, new Set(labelledPairs.map((pair) => pair.rightId)))
    : strideIndices(right.length, rightLimit);
  const corpus: CorpusRecord[] = [];
  const corpusByKey = new Map<string, number>();
  for (const position of leftPositions) {
    const row = left[position]!;
    const id = String(row.id ?? position);
    const index = corpus.length;
    corpus.push({ index, side: 'A', id, content: contentRecord(row) });
    corpusByKey.set(`A:${id}`, index);
  }
  for (const position of rightPositions) {
    const row = right[position]!;
    const id = String(row.id ?? position);
    const index = corpus.length;
    corpus.push({ index, side: 'B', id, content: contentRecord(row) });
    corpusByKey.set(`B:${id}`, index);
  }
  const contentRecords = corpus.map((record) => record.content);
  const designFields = [...ROUNDS_BM25_FIELDS];

  // 2. DesignRules: one hosted call over pseudonymized records -> identity card.
  const designSample = strideSample(contentRecords, Math.min(contentRecords.length, 400));
  const rulePolicy = (await withDesignRetry((attempt) =>
    core.distillRulePolicy(provider, {
      temperature: designRetryTemperature(attempt),
      records: designSample,
      fields: designFields,
      seed,
      maxTokens: designMaxTokens,
      maxValueChars: designMaxValueChars,
      cardStyle,
    }),
  )) as any;
  const identityCard = rulePolicy.policy.identityCard as string;
  const pricing = core.PROVIDER_PRESETS[providerKind].pricing;
  const design1CostUSD = core.estimateCostUsd(rulePolicy.usage, pricing) as number;

  // 3. Record round: BM25 mutual-neighbour candidate lists and anchored decisions.
  const total = corpus.length;
  const neighbourLists = core.buildNeighbourLists(contentRecords, {
    fields: ROUNDS_BM25_FIELDS,
    maxValueChars: ROUNDS_DESCRIPTION_CHARS,
    k: neighbourK,
  }) as {
    neighbours: readonly (readonly number[])[];
    scores: readonly (readonly number[])[];
  };
  const edgeScore = new Map<string, number>();
  for (let index = 0; index < total; index++) {
    const neighbours = neighbourLists.neighbours[index]!;
    const scores = neighbourLists.scores[index]!;
    for (let position = 0; position < neighbours.length; position++) {
      const other = neighbours[position]!;
      const key = index < other ? `${index}:${other}` : `${other}:${index}`;
      edgeScore.set(key, Math.max(edgeScore.get(key) ?? 0, scores[position]!));
    }
  }
  const recordCandidates = recordRoundEnabled
    ? (core.mutualNeighbourLists(neighbourLists, { cap: candidateCap }) as number[][])
    : Array.from({ length: total }, () => [] as number[]);
  const recordDecisionCandidates = pairDedupe
    ? dedupeCandidateLists(recordCandidates)
    : recordCandidates;
  const recordEdgeDrafts: {
    readonly left: number;
    readonly right: number;
    readonly rank: number;
  }[] = [];
  const selectedDirections = new Map<string, { low: boolean; high: boolean }>();
  const recordRepresentatives = new Map<number, Readonly<Record<string, string>>>();
  const recordTasks: DecisionTask[] = [];
  for (let index = 0; index < total; index++) {
    const candidates = recordDecisionCandidates[index]!;
    if (candidates.length === 0) continue;
    recordTasks.push({
      target: contentRecords[index]!,
      candidates: candidates.map((candidate) => contentRecords[candidate]!),
      onSelected: (selected, representative) => {
        if (representative !== undefined) recordRepresentatives.set(index, representative);
        for (const position of selected) {
          const other = candidates[position]!;
          const low = index < other ? index : other;
          const high = index < other ? other : index;
          const edgeKey = `${low}:${high}`;
          const directions = selectedDirections.get(edgeKey) ?? { low: false, high: false };
          if (index === low) directions.low = true;
          else directions.high = true;
          selectedDirections.set(edgeKey, directions);
          recordEdgeDrafts.push({ left: index, right: other, rank: position });
        }
      },
    });
  }
  const recordUsageRun = await resolveTasks(core, provider, identityCard, recordTasks, {
    tokenBudget,
    ...(maxCostUSD === undefined ? {} : { maxCostUSD: Math.max(0, maxCostUSD - design1CostUSD) }),
    pricing,
    concurrency,
    maxTokens: decisionMaxTokens,
    maxValueChars: decisionMaxValueChars,
    promptStyle,
    codeHints,
    writeRepresentative,
  });
  failOnFatal(recordUsageRun);
  const recordRound = addUsageCost(core, providerKind, recordUsageRun.usage);
  const recordEdges: RecordMergeEdge[] = recordEdgeDrafts.map((draft) => {
    const low = draft.left < draft.right ? draft.left : draft.right;
    const high = draft.left < draft.right ? draft.right : draft.left;
    const directions = selectedDirections.get(`${low}:${high}`)!;
    return {
      left: draft.left,
      right: draft.right,
      rank: draft.rank,
      score: edgeScore.get(`${low}:${high}`)!,
      titleJaccard: tokenJaccard(
        contentRecords[draft.left]!.title,
        contentRecords[draft.right]!.title,
      ),
      mutual: directions.low && directions.high,
    };
  });
  const recordClusterList = partitionClusters(
    total,
    recordEdges.map((edge) => [edge.left, edge.right] as const),
  );
  const clusterOfRecord = new Int32Array(total);
  recordClusterList.forEach((cluster, clusterIndex) => {
    for (const member of cluster) clusterOfRecord[member] = clusterIndex;
  });

  // 3b. Record-round partition density, a reported diagnostic only. A dense
  // partition (few clusters per record) means the record round already merged
  // most records, but the density also drops when a corpus simply holds fewer
  // duplicates, so it cannot decide the entity round on its own (a 1,000-per-
  // side WDC Block slice has density 0.41 and the entity round still costs
  // 9.7 F1 points). The gate reads the key-based candidate coverage instead.
  const unitDensity = recordClusterList.length / total;

  // 4. DesignKeys: second hosted call over the record-round evidence. When the
  // entity round is disabled no key can ever be used, so the call is skipped
  // instead of spending tokens on a design that is thrown away.
  const designUsage: CallUsageTotals = emptyUsage();
  let blockingKeys: BlockingKeyDesignReading['blockingKeys'] = [];
  let ignoredBlockingKeys: BlockingKeyDesignReading['ignoredBlockingKeys'] = [];
  let evidenceCounts = {
    mergedPairs: 0,
    keptApartPairs: 0,
    randomRecords: 0,
    strata: 0,
  };
  let designResult: any;
  if (entityRoundRequested) {
    const evidence = buildBlockingEvidence(contentRecords, recordClusterList, edgeScore, {
      fields: designFields,
      designRecords,
      mergedPairCap: designMergedPairCap,
      seed,
    });
    designResult = (await withDesignRetry((attempt) =>
      core.designBlockingKeys(provider, {
        temperature: designRetryTemperature(attempt),
        records: evidence.randomRecords,
        mergedPairs: evidence.mergedPairs,
        keptApartPairs: evidence.keptApartPairs,
        seed: options.designSeed ?? seed,
        fields: designFields,
        maxTokens: designMaxTokens,
        maxValueChars: designMaxValueChars,
      }),
    )) as any;
    designUsage.calls = 1;
    addUsage(designUsage, designResult.usage);
    evidenceCounts = {
      mergedPairs: evidence.mergedPairs.length,
      keptApartPairs: evidence.keptApartPairs.length,
      randomRecords: evidence.randomRecords.length,
      strata: evidence.strata,
    };
    const returnedKeys = (
      designResult.blockingKeys as readonly {
        readonly field: string;
        readonly mode: string;
        readonly width?: number;
      }[]
    ).map((key) => ({
      field: key.field,
      mode: key.mode,
      ...(key.width === undefined ? {} : { width: key.width }),
    }));
    blockingKeys = returnedKeys.filter((key) => !BLOCKING_EXCLUDED_FIELDS.includes(key.field));
    ignoredBlockingKeys = returnedKeys.filter((key) =>
      BLOCKING_EXCLUDED_FIELDS.includes(key.field),
    );
  }
  const designCost = addUsageCost(core, providerKind, designUsage);
  const design: BlockingKeyDesignReading = {
    skipped: !entityRoundRequested,
    blockingKeys,
    ignoredBlockingKeys,
    selectedKeys: blockingKeys.length,
    mergedPairs: evidenceCounts.mergedPairs,
    keptApartPairs: evidenceCounts.keptApartPairs,
    randomRecords: evidenceCounts.randomRecords,
    strata: evidenceCounts.strata,
    promptTokens: designUsage.promptTokens,
    completionTokens: designUsage.completionTokens,
    cacheHitTokens: designUsage.cacheHitTokens,
    costUSD: designCost.costUSD,
    payloadCharacters: (designResult?.projection.payloadCharacters as number | undefined) ?? 0,
    replacedValues: (designResult?.pseudonymization.replacedValues as number | undefined) ?? 0,
    droppedDesignPairs: (designResult?.projection.droppedPairs as number | undefined) ?? 0,
    droppedDesignRecords: (designResult?.projection.droppedRecords as number | undefined) ?? 0,
    leakFree: true,
  };

  // 5. Entity round: representatives, selective keys, anchored decisions.
  const units = recordClusterList;
  const unitOf = clusterOfRecord;
  const deterministicRepresentative = (cluster: readonly number[]): Record<string, string> =>
    core.mergeRepresentative(cluster.map((member) => contentRecords[member]!)) as Record<
      string,
      string
    >;
  // Cluster fields bound what a model-written rep may contribute: the union of
  // the member records' attributes. Among the reps of a cluster the fullest
  // one wins (most attributes, then most characters; earlier member breaks ties).
  const modelRepresentative = (cluster: readonly number[]): Record<string, string> | undefined => {
    const fields = new Set<string>();
    for (const member of cluster) {
      for (const field of Object.keys(contentRecords[member]!)) fields.add(field);
    }
    let best: { record: Record<string, string>; fields: number; chars: number } | undefined;
    for (const member of cluster) {
      const candidate = recordRepresentatives.get(member);
      if (candidate === undefined) continue;
      const kept: Record<string, string> = {};
      for (const [field, value] of Object.entries(candidate)) {
        if (!fields.has(field)) continue;
        kept[field] = value;
      }
      const fieldCount = Object.keys(kept).length;
      if (fieldCount === 0) continue;
      let chars = 0;
      for (const value of Object.values(kept)) chars += value.length;
      if (
        best === undefined ||
        fieldCount > best.fields ||
        (fieldCount === best.fields && chars > best.chars)
      ) {
        best = { record: kept, fields: fieldCount, chars };
      }
    }
    return best?.record;
  };
  let modelWrittenRepresentatives = 0;
  let fallbackRepresentatives = 0;
  const representatives = units.map((cluster) => {
    if (writeRepresentative) {
      const written = modelRepresentative(cluster);
      if (written !== undefined) {
        modelWrittenRepresentatives += 1;
        return written;
      }
      fallbackRepresentatives += 1;
    }
    return deterministicRepresentative(cluster);
  });
  const representativeReading: RepresentativeReading = {
    policy: writeRepresentative ? 'model' : 'deterministic',
    modelWritten: modelWrittenRepresentatives,
    deterministicFallback: fallbackRepresentatives,
  };
  // Record-round blocker score per pair of units: the strongest BM25 score
  // among member pairs of that unit pair.
  const unitBlockerScore = new Map<string, number>();
  for (const [edgeKey, score] of edgeScore) {
    const separator = edgeKey.indexOf(':');
    const first = Number(edgeKey.slice(0, separator));
    const second = Number(edgeKey.slice(separator + 1));
    const firstUnit = clusterOfRecord[first]!;
    const secondUnit = clusterOfRecord[second]!;
    if (firstUnit === secondUnit) continue;
    const unitKey =
      firstUnit < secondUnit ? `${firstUnit}:${secondUnit}` : `${secondUnit}:${firstUnit}`;
    unitBlockerScore.set(unitKey, Math.max(unitBlockerScore.get(unitKey) ?? 0, score));
  }
  const policyForKeys = { blockingKeys };
  const unitKeys = representatives.map(
    (record) => core.blockingKeysFor(record, policyForKeys) as string[],
  );
  const keyHolders = new Map<string, number[]>();
  unitKeys.forEach((keys, unit) => {
    for (const key of new Set(keys)) {
      const holders = keyHolders.get(key);
      if (holders === undefined) keyHolders.set(key, [unit]);
      else holders.push(unit);
    }
  });
  let selectiveKeys = 0;
  let droppedKeys = 0;
  for (const holders of keyHolders.values()) {
    if (holders.length <= selectivity) selectiveKeys++;
    else droppedKeys++;
  }
  // 5b. Entity-round gate: the key-based candidate structure is the label-free
  // evidence. Candidate coverage (share of record-round units with at least
  // one shared-key candidate) measures whether the keys tie the partition
  // together; when only a minority of units has candidates the keys mostly
  // produce isolated, noisy lists and the entity round adds false pairs
  // (WDC Block small: coverage 0.63-0.80, entity round -1.6 to -8.2 F1; WDC
  // Products 80cc/50cc/20cc: coverage 0.90-0.91, entity round +2.2 to +4.2 F1).
  const unitCandidateLists = new Map<number, number[]>();
  const unitCandidateShared = new Map<number, Map<number, number>>();
  const unitCandidateBlockers = new Map<number, Map<number, number>>();
  if (entityRoundRequested) {
    for (let unit = 0; unit < units.length; unit++) {
      const shared = new Map<number, number>();
      for (const key of new Set(unitKeys[unit]!)) {
        // Every key of a unit was registered in keyHolders when the key map was built.
        const holders = keyHolders.get(key)!;
        if (holders.length > selectivity) continue;
        for (const other of holders) {
          if (other === unit) continue;
          shared.set(other, (shared.get(other) ?? 0) + 1);
        }
      }
      if (shared.size === 0) continue;
      const blockerScores = new Map<number, number>();
      for (const other of shared.keys()) {
        const unitKey = unit < other ? `${unit}:${other}` : `${other}:${unit}`;
        blockerScores.set(other, unitBlockerScore.get(unitKey) ?? 0);
      }
      unitCandidateLists.set(unit, rankUnitCandidates(shared, blockerScores, candidateCap));
      unitCandidateShared.set(unit, shared);
      unitCandidateBlockers.set(unit, blockerScores);
    }
  }
  const candidateCoverage = unitCandidateLists.size / units.length;
  const gateWouldSkip = candidateCoverage < ENTITY_GATE_MIN_CANDIDATE_COVERAGE;
  const gateSkipped = entityRoundRequested && entityRoundGate === 'auto' && gateWouldSkip;
  const entityRoundEnabled = entityRoundRequested && !gateSkipped;
  const entityRoundGateReading: EntityRoundGateReading = {
    mode: entityRoundGate,
    unitDensity,
    candidateCoverage,
    threshold: ENTITY_GATE_MIN_CANDIDATE_COVERAGE,
    wouldSkip: gateWouldSkip,
    skipped: gateSkipped,
  };
  const entityEdges: EntityMergeEdge[] = [];
  const entityTasks: DecisionTask[] = [];
  if (entityRoundEnabled) {
    for (const [unit, ranked] of unitCandidateLists) {
      const shared = unitCandidateShared.get(unit)!;
      const blockerScores = unitCandidateBlockers.get(unit)!;
      entityTasks.push({
        target: representatives[unit]!,
        candidates: ranked.map((other) => representatives[other]!),
        onSelected: (selected) => {
          for (const position of selected) {
            const other = ranked[position]!;
            entityEdges.push({
              left: unit,
              right: other,
              sharedKeys: shared.get(other)!,
              blockerScore: blockerScores.get(other)!,
              titleJaccard: tokenJaccard(
                representatives[unit]!.title,
                representatives[other]!.title,
              ),
            });
          }
        },
      });
    }
  }
  const spentBeforeEntity = design1CostUSD + recordRound.costUSD + designCost.costUSD;
  const entityUsageRun = await resolveTasks(core, provider, identityCard, entityTasks, {
    tokenBudget: Math.max(
      0,
      tokenBudget -
        recordUsageRun.usage.promptTokens -
        recordUsageRun.usage.completionTokens -
        designUsage.promptTokens -
        designUsage.completionTokens,
    ),
    ...(maxCostUSD === undefined
      ? {}
      : { maxCostUSD: Math.max(0, maxCostUSD - spentBeforeEntity) }),
    pricing,
    concurrency,
    maxTokens: decisionMaxTokens,
    maxValueChars: decisionMaxValueChars,
    promptStyle,
    codeHints,
  });
  failOnFatal(entityUsageRun);
  const entityRound = addUsageCost(core, providerKind, entityUsageRun.usage);
  const finalUnitSet = new DisjointSet(units.length);
  for (const edge of entityEdges) finalUnitSet.union(edge.left, edge.right);
  const finalOfRecord = new Int32Array(total);
  for (let index = 0; index < total; index++) {
    finalOfRecord[index] = finalUnitSet.find(unitOf[index]!);
  }
  const clustersAfterRecordRound = recordClusterList.length;
  const clustersAfterEntityRound = new Set(finalOfRecord).size;

  // 6. Evaluation on the official labelled pairs + reach.
  const evaluatedPairs: { left: number; right: number; positive: boolean }[] = [];
  let skippedPairs = 0;
  for (const pair of labelledPairs) {
    const leftIndex = corpusByKey.get(`A:${pair.leftId}`);
    const rightIndex = corpusByKey.get(`B:${pair.rightId}`);
    if (leftIndex === undefined || rightIndex === undefined) {
      skippedPairs++;
      continue;
    }
    evaluatedPairs.push({ left: leftIndex, right: rightIndex, positive: pair.positive });
  }
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let reachRecordRoundHits = 0;
  let reachEntityRoundHits = 0;
  let reachHits = 0;
  let positives = 0;
  for (const pair of evaluatedPairs) {
    const predicted = finalOfRecord[pair.left] === finalOfRecord[pair.right];
    if (pair.positive) {
      positives++;
      if (predicted) tp++;
      else fn++;
    } else if (predicted) fp++;
    else tn++;
    if (!pair.positive) continue;
    const recordReach =
      recordCandidates[pair.left]!.includes(pair.right) ||
      recordCandidates[pair.right]!.includes(pair.left);
    const leftUnit = unitOf[pair.left]!;
    const rightUnit = unitOf[pair.right]!;
    const entityReach =
      leftUnit === rightUnit ||
      (unitCandidateLists.get(leftUnit)?.includes(rightUnit) ?? false) ||
      (unitCandidateLists.get(rightUnit)?.includes(leftUnit) ?? false);
    if (recordReach) reachRecordRoundHits++;
    if (entityReach) reachEntityRoundHits++;
    if (recordReach || entityReach) reachHits++;
  }
  // Same pairs scored on the record-round partition alone: the entity round is
  // the only difference between this reading and the final evaluation.
  const evaluationAfterRecordRound = partitionConfusion(
    evaluatedPairs,
    (left, right) => clusterOfRecord[left] === clusterOfRecord[right],
  );
  const recordMergeGates = recordRoundEnabled
    ? evaluateRecordMergeGates(
        total,
        recordEdges,
        evaluatedPairs,
        recordMergeGateRules(recordEdges),
      )
    : [];
  const entityMergeGates = entityRoundEnabled
    ? evaluateEntityMergeGates(
        units.length,
        unitOf,
        entityEdges,
        evaluatedPairs,
        entityMergeGateRules(entityEdges),
      )
    : [];
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = positives === 0 ? 0 : tp / positives;
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  const accuracy = evaluatedPairs.length === 0 ? 0 : (tp + tn) / evaluatedPairs.length;
  const evaluation: RoundsEvaluationReading = {
    pairs: evaluatedPairs.length,
    skippedPairs,
    positives,
    tp,
    fp,
    fn,
    tn,
    precision,
    recall,
    f1,
    accuracy,
    reach: positives === 0 ? 0 : reachHits / positives,
    reachHits,
    reachRecordRound: positives === 0 ? 0 : reachRecordRoundHits / positives,
    reachRecordRoundHits,
    reachEntityRound: positives === 0 ? 0 : reachEntityRoundHits / positives,
    reachEntityRoundHits,
  };
  let base: PairwiseBoardReading | undefined;
  if (evaluatedPairs.length > 0) {
    base = await scorePairwisePairs(
      evaluatedPairs.map((pair) => ({
        left: contentRecords[pair.left]!,
        right: contentRecords[pair.right]!,
        positive: pair.positive,
      })),
      { randomPairs: Math.min(5000, evaluatedPairs.length * left.length) },
    );
  }
  const totalUsage = emptyUsage();
  for (const usage of [
    {
      promptTokens: rulePolicy.usage.promptTokens,
      completionTokens: rulePolicy.usage.completionTokens,
      cacheHitTokens: rulePolicy.usage.cacheHitTokens,
    },
    {
      promptTokens: recordUsageRun.usage.promptTokens,
      completionTokens: recordUsageRun.usage.completionTokens,
      cacheHitTokens: recordUsageRun.usage.cacheHitTokens,
    },
    {
      promptTokens: designUsage.promptTokens,
      completionTokens: designUsage.completionTokens,
      cacheHitTokens: designUsage.cacheHitTokens,
    },
    {
      promptTokens: entityUsageRun.usage.promptTokens,
      completionTokens: entityUsageRun.usage.completionTokens,
      cacheHitTokens: entityUsageRun.usage.cacheHitTokens,
    },
  ]) {
    addUsage(totalUsage, usage);
  }
  const totalCost = design1CostUSD + recordRound.costUSD + design.costUSD + entityRound.costUSD;
  const recordPairs = edgeScore.size;
  const reading: BlueprintRoundsReading = {
    provider: providerKind,
    model,
    identityCard,
    corpusRecords: total,
    leftRecords: leftPositions.length,
    rightRecords: rightPositions.length,
    recordsPerSide: options.recordsPerSide ?? Math.max(left.length, right.length),
    neighbourK,
    candidateCap,
    selectivity,
    anchoredPrompt: {
      style: promptStyle,
      codeHints,
      maxValueChars: decisionMaxValueChars,
      cardStyle,
    },
    pairDedupe,
    representative: representativeReading,
    entityRoundGate: entityRoundGateReading,
    recordRound: {
      ...recordRound.reading,
      lists: recordTasks.length,
      candidatePairs: recordPairs,
      merges: total - clustersAfterRecordRound,
      units: clustersAfterRecordRound,
    },
    design,
    entityRound: {
      ...entityRound.reading,
      lists: entityTasks.length,
      candidatePairs: [...unitCandidateLists.values()].reduce((sum, list) => sum + list.length, 0),
      merges: units.length - clustersAfterEntityRound,
      units: units.length,
      selectiveKeys,
      droppedKeys,
      mergedUnits: units.length - clustersAfterEntityRound,
    },
    clustersAfterRecordRound,
    clustersAfterEntityRound,
    evaluation,
    evaluationAfterRecordRound,
    recordMergeGates,
    entityMergeGates,
    base: {
      bestF1: base?.bestF1 ?? 0,
      bestPrecision: base?.bestPrecision ?? 0,
      bestRecall: base?.bestRecall ?? 0,
      f1AtHalf: base?.f1AtHalf ?? 0,
      precisionAtHalf: base?.precisionAtHalf ?? 0,
      recallAtHalf: base?.recallAtHalf ?? 0,
      comparisons: base?.comparisons ?? [],
    },
    promptTokens: totalUsage.promptTokens,
    completionTokens: totalUsage.completionTokens,
    cacheHitTokens: totalUsage.cacheHitTokens,
    costUSD: totalCost,
    design1CostUSD,
    stoppedForBudget:
      recordUsageRun.usage.stoppedForBudget || entityUsageRun.usage.stoppedForBudget,
    dataset,
    generatedAt,
    wallMs: performance.now() - started,
  };
  return { reading, clusterOf: Array.from(finalOfRecord) };
}

/** Human label of a board, used for report titles. */
export function roundsDatasetLabel(dataset: RoundsDatasetKind): string {
  switch (dataset) {
    case 'wdc-products':
      return 'WDC Products';
    case 'wdc-products-50cc':
      return 'WDC Products 50cc';
    case 'wdc-products-20cc':
      return 'WDC Products 20cc';
    case 'wdc-products-multi':
      return 'WDC Products multi-class';
    case 'wdc-block-m':
      return 'WDC Block medium';
    case 'wdc-products-80cc-unseen':
      return 'WDC Products 80cc/unseen';
    case 'wdc-products-80cc-halfseen':
      return 'WDC Products 80cc/half-seen';
    case 'wdc-products-50cc-halfseen':
      return 'WDC Products 50cc/half-seen';
    case 'wdc-products-20cc-halfseen':
      return 'WDC Products 20cc/half-seen';
    case 'wdc-products-50cc-unseen':
      return 'WDC Products 50cc/unseen';
    case 'wdc-products-20cc-unseen':
      return 'WDC Products 20cc/unseen';
    case 'billiger-de':
      return 'Billiger.de Products (de, 80cc/050un)';
    case 'billiger-de-20cc':
      return 'Billiger.de Products (de, 20cc/050un)';
    case 'billiger-de-50cc':
      return 'Billiger.de Products (de, 50cc/050un)';
    case 'billiger-de-unseen':
      return 'Billiger.de Products (de, 80cc/100un)';
    case 'billiger-de-en-unseen':
      return 'Billiger.de Products (en, 80cc/100un)';
    case 'billiger-de-valid':
      return 'Billiger.de Products (de, validation 80cc/000un)';
    case 'billiger-de-cross-deen':
      return 'Billiger.de Products (cross de-en, 80cc/050un)';
    case 'billiger-de-cross-ende':
      return 'Billiger.de Products (cross en-de, 80cc/050un)';
    case 'billiger-de-cross-enen':
      return 'Billiger.de Products (cross en-en, 80cc/050un)';
    case 'billiger-de-cross-random':
      return 'Billiger.de Products (cross random, 80cc/050un)';
    default:
      return 'WDC Block small';
  }
}

/** Render the two-round execution reading as Markdown. */
export function renderBlueprintRoundsMarkdown(reading: BlueprintRoundsReading): string {
  const lines: string[] = [];
  lines.push(`# Blueprint execution rounds — ${roundsDatasetLabel(reading.dataset)}`);
  lines.push('');
  lines.push(
    `Identity card (DesignRules, one hosted call over ${Math.min(reading.corpusRecords, 400)} pseudonymized records, $${reading.design1CostUSD.toFixed(6)}): ${reading.identityCard}`,
  );
  lines.push('');
  lines.push(
    `Corpus: ${reading.corpusRecords.toLocaleString('en-US')} records (${reading.leftRecords.toLocaleString('en-US')} left × ${reading.rightRecords.toLocaleString('en-US')} right, annotation columns excluded); ` +
      `BM25 k=${reading.neighbourK} mutual-neighbour lists, candidate cap ${reading.candidateCap}, selectivity s=${reading.selectivity}; ` +
      `provider ${reading.provider}/${reading.model}.`,
  );
  lines.push('');
  lines.push(
    '| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |',
  );
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  lines.push(
    `| Record round | ${reading.recordRound.calls.toLocaleString('en-US')} | ${reading.recordRound.parsed.toLocaleString('en-US')} | ${reading.recordRound.failed} | ${reading.recordRound.promptTokens.toLocaleString('en-US')} | ${reading.recordRound.completionTokens.toLocaleString('en-US')} | ${reading.recordRound.cacheHitTokens.toLocaleString('en-US')} | $${reading.recordRound.costUSD.toFixed(6)} |`,
  );
  lines.push(
    `| DesignKeys | 1 | — | — | ${reading.design.promptTokens.toLocaleString('en-US')} | ${reading.design.completionTokens.toLocaleString('en-US')} | ${reading.design.cacheHitTokens.toLocaleString('en-US')} | $${reading.design.costUSD.toFixed(6)} |`,
  );
  lines.push(
    `| Entity round | ${reading.entityRound.calls.toLocaleString('en-US')} | ${reading.entityRound.parsed.toLocaleString('en-US')} | ${reading.entityRound.failed} | ${reading.entityRound.promptTokens.toLocaleString('en-US')} | ${reading.entityRound.completionTokens.toLocaleString('en-US')} | ${reading.entityRound.cacheHitTokens.toLocaleString('en-US')} | $${reading.entityRound.costUSD.toFixed(6)} |`,
  );
  lines.push(
    `| **Total** | ${(reading.recordRound.calls + reading.entityRound.calls + 2).toLocaleString('en-US')} | — | — | ${reading.promptTokens.toLocaleString('en-US')} | ${reading.completionTokens.toLocaleString('en-US')} | ${reading.cacheHitTokens.toLocaleString('en-US')} | **$${reading.costUSD.toFixed(6)}** |`,
  );
  lines.push('');
  lines.push(
    `Record round: ${reading.recordRound.lists.toLocaleString('en-US')} non-empty lists over ${reading.recordRound.candidatePairs.toLocaleString('en-US')} distinct BM25 pairs; ` +
      `${reading.recordRound.merges.toLocaleString('en-US')} merge(s) → ${reading.clustersAfterRecordRound.toLocaleString('en-US')} clusters.`,
  );
  lines.push('');
  lines.push(
    `Entity-round gate: ${reading.entityRoundGate.mode} — candidate coverage ${reading.entityRoundGate.candidateCoverage.toFixed(4)} ` +
      `(threshold ${reading.entityRoundGate.threshold.toFixed(4)}), record-round unit density ${reading.entityRoundGate.unitDensity.toFixed(4)}; ` +
      (reading.entityRoundGate.mode === 'auto'
        ? reading.entityRoundGate.skipped
          ? 'entity round skipped.'
          : 'entity round kept.'
        : `auto would ${reading.entityRoundGate.wouldSkip ? 'skip' : 'keep'} the entity round.`),
  );
  lines.push('');
  if (reading.design.skipped) {
    lines.push('DesignKeys skipped: the entity round is disabled (no hosted call, zero tokens).');
  } else {
    const evidenceLine =
      `DesignKeys evidence: ${reading.design.mergedPairs} merged-cluster pair(s) across ${reading.design.strata} differing-field strata, ` +
      `${reading.design.keptApartPairs} kept-apart pair(s), ${reading.design.randomRecords} random record(s); ` +
      `${reading.design.replacedValues.toLocaleString('en-US')} values replaced, payload ${reading.design.payloadCharacters.toLocaleString('en-US')} characters, ` +
      `dropped ${reading.design.droppedDesignPairs} pair(s) / ${reading.design.droppedDesignRecords} record(s) for the budget.`;
    lines.push(evidenceLine);
    lines.push('');
    if (reading.design.blockingKeys.length === 0) {
      lines.push('DesignKeys returned no blocking keys; the entity round yields no candidates.');
    } else {
      lines.push('| # | Field | Mode | Width |');
      lines.push('| ---: | --- | --- | ---: |');
      reading.design.blockingKeys.forEach((key, index) => {
        lines.push(
          `| ${index + 1} | \`${key.field}\` | ${key.mode} | ${key.width === undefined ? '—' : String(key.width)} |`,
        );
      });
    }
    if (reading.design.ignoredBlockingKeys.length > 0) {
      lines.push('');
      lines.push(
        `Ignored keys on excluded annotation fields (never executed): ${reading.design.ignoredBlockingKeys
          .map((key) => `${key.field}:${key.mode}`)
          .join(', ')}.`,
      );
    }
  }
  lines.push('');
  if (reading.entityRoundGate.skipped) {
    lines.push(
      `Entity round skipped by the gate: ${reading.entityRound.units.toLocaleString('en-US')} units → ` +
        `${reading.clustersAfterEntityRound.toLocaleString('en-US')} final clusters (the record-round partition stands).`,
    );
  } else {
    lines.push(
      `Entity round: ${reading.entityRound.units.toLocaleString('en-US')} units, ${reading.entityRound.selectiveKeys} selective key(s) ` +
        `(dropped ${reading.entityRound.droppedKeys} above s=${reading.selectivity}), ${reading.entityRound.lists.toLocaleString('en-US')} non-empty candidate lists over ` +
        `${reading.entityRound.candidatePairs.toLocaleString('en-US')} unit pairs; ${reading.entityRound.mergedUnits.toLocaleString('en-US')} unit merge(s) → ` +
        `${reading.clustersAfterEntityRound.toLocaleString('en-US')} final clusters.`,
    );
  }
  lines.push('');
  lines.push(
    '| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  );
  lines.push(
    `| Zero-token Fellegi–Sunter base (best cut) | ${reading.evaluation.pairs.toLocaleString('en-US')} | ${reading.base.bestPrecision.toFixed(4)} | ${reading.base.bestRecall.toFixed(4)} | ${reading.base.bestF1.toFixed(4)} | — | — | $0 |`,
  );
  lines.push(
    `| Zero-token base at fixed 0.5 cut | ${reading.evaluation.pairs.toLocaleString('en-US')} | ${reading.base.precisionAtHalf.toFixed(4)} | ${reading.base.recallAtHalf.toFixed(4)} | ${reading.base.f1AtHalf.toFixed(4)} | — | — | $0 |`,
  );
  lines.push(
    `| Blueprint record round only (entity round disabled) | ${reading.evaluation.pairs.toLocaleString('en-US')} | ${reading.evaluationAfterRecordRound.precision.toFixed(4)} | ${reading.evaluationAfterRecordRound.recall.toFixed(4)} | ${reading.evaluationAfterRecordRound.f1.toFixed(4)} | ${reading.evaluationAfterRecordRound.accuracy.toFixed(4)} | — | same run |`,
  );
  lines.push(
    `| **Blueprint two-round execution** | ${reading.evaluation.pairs.toLocaleString('en-US')} | **${reading.evaluation.precision.toFixed(4)}** | **${reading.evaluation.recall.toFixed(4)}** | **${reading.evaluation.f1.toFixed(4)}** | ${reading.evaluation.accuracy.toFixed(4)} | ${reading.evaluation.reach.toFixed(4)} (${reading.evaluation.reachHits}/${reading.evaluation.positives}) | $${reading.costUSD.toFixed(6)} |`,
  );
  lines.push('');
  lines.push(
    `Evaluation: ${reading.evaluation.pairs.toLocaleString('en-US')} official labelled pairs (${reading.evaluation.positives} positives; ${reading.evaluation.skippedPairs} skipped outside the corpus); ` +
      `TP ${reading.evaluation.tp}, FP ${reading.evaluation.fp}, FN ${reading.evaluation.fn}, TN ${reading.evaluation.tn}. ` +
      `Reach: record round ${reading.evaluation.reachRecordRound.toFixed(4)} (${reading.evaluation.reachRecordRoundHits}/${reading.evaluation.positives}), ` +
      `entity round ${reading.evaluation.reachEntityRound.toFixed(4)} (${reading.evaluation.reachEntityRoundHits}/${reading.evaluation.positives}), ` +
      `combined ${reading.evaluation.reach.toFixed(4)}.`,
  );
  lines.push('');
  lines.push(
    `Protocol notes: anchored decisions return a candidate subset applied locally; ` +
      (reading.representative.policy === 'model'
        ? `entity-round representatives are model-written (${reading.representative.modelWritten} model-written, ${reading.representative.deterministicFallback} deterministic fallback); `
        : 'representatives are the deterministic longest-value merge of each cluster; ') +
      `anchored prompt ${reading.anchoredPrompt.style} style with ${reading.anchoredPrompt.codeHints ? 'code signatures' : 'no code signatures'} and a ${reading.anchoredPrompt.maxValueChars}-character value cap; ` +
      `identity card ${reading.anchoredPrompt.cardStyle} style; ` +
      `record-round pair dedupe ${reading.pairDedupe ? 'on (each unordered pair decided once)' : 'off (each list decided independently)'}; ` +
      `entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: ${reading.stoppedForBudget ? 'yes' : 'no'}; ` +
      `generated at ${reading.generatedAt}; wall time ${(reading.wallMs / 1000).toFixed(1)} s.`,
  );
  lines.push('');
  if (reading.recordMergeGates.length > 0) {
    lines.push(
      '**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**',
    );
    lines.push('');
    lines.push('| Gate | Accepted edges | Clusters | Precision | Recall | F1 |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
    for (const gate of reading.recordMergeGates) {
      lines.push(
        `| ${gate.name} | ${gate.acceptedEdges} | ${gate.clusters} | ${gate.precision.toFixed(4)} | ${gate.recall.toFixed(4)} | ${gate.f1.toFixed(4)} |`,
      );
    }
    lines.push('');
  }
  if (reading.entityMergeGates.length > 0) {
    lines.push(
      '**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**',
    );
    lines.push('');
    lines.push('| Gate | Accepted edges | Clusters | Precision | Recall | F1 |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
    for (const gate of reading.entityMergeGates) {
      lines.push(
        `| ${gate.name} | ${gate.acceptedEdges} | ${gate.clusters} | ${gate.precision.toFixed(4)} | ${gate.recall.toFixed(4)} | ${gate.f1.toFixed(4)} |`,
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}
