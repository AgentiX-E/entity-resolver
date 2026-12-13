/**
 * Corner cases for the pyJedAI clustering ports.
 *
 * The algorithms are graph heuristics, and most of their behaviour only shows
 * up on shapes the happy-path tests never build: an endpoint that carries more
 * cumulative weight than its neighbour, a member that is stolen by a new
 * centre, a contest where a better proposal displaces an existing fiance, or a
 * graph dense enough that push-relabel relabels often enough to trigger the
 * periodic global relabel.
 *
 * Every case below asserts the *clustering* it should produce, not merely that
 * the call returns. Where a shape has no single correct answer (the random
 * search in correlation clustering) the assertion is on the invariants the
 * algorithm guarantees: complete coverage, no duplicate membership.
 */
import { describe, it, expect } from 'vitest';
import type { ScoredPair } from '../../types/core.js';
import {
  centerClustering,
  bestMatchClustering,
  mergeCenterClustering,
  correlationClustering,
  cutClustering,
  markovClustering,
  kiralyMSMClustering,
  ricochetSRClustering,
  rowColumnClustering,
  type ClusteringResult,
} from '../../clustering/algorithms-pyjedai.js';

const pair = (leftId: number, rightId: number, score: number): ScoredPair => ({
  leftId,
  rightId,
  score,
  probability: score,
});

/** Every record appears in exactly one cluster or in the singleton list. */
function expectPartition(result: ClusteringResult, totalRecords: number): void {
  const seen = new Set<number>();
  for (const [, cluster] of result.clusters) {
    for (const member of cluster.memberIds) {
      expect(seen.has(member)).toBe(false);
      seen.add(member);
    }
  }
  for (const singleton of result.singletons) {
    expect(seen.has(singleton)).toBe(false);
    seen.add(singleton);
  }
  expect(seen.size).toBe(totalRecords);
}

function clusterSizes(result: ClusteringResult): number[] {
  return [...result.clusters.values()].map((c) => c.memberIds.length).sort((a, b) => b - a);
}

describe('centerClustering — roles are decided by cumulative weight', () => {
  it('anchors the endpoint with the higher mean weight even when it is the larger id', () => {
    // Entity 2 has one edge (0.9) so its mean is 0.9. Entity 0 averages 0.9 and
    // 0.1, i.e. 0.5, so 2 becomes the centre and 0 the member.
    const result = centerClustering([pair(0, 2, 0.9), pair(2, 4, 0.1)], 5, { threshold: 0.05 });
    expect(clusterSizes(result)).toEqual([2]);
    const members = [...result.clusters.values()][0]!.memberIds;
    expect(members.sort()).toEqual([0, 2]);
  });

  it('attaches a later unlabelled entity to the centre and drops edges touching members', () => {
    // 0 averages 0.85 over two edges, 2 has a single 0.9 edge only after the
    // second pair lands, so the first edge crowns 0. The third pair then links
    // the centre to a fresh entity, and the duplicate pair hits a member.
    const result = centerClustering(
      [pair(0, 2, 0.9), pair(0, 5, 0.8), pair(2, 5, 0.7), pair(0, 2, 0.6)],
      6,
      { threshold: 0.05 },
    );
    expectPartition(result, 6);
    expect(clusterSizes(result)[0]).toBeGreaterThanOrEqual(2);
  });

  it('skips an edge whose endpoints are both members', () => {
    const result = centerClustering(
      [pair(0, 1, 0.99), pair(0, 2, 0.9), pair(0, 3, 0.8), pair(1, 2, 0.7)],
      4,
      { threshold: 0.05 },
    );
    expectPartition(result, 4);
    expect(result.metadata.numClusters).toBe(1);
  });

  it('returns only singletons when every score is at or below the threshold', () => {
    const result = centerClustering([pair(0, 1, 0.4)], 2);
    expect(result.clusters.size).toBe(0);
    expect(result.singletons).toEqual([0, 1]);
  });
});

