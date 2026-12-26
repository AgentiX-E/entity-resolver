// Top-k retrieval blocking.
//
// A `topk` pass scores every pair of records that share at least one token
// and keeps the best `topK` neighbours of each record. Unlike a `token` pass,
// tokens are never dropped for being common: the per-record cap bounds the
// candidate count, so a ubiquitous word ("apple") or a shared capacity ("16")
// can still support a candidate that a document-frequency ceiling would have
// deleted.
//
// Two ranking functions are supported over the same token keys the `token`
// pass emits, so both blocking backends — in-memory and SQL — see one token
// definition:
//
// - `cosine` (default): idf-weighted cosine over each record's distinct keys.
// - `bm25`: Okapi BM25. A key is a set member, so the term frequency is one
//   and the document side reduces to a length normalisation over the key
//   count (`k1 * (1 - b + b * dl / avgdl) + 1`) with the smoothed Robertson-
//   Spärck Jones idf `ln(1 + (N - df + 0.5) / (df + 0.5))`.
//
// Reference: the ranked-retrieval blocking family (BM25 blocking, Brinkmann,
// Shraga and Bizer 2024).

import { BlockingError } from '../errors/hierarchy.js';
import type { CandidatePair, TopKScoring } from './types.js';
import { DEFAULT_BM25_B, DEFAULT_BM25_K1, DEFAULT_TOP_K } from './types.js';

/** A record's distinct token keys, in a stable order. */
type KeyRows = readonly (readonly string[])[];

/**
 * Second-stage rerank options of a `topk` pass.
 *
 * The pass keeps `pool` neighbours per record by its lexical score, then fuses
 * that ranking with `similarity` by reciprocal rank fusion and keeps `topK`.
 */
export interface TopKRerankOptions {
  /** First-stage neighbours kept per record before the rerank (>= topK). */
  readonly pool: number;
  /** Reciprocal-rank-fusion constant (> 0). */
  readonly rrfK: number;
  /** Similarity in [-1, 1] between a left and a right pool member. */
  readonly similarity: (left: number, right: number) => number;
}

/** Ranking options of a `topk` pass, shared by both candidate rules. */
export interface TopKRankingOptions {
  readonly scoring?: TopKScoring | undefined;
  readonly k1?: number | undefined;
  readonly b?: number | undefined;
  readonly rerank?: TopKRerankOptions | undefined;
}

interface Ranking {
  readonly bm25: boolean;
  readonly k1: number;
  readonly b: number;
}

function resolveRanking(options: TopKRankingOptions): Ranking {
  if (options.scoring !== 'bm25') {
    return { bm25: false, k1: DEFAULT_BM25_K1, b: DEFAULT_BM25_B };
  }
  const k1 = options.k1 ?? DEFAULT_BM25_K1;
  const b = options.b ?? DEFAULT_BM25_B;
  if (!(Number.isFinite(k1) && k1 >= 0)) {
    throw new BlockingError(`BM25 k1 must be a finite number >= 0 (got ${String(options.k1)}).`);
  }
  if (!(b >= 0 && b <= 1)) {
    throw new BlockingError(`BM25 b must be within [0, 1] (got ${String(options.b)}).`);
  }
  return { bm25: true, k1, b };
}

function distinctKeys(rows: KeyRows): string[][] {
  return rows.map((keys) => [...new Set(keys)]);
}

function documentFrequency(rows: readonly string[][]): Map<string, number> {
  const df = new Map<string, number>();
  for (const keys of rows) {
    for (const key of keys) df.set(key, (df.get(key) ?? 0) + 1);
  }
  return df;
}

/**
 * Weight of a token that occurs in `df` of `total` records.
 *
 * Cosine uses `ln(total / df)`: a token carried by every record carries no
 * evidence and scores 0, and the cosine expression guards the zero-norm case.
 * BM25 uses the smoothed Robertson-Spärck Jones idf, which stays positive for
 * every token and keeps a shared ubiquitous token a weak but nonzero signal.
 */
