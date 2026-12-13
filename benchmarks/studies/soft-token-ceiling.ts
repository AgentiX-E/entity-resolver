/**
 * Does soft token matching lift the ceiling that corpus-weighted cosine reached?
 *
 * SoftTFIDF (Cohen, Ravikumar & Fienberg 2003) adds a token-level similarity to
 * IDF weighting: each token takes its best Jaro-Winkler match above a threshold
 * instead of requiring exact equality, which is the standard fix for
 * morphological variation (`speaker` / `speakers`).
 *
 * Measured on the candidate pairs the shipped pipeline generates, at the exact
 * F1 optimum, it loses 7.0 points on Abt-Buy and gains 1.7 on Amazon-Google at
 * the most conservative threshold. Both product datasets run one configuration,
 * so the net is negative and the measure is not implemented. This script is how
 * that conclusion was reached and how it can be re-checked.
 *
 * Run: `node --import tsx benchmarks/studies/soft-token-ceiling.ts`
 */
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { loadGroundTruth } from '../lib/metrics.js';
import { getScorer } from '../../packages/entity-resolver-core/src/index.js';
import type { FieldMetadata } from '../../packages/entity-resolver-core/src/types/core.js';

const ROOT = new URL('../datasets', import.meta.url).pathname;

interface StudySet {
  readonly name: string;
  readonly left: string;
  readonly right: string;
  readonly mapping: string;
  readonly field: string;
  readonly encoding: string;
  readonly renames?: Record<string, string>;
}

const SETS: readonly StudySet[] = [
  {
    name: 'Abt-Buy',
    left: `${ROOT}/Abt-Buy/Abt.csv`,
    right: `${ROOT}/Abt-Buy/Buy.csv`,
    mapping: `${ROOT}/Abt-Buy/abt_buy_perfectMapping.csv`,
    field: 'name',
    encoding: 'latin1',
  },
  {
    name: 'Amazon-Google',
    left: `${ROOT}/Amazon-Google/Amazon.csv`,
    right: `${ROOT}/Amazon-Google/GoogleProducts.csv`,
    mapping: `${ROOT}/Amazon-Google/Amzon_GoogleProducts_perfectMapping.csv`,
    field: 'title',
    encoding: 'latin1',
    renames: { name: 'title' },
  },
];

const SEPARATOR = /[^\p{L}\p{N}]+/gu;
const COMBINING = /\p{M}+/gu;

/** The comparison tokenizer, from the same rule the pipeline uses. */
function tokens(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  const text = String(value)
    .normalize('NFKD')
    .replace(COMBINING, '')
    .toLowerCase()
    .replace(SEPARATOR, ' ')
    .trim();
  return text === '' ? [] : text.split(' ');
}

interface Scored {
  readonly key: string;
  readonly score: number;
}

interface ScoredSoft extends Scored {
  readonly theta: number;
}

/** Best F1 over the full PR curve, with ties counted at the same cut. */
function bestF1(
  pairs: readonly Scored[],
  truth: ReadonlySet<string>,
): { f1: number; p: number; r: number; t: number } {
  const sorted = [...pairs].sort((a, b) => b.score - a.score);
  let tp = 0;
  let fp = 0;
  let best = { f1: 0, p: 0, r: 0, t: 0 };
  const seen = new Set<string>();
  for (const pair of sorted) {
    if (seen.has(pair.key)) continue;
    seen.add(pair.key);
    if (truth.has(pair.key)) tp++;
    else fp++;
    const p = tp / (tp + fp);
    const r = tp / truth.size;
    const f1 = p + r === 0 ? 0 : (2 * p * r) / (p + r);
    if (f1 > best.f1) best = { f1, p, r, t: pair.score };
  }
  return best;
}

const jw = getScorer('jaro_winkler');
const META: FieldMetadata = {
  name: 'f',
  semanticType: 'string',
  cardinality: 1,
  isNumeric: false,
};

const THETAS = [0.85, 0.9, 0.92, 0.95] as const;