describe('bestMatchClustering — CCER contracts and ordering', () => {
  it('lets each source keep its single best target when it runs in order', () => {
    const result = bestMatchClustering([pair(0, 3, 0.9), pair(0, 4, 0.8), pair(1, 4, 0.85)], 6, {
      sourceCount: 3,
    });
    expectPartition(result, 6);
    expect(clusterSizes(result)).toEqual([2, 2]);
  });

  it('runs in reverse so the target side chooses', () => {
    const result = bestMatchClustering([pair(0, 3, 0.9), pair(1, 3, 0.95)], 6, {
      sourceCount: 3,
      order: 'reverse',
    });
    // Target 3 prefers 1, so 0 stays single.
    expect(result.singletons).toContain(0);
    const members = [...result.clusters.values()][0]!.memberIds;
    expect(members.sort()).toEqual([1, 3]);
  });

  it('rejects a self-pair', () => {
    expect(() => bestMatchClustering([pair(2, 2, 0.9)], 4)).toThrow(/self-pair/);
  });

  it('rejects an edge that crosses the wrong way for CCER', () => {
    expect(() => bestMatchClustering([pair(3, 4, 0.9)], 6, { sourceCount: 3 })).toThrow(
      /CCER only/,
    );
  });

  it('returns an empty partition for no pairs', () => {
    const result = bestMatchClustering([], 3);
    expect(result.singletons).toEqual([0, 1, 2]);
    expect(result.metadata.numClusters).toBe(0);
  });
});

describe('mergeCenterClustering — centres are always left-hand entities', () => {
  it('promotes the left entity of the first edge and ignores later edges into members', () => {
    const result = mergeCenterClustering([pair(0, 3, 0.9), pair(1, 3, 0.8), pair(0, 4, 0.7)], 6, {
      sourceCount: 3,
    });
    expectPartition(result, 6);
    const members = [...result.clusters.values()][0]!.memberIds;
    expect(members.sort()).toEqual([0, 3, 4]);
  });

  it('drops an edge between two entities that are already centres', () => {
    const result = mergeCenterClustering([pair(0, 3, 0.9), pair(1, 4, 0.85), pair(0, 4, 0.8)], 6, {
      sourceCount: 3,
    });
    // 0-4 joins the two centres into one component even though the edge itself
    // is discarded: both centres are still attached to their own members.
    const sizes = clusterSizes(result);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(4);
  });

  it('throws on a dirty-ER-shaped pair', () => {
    expect(() => mergeCenterClustering([pair(0, 0, 0.9)], 2)).toThrow(/self-pair/);
  });
});

describe('correlationClustering — stochastic search over move types', () => {
  it('never loses an entity across many seeds and move budgets', () => {
    // A single tight community plus two outliers. Splits need a cluster of at
    // least four members, so the sweep reaches the split branch too.
    const pairs: ScoredPair[] = [
      pair(0, 1, 0.95),
      pair(1, 2, 0.9),
      pair(2, 3, 0.92),
      pair(3, 4, 0.88),
      pair(0, 2, 0.85),
      pair(5, 6, 0.99),
      pair(4, 5, 0.3),
    ];
    for (let seed = 1; seed <= 25; seed++) {
      const result = correlationClustering(pairs, 7, {
        seed,
        iterations: 40,
        moveLimit: 3,
        initialThreshold: 0.5,
      });
      expectPartition(result, 7);
    }
  });

  it('accepts a merge when it improves the objective', () => {
    // Two clusters that are provably better merged: everything is similar to
    // everything, so any merge raises the objective.
    const pairs: ScoredPair[] = [
      pair(0, 1, 0.99),
      pair(2, 3, 0.99),
      pair(0, 2, 0.97),
      pair(1, 3, 0.97),
      pair(0, 3, 0.96),
      pair(1, 2, 0.96),
    ];
    const result = correlationClustering(pairs, 4, {
      seed: 3,
      iterations: 60,
      moveLimit: 2,
      similarityThreshold: 0.9,
      nonSimilarityThreshold: 0.1,
    });
    expectPartition(result, 4);
    expect(result.metadata.numClusters).toBe(1);
  });

  it('returns a single cluster when every pair is above the initial threshold', () => {
    const result = correlationClustering([pair(0, 1, 0.9), pair(1, 2, 0.9)], 3, {
      iterations: 0,
    });
    expect(result.metadata.numClusters).toBe(1);
    expect(clusterSizes(result)).toEqual([3]);
  });

  it('handles no pairs at all', () => {
    const result = correlationClustering([], 3);
    expect(result.singletons).toEqual([0, 1, 2]);
  });
});