function tokenWeight(total: number, df: number, ranking: Ranking): number {
  return ranking.bm25 ? Math.log(1 + (total - df + 0.5) / (df + 0.5)) : Math.log(total / df);
}

/**
 * Mean key count of the non-empty records of a pool.
 *
 * Records with no keys are absent from the postings and can never be a
 * neighbour; including them in the average would shrink `avgdl` and make the
 * length penalty depend on how many empty records the corpus happens to hold.
 * An all-empty pool never reaches the scorer, so the `1` fallback only keeps
 * the arithmetic well defined.
 */
function averageLength(rows: readonly string[][]): number {
  let keys = 0;
  let docs = 0;
  for (const row of rows) {
    if (row.length > 0) {
      keys += row.length;
      docs++;
    }
  }
  return docs > 0 ? keys / docs : 1;
}

/**
 * Score precision used for ordering, matching `round(score, 6)` in SQL.
 *
 * Both backends add the same idf weights in a different order, so two records
 * that tie exactly can differ in the last bit. Rounding the score before the
 * comparison collapses that arithmetic noise and lets the `right_id` tie-break
 * decide identically in memory and in SQL.
 */
const SCORE_PRECISION = 1e6;

function roundScore(value: number): number {
  return Math.round(value * SCORE_PRECISION) / SCORE_PRECISION;
}

/** True when `a` ranks behind `b`: lower rounded score, or the larger id on a tie. */
function isWorse(a: number, b: number, rounded: Float64Array): boolean {
  const sa = rounded[a]!;
  const sb = rounded[b]!;
  return sa < sb || (sa === sb && a > b);
}

/**
 * Keep the best `limit` entries of `items` in its first `limit` positions.
 *
 * A bounded pool keeps the selection linear in the number of touched records
 * instead of sorting the whole candidate neighbourhood (`O(touched log
 * touched)` with a comparator that re-rounded both scores on every call),
 * which is the difference between seconds and tens of minutes when blocking
 * millions of offers. The kept entries are unordered: both callers consume
 * them as a set (a pair list sorted at the end, or a pair set), so only the
 * membership of the top `limit` matters. The heap root is the worst kept
 * entry, the rounded scores are read once, and the same total order (rounded
 * score desc, then lower id) decides every boundary as the full sort did.
 */
function selectTopK(items: number[], limit: number, rounded: Float64Array): void {
  const size = items.length;
  if (limit >= size) {
    items.sort((a, b) => rounded[b]! - rounded[a]! || a - b);
    return;
  }
  for (let i = 1; i < limit; i++) {
    let child = i;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (!isWorse(items[child]!, items[parent]!, rounded)) break;
      const parentValue = items[parent]!;
      items[parent] = items[child]!;
      items[child] = parentValue;
      child = parent;
    }
  }
  for (let i = limit; i < size; i++) {
    const candidate = items[i]!;
    if (!isWorse(items[0]!, candidate, rounded)) continue;
    items[i] = items[0]!;
    items[0] = candidate;
    let parent = 0;
    for (;;) {
      const left = parent * 2 + 1;
      if (left >= limit) break;
      const right = left + 1;
      let worseChild = left;
      if (right < limit && isWorse(items[right]!, items[left]!, rounded)) worseChild = right;
      if (!isWorse(items[worseChild]!, items[parent]!, rounded)) break;
      const parentValue = items[parent]!;
      items[parent] = items[worseChild]!;
      items[worseChild] = parentValue;
      parent = worseChild;
    }
  }
}

/**
 * Fuse a wider lexical pool with embedding similarity and keep `limit`.
 *
 * Both rankings are total and deterministic (lexical score desc then lower id;
 * similarity desc then lower id), and reciprocal rank fusion
 * `1 / (rrfK + rank)` with one-based ranks fuses them without a learned weight
 * (Cormack, Clarke and Büttcher, 2009). A pair ranked first by either ranking
 * stays near the top of the fused order, which is exactly what recovers a
 * paraphrased neighbour the lexical ranking placed just below the cut.
 */
