# Results, Serialization, and Determinism

This page documents the exact shape of a `PipelineResult`, how to serialize it
safely, and how to obtain a reproducible digest across runs.

## Result shape

`runPipeline(records, config)` resolves to a `PipelineResult`:

```typescript
interface PipelineResult {
  clusters: ReadonlyMap<string, Cluster>;
  scoredPairs: readonly ScoredPair[];
  singletons: readonly number[];
  statistics: PipelineStatistics;
  diagnostics: DiagnosticData;
  boundaryGate?: BoundaryGateReport; // only when config.boundaryGate ran
}

interface Cluster {
  clusterId: string;        // e.g. "cc_0", "cc_3"
  memberIds: number[];      // zero-based indices into the input `records`
  cohesion: number;         // average pairwise similarity within the cluster
}

interface ScoredPair {
  leftId: number;           // zero-based index into `records`
  rightId: number;          // zero-based index into `records`
  score: number;            // aggregate similarity in [0, 1]
  probability?: number;     // Fellegi–Sunter posterior, when available
  weight?: number;          // posterior log-odds in bits (log2), before squashing
}
```

Key facts:

- **`memberIds` are indices, not record IDs.** They index the array you passed
  to `runPipeline`, in the order you passed it. If your records carry their own
  `id` field, map through it yourself:
  `cluster.memberIds.map((i) => records[i].id)`.
- **`clusters` is a `Map`.** `JSON.stringify(result.clusters)` produces `{}`
  because `Map` entries are not enumerable own properties. Convert it first:
  `Array.from(result.clusters.values())` or `[...result.clusters.entries()]`.
- **`singletons`** are the indices of records that matched no other record.
  Every record index appears exactly once across `clusters` and `singletons`.
- **`clusterId` is derived from the clustering algorithm and the union-find
  root**, so it is stable for the same input and configuration but is not a
  persistent entity identifier across different datasets.

### JSON example

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';

const records = [
  { name: 'John Smith', city: 'NYC' },
  { name: 'Jon Smith',  city: 'NYC' },
  { name: 'Jane Doe',   city: 'LA'  },
];

const result = await runPipeline(records, {
  blocking: { passes: [{ fields: ['name'], transforms: ['strip', 'lowercase'], strategy: 'token' }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'exact_match', threshold: 0.95 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  matchThreshold: 0.5,
});

console.log(JSON.stringify([...result.clusters.values()], null, 2));
// [
//   {
//     "clusterId": "cc_0",
//     "memberIds": [0, 1],
//     "cohesion": 0
//   }
// ]
console.log(result.singletons); // [2]
```

## Determinism and reproducible digests

Every field except `statistics.executionTimeMs` is a deterministic function of
the input records and the configuration:

| Field | Stable across runs? |
| --- | --- |
| `clusters` (after sorting) | Yes |
| `scoredPairs` (after sorting) | Yes |
| `singletons` (after sorting) | Yes |
| `statistics.totalRecords` / `totalClusters` / `matchedRecords` / `matchRate` / `averageClusterSize` / `maxClusterSize` | Yes |
| `statistics.executionTimeMs` | **No** — wall clock |
| `diagnostics.muParameters` | Yes (map iteration order is insertion order, which is stable) |
| `diagnostics.matchWeightDistribution` | Yes |
| `boundaryGate` | Yes for a fixed set of model replies; the model itself is not deterministic |

Use **`toCanonicalResult(result)`** to get a plain, JSON-serialisable projection
with every collection in a total order and the wall-clock field removed:

```typescript
import { runPipeline, toCanonicalResult } from '@agentix-e/entity-resolver';

const canonical = toCanonicalResult(result);
const digest = JSON.stringify(canonical);
```

The projection rules are:

- `clusters` becomes an array sorted by the smallest member index, then by
  `clusterId`; each `memberIds` array is sorted ascending.
- `scoredPairs` is sorted by `leftId`, then `rightId`, with a fixed property
  order (`leftId`, `rightId`, `score`, optional `probability`, optional
  `weight`).
- `singletons` is sorted ascending.
- `diagnostics.muParameters` becomes an array sorted by field name, and each
  field's `m`/`u` maps become arrays sorted by `field:level` key.
- `diagnostics.matchWeightDistribution` is sorted by `minWeight`, then
  `maxWeight`.
- `statistics` drops `executionTimeMs`.

`toCanonicalResult` does not mutate its input. Two runs over the same records
and configuration produce byte-identical `JSON.stringify(toCanonicalResult(...))`
output, which makes it suitable for snapshot tests, cache keys, and audit logs.

```typescript
import { createHash } from 'node:crypto';

const hash = createHash('sha256')
  .update(JSON.stringify(toCanonicalResult(result)))
  .digest('hex');
```

> **Model-assisted runs are not deterministic.** When `config.boundaryGate` is
> configured, the model's verdicts vary between calls. The deterministic tiers
> (pattern extraction, lexical scoring, clustering) are bit-identical; a
> boundary-gated run is only reproducible with a fixed set of verdicts.

## Linkage results

`runSqlLinkage(left, right, config, backend)` returns `SqlPipelineResult`:

```typescript
interface SqlPipelineResult {
  pairs: {
    leftId: number;       // index into `left`
    rightId: number;      // index into `right`
    score: number;
    probability: number;
    weight: number;
  }[];
  timing: { blockingMs: number; comparisonMs: number; emMs: number };
  stats: { inputRows: number; blockedPairs: number; scoredPairs: number };
  boundaryGate?: BoundaryGateReport;
}
```

Pair IDs are indices into `left` and `right` respectively, not into a
concatenated array, and only cross-source pairs are emitted. `timing` is wall
clock and therefore not part of a reproducible digest; `pairs` and `stats` are
stable for the same inputs.
