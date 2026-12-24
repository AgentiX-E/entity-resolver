// Clustering algorithms for entity-resolver.
// Transforms scored pairs into entity clusters.

import type { ScoredPair, EntityId, Cluster } from '../types/core.js';
import { ClusteringError } from '../errors/hierarchy.js';

export interface ClusteringResult {
  readonly clusters: ReadonlyMap<EntityId, Cluster>;
  readonly singletons: readonly number[];
  readonly metadata: ClusteringMetadata;
}

export interface ClusteringMetadata {
  readonly numClusters: number;
  readonly numSingletons: number;
  readonly averageClusterSize: number;
  readonly maxClusterSize: number;
  readonly totalRecords: number;
}

// Union-Find helper
function ufFind(parent: number[], x: number): number {
  let root = parent[x]!;
  if (root !== x) {
    // Path compression: point the node straight at the set representative.
    root = ufFind(parent, root);
    parent[x] = root;
  }
  return root;
}

/** Ids must address a record in `[0, totalRecords)`.
 *
 *  Scorers can emit pairs that reference ids outside the corpus they were built
 *  from (for example a stale index after filtering). Such a pair cannot be
 *  placed in the partition, and letting it through corrupts the union-find
 *  size array, so every entry point drops it. */
function isInRange(id: number, totalRecords: number): boolean {
  return id >= 0 && id < totalRecords;
}

function ufUnion(parent: number[], size: number[], a: number, b: number): void {
  const ra = ufFind(parent, a);
  const rb = ufFind(parent, b);
  if (ra === rb) return;

  // Union by size: attach smaller tree under larger tree
  // Every root carries its component size, seeded to 1 at construction.
  if (size[ra]! < size[rb]!) {
    parent[ra] = rb;
    size[rb] = size[rb]! + size[ra]!;
  } else {
    parent[rb] = ra;
    size[ra] = size[ra]! + size[rb]!;
  }
}

// ════════════════════════════════════════════════════════════
// Strategy 1: Connected Components
// ════════════════════════════════════════════════════════════

export function connectedComponents(
  pairs: readonly ScoredPair[],
  totalRecords: number,
  threshold: number,
): ClusteringResult {
  const parent = Array.from({ length: totalRecords }, (_, i) => i);
  const size = new Array<number>(totalRecords).fill(1);
  for (const pair of pairs) {
    if (!isInRange(pair.leftId, totalRecords) || !isInRange(pair.rightId, totalRecords)) continue;
    if (pair.score >= threshold || (pair.probability ?? 0) >= threshold) {
      ufUnion(parent, size, pair.leftId, pair.rightId);
    }
  }
  return buildResult(parent, totalRecords, 'cc');
}

// ════════════════════════════════════════════════════════════
// Strategy 2: DBSCAN
// ════════════════════════════════════════════════════════════

export function dbscanClustering(
  pairs: readonly ScoredPair[],
  totalRecords: number,
  eps: number,
  minPts: number,
): ClusteringResult {
  const neighbors = Array.from({ length: totalRecords }, () => [] as number[]);
  for (const pair of pairs) {
    if (!isInRange(pair.leftId, totalRecords) || !isInRange(pair.rightId, totalRecords)) continue;
    const effScore = Math.max(pair.score, pair.probability ?? 0);
    if (effScore >= eps) {
      neighbors[pair.leftId]!.push(pair.rightId);
      neighbors[pair.rightId]!.push(pair.leftId);
    }
  }

  const labels = new Array<number>(totalRecords).fill(-1);
  const visitedSet = new Set<number>();
  let clusterId = 0;

  // Note: DBSCAN minPts counts NEIGHBORS only (not self), unlike sklearn's
  // implementation which includes the point itself. To match sklearn behavior,
  // pass minPts = sklearn_minPts - 1.
  for (let i = 0; i < totalRecords; i++) {
    if (labels[i] !== -1) continue;
    const nbrs = neighbors[i]!;
    if (nbrs.length < minPts) {
      labels[i] = -2;
      continue;
    }
    labels[i] = clusterId;
    const seeds = [...nbrs];
    visitedSet.clear();
    for (const n of nbrs) visitedSet.add(n);
    for (const point of seeds) {
      if (labels[point] === -2) labels[point] = clusterId;
      if (labels[point] !== -1) continue;
      labels[point] = clusterId;
      const pointNbrs = neighbors[point]!;
      if (pointNbrs.length >= minPts) {
        for (const n of pointNbrs) {
          if (!visitedSet.has(n)) {
            visitedSet.add(n);
            seeds.push(n);
          }
        }
      }
    }
    clusterId++;
  }

  return buildFromLabels(labels, totalRecords, 'dbscan');
}

