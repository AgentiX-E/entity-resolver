// Chance-agreement sample shared by the in-memory estimators.
//
// Fellegi-Sunter defines `u` on pairs that nothing selected for agreeing.
// Comparing a deterministic uniform sample of the full cross product without
// blocking gives that distribution; the SQL pushdown path draws the same pair
// list, so both paths estimate `u` from the same quantity instead of letting
// the in-memory path re-fit `u` on the candidate set (which blockers inflate
// exactly where `u` should be rare).
//
// The sample is drawn over the *product* — independent uniform pairs on both
// sides — rather than taking a `perSide × perSide` cross of a few hundred
// records. A record-level cross ties every left record to the same right
// sample, so a sparse field (a model number present on one record in five)
// contributes at most `perSide` effective observations: the missing rate in
// the sample then jumps by ±10 points between draws, and so does F1 on
// Walmart-Amazon. Independent pair sampling makes `u`'s frequency estimates
// rest on the full `CHANCE_PAIR_SAMPLE` pairs and removes that variance.

import type { IdfCosineScorer } from '../matching/corpus-stats.js';
import type { EmbeddingCosineScorer } from '../matching/embedding-cosine.js';
import { generateComparisonVectors } from '../matching/comparison.js';
import type { ComparisonSpec } from '../matching/comparison.js';
import { CHANCE_PAIR_SAMPLE, levelRowsFromVectors } from '../fellegi-sunter/level-training.js';
import type { LevelRow } from '../fellegi-sunter/level-training.js';
import type { FieldMetadata, RawRecord } from '../types/core.js';

/** One pair in the chance-agreement sample (pool-local record ids). */
export interface ChancePair {
  readonly leftId: number;
  readonly rightId: number;
}

/**
 * Deterministic uniform sample of `pairCount` record pairs over the product
 * `[0, leftCount) × [0, rightCount)`.
 *
 * Ids are produced by two independent 32-bit hash streams, so every pair is an
 * independent draw from the cartesian product, deduplicated and emitted in
 * draw order. The result depends only on the counts and the flag — never on
 * file order — and is identical on the JavaScript and SQL paths because the SQL
 * layer receives these exact pairs.
 */
export function sampleChancePairs(
  leftCount: number,
  rightCount: number,
  pairCount: number = CHANCE_PAIR_SAMPLE,
  skipSelfPairs = false,
): ChancePair[] {
  const left = Math.max(0, Math.floor(leftCount));
  const right = Math.max(0, Math.floor(rightCount));
  if (left === 0 || right === 0 || pairCount <= 0) return [];
  const total = left * right - (skipSelfPairs ? Math.min(left, right) : 0);
  if (total <= 0) return [];
  const target = Math.min(Math.floor(pairCount), total);
  if (total <= 200_000) {
    const all: ChancePair[] = [];
    for (let a = 0; a < left; a++) {
      for (let b = 0; b < right; b++) {
        if (skipSelfPairs && a === b) continue;
        all.push({ leftId: a, rightId: b });
      }
    }
    if (all.length <= target) return all;
    return all
      .map((pair) => ({ pair, rank: mix32(pair.leftId * right + pair.rightId) }))
      .sort(
        (x, y) =>
          x.rank - y.rank || x.pair.leftId - y.pair.leftId || x.pair.rightId - y.pair.rightId,
      )
      .slice(0, target)
      .map((entry) => entry.pair);
  }
  const seen = new Set<number>();
  const pairs: ChancePair[] = [];
  for (let k = 0; pairs.length < target; k++) {
    const a = mix32(k * 2) % left;
    const b = mix32(k * 2 + 1) % right;
    if (skipSelfPairs && a === b) continue;
    const key = a * right + b;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ leftId: a, rightId: b });
  }
  return pairs;
}

/** 32-bit integer hash with full avalanche (order-independent sampling key). */
function mix32(value: number): number {
  let x = (value + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * Level rows for the chance-agreement sample.
 *
 * `offset` is the global id of the right pool's first record: zero for a
 * dedupe pool (a single array, self-pairs skipped) and the left pool's length
 * for a linkage of two arrays. Returns an empty list when a pool has fewer
 * than two usable records, which leaves the estimator on its documented
 * candidate fallback.
 */
export function chanceLevelRows(
  left: readonly RawRecord[],
  right: readonly RawRecord[],
  comparisons: readonly ComparisonSpec[],
  corpus: IdfCosineScorer | undefined,
  embedding: EmbeddingCosineScorer | undefined,
  offset: number,
  skipSelfPairs: boolean,
  pairCount: number = CHANCE_PAIR_SAMPLE,
): LevelRow[] {
  const pairs = sampleChancePairs(left.length, right.length, pairCount, skipSelfPairs);
  if (pairs.length < 2) return [];

  const fieldMeta = new Map<string, FieldMetadata>();
  for (const comparison of comparisons) {
    fieldMeta.set(comparison.field, {
      name: comparison.field,
      semanticType: 'string',
      cardinality: left.length + right.length,
      isNumeric: false,
    });
  }
  const records = offset === 0 && left === right ? left : [...left, ...right];
  const vectors = pairs.map((pair) => {
    const a = records[pair.leftId]!;
    const b = records[offset + pair.rightId]!;
    return generateComparisonVectors(a, b, comparisons, fieldMeta, corpus, embedding);
  });
  return levelRowsFromVectors(vectors, comparisons);
}
