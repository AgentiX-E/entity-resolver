/**
 * Is the shipped blocking the reason the product datasets stop at 0.56 / 0.53?
 *
 * The ablation shows the title comparison carrying the product datasets and
 * everything else worth ~0, which invites the reading "the measure is fine, we
 * are just not looking at enough pairs". This script tests that reading: it
 * measures candidate recall for the shipped pass, then for a second pass on the
 * description, then scores both candidate sets with the shipped comparison and
 * takes the exact F1 optimum of each.
 *
 * The answer is that the extra recall is real and the extra F1 is not — the
 * additional true pairs score below the optimum cut, so the constraint is
 * precision at the top of the ranking, not candidate coverage.
 *
 * Run: `node --import tsx benchmarks/studies/blocking-headroom.ts`
 */
import { loadCsvViaPython, ensureIds } from '../lib/csv.js';
import { loadGroundTruth } from '../lib/metrics.js';
import {
  standardBlocking,
  buildCorpusStatistics,
  IdfCosineScorer,
} from '../../packages/entity-resolver-core/src/index.js';
import type { BlockingPass } from '../../packages/entity-resolver-core/src/blocking/types.js';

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

/** Best F1 over the full PR curve. */
function bestF1(
  pairs: readonly { key: string; score: number }[],
  truth: ReadonlySet<string>,
): { f1: number; p: number; r: number } {
  const sorted = [...pairs].sort((a, b) => b.score - a.score);
  let tp = 0;
  let fp = 0;
  let best = { f1: 0, p: 0, r: 0 };
  const seen = new Set<string>();
  for (const pair of sorted) {
    if (seen.has(pair.key)) continue;
    seen.add(pair.key);
    if (truth.has(pair.key)) tp++;
    else fp++;
    const p = tp / (tp + fp);
    const r = tp / truth.size;
    const f1 = p + r === 0 ? 0 : (2 * p * r) / (p + r);
    if (f1 > best.f1) best = { f1, p, r };
  }
  return best;
}

for (const set of SETS) {
  const left = loadCsvViaPython(set.left, set.encoding) as Record<string, string>[];
  const right = loadCsvViaPython(set.right, set.encoding, set.renames) as Record<string, string>[];
  ensureIds(left, right);
  const combined = [...left, ...right];

  const truth = new Set<string>();
  for (const entry of loadGroundTruth(set.mapping)) {
    const [l, r] = entry.split('|');
    truth.add(l! <= r! ? `${l!}|${r!}` : `${r!}|${l!}`);
  }

  const scorer = new IdfCosineScorer(buildCorpusStatistics(combined, [set.field]));

  const PASS_SETS: Record<string, BlockingPass[]> = {
    'title only': [{ fields: [set.field], transforms: ['lowercase'], strategy: 'token' }],
    'title + description': [
      { fields: [set.field], transforms: ['lowercase'], strategy: 'token' },
      { fields: ['description'], transforms: ['lowercase'], strategy: 'token' },
    ],
  };

  console.log(`\n=== ${set.name} (truth ${String(truth.size)}) ===`);

  for (const [label, passes] of Object.entries(PASS_SETS)) {
    const result = standardBlocking(combined, { passes });
    const scored: { key: string; score: number }[] = [];
    const covered = new Set<string>();

    for (const pair of result.pairs) {
      const a = pair.leftId;
      const b = pair.rightId;
      // The combined pool also blocks within a side; linkage truth is cross-side.
      if (a < left.length === b < left.length) continue;
      const leftRecord = a < left.length ? left[a]! : right[a - left.length]!;
      const rightRecord = b < left.length ? left[b]! : right[b - left.length]!;
      const leftId = String(leftRecord.id);
      const rightId = String(rightRecord.id);
      const key = leftId <= rightId ? `${leftId}|${rightId}` : `${rightId}|${leftId}`;
      covered.add(key);
      scored.push({
        key,
        score: scorer.score(set.field, leftRecord[set.field], rightRecord[set.field]),
      });
    }

    let hit = 0;
    for (const key of truth) if (covered.has(key)) hit++;
    const metrics = bestF1(scored, truth);

    console.log(
      `${label.padEnd(20)} candidates ${String(scored.length).padStart(7)}  ` +
        `recall cap ${(hit / truth.size).toFixed(4)}  ` +
        `F1 ${metrics.f1.toFixed(4)}  P ${metrics.p.toFixed(4)}  R ${metrics.r.toFixed(4)}`,
    );
  }
}
