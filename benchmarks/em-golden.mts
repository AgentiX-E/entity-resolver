/**
 * Generate the golden fixtures for the EM equivalence test.
 *
 * Run against the *current* implementation before a refactor:
 *   node --import tsx benchmarks/em-golden.mts
 *
 * The fixtures record what the estimator produces today; the refactor is only
 * correct if it reproduces them bit for bit (1e-12), which is a stronger claim
 * than "the benchmark F1 did not move".
 */
import fs from 'node:fs';
import path from 'node:path';
import { estimateParameters } from '../packages/entity-resolver-core/dist/index.js';
import type { ComparisonVector } from '../packages/entity-resolver-core/dist/index.js';

const FIELDS = ['title', 'authors', 'venue', 'year'] as const;
const LEVELS: Record<string, string[]> = {
  title: ['exact_match', 'strong_match', 'weak_match', 'not_match'],
  authors: ['exact_match', 'strong_match', 'weak_match', 'not_match'],
  venue: ['exact_match', 'strong_match', 'not_match'],
  year: ['exact_match', 'not_match'],
};

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePairs(n: number, seed: number, shape: 'mixed' | 'flat'): ComparisonVector[][] {
  const rnd = lcg(seed);
  const pairs: ComparisonVector[][] = [];
  for (let i = 0; i < n; i++) {
    const isMatch = shape === 'flat' ? false : rnd() < 0.12;
    pairs.push(
      FIELDS.map((field) => {
        const levels = LEVELS[field]!;
        const pick = (): string => {
          if (isMatch) {
            const r = rnd();
            return r < 0.7 ? levels[0]! : r < 0.85 ? levels[1]! : levels[levels.length - 1]!;
          }
          const r = rnd();
          return r < 0.85 ? levels[levels.length - 1]! : levels[Math.min(1, levels.length - 1)]!;
        };
        return { field, level: pick(), score: Number.NaN, scorer: 'fixture' };
      }),
    );
  }
  return pairs;
}

function snapshot(
  name: string,
  pairs: ComparisonVector[][],
  options: Record<string, unknown> = {},
) {
  const result = estimateParameters(pairs, options);
  return {
    name,
    pairs: pairs.length,
    options,
    iterations: result.iterations,
    converged: result.converged,
    logLikelihood: result.logLikelihood,
    lambda: result.parameters.lambda,
    m: [...result.parameters.mProbabilities.entries()],
    u: [...result.parameters.uProbabilities.entries()],
    posteriors: result.posteriors,
  };
}

const mixed = makePairs(60, 7, 'mixed');
const flat = makePairs(40, 11, 'flat');

const cases = [
  snapshot('mixed-default', mixed),
  snapshot('mixed-single-level-constraint', flat),
  snapshot('mixed-maxpairs-sampling', mixed, { maxPairs: 25 }),
  snapshot('mixed-initial-state', mixed, {
    initialState: { lambda: 0.05 },
    numRestarts: 3,
    seed: 3,
  }),
];

const out = path.join(
  process.cwd(),
  'packages/entity-resolver-core/src/__tests__/fellegi-sunter/__fixtures__/em-golden.json',
);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(cases, null, 2)}\n`);
console.log(`wrote ${out} (${cases.length} cases)`);