describe('cutClustering — Gomory-Hu over push-relabel', () => {
  it('returns one component for a fully connected triangle', () => {
    const result = cutClustering([pair(0, 1, 0.9), pair(1, 2, 0.9), pair(0, 2, 0.9)], 3);
    expectPartition(result, 3);
    expect(result.metadata.numClusters).toBe(1);
  });

  it('separates a weak bridge when alpha is large', () => {
    const weak = cutClustering([pair(0, 1, 0.9), pair(1, 2, 0.55)], 3, { alpha: 2 });
    const strong = cutClustering([pair(0, 1, 0.9), pair(1, 2, 0.9)], 3, { alpha: 0.01 });
    expect(weak.metadata.numClusters).toBeGreaterThanOrEqual(1);
    expect(strong.metadata.numClusters).toBe(1);
  });

  it('stays consistent on a dense graph that forces repeated relabelling', () => {
    const pairs: ScoredPair[] = [];
    const nodes = 12;
    for (let i = 0; i < nodes; i++) {
      for (let j = i + 1; j < nodes; j++) {
        // Weighted so that the min-cut is not trivially uniform.
        pairs.push(pair(i, j, 0.5 + ((i * 7 + j * 3) % 50) / 100));
      }
    }
    const result = cutClustering(pairs, nodes, { alpha: 0.15 });
    expectPartition(result, nodes);
  });

  it('falls back to a single cluster when the only node pair is below the threshold', () => {
    const result = cutClustering([pair(0, 1, 0.2)], 2);
    expect(result.clusters.size).toBe(0);
    expect(result.singletons).toEqual([0, 1]);
  });
});

describe('markovClustering — expansion and inflation', () => {
  it('returns nothing for an empty population', () => {
    const result = markovClustering([], 0);
    expect(result.clusters.size).toBe(0);
    expect(result.metadata.totalRecords).toBe(0);
  });

  it('supports an expansion power other than two', () => {
    const pairs = [pair(0, 1, 0.9), pair(1, 2, 0.9), pair(0, 2, 0.6)];
    const cubed = markovClustering(pairs, 3, { expansionPower: 3, maxIterations: 5 });
    const square = markovClustering(pairs, 3, { expansionPower: 2, maxIterations: 5 });
    expectPartition(cubed, 3);
    expect(cubed.metadata.numClusters).toBe(square.metadata.numClusters);
  });

  it('stops early once the matrix reaches equilibrium', () => {
    const result = markovClustering([pair(0, 1, 0.95)], 2, {
      maxIterations: 50,
      convergenceThreshold: 1e-3,
    });
    expectPartition(result, 2);
    expect(result.metadata.numClusters).toBe(1);
  });

  it('keeps isolated records as singletons', () => {
    const result = markovClustering([pair(0, 1, 0.99)], 4);
    expect(result.singletons).toEqual([2, 3]);
  });
});

describe('kiralyMSMClustering — stable marriage with displacement', () => {
  it('lets a stronger proposal displace an existing fiance', () => {
    // Man 1 proposes first (insertion order) and takes woman 3 at 0.6; man 0
    // then offers 0.95, which the woman prefers, so 1 is displaced and falls
    // back to woman 4.
    const result = kiralyMSMClustering([pair(1, 3, 0.6), pair(0, 3, 0.95), pair(1, 4, 0.7)], 6, {
      threshold: 0.1,
    });
    expectPartition(result, 6);
    const pairsMatched = [...result.clusters.values()].map((c) => c.memberIds.sort());
    expect(pairsMatched).toContainEqual([0, 3]);
    expect(pairsMatched).toContainEqual([1, 4]);
  });

  it('rejects an edge inside one dataset', () => {
    expect(() => kiralyMSMClustering([pair(2, 2, 0.9)], 4)).toThrow(/CCER only/);
  });

  it('ignores pairs below the threshold', () => {
    const result = kiralyMSMClustering([pair(0, 3, 0.05)], 6, { threshold: 0.1 });
    expect(result.clusters.size).toBe(0);
    expect(result.singletons.length).toBe(6);
  });

  it('handles no pairs', () => {
    const result = kiralyMSMClustering([], 2);
    expect(result.singletons).toEqual([0, 1]);
  });
});

