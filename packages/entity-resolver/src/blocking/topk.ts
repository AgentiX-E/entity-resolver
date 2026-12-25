// Top-k retrieval blocking.
//
// A `topk` pass scores every pair of records that share at least one token
// with the idf-weighted cosine over the pass's token set and keeps the best
// `topK` neighbours of each record. Unlike a `token` pass, tokens are never
// dropped for being common: the per-record cap bounds the candidate count, so
// a ubiquitous word ("apple") or a shared capacity ("16") can still support a
// candidate that a document-frequency ceiling would have deleted.
//
// Reference: the ranked-retrieval blocking family (BM25 blocking, Brinkmann,
// Shraga and Bizer 2024), expressed over the same token keys the `token` pass
// emits so that both blocking backends — in-memory and SQL — see one token
// definition.

import type { CandidatePair } from './types.js';
import { DEFAULT_TOP_K } from './types.js';

/** A record's distinct token keys, in a stable order. */
type KeyRows = readonly (readonly string[])[];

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
 * Idf weight of a token that occurs in `df` of `total` records.
 *
 * A token carried by every record carries no evidence and scores 0; `log`
 * of one is zero, so no special case is needed here — the cosine expression
 * guards the zero-norm case instead.
 */
function idf(total: number, df: number): number {
  return Math.log(total / df);
}

function byScoreThenId(a: number, b: number, scores: Float64Array): number {
  return scores[b]! - scores[a]! || a - b;
}

/**
 * Cross-pool top-k blocking: the best `k` right records for each left record.
 *
 * Idf is computed over the combined corpus so a token that is common on one
 * side only is still down-weighted, and the cosine normalises by each
 * record's own idf norm so a long title does not outrank a short exact match.
 */
export function topKLinkagePairs(
  leftKeys: KeyRows,
  rightKeys: KeyRows,
  k: number = DEFAULT_TOP_K,
): CandidatePair[] {
  const limit = Math.floor(k);
  if (limit <= 0) return [];
  const left = distinctKeys(leftKeys);
  const right = distinctKeys(rightKeys);
  if (left.length === 0 || right.length === 0) return [];
  const total = left.length + right.length;
  const weight = new Map<string, number>();
  for (const [key, count] of documentFrequency([...left, ...right])) {
    weight.set(key, idf(total, count));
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

  const scores = new Float64Array(right.length);
  const seen = new Uint8Array(right.length);
  const touched: number[] = [];
  const pairs: CandidatePair[] = [];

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
      const denominator =
        leftNorm > 0 && rightNorm[j]! > 0 ? Math.sqrt(leftNorm * rightNorm[j]!) : 0;
      scores[j] = denominator > 0 ? scores[j]! / denominator : 0;
    }
    touched.sort((a, b) => byScoreThenId(a, b, scores));
    const kept = Math.min(limit, touched.length);
    for (let n = 0; n < kept; n++) pairs.push({ leftId: i, rightId: touched[n]! });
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
export function topKDedupePairs(keysRows: KeyRows, k: number = DEFAULT_TOP_K): CandidatePair[] {
  const limit = Math.floor(k);
  if (limit <= 0) return [];
  const rows = distinctKeys(keysRows);
  const total = rows.length;
  if (total < 2) return [];
  const weight = new Map<string, number>();
  for (const [key, count] of documentFrequency(rows)) weight.set(key, idf(total, count));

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

  const scores = new Float64Array(total);
  const seen = new Uint8Array(total);
  const touched: number[] = [];
  const pairs = new Set<string>();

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
      const denominator = norm[i]! > 0 && norm[j]! > 0 ? Math.sqrt(norm[i]! * norm[j]!) : 0;
      scores[j] = denominator > 0 ? scores[j]! / denominator : 0;
    }
    touched.sort((a, b) => byScoreThenId(a, b, scores));
    const kept = Math.min(limit, touched.length);
    for (let n = 0; n < kept; n++) {
      const j = touched[n]!;
      pairs.add(`${Math.min(i, j)}:${Math.max(i, j)}`);
    }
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
