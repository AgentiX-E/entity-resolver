/**
 * Top-k selection parity: the bounded heap keeps the same neighbours a full
 * rounded-score sort would keep.
 *
 * The scorer used to sort every touched neighbourhood on each left record.
 * Sorting an inverted-index posting list that reaches hundreds of thousands
 * of candidates is what made WDC Block large (100,000 x 2,000,000 offers) a
 * tens-of-minutes run: the comparator re-rounded both scores on every call
 * and the sort did `O(touched log touched)` work per query. `selectTopK`
 * drops the scores once and keeps the best `limit` entries in a bounded heap
 * (`O(touched log limit)` worst case, linear when the pool is already full).
 * These tests pin the two things the optimisation must not change: the
 * selected set for every query (including exact score ties broken by the
 * lower id), and the `seen` reset — a replaced heap root belongs to the same
 * touched set, so it must stay visible to later queries too.
 */
import { describe, it, expect } from 'vitest';
import { topKDedupePairs, topKLinkagePairs } from '../../blocking/topk.js';

type Row = string[];

/** Deterministic uniform generator so a failing pool reproduces exactly. */
function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function roundScore(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

interface Ranking {
  bm25: boolean;
  k1: number;
  b: number;
}

function distinct(rows: readonly Row[]): Row[] {
  return rows.map((row) => [...new Set(row)]);
}

function tokenWeight(total: number, df: number, ranking: Ranking): number {
  return ranking.bm25 ? Math.log(1 + (total - df + 0.5) / (df + 0.5)) : Math.log(total / df);
}

/** Full-sort reference of `topKLinkagePairs`. */
function referenceLinkage(
  leftRows: readonly Row[],
  rightRows: readonly Row[],
  k: number,
  ranking: Ranking,
): { leftId: number; rightId: number }[] {
  const left = distinct(leftRows);
  const right = distinct(rightRows);
  const total = left.length + right.length;
  const df = new Map<string, number>();
  for (const row of [...left, ...right]) {
    for (const key of row) df.set(key, (df.get(key) ?? 0) + 1);
  }
  const weight = new Map<string, number>();
  for (const [key, count] of df) weight.set(key, tokenWeight(total, count, ranking));
  const rightNorm = right.map((row) => row.reduce((sum, key) => sum + weight.get(key)!, 0));
  const nonEmpty = right.filter((row) => row.length > 0);
  const avgdl =
    nonEmpty.length > 0 ? nonEmpty.reduce((sum, row) => sum + row.length, 0) / nonEmpty.length : 1;
  const pairs: { leftId: number; rightId: number }[] = [];
  left.forEach((leftKeys, i) => {
    const leftNorm = leftKeys.reduce((sum, key) => sum + weight.get(key)!, 0);
    const leftSet = new Set(leftKeys);
    const scored: { j: number; score: number }[] = [];
    right.forEach((rightKeys, j) => {
      let shared = 0;
      const rightSet = new Set(rightKeys);
      for (const key of leftSet) if (rightSet.has(key)) shared += weight.get(key)!;
      if (shared === 0) return;
      let score: number;
      if (ranking.bm25) {
        const dl = rightKeys.length;
        const factor = ranking.k1 * (1 - ranking.b + (ranking.b * dl) / avgdl) + 1;
        score = (shared * (ranking.k1 + 1)) / factor;
      } else {
        const denominator =
          leftNorm > 0 && rightNorm[j]! > 0 ? Math.sqrt(leftNorm * rightNorm[j]!) : 0;
        score = denominator > 0 ? shared / denominator : 0;
      }
      scored.push({ j, score });
    });
    scored.sort((a, b) => roundScore(b.score) - roundScore(a.score) || a.j - b.j);
    for (const hit of scored.slice(0, Math.min(k, scored.length))) {
      pairs.push({ leftId: i, rightId: hit.j });
    }
  });
  pairs.sort((a, b) => a.leftId - b.leftId || a.rightId - b.rightId);
  return pairs;
}

/** Full-sort reference of `topKDedupePairs`. */
function referenceDedupe(
  rows: readonly Row[],
  k: number,
  ranking: Ranking,
): { leftId: number; rightId: number }[] {
  const pool = distinct(rows);
  const total = pool.length;
  const df = new Map<string, number>();
  for (const row of pool) for (const key of row) df.set(key, (df.get(key) ?? 0) + 1);
  const weight = new Map<string, number>();
  for (const [key, count] of df) weight.set(key, tokenWeight(total, count, ranking));
  const norm = pool.map((row) => row.reduce((sum, key) => sum + weight.get(key)!, 0));
  const nonEmpty = pool.filter((row) => row.length > 0);
  const avgdl =
    nonEmpty.length > 0 ? nonEmpty.reduce((sum, row) => sum + row.length, 0) / nonEmpty.length : 1;
  const pairKeys = new Set<string>();
  pool.forEach((keys, i) => {
    const mine = new Set(keys);
    const scored: { j: number; score: number }[] = [];
    pool.forEach((otherKeys, j) => {
      if (j === i) return;
      const theirs = new Set(otherKeys);
      let shared = 0;
      for (const key of mine) if (theirs.has(key)) shared += weight.get(key)!;
      if (shared === 0) return;
      let score: number;
      if (ranking.bm25) {
        const factor = ranking.k1 * (1 - ranking.b + (ranking.b * otherKeys.length) / avgdl) + 1;
        score = (shared * (ranking.k1 + 1)) / factor;
      } else {
        const denominator = norm[i]! > 0 && norm[j]! > 0 ? Math.sqrt(norm[i]! * norm[j]!) : 0;
        score = denominator > 0 ? shared / denominator : 0;
      }
      scored.push({ j, score });
    });
    scored.sort((a, b) => roundScore(b.score) - roundScore(a.score) || a.j - b.j);
    for (const hit of scored.slice(0, Math.min(k, scored.length))) {
      const low = Math.min(i, hit.j);
      const high = Math.max(i, hit.j);
      pairKeys.add(`${low}:${high}`);
    }
  });
  return [...pairKeys]
    .map((pair) => {
      const [leftId, rightId] = pair.split(':');
      return { leftId: Number(leftId), rightId: Number(rightId) };
    })
    .sort((a, b) => a.leftId - b.leftId || a.rightId - b.rightId);
}

const rankings: readonly {
  name: string;
  ranking: Ranking;
  options: { scoring: 'cosine' | 'bm25' };
}[] = [
  { name: 'cosine', ranking: { bm25: false, k1: 1.2, b: 0.75 }, options: { scoring: 'cosine' } },
  { name: 'bm25', ranking: { bm25: true, k1: 1.2, b: 0.75 }, options: { scoring: 'bm25' } },
];

describe('bounded top-k selection', () => {
  it('keeps a replaced heap root visible to later left records', () => {
    // Left 0 touches all three right rows and replaces the heap root
    // (right 0) with right 2. Left 1 shares the token 'a' with right 0 and
    // right 2; if the touched reset skipped the dropped root, right 0 would
    // stay marked seen and left 1 could only pick right 2.
    const left = [['a', 'b'], ['a']];
    const right = [['a'], ['b'], ['a', 'b']];
    expect(topKLinkagePairs(left, right, 1, { scoring: 'cosine' })).toStrictEqual([
      { leftId: 0, rightId: 2 },
      { leftId: 1, rightId: 0 },
    ]);
  });

  it('matches the full-sort reference on deterministic random pools', () => {
    const random = prng(20261226);
    const vocabulary = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm'];
    for (let trial = 0; trial < 24; trial++) {
      const leftRows: Row[] = Array.from({ length: 1 + Math.floor(random() * 12) }, () =>
        Array.from(
          { length: Math.floor(random() * 6) },
          () => vocabulary[Math.floor(random() * 13)]!,
        ),
      );
      const rightRows: Row[] = Array.from({ length: 2 + Math.floor(random() * 40) }, () =>
        Array.from(
          { length: Math.floor(random() * 6) },
          () => vocabulary[Math.floor(random() * 13)]!,
        ),
      );
      const k = 1 + Math.floor(random() * 9);
      for (const { ranking, options } of rankings) {
        const expected = referenceLinkage(leftRows, rightRows, k, ranking);
        expect(topKLinkagePairs(leftRows, rightRows, k, options), `trial ${trial}`).toStrictEqual(
          expected,
        );
      }
    }
  });

  it('matches the full-sort reference for the single-pool union', () => {
    const random = prng(991991);
    const vocabulary = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let trial = 0; trial < 20; trial++) {
      const rows: Row[] = Array.from({ length: 4 + Math.floor(random() * 30) }, () =>
        Array.from(
          { length: Math.floor(random() * 5) },
          () => vocabulary[Math.floor(random() * 8)]!,
        ),
      );
      const k = 1 + Math.floor(random() * 7);
      for (const { ranking, options } of rankings) {
        const expected = referenceDedupe(rows, k, ranking);
        expect(topKDedupePairs(rows, k, options), `trial ${trial}`).toStrictEqual(expected);
      }
    }
  });

  it('selects across exact score ties by the lower id at the k boundary', () => {
    // Every right row carries the same tokens, so all scores tie and the
    // lower ids must win: ids 0, 1 and 2 for k = 3.
    const left = [['a']];
    const right: Row[] = Array.from({ length: 12 }, () => ['a', 'b']);
    const pairs = topKLinkagePairs(left, right, 3, { scoring: 'cosine' });
    expect(pairs).toStrictEqual([
      { leftId: 0, rightId: 0 },
      { leftId: 0, rightId: 1 },
      { leftId: 0, rightId: 2 },
    ]);
  });
});