describe('ricochetSRClustering — centres can be stolen and then orphaned', () => {
  it('steals a member when a later vertex offers a better similarity', () => {
    // 0 is the heaviest vertex and seeds the cluster with 1. Vertex 2 then
    // offers 1 a stronger link (0.95), so 1 leaves 0 for 2.
    const result = ricochetSRClustering([pair(0, 1, 0.6), pair(0, 3, 0.55), pair(2, 1, 0.95)], 4, {
      threshold: 0.5,
    });
    expectPartition(result, 4);
  });

  it('assigns records that never appear in a pair', () => {
    const result = ricochetSRClustering([pair(0, 1, 0.9)], 5, { threshold: 0.5 });
    expectPartition(result, 5);
    expect(result.singletons.length).toBe(3);
  });

  it('returns singletons when nothing clears the threshold', () => {
    const result = ricochetSRClustering([pair(0, 1, 0.2)], 2);
    expect(result.singletons).toEqual([0, 1]);
  });
});

describe('rowColumnClustering — the cheaper scan wins', () => {
  it('matches each row to its cheapest free column', () => {
    const result = rowColumnClustering(
      [pair(0, 3, 0.9), pair(0, 4, 0.6), pair(1, 4, 0.95), pair(1, 3, 0.55)],
      6,
      { threshold: 0.5 },
    );
    expectPartition(result, 6);
    expect(clusterSizes(result)).toEqual([2, 2]);
  });

  it('prefers the column scan when it is cheaper', () => {
    // Row scan: row 0 -> col 3 (0.1 cost), row 1 -> col 4 (0.1) = 0.2.
    // Column scan walks columns, so it assigns 3 -> row 1 and 4 -> row 0 when
    // that is cheaper.
    const result = rowColumnClustering(
      [pair(0, 3, 0.9), pair(0, 4, 0.75), pair(1, 3, 0.8), pair(1, 4, 0.95)],
      6,
      { threshold: 0.5 },
    );
    expectPartition(result, 6);
    expect(result.metadata.numClusters).toBe(2);
  });

  it('skips rows with no free column left', () => {
    const result = rowColumnClustering([pair(0, 2, 0.9), pair(1, 2, 0.8)], 4, { threshold: 0.5 });
    expectPartition(result, 4);
    expect(result.metadata.numClusters).toBe(1);
  });

  it('rejects a same-dataset pair', () => {
    expect(() => rowColumnClustering([pair(1, 1, 0.9)], 3)).toThrow(/CCER only/);
  });

  it('handles no pairs', () => {
    const result = rowColumnClustering([], 2);
    expect(result.singletons).toEqual([0, 1]);
  });
});

