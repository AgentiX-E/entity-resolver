/**
 * Meta-blocking pruning boundaries.
 *
 * The conformance matrix pins every scheme/pruning combination on a symmetric
 * corpus. These cases target the opposite regime: weights that disagree inside
 * one neighbourhood (so a pruning threshold actually rejects an edge), a top-K
 * budget of zero (so nothing survives), and non-text fields that cannot be
 * tokenised. All three used to be invisible because every fixture had uniform
 * string weights.
 */
import { describe, it, expect } from 'vitest';
import { metaBlockingFull } from '../../blocking/meta-blocking.js';

/** Entity 0 shares two tokens with 1 and one token with 2. */
const ASYMMETRIC: readonly Record<string, unknown>[] = [
  { name: 'ann lee' },
  { name: 'ann lee' },
  { name: 'ann smith' },
];

function keys(result: ReturnType<typeof metaBlockingFull>): string[] {
  return result.pairs.map((p) => `${String(p.leftId)}:${String(p.rightId)}`).sort();
}

describe('metaBlockingFull — per-entity pruning', () => {
  it('drops a weak edge only when both endpoints agree to keep it', () => {
    // (0,1) shares two tokens; (0,2) shares one, so from 0's side the second
    // edge sits below 0's average. WNP prunes per node and unions the pruned
    // neighbourhoods, so 2 — whose two edges tie, both at its average — still
    // proposes the pair. RWNP asks both ends, and there the edge is gone.
    const wnp = metaBlockingFull(ASYMMETRIC, { pruningMethod: 'WNP', fields: ['name'] });
    const rwnp = metaBlockingFull(ASYMMETRIC, { pruningMethod: 'RWNP', fields: ['name'] });

    expect(keys(wnp)).toContain('0:2');
    expect(keys(rwnp)).not.toContain('0:2');
    expect(keys(rwnp)).toContain('0:1');
  });

  it('keeps only reciprocal edges under RCNP with a budget of one', () => {
    const cnp = metaBlockingFull(ASYMMETRIC, {
      pruningMethod: 'CNP',
      topK: 1,
      fields: ['name'],
    });
    const rcnp = metaBlockingFull(ASYMMETRIC, {
      pruningMethod: 'RCNP',
      topK: 1,
      fields: ['name'],
    });

    // CNP keeps each entity's best edge independently; reciprocity can only
    // remove edges from that set, never add one.
    const cnpKeys = new Set(keys(cnp));
    for (const key of keys(rcnp)) expect(cnpKeys.has(key)).toBe(true);
    expect(rcnp.pairs.length).toBeLessThanOrEqual(cnp.pairs.length);
  });

  it('retains nothing when the top-K budget is zero', () => {
    // RWNP takes no budget: it is defined by the per-node averages alone, so a
    // `topK` of zero leaves its behaviour unchanged.
    for (const pruningMethod of ['CEP', 'CNP', 'RCNP'] as const) {
      const result = metaBlockingFull(ASYMMETRIC, {
        pruningMethod,
        topK: 0,
        fields: ['name'],
      });
      expect({ pruningMethod, pairs: result.pairs }).toStrictEqual({ pruningMethod, pairs: [] });
      expect(result.reductionRatio).toBe(1);
    }
  });
});

describe('metaBlockingFull — fields that carry no tokens', () => {
  it('ignores empty and non-text values when building blocks', () => {
    const records = [
      { name: 'ann lee', score: 10, note: '' },
      { name: 'ann lee', score: 20, note: '' },
      { name: 'bob ray', score: 30, note: '' },
    ];
    const result = metaBlockingFull(records, {
      pruningMethod: 'CP',
      fields: ['name', 'score', 'note'],
    });

    // Only the two `ann lee` rows share a token, so the numbers and the empty
    // note contribute nothing to blocking.
    expect(keys(result)).toStrictEqual(['0:1']);
    expect(result.totalRecords).toBe(3);
  });

  it('reports no blocks when every record is untokenisable', () => {
    const result = metaBlockingFull([{ score: 1 }, { score: 2 }], { fields: ['score'] });
    expect(result.pairs).toStrictEqual([]);
    expect(result.blockCount).toBe(0);
  });
});