for (const set of SETS) {
  const left = loadCsvViaPython(set.left, set.encoding) as Record<string, string>[];
  const right = loadCsvViaPython(set.right, set.encoding, set.renames) as Record<string, string>[];
  ensureIds(left, right);
  const truth = loadGroundTruth(set.mapping);
  const truthKeys = new Set<string>();
  for (const entry of truth) {
    const [l, r] = entry.split('|');
    truthKeys.add(l! <= r! ? `${l!}|${r!}` : `${r!}|${l!}`);
  }

  // ── Corpus statistics over both pools ──
  const leftTokens = left.map((record) => tokens(record[set.field]));
  const rightTokens = right.map((record) => tokens(record[set.field]));
  const df = new Map<string, number>();
  for (const list of [...leftTokens, ...rightTokens]) {
    for (const token of new Set(list)) df.set(token, (df.get(token) ?? 0) + 1);
  }
  const total = left.length + right.length;
  const idf = new Map<string, number>();
  for (const [token, count] of df) idf.set(token, Math.log((total + 1) / (count + 0.5)));

  // ── Candidates: a shared token, which is the shipped blocking key ──
  const index = new Map<string, number[]>();
  rightTokens.forEach((list, i) => {
    for (const token of new Set(list)) {
      const bucket = index.get(token);
      if (bucket === undefined) index.set(token, [i]);
      else bucket.push(i);
    }
  });
  const candidates: { l: number; r: number }[] = [];
  const seenPair = new Set<string>();
  leftTokens.forEach((list, l) => {
    for (const token of new Set(list)) {
      const bucket = index.get(token);
      if (bucket === undefined || bucket.length > 2000) continue;
      for (const r of bucket) {
        const pairId = `${String(l)}:${String(r)}`;
        if (seenPair.has(pairId)) continue;
        seenPair.add(pairId);
        candidates.push({ l, r });
      }
    }
  });

  const leftIds = left.map((record) => String(record.id));
  const rightIds = right.map((record) => String(record.id));
  const keyOf = (l: number, r: number): string => {
    const a = leftIds[l]!;
    const b = rightIds[r]!;
    return a <= b ? `${a}|${b}` : `${b}|${a}`;
  };

  let covered = 0;
  const candidateKeys = new Set(candidates.map((c) => keyOf(c.l, c.r)));
  for (const key of truthKeys) if (candidateKeys.has(key)) covered++;

  // ── Score every candidate with both measures ──
  const cosine: Scored[] = [];
  const soft: ScoredSoft[] = [];

  for (const candidate of candidates) {
    const a = leftTokens[candidate.l]!;
    const b = rightTokens[candidate.r]!;
    const aVec = new Map<string, number>();
    const bVec = new Map<string, number>();
    for (const token of a) aVec.set(token, idf.get(token) ?? 0);
    for (const token of b) bVec.set(token, idf.get(token) ?? 0);

    let dot = 0;
    for (const [token, weight] of aVec) dot += weight * (bVec.get(token) ?? 0);
    const normA = Math.sqrt([...aVec.values()].reduce((sum, w) => sum + w * w, 0));
    const normB = Math.sqrt([...bVec.values()].reduce((sum, w) => sum + w * w, 0));
    const key = keyOf(candidate.l, candidate.r);

    cosine.push({ key, score: normA > 0 && normB > 0 ? Math.min(1, dot / (normA * normB)) : 0 });

    for (const theta of THETAS) {
      const directional = (from: readonly string[], to: readonly string[]): number => {
        let mass = 0;
        let weight = 0;
        const target = new Set(to);
        for (const token of new Set(from)) {
          const w = idf.get(token) ?? 0;
          weight += w;
          let best = 0;
          for (const other of target) {
            if (token === other) {
              best = 1;
              break;
            }
            const span = Math.max(token.length, other.length);
            // Jaro-Winkler cannot exceed 1 - lengthGap/span, so skip the call.
            if (Math.abs(token.length - other.length) / span > 1 - theta) continue;
            const similarity = jw.score(token, other, META);
            if (similarity > best) best = similarity;
          }
          if (best >= theta) mass += w * best;
        }
        return weight === 0 ? 0 : mass / weight;
      };
      const score = (directional(a, b) + directional(b, a)) / 2;
      soft.push({ key, score, theta });
    }
  }

  console.log(`\n=== ${set.name} ===`);
  console.log(
    `pairs ${String(left.length)}x${String(right.length)}, candidates ${String(candidates.length)}, truth ${String(truthKeys.size)}`,
  );
  console.log(`candidate recall ${(covered / truthKeys.size).toFixed(4)}`);

  const baseline = bestF1(cosine, truthKeys);
  console.log(
    `idf_cosine      F1 ${baseline.f1.toFixed(4)}  P ${baseline.p.toFixed(4)}  R ${baseline.r.toFixed(4)}  @${baseline.t.toFixed(3)}`,
  );

  for (const theta of THETAS) {
    const point = bestF1(
      soft.filter((pair) => pair.theta === theta),
      truthKeys,
    );
    console.log(
      `softTFIDF ${theta.toFixed(2)}  F1 ${point.f1.toFixed(4)}  P ${point.p.toFixed(4)}  R ${point.r.toFixed(4)}  @${point.t.toFixed(3)}`,
    );
  }
}