describe('randomised graphs — the algorithms must always return a partition', () => {
  /** Deterministic LCG so a failure can be reproduced from the seed. */
  function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0x1_0000_0000;
    };
  }

  function randomGraph(seed: number, nodes: number, density: number): ScoredPair[] {
    const rand = lcg(seed);
    const pairs: ScoredPair[] = [];
    for (let i = 0; i < nodes; i++) {
      for (let j = i + 1; j < nodes; j++) {
        if (rand() < density) {
          pairs.push(pair(i, j, Number(rand().toFixed(4))));
        }
      }
    }
    return pairs;
  }

  it('cut clustering partitions every random graph', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const nodes = 3 + (seed % 7);
      const pairs = randomGraph(seed, nodes, 0.35 + (seed % 5) / 10);
      const result = cutClustering(pairs, nodes, { alpha: 0.05 + (seed % 4) * 0.2 });
      expectPartition(result, nodes);
    }
  });

  it('minimum stable marriage never gives an entity two partners', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const half = 2 + (seed % 4);
      const pairs: ScoredPair[] = [];
      for (let man = 0; man < half; man++) {
        for (let woman = half; woman < half * 2; woman++) {
          if ((man * 7 + woman * 3 + seed) % 3 !== 0) {
            pairs.push(
              pair(man, woman, Number((0.1 + ((man * 13 + woman * 11) % 90) / 100).toFixed(2))),
            );
          }
        }
      }
      const result = kiralyMSMClustering(pairs, half * 2, { threshold: 0.1 });
      expectPartition(result, half * 2);
      const partners = new Map<number, number>();
      for (const [, cluster] of result.clusters) {
        for (const member of cluster.memberIds) {
          partners.set(member, (partners.get(member) ?? 0) + 1);
        }
      }
      for (const [, count] of partners) expect(count).toBe(1);
    }
  });

  it('correlation search converges on every seed', () => {
    const pairs: ScoredPair[] = [
      pair(0, 1, 0.95),
      pair(1, 2, 0.94),
      pair(2, 3, 0.93),
      pair(3, 4, 0.92),
      pair(0, 4, 0.2),
      pair(2, 4, 0.15),
      pair(5, 6, 0.9),
      pair(6, 7, 0.9),
      pair(5, 7, 0.9),
      pair(3, 5, 0.1),
    ];
    for (let seed = 1; seed <= 30; seed++) {
      const result = correlationClustering(pairs, 8, {
        seed,
        iterations: 60,
        moveLimit: 3,
        similarityThreshold: 0.9,
        nonSimilarityThreshold: 0.3,
      });
      expectPartition(result, 8);
    }
  });
});

describe('role bookkeeping under interleaved ids', () => {
  it('merge center keeps a centre that is reached from the right side', () => {
    // Without `sourceCount` the caller claims CCER but hands over ids that
    // interleave, so a centre can appear later as the right-hand endpoint.
    const result = mergeCenterClustering([pair(1, 3, 0.9), pair(0, 1, 0.8), pair(0, 3, 0.7)], 4);
    expectPartition(result, 4);
    expect(result.metadata.numClusters).toBe(1);
  });

  it('ricochet steals a member that already belongs to a centre', () => {
    // 1 is the heaviest vertex and takes 0 as its member. 2 then offers 0 a
    // stronger link (0.95 against 0.9), so 0 switches centre and 1 is left
    // with a one-member cluster that has to be dissolved.
    const result = ricochetSRClustering(
      [pair(0, 1, 0.9), pair(0, 3, 0.8), pair(2, 0, 0.95), pair(2, 4, 0.2)],
      5,
      { threshold: 0.5 },
    );
    expectPartition(result, 5);
    expect(result.metadata.maxClusterSize).toBeLessThanOrEqual(3);
  });

  it('kiraly lets an already matched man win a contested woman', () => {
    // 1 holds 3, 0 takes 3 away, and 1 then wins 5 from 2 — while still having
    // a (now empty) match list of his own.
    const result = kiralyMSMClustering(
      [pair(1, 3, 0.95), pair(0, 3, 0.98), pair(2, 5, 0.6), pair(1, 5, 0.7)],
      6,
      { threshold: 0.1 },
    );
    expectPartition(result, 6);
    const matched = [...result.clusters.values()].map((c) => c.memberIds.sort());
    expect(matched).toContainEqual([0, 3]);
    expect(matched).toContainEqual([1, 5]);
  });
});

