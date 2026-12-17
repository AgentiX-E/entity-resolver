/**
 * Meta-blocking engine — pyJedAI-compatible weighting schemes and pruning methods.
 *
 * Meta-blocking restructures a redundancy-positive block collection into a
 * new one that contains substantially fewer redundant comparisons while
 * maintaining the original number of matching ones.
 *
 * Ported from pyJedAI (University of Athens) — Python → TypeScript.
 *
 * Architecture:
 * 1. Token Blocking generates initial blocks
 * 2. Block Purging drops oversized blocks
 * 3. Weighting Scheme computes edge weights
 * 4. Pruning Method selects which edges to retain
 */

import type { CandidatePair, BlockingResult } from './types.js';
import { computeReductionRatio } from './types.js';
import { blockPurging } from './strategies.js';

// ══════════════════════════════════════════════════════════════
// Weighting schemes
// ══════════════════════════════════════════════════════════════

/**
 * Available meta-blocking weighting schemes.
 *
 * | Scheme   | Formula |
 * |----------|---------|
 * | CBS      | Co-occurrence count (raw frequency) |
 * | JACCARD  | |A ∩ B| / |A ∪ B| |
 * | COSINE   | |A ∩ B| / √(|A| × |B|) |
 * | DICE     | 2·|A ∩ B| / (|A| + |B|) |
 * | ECBS     | co-occur × log10(N/|A|) × log10(N/|B|) |
 * | EJS      | JS score × log10(distinct/comp[A]) × log10(distinct/comp[B]) |
 * | X2       | Chi-square statistic |
 */
export type WeightingScheme = 'CBS' | 'JACCARD' | 'COSINE' | 'DICE' | 'ECBS' | 'EJS' | 'X2';

// ══════════════════════════════════════════════════════════════
// Internal graph representation
// ══════════════════════════════════════════════════════════════

interface Edge {
  entityId: number;
  neighborId: number;
  weight: number;
}

interface EntityNeighborhood {
  edges: Edge[];
  /** Total number of distinct neighbors for this entity. */
  count: number;
}

/**
 * Build an entity-to-entity graph from blocks.
 *
 * For each block, creates edges between every pair of entities.
 * Co-occurrence counts accumulate across all blocks.
 */
function buildEntityGraph(
  records: readonly Record<string, unknown>[],
  blocks: Map<string, number[]>,
): {
  neighborhoods: Map<number, EntityNeighborhood>;
  totalBlocks: number;
  totalEntities: number;
} {
  const totalEntities = records.length;
  const coOccur = new Map<number, Map<number, number>>();
  const totalBlocks = blocks.size;

  for (const [, entities] of blocks) {
    for (let i = 0; i < entities.length; i++) {
      const a = entities[i]!;
      for (let j = i + 1; j < entities.length; j++) {
        const b = entities[j]!;
        // Increment co-occurrence bidirectionally
        if (!coOccur.has(a)) coOccur.set(a, new Map());
        if (!coOccur.has(b)) coOccur.set(b, new Map());
        coOccur.get(a)!.set(b, (coOccur.get(a)!.get(b) ?? 0) + 1);
        coOccur.get(b)!.set(a, (coOccur.get(b)!.get(a) ?? 0) + 1);
      }
    }
  }

  // Build neighborhoods
  const neighborhoods = new Map<number, EntityNeighborhood>();
  for (const [entityId, neighbors] of coOccur) {
    const edges: Edge[] = [];
    for (const [neighborId, count] of neighbors) {
      edges.push({ entityId, neighborId, weight: count });
    }
    neighborhoods.set(entityId, { edges, count: edges.length });
  }

  return { neighborhoods, totalBlocks, totalEntities };
}

/**
 * Compute the number of blocks each entity participates in.
 */