// ════════════════════════════════════════════════════════════
// Strategy 3: Unique Mapping
// ════════════════════════════════════════════════════════════

export function uniqueMapping(
  pairs: readonly ScoredPair[],
  totalRecords: number,
  threshold: number,
): ClusteringResult {
  // Ties are broken by record id so the greedy result does not depend on the
  // order the pairs arrived in: SQL row order is not guaranteed, and a tied
  // edge chooses which of two competing merges happens.
  const sorted = [...pairs].sort(
    (a, b) => b.score - a.score || a.leftId - b.leftId || a.rightId - b.rightId,
  );
  const used = new Set<number>();
  const parent = Array.from({ length: totalRecords }, (_, i) => i);
  const size = new Array<number>(totalRecords).fill(1);

  for (const pair of sorted) {
    if (pair.score < threshold) break;
    if (!isInRange(pair.leftId, totalRecords) || !isInRange(pair.rightId, totalRecords)) continue;
    if (used.has(pair.leftId) || used.has(pair.rightId)) continue;
    used.add(pair.leftId);
    used.add(pair.rightId);
    ufUnion(parent, size, pair.leftId, pair.rightId);
  }

  return buildResult(parent, totalRecords, 'unique');
}

/**
 * Merge policy: how accepted pairs become clusters.
 *
 * - `connected`: union-find connected components (transitive closure). A chain
 *   of pairs merges every record it touches into one cluster, which is right
 *   when entities can have three or more records but lets one false positive
 *   chain two entities together.
 * - `unique`: greedy one-to-one matching (best match). Pairs are accepted in
 *   descending score order and only while both endpoints are still free, so a
 *   record joins at most one cluster and no edge propagates. Measured on the
 *   nine WDC Products multi-class cells at +0.0407 B-cubed mean over connected
 *   components (9/9), because those entities have exactly two offers each and
 *   transitive closure was chaining them.
 */
export type MergePolicy = 'connected' | 'unique';

/**
 * Cluster scored pairs with the configured merge policy.
 *
 * Defaults to `connected` so callers that do not opt in keep the historical
 * transitive-closure behaviour. An unknown policy throws rather than silently
 * falling back, because the partition changes with the policy.
 */
export function clusterScoredPairs(
  pairs: readonly ScoredPair[],
  totalRecords: number,
  threshold: number,
  policy: MergePolicy = 'connected',
): ClusteringResult {
  switch (policy) {
    case 'connected':
      return connectedComponents(pairs, totalRecords, threshold);
    case 'unique':
      return uniqueMapping(pairs, totalRecords, threshold);
    default: {
      const unknown: never = policy;
      throw new ClusteringError(`Unknown merge policy: ${String(unknown)}`);
    }
  }
}

// ════════════════════════════════════════════════════════════
// Helpers
// ════════════════════════════════════════════════════════════

function buildResult(parent: number[], n: number, method: string): ClusteringResult {
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const root = ufFind(parent, i);
    const g = groups.get(root) ?? [];
    g.push(i);
    groups.set(root, g);
  }
  return finalize(groups, n, method);
}

function buildFromLabels(labels: number[], n: number, method: string): ClusteringResult {
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const label = labels[i]!;
    // DBSCAN marks noise with -1. It gets a group of its own so `finalize`
    // reports it as a singleton; dropping it left the partition incomplete and
    // made singletons silently disappear from the result.
    const key = label < 0 ? -1 - i : label;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [i]);
    else group.push(i);
  }
  return finalize(groups, n, method);
}

function finalize(groups: Map<number, number[]>, n: number, method: string): ClusteringResult {
  const clusters = new Map<EntityId, Cluster>();
  const singletons: number[] = [];
  for (const [root, members] of groups) {
    if (members.length === 1) {
      singletons.push(members[0]!);
      continue;
    }
    const cid: EntityId = `${method}_${root}`;
    clusters.set(cid, { clusterId: cid, memberIds: members, cohesion: 0 });
  }
  const sum = [...clusters.values()].reduce((s, c) => s + c.memberIds.length, 0);
  return {
    clusters,
    singletons,
    metadata: {
      numClusters: clusters.size,
      numSingletons: singletons.length,
      averageClusterSize: clusters.size > 0 ? sum / clusters.size : 0,
      maxClusterSize: Math.max(0, ...[...clusters.values()].map((c) => c.memberIds.length)),
      totalRecords: n,
    },
  };
}