function selectReranked(
  pool: readonly number[],
  limit: number,
  rounded: Float64Array,
  rrfK: number,
  similarity: (index: number) => number,
): number[] {
  const lexical = [...pool].sort((a, b) => rounded[b]! - rounded[a]! || a - b);
  const lexicalRank = new Map<number, number>();
  lexical.forEach((index, rank) => lexicalRank.set(index, rank + 1));
  const semantic = pool
    .map((index) => ({ index, score: similarity(index) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const semanticRank = new Map<number, number>();
  semantic.forEach((entry, rank) => semanticRank.set(entry.index, rank + 1));
  const fused = pool
    .map((index) => ({
      index,
      score: 1 / (rrfK + lexicalRank.get(index)!) + 1 / (rrfK + semanticRank.get(index)!),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return fused.slice(0, limit).map((entry) => entry.index);
}

/**
 * Cross-pool top-k blocking: the best `k` right records for each left record.
 *
 * Idf is computed over the combined corpus so a token that is common on one
 * side only is still down-weighted, and the cosine normalises by each
 * record's own idf norm so a long title does not outrank a short exact match.
 * BM25 replaces the symmetric cosine normalisation with its document-length
 * penalty over the indexed side's mean key count.
 */
export function topKLinkagePairs(
  leftKeys: KeyRows,
  rightKeys: KeyRows,
  k: number = DEFAULT_TOP_K,
  rankingOptions: TopKRankingOptions = {},
): CandidatePair[] {
  const limit = Math.floor(k);
  if (limit <= 0) return [];
  const ranking = resolveRanking(rankingOptions);
  const left = distinctKeys(leftKeys);
  const right = distinctKeys(rightKeys);
  if (left.length === 0 || right.length === 0) return [];
  const total = left.length + right.length;
  const weight = new Map<string, number>();
  for (const [key, count] of documentFrequency([...left, ...right])) {
    weight.set(key, tokenWeight(total, count, ranking));
  }

  const postings = new Map<string, number[]>();
  const rightNorm = new Float64Array(right.length);
  right.forEach((keys, j) => {
    let norm = 0;
    for (const key of keys) {
      const w = weight.get(key)!;
      norm += w;
      const posting = postings.get(key);
      if (posting === undefined) postings.set(key, [j]);
      else posting.push(j);
    }
    rightNorm[j] = norm;
  });
  const avgdl = averageLength(right);

  const scores = new Float64Array(right.length);
  const rounded = new Float64Array(right.length);
  const seen = new Uint8Array(right.length);
  const touched: number[] = [];
  const pairs: CandidatePair[] = [];
  const rerank = rankingOptions.rerank;
  const poolLimit = rerank === undefined ? limit : Math.max(limit, Math.floor(rerank.pool));

  left.forEach((keys, i) => {
    touched.length = 0;
    let leftNorm = 0;
    for (const key of keys) {
      const w = weight.get(key)!;
      leftNorm += w;
      const posting = postings.get(key);
      if (posting === undefined) continue;
      for (const j of posting) {
        if (seen[j] === 0) {
          seen[j] = 1;
          touched.push(j);
          scores[j] = 0;
        }
        scores[j]! += w;
      }
    }
    for (const j of touched) {
      if (ranking.bm25) {
        const norm = ranking.k1 * (1 - ranking.b + (ranking.b * right[j]!.length) / avgdl) + 1;
        scores[j] = (scores[j]! * (ranking.k1 + 1)) / norm;
      } else {
        const denominator =
          leftNorm > 0 && rightNorm[j]! > 0 ? Math.sqrt(leftNorm * rightNorm[j]!) : 0;
        scores[j] = denominator > 0 ? scores[j]! / denominator : 0;
      }
      rounded[j] = roundScore(scores[j]);
    }
    selectTopK(touched, poolLimit, rounded);
    const kept = Math.min(poolLimit, touched.length);
    if (rerank !== undefined && kept > limit) {
      const chosen = selectReranked(touched.slice(0, kept), limit, rounded, rerank.rrfK, (j) =>
        rerank.similarity(i, j),
      );
      for (const j of chosen) pairs.push({ leftId: i, rightId: j });
    } else {
      for (let n = 0; n < kept; n++) pairs.push({ leftId: i, rightId: touched[n]! });
    }
    for (const j of touched) seen[j] = 0;
  });

  pairs.sort((a, b) => a.leftId - b.leftId || a.rightId - b.rightId);
  return pairs;
}

/**
 * Single-pool top-k blocking: the undirected union of every record's best `k`
 * neighbours, emitted once per pair with the smaller id on the left.
 *
 * The union matters: a pair can be in one record's top-k and not the other's,
 * and keeping it from either direction recovers it at the cost of at most the
 * symmetric closure of the neighbour lists. The SQL backend runs the identical
 * directed top-k and folds the orientation the same way.
 */
export function topKDedupePairs(
  keysRows: KeyRows,
  k: number = DEFAULT_TOP_K,
  rankingOptions: TopKRankingOptions = {},
): CandidatePair[] {
  const limit = Math.floor(k);
  if (limit <= 0) return [];
  const ranking = resolveRanking(rankingOptions);
  const rows = distinctKeys(keysRows);
  const total = rows.length;
  if (total < 2) return [];
  const weight = new Map<string, number>();
  for (const [key, count] of documentFrequency(rows)) {
    weight.set(key, tokenWeight(total, count, ranking));
  }

  const postings = new Map<string, number[]>();
  const norm = new Float64Array(total);
  rows.forEach((keys, i) => {
    let sum = 0;
    for (const key of keys) {
      const w = weight.get(key)!;
      sum += w;
      const posting = postings.get(key);
      if (posting === undefined) postings.set(key, [i]);
      else posting.push(i);
    }
    norm[i] = sum;
  });
  const avgdl = averageLength(rows);

  const scores = new Float64Array(total);
  const rounded = new Float64Array(total);
  const seen = new Uint8Array(total);
  const touched: number[] = [];
  const pairs = new Set<string>();
  const rerank = rankingOptions.rerank;
  const poolLimit = rerank === undefined ? limit : Math.max(limit, Math.floor(rerank.pool));

  rows.forEach((keys, i) => {
    touched.length = 0;
    for (const key of keys) {
      // Every key of a record was indexed into `postings` above, so the entry
      // exists; a guard here would be a branch nothing can reach.
      const posting = postings.get(key)!;
      const w = weight.get(key)!;
      for (const j of posting) {
        if (j === i) continue;
        if (seen[j] === 0) {
          seen[j] = 1;
          touched.push(j);
          scores[j] = 0;
        }
        scores[j]! += w;
      }
    }
    for (const j of touched) {
      if (ranking.bm25) {
        const dl = rows[j]!.length;
        const factor = ranking.k1 * (1 - ranking.b + (ranking.b * dl) / avgdl) + 1;
        scores[j] = (scores[j]! * (ranking.k1 + 1)) / factor;
      } else {
        const denominator = norm[i]! > 0 && norm[j]! > 0 ? Math.sqrt(norm[i]! * norm[j]!) : 0;
        scores[j] = denominator > 0 ? scores[j]! / denominator : 0;
      }
      rounded[j] = roundScore(scores[j]);
    }
    selectTopK(touched, poolLimit, rounded);
    const kept = Math.min(poolLimit, touched.length);
    const keptIds =
      rerank !== undefined && kept > limit
        ? selectReranked(touched.slice(0, kept), limit, rounded, rerank.rrfK, (j) =>
            rerank.similarity(i, j),
          )
        : touched.slice(0, kept);
    for (const j of keptIds) pairs.add(`${Math.min(i, j)}:${Math.max(i, j)}`);
    for (const j of touched) seen[j] = 0;
  });

  const out: CandidatePair[] = [];
  for (const pair of pairs) {
    const [leftId, rightId] = pair.split(':');
    out.push({ leftId: Number(leftId), rightId: Number(rightId) });
  }
  out.sort((a, b) => a.leftId - b.leftId || a.rightId - b.rightId);
  return out;
}