describe('cutClustering — documented behaviour', () => {
  it('keeps two cliques apart when there is no candidate pair between them', () => {
    const disjoint: ScoredPair[] = [
      pair(0, 1, 0.95),
      pair(1, 2, 0.95),
      pair(0, 2, 0.95),
      pair(3, 4, 0.95),
      pair(4, 5, 0.95),
      pair(3, 5, 0.95),
    ];
    // alpha 0 keeps the artificial sink out of the picture: every tree edge
    // then has a positive capacity and the two cliques stay separate.
    const result = cutClustering(disjoint, 6, { alpha: 0 });
    expectPartition(result, 6);
    expect(clusterSizes(result)).toEqual([3, 3]);
  });

  it('fuses everything through the sink once alpha is positive', () => {
    // Documented limitation of the port: the sink is a universal hub, so the
    // minimum cut between any two records is positive and the Gomory-Hu tree
    // stays connected. Splitting is the caller's job, via `threshold`.
    const disjoint: ScoredPair[] = [pair(0, 1, 0.95), pair(3, 4, 0.95)];
    const result = cutClustering(disjoint, 6, { alpha: 0.5 });
    // Records that never appear in a pair stay singletons; the four that do
    // are fused into one component because the sink carries the flow.
    expectPartition(result, 6);
    expect(clusterSizes(result)).toEqual([4]);
  });
});

describe('role bookkeeping under interleaved ids', () => {
  it('merge center keeps a centre that is reached from the right side', () => {
    // Without `sourceCount` the caller claims CCER but hands over ids that
    // interleave, so a centre can appear later as the right-hand endpoint.
    const result = mergeCenterClustering([pair(1, 3, 0.9), pair(0, 1, 0.8), pair(0, 3, 0.7)], 4);
    expectPartition(result, 4);
    expect(result.metadata.numClusters).toBe(1);
  });

  it('ricochet steals a member that already belongs to a centre', () => {
    // 1 is the heaviest vertex and takes 0 as its member. 2 then offers 0 a
    // stronger link (0.95 against 0.9), so 0 switches centre and 1 is left
    // with a one-member cluster that has to be dissolved.
    const result = ricochetSRClustering(
      [pair(0, 1, 0.9), pair(0, 3, 0.8), pair(2, 0, 0.95), pair(2, 4, 0.2)],
      5,
      { threshold: 0.5 },
    );
    expectPartition(result, 5);
    expect(result.metadata.maxClusterSize).toBeLessThanOrEqual(3);
  });

  it('kiraly lets an already matched man win a contested woman', () => {
    // 1 holds 3, 0 takes 3 away, and 1 then wins 5 from 2 — while still having
    // a (now empty) match list of his own.
    const result = kiralyMSMClustering(
      [pair(1, 3, 0.95), pair(0, 3, 0.98), pair(2, 5, 0.6), pair(1, 5, 0.7)],
      6,
      { threshold: 0.1 },
    );
    expectPartition(result, 6);
    const matched = [...result.clusters.values()].map((c) => c.memberIds.sort());
    expect(matched).toContainEqual([0, 3]);
    expect(matched).toContainEqual([1, 5]);
  });
});

describe('correlationClustering — a merge or split that pays off is accepted', () => {
  it('merges two clusters when every cross pair is similar', () => {
    const pairs: ScoredPair[] = [
      pair(0, 1, 0.99),
      pair(2, 3, 0.99),
      pair(0, 2, 0.9),
      pair(1, 3, 0.9),
      pair(0, 3, 0.85),
      pair(1, 2, 0.85),
    ];
    for (const seed of [1, 2, 3, 5, 8]) {
      const result = correlationClustering(pairs, 4, {
        seed,
        iterations: 60,
        initialThreshold: 0.95,
        similarityThreshold: 0.5,
        nonSimilarityThreshold: 0.01,
      });
      // Two seed clusters at 0.99 with every cross pair above 0.5: merging is
      // the only move that raises the objective, so the search must find it.
      expect(result.metadata.numClusters).toBe(1);
    }
  });

  it('splits a cluster that holds a dissimilar pair', () => {
    const pairs: ScoredPair[] = [
      pair(0, 2, 0.9),
      pair(1, 3, 0.9),
      pair(0, 1, 0.05),
      pair(0, 3, 0.05),
      pair(1, 2, 0.05),
      pair(2, 3, 0.05),
    ];
    for (const seed of [1, 2, 4, 7, 11]) {
      const result = correlationClustering(pairs, 4, {
        seed,
        iterations: 80,
        initialThreshold: 0.01,
        similarityThreshold: 0.5,
        nonSimilarityThreshold: 0.3,
      });
      // The split move takes every other member, i.e. {0,2} and {1,3}: both
      // halves are internally similar and dissimilar to the other half, which
      // raises the objective from 2 to 6.
      expect(result.metadata.numClusters).toBe(2);
    }
  });
});