function computeEntityBlockCounts(
  blocks: Map<string, number[]>,
  _totalEntities: number,
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const [, entities] of blocks) {
    for (const id of entities) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

/** One cell of Pearson's chi-square sum. A zero expectation means the cell is
 *  structurally impossible (e.g. the entity is in every block), and such cells
 *  contribute nothing rather than an infinity. */
function chiSquareTerm(observed: number, expected: number): number {
  if (expected <= 0) return 0;
  return (observed - expected) ** 2 / expected;
}

/**
 * Apply a weighting scheme to all edges in the entity graph.
 */
function applyWeightingScheme(
  neighborhoods: Map<number, EntityNeighborhood>,
  scheme: WeightingScheme,
  blockCounts: Map<number, number>,
  totalBlocks: number,
): Map<number, Map<number, number>> {
  const weighted = new Map<number, Map<number, number>>();

  for (const [entityId, hood] of neighborhoods) {
    const entityBlocks = blockCounts.get(entityId)!;
    const weights = new Map<number, number>();

    for (const edge of hood.edges) {
      const neighborBlocks = blockCounts.get(edge.neighborId)!;
      const coOccurrence = edge.weight;

      let w: number;
      switch (scheme) {
        case 'CBS':
          w = coOccurrence;
          break;

        case 'JACCARD': {
          const entitySetSize = hood.count;
          const neighborSetSize = neighborhoods.get(edge.neighborId)!.count;
          w = coOccurrence / (entitySetSize + neighborSetSize - coOccurrence);
          break;
        }

        case 'COSINE': {
          const es = hood.count;
          const ns = neighborhoods.get(edge.neighborId)!.count;
          w = coOccurrence / Math.sqrt(es * ns);
          break;
        }

        case 'DICE': {
          const es = hood.count;
          const ns = neighborhoods.get(edge.neighborId)!.count;
          w = (2 * coOccurrence) / (es + ns);
          break;
        }

        case 'ECBS':
          w =
            coOccurrence *
            Math.log10(totalBlocks / entityBlocks) *
            Math.log10(totalBlocks / neighborBlocks);
          break;

        case 'EJS': {
          const es = hood.count;
          const ns = neighborhoods.get(edge.neighborId)!.count;
          const js = coOccurrence / (es + ns - coOccurrence);
          const distinctNeighbors = neighborhoods.size;
          w =
            js *
            Math.log10(distinctNeighbors / entityBlocks) *
            Math.log10(distinctNeighbors / neighborBlocks);
          break;
        }

        case 'X2': {
          // Pearson chi-square over the 2×2 block-membership table of the two
          // entities. The previous implementation summed two of the four cells
          // using a mis-signed second cell, which produced a statistic that was
          // not chi-square distributed and could not be compared across edges.
          const inBoth = coOccurrence;
          const onlyEntity = entityBlocks - coOccurrence;
          const onlyNeighbor = neighborBlocks - coOccurrence;
          const inNeither = totalBlocks - entityBlocks - neighborBlocks + coOccurrence;
          const eIn = (entityBlocks * neighborBlocks) / totalBlocks;
          const eOnlyEntity = (entityBlocks * (totalBlocks - neighborBlocks)) / totalBlocks;
          const eOnlyNeighbor = ((totalBlocks - entityBlocks) * neighborBlocks) / totalBlocks;
          const eInNeither =
            ((totalBlocks - entityBlocks) * (totalBlocks - neighborBlocks)) / totalBlocks;
          w =
            chiSquareTerm(inBoth, eIn) +
            chiSquareTerm(onlyEntity, eOnlyEntity) +
            chiSquareTerm(onlyNeighbor, eOnlyNeighbor) +
            chiSquareTerm(inNeither, eInNeither);
          break;
        }

        default:
          w = coOccurrence;
      }

      weights.set(edge.neighborId, Math.max(0, w));
    }

    weighted.set(entityId, weights);
  }

  return weighted;
}

// ══════════════════════════════════════════════════════════════
// Pruning methods
// ══════════════════════════════════════════════════════════════

/**
 * Available pruning methods.
 */
export type PruningMethod =
  | 'WEP' // Weighted Edge Pruning — retain edges above average weight
  | 'CEP' // Cardinality Edge Pruning — retain top-K edges globally
  | 'CNP' // Cardinality Node Pruning — retain top-K edges per entity
  | 'RCNP' // Reciprocal CNP — edge must be in top-K for both entities
  | 'WNP' // Weighted Node Pruning — retain edges above entity's average
  | 'BLAST' // Edge weight > 1/4 * (maxWeight_A + maxWeight_B)
  | 'RWNP' // Reciprocal WNP — edge above average in BOTH neighborhoods
  | 'CP'; // Comparison Propagation — keep all non-zero edges

// ══════════════════════════════════════════════════════════════
// Main meta-blocking pipeline
// ══════════════════════════════════════════════════════════════

export interface MetaBlockingConfig {
  /** Fields for token blocking. */
  readonly fields?: readonly string[];
  /** Weighting scheme. Default: 'CBS'. */
  readonly weightingScheme?: WeightingScheme;
  /** Pruning method. Default: 'WEP'. */
  readonly pruningMethod?: PruningMethod;
  /** Block purging max size. Default: 500. */
  readonly maxBlockSize?: number;
  /** Top-K for CEP/CNP methods. Default: 10. */
  readonly topK?: number;
}

/**
 * Run the full meta-blocking pipeline:
 * Token Blocking → Block Purging → Weighting → Pruning → Candidate Pairs.
 *
 * This implements the pyJedAI meta-blocking workflow in TypeScript.
 */
export function metaBlockingFull(
  records: readonly Record<string, unknown>[],
  config: MetaBlockingConfig = {},
): BlockingResult {
  const weightingScheme = config.weightingScheme ?? 'CBS';
  const pruningMethod = config.pruningMethod ?? 'WEP';
  const maxBlockSize = config.maxBlockSize ?? 500;
  const topK = config.topK ?? 10;
  const fields = config.fields ?? Object.keys(records[0] ?? {});

  // Step 1: Build token blocks
  const tokenBlocks = new Map<string, number[]>();
  for (let i = 0; i < records.length; i++) {
    const tokens = tokenizeRecordForBlocks(records[i]!, fields);
    for (const token of tokens) {
      const key = token.toLowerCase();
      if (!tokenBlocks.has(key)) tokenBlocks.set(key, []);
      tokenBlocks.get(key)!.push(i);
    }
  }
  const purged = blockPurging(tokenBlocks, maxBlockSize);

  // Step 3: Build entity graph
  const { neighborhoods, totalBlocks, totalEntities } = buildEntityGraph(records, purged);

  // Step 4: Apply weighting scheme
  const blockCounts = computeEntityBlockCounts(purged, totalEntities);
  const weights = applyWeightingScheme(neighborhoods, weightingScheme, blockCounts, totalBlocks);

  // Step 5: Apply pruning
  const retainedEdges = pruneEdges(neighborhoods, weights, pruningMethod, topK);

  // Step 6: Convert to candidate pairs
  const pairSet = new Set<string>();
  const pairs: CandidatePair[] = [];
  for (const [entityId, neighbors] of retainedEdges) {
    for (const neighborId of neighbors) {
      const key = entityId < neighborId ? `${entityId}:${neighborId}` : `${neighborId}:${entityId}`;
      if (!pairSet.has(key)) {
        pairSet.add(key);
        pairs.push({
          leftId: entityId < neighborId ? entityId : neighborId,
          rightId: entityId < neighborId ? neighborId : entityId,
        });
      }
    }
  }

  const total = records.length;
  const totalPossible = (total * (total - 1)) / 2;
  return {
    pairs,
    blockCount: purged.size,
    totalRecords: total,
    reductionRatio: computeReductionRatio(pairs.length, totalPossible),
  };
}

/** Tokenize a single record for blocking. */
function tokenizeRecordForBlocks(
  record: Record<string, unknown>,
  fields: readonly string[],
): string[] {
  const tokens: string[] = [];
  for (const field of fields) {
    const value = record[field];
    if (typeof value === 'string' && value.length > 0) {
      tokens.push(...value.split(/[\W_]+/).filter((t) => t.length > 0));
    }
  }
  return tokens;
}

/**
 * Apply the selected pruning method to retain a subset of edges.
 */
function pruneEdges(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  method: PruningMethod,
  topK: number,
): Map<number, Set<number>> {
  const retained = new Map<number, Set<number>>();

  switch (method) {
    case 'WEP':
      return wepPrune(neighborhoods, weights, retained);

    case 'CEP':
      return cepPrune(neighborhoods, weights, topK, retained);

    case 'CNP':
      return cnpPrune(neighborhoods, weights, topK, retained);

    case 'RCNP':
      return rcnpPrune(neighborhoods, weights, topK, retained);

    case 'WNP':
      return wnpPrune(neighborhoods, weights, retained);

    case 'BLAST':
      return blastPrune(neighborhoods, weights, retained);

    case 'RWNP':
      return rwnpPrune(neighborhoods, weights, retained);

    case 'CP':
      return cpPrune(neighborhoods, weights, retained);

    default:
      return wepPrune(neighborhoods, weights, retained);
  }
}

/** Weighted Edge Pruning: retain edges with weight >= average. */
function wepPrune(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  // The `void neighborhoods` line that used to sit here claimed the parameter
  // was unused. It is used, four lines below, to iterate the neighbourhoods the
  // weights are keyed by — so the statement was not a defensive discard, it was
  // a wrong comment that the rule caught.
  // Compute global average weight
  let totalWeight = 0;
  let totalEdges = 0;
  for (const [, wmap] of weights) {
    for (const [, w] of wmap) {
      totalWeight += w;
      totalEdges++;
    }
  }
  const avg = totalEdges > 0 ? totalWeight / totalEdges : 0;

  for (const [entityId, hood] of neighborhoods) {
    // `weights` has an entry for every neighbourhood, so the lookup cannot miss.
    const entityWeights = weights.get(entityId)!;

    const kept = new Set<number>();
    for (const edge of hood.edges) {
      const w = entityWeights.get(edge.neighborId)!;
      if (w >= avg) kept.add(edge.neighborId);
    }
    if (kept.size > 0) retained.set(entityId, kept);
  }

  return retained;
}

/** Cardinality Edge Pruning: retain top-K edges globally. */
function cepPrune(
  _neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  topK: number,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  // Unused: CEP orders by global weight, not by per-entity structure. Named to
  // say so rather than silenced with a `void` statement.
  const allEdges: { entityId: number; neighborId: number; weight: number }[] = [];
  for (const [entityId, wmap] of weights) {
    for (const [neighborId, w] of wmap) {
      allEdges.push({ entityId, neighborId, weight: w });
    }
  }
  allEdges.sort((a, b) => b.weight - a.weight);

  const selected = allEdges.slice(0, topK);
  for (const edge of selected) {
    if (!retained.has(edge.entityId)) retained.set(edge.entityId, new Set());
    retained.get(edge.entityId)!.add(edge.neighborId);
    if (!retained.has(edge.neighborId)) retained.set(edge.neighborId, new Set());
    retained.get(edge.neighborId)!.add(edge.entityId);
  }

  return retained;
}

/** Cardinality Node Pruning: retain top-K edges per entity. */
function cnpPrune(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  topK: number,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  for (const [entityId, hood] of neighborhoods) {
    // `weights` has an entry for every neighbourhood, so the lookup cannot miss.
    const entityWeights = weights.get(entityId)!;

    // Sort edges by weight descending
    const sorted = hood.edges
      .map((e) => ({ id: e.neighborId, w: entityWeights.get(e.neighborId)! }))
      .sort((a, b) => b.w - a.w);

    const kept = new Set<number>();
    for (let i = 0; i < Math.min(topK, sorted.length); i++) {
      kept.add(sorted[i]!.id);
    }
    if (kept.size > 0) retained.set(entityId, kept);
  }

  return retained;
}

/** Reciprocal CNP: edge must be in top-K for BOTH entities. */
function rcnpPrune(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  topK: number,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  // First pass: compute top-K for each entity
  const topSets = new Map<number, Set<number>>();
  for (const [entityId, hood] of neighborhoods) {
    // `weights` has an entry for every neighbourhood, so the lookup cannot miss.
    const entityWeights = weights.get(entityId)!;
    const sorted = hood.edges
      .map((e) => ({ id: e.neighborId, w: entityWeights.get(e.neighborId)! }))
      .sort((a, b) => b.w - a.w);
    const top = new Set<number>();
    for (let i = 0; i < Math.min(topK, sorted.length); i++) {
      top.add(sorted[i]!.id);
    }
    topSets.set(entityId, top);
  }

  // Second pass: reciprocal check
  for (const [entityId, top] of topSets) {
    const kept = new Set<number>();
    for (const neighborId of top) {
      const neighborTop = topSets.get(neighborId);
      if (neighborTop?.has(entityId)) {
        kept.add(neighborId);
      }
    }
    if (kept.size > 0) retained.set(entityId, kept);
  }

  return retained;
}

/** Weighted Node Pruning: retain edges above entity's average weight. */
function wnpPrune(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  for (const [entityId, hood] of neighborhoods) {
    const entityWeights = weights.get(entityId)!;
    // A neighbourhood exists only because the entity appeared in a pair, so it
    // always carries at least one edge.
    // Compute per-entity average
    let sum = 0;
    for (const edge of hood.edges) {
      sum += entityWeights.get(edge.neighborId)!;
    }
    const avg = sum / hood.edges.length;

    const kept = new Set<number>();
    for (const edge of hood.edges) {
      const w = entityWeights.get(edge.neighborId)!;
      if (w >= avg) kept.add(edge.neighborId);
    }
    if (kept.size > 0) retained.set(entityId, kept);
  }

  return retained;
}

/** BLAST: edge weight >= 1/4 * (maxWeight_A + maxWeight_B). */
function blastPrune(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  for (const [entityId, hood] of neighborhoods) {
    // `weights` has an entry for every neighbourhood, so the lookup cannot miss.
    const entityWeights = weights.get(entityId)!;

    // Compute max weight for this entity
    let maxA = 0;
    for (const edge of hood.edges) {
      const w = entityWeights.get(edge.neighborId)!;
      if (w > maxA) maxA = w;
    }

    const kept = new Set<number>();
    for (const edge of hood.edges) {
      const w = entityWeights.get(edge.neighborId)!;
      // Get max weight for neighbor
      const neighborWeights = weights.get(edge.neighborId);
      let maxB = 0;
      if (neighborWeights) {
        for (const [, nw] of neighborWeights) {
          if (nw > maxB) maxB = nw;
        }
      }
      const threshold = 0.25 * (maxA + maxB);
      if (w >= threshold) kept.add(edge.neighborId);
    }
    if (kept.size > 0) retained.set(entityId, kept);
  }

  return retained;
}

/** Reciprocal WNP: edge above average in BOTH neighborhoods. */
function rwnpPrune(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  // Compute per-entity averages
  const averages = new Map<number, number>();
  for (const [entityId, hood] of neighborhoods) {
    const entityWeights = weights.get(entityId)!;
    let sum = 0;
    for (const edge of hood.edges) {
      sum += entityWeights.get(edge.neighborId)!;
    }
    averages.set(entityId, sum / hood.edges.length);
  }

  // Reciprocal check
  for (const [entityId, hood] of neighborhoods) {
    // `weights` has an entry for every neighbourhood, so the lookup cannot miss.
    const entityWeights = weights.get(entityId)!;
    const avgA = averages.get(entityId)!;

    const kept = new Set<number>();
    for (const edge of hood.edges) {
      const w = entityWeights.get(edge.neighborId)!;
      const avgB = averages.get(edge.neighborId)!;
      if (w >= avgA && w >= avgB) kept.add(edge.neighborId);
    }
    if (kept.size > 0) retained.set(entityId, kept);
  }

  return retained;
}

/** Comparison Propagation: retain all edges with weight > 0. */
function cpPrune(
  neighborhoods: Map<number, EntityNeighborhood>,
  weights: Map<number, Map<number, number>>,
  retained: Map<number, Set<number>>,
): Map<number, Set<number>> {
  for (const [entityId, hood] of neighborhoods) {
    // `weights` has an entry for every neighbourhood, so the lookup cannot miss.
    const entityWeights = weights.get(entityId)!;

    const kept = new Set<number>();
    for (const edge of hood.edges) {
      const w = entityWeights.get(edge.neighborId)!;
      if (w > 0) kept.add(edge.neighborId);
    }
    if (kept.size > 0) retained.set(entityId, kept);
  }

  return retained;
}