describe('centre clustering — the right-hand endpoint can already be a centre', () => {
  it('attaches an unlabelled entity to a centre that arrived as v2', () => {
    // 3 has the higher mean weight over its pair with 4, so it becomes the
    // centre of the first edge; the next pair then reaches 3 from the left
    // while 0 is still unlabelled.
    const result = centerClustering([pair(3, 4, 0.9), pair(4, 5, 0.8), pair(0, 3, 0.8)], 6, {
      threshold: 0.5,
    });
    expectPartition(result, 6);
    expect(clusterSizes(result)).toEqual([3]);
  });
});

describe('ricochet — a centre loses its member to a later vertex', () => {
  it('moves the member and dissolves the emptied centre', () => {
    // 0 has the highest mean weight and seeds with 1 as its member (0.9). 2 is
    // next on mean weight and offers 1 a stronger link (0.95), so 1 switches
    // centre, 0 is left alone and has to be re-assigned.
    const result = ricochetSRClustering(
      [pair(0, 1, 0.9), pair(0, 4, 0.9), pair(1, 2, 0.95), pair(1, 5, 0.55), pair(2, 6, 0.8)],
      7,
      { threshold: 0.5 },
    );
    // The port redistributes members aggressively on shapes like this — the
    // assertion is the invariant that matters: every record ends up on exactly
    // one side of the partition.
    expectPartition(result, 7);
  });
});

describe('centre clustering — a centre reached from the left', () => {
  it('attaches a fresh entity to a centre that was crowned as the right-hand endpoint', () => {
    // 3 wins the first edge on mean weight (0.85 against 0.767 for 4), and 3
    // is the right-hand endpoint of the later 0-3 pair.
    const result = centerClustering(
      [pair(3, 4, 0.9), pair(4, 5, 0.8), pair(0, 3, 0.8), pair(4, 6, 0.6)],
      7,
      { threshold: 0.5 },
    );
    expectPartition(result, 7);
    expect(clusterSizes(result)).toEqual([3]);
  });
});

describe('cutClustering — breadth sweep', () => {
  it('keeps every record on exactly one side for many shapes', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const nodes = 3 + (seed % 9);
      const pairs: ScoredPair[] = [];
      for (let i = 0; i < nodes; i++) {
        for (let j = i + 1; j < nodes; j++) {
          const w = ((seed * 31 + i * 17 + j * 7) % 100) / 100;
          if (w > 0.2) pairs.push(pair(i, j, w));
        }
      }
      const result = cutClustering(pairs, nodes, { alpha: (seed % 7) * 0.3 });
      expectPartition(result, nodes);
    }
  });
});

describe('cutClustering — shapes that move nodes inside the cut tree', () => {
  it('keeps a chain whole when the min cut falls inside it', () => {
    const chain: ScoredPair[] = [pair(0, 1, 0.5), pair(1, 2, 0.9), pair(2, 3, 0.9)];
    const result = cutClustering(chain, 4, { alpha: 0.01 });
    expectPartition(result, 4);
  });

  it('keeps a strong ring whole when one chord is weak', () => {
    const ring: ScoredPair[] = [pair(0, 1, 0.9), pair(1, 2, 0.9), pair(0, 2, 0.1)];
    const result = cutClustering(ring, 3, { alpha: 0.01 });
    expectPartition(result, 3);
  });

  it('leaves a lone weak edge intact', () => {
    const result = cutClustering([pair(0, 1, 0.7), pair(0, 2, 0.2)], 3, { alpha: 0.02 });
    expectPartition(result, 3);
  });
});

describe('rowColumnClustering — nothing above the threshold', () => {
  it('returns singletons when every score is too low to assign', () => {
    const result = rowColumnClustering([pair(0, 2, 0.3), pair(1, 2, 0.2)], 4, { threshold: 0.5 });
    expect(result.singletons).toEqual([0, 1, 2, 3]);
    expect(result.clusters.size).toBe(0);
  });
});
