# Getting Started

Get your first entity resolver pipeline running in under 5 minutes.

## Installation

```bash
npm install @agentix-e/entity-resolver
```

One package ships every runtime adapter as a subpath entry point:

| Import | Runtime | I/O | Use it for |
|--------|---------|-----|------------|
| `@agentix-e/entity-resolver` | any JS runtime | **pure** | computation engine: pipeline, scorers, blocking, clustering, evaluation, PPRL, active learning |
| `@agentix-e/entity-resolver/node` | Node.js | I/O | DuckDB / PostgreSQL stores, `resolveStorage`, SQL backends |
| `@agentix-e/entity-resolver/browser` | browser | I/O | IndexedDB, DuckDB WASM (OPFS), Web Worker pool |
| `@agentix-e/entity-resolver/extract` | any JS runtime | pure + optional model/network | document and text entity extraction (patterns, ONNX, LLM) |
| `@agentix-e/entity-resolver/visual` | browser / DOM | pure | diagnostic data API, headless state machines, Web Components |
| `@agentix-e/entity-resolver/studio` | browser / DOM | pure | interactive pair-review session |
| `@agentix-e/entity-resolver/server` | Node.js | I/O | stateless HTTP / MCP service |
| `@agentix-e/entity-resolver/cli` | Node.js | I/O | `entity-resolver` command-line tool |

The root entry point does **not** re-export the extraction API; import
extraction functions from `@agentix-e/entity-resolver/extract`. The root is
safe to bundle for any runtime and depends on no database driver.

Optional model runtimes (`@xenova/transformers`, `@huggingface/transformers`,
`gliner`, `@duckdb/duckdb-wasm`) are optional peers — install only the ones your
workload uses. They are loaded lazily and never at import time.

## 5-Minute Quick Start

### Node.js: Deduplicate a CSV File

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';
import { resolveStorage } from '@agentix-e/entity-resolver/node';
import { readFileSync } from 'node:fs';

// 1. Read your data
const raw = readFileSync('./customers.csv', 'utf-8');
const lines = raw.trim().split('\n');
const headers = lines[0]!.split(',');
const records = lines.slice(1).map((line) => {
  const values = line.split(',');
  const rec: Record<string, string> = {};
  headers.forEach((h, i) => { rec[h.trim()] = values[i]!.trim(); });
  return rec;
});

// 2. Describe how each field compares: first level whose threshold is met wins
const comparisons = headers.map((h) => ({
  field: h.trim(),
  scorerName: 'jaro_winkler',
  levels: [
    { label: 'exact_match', threshold: 0.95 },
    { label: 'moderate_match', threshold: 0.8 },
    { label: 'weak_match', threshold: 0.5 },
  ],
}));

// 3. Run the pipeline
const result = await runPipeline(records, {
  blocking: {
    passes: [{
      fields: headers.map(h => h.trim()).slice(0, 2),
      transforms: ['strip', 'lowercase'],
      strategy: 'token',
    }],
  },
  comparisons,
  matchThreshold: 0.7,
  autoConfigure: true,
});

// 4. View results
console.log(`Found ${result.statistics.matchedRecords} matched records`);
console.log(`${result.clusters.size} clusters identified`);

for (const [cid, cluster] of result.clusters) {
  if (cluster.memberIds.length > 1) {
    console.log(`\nCluster ${cid}:`);
    for (const id of cluster.memberIds) {
      console.log(`  - ${JSON.stringify(records[id as number])}`);
    }
  }
}
```

### Browser: Deduplicate In-Memory Data

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';

const records = [
  { name: 'John Smith',  dob: '1990-01-15', city: 'New York' },
  { name: 'Jon Smyth',   dob: '1990-01-15', city: 'NYC' },
  { name: 'Jane Doe',    dob: '1985-06-20', city: 'Los Angeles' },
];

const result = await runPipeline(records, {
  blocking: {
    passes: [{ fields: ['name', 'dob'], transforms: ['strip', 'lowercase'], strategy: 'token' }],
  },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
    {
      field: 'dob',
      scorerName: 'exact',
      levels: [{ label: 'match', isExact: true }],
    },
  ],
  matchThreshold: 0.7,
});

// result.clusters is a Map<clusterId, Cluster>; memberIds are record indices
// result.scoredPairs contains pairwise probabilities and log-odds weights
// result.diagnostics contains the learned m/u parameters and weight histogram
```

### Two-Source Linkage (DBLP-ACM, Amazon-Google, etc.)

For datasets where records come from separate sources and should only match across sources (not within), use the linkage API:

```typescript
import { runSqlLinkage } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

const dblp = [
  { title: 'Deep Learning', authors: 'Y. LeCun', year: '2015' },
];
const acm = [
  { title: 'Deep Learning Methods', authors: 'Y. LeCun', year: '2015' },
];

const backend = new NodeDuckDBBackend(':memory:');
const config = {
  blocking: { passes: [{ fields: ['title'], transforms: ['strip', 'lowercase'] }] },
  comparisons: [
    {
      field: 'title',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
    {
      field: 'year',
      scorerName: 'exact',
      levels: [{ label: 'match', isExact: true }],
    },
  ],
  matchThreshold: 0.5,
};
const result = await runSqlLinkage(dblp, acm, config, backend);
// result.pairs: cross-source pairs only (no dblp↔dblp or acm↔acm);
// leftId indexes `dblp`, rightId indexes `acm`.
await backend.close();
```

### Node: SQL pushdown and the persistence registry

```typescript
import { runPipeline, StorageRegistry } from '@agentix-e/entity-resolver';
import {
  NodeDuckDBBackend,
  createNodeStorageRegistry,
  resolveStorage,
} from '@agentix-e/entity-resolver/node';

// 1. SQL pushdown backend: blocking, comparisons and scoring run in DuckDB.
const backend = new NodeDuckDBBackend(':memory:');
const result = await runPipeline(records, config, { sqlBackend: backend });
await backend.close();

// 2. Persistence: the Node default registry knows memory, duckdb and postgres.
const { store, backend: engine, persistent, degraded } = await resolveStorage({
  backend: 'duckdb',
  duckdbPath: './er.duckdb',
});

// 3. Custom engines: register an IStorageProvider on a registry, or inject one.
const registry: StorageRegistry = createNodeStorageRegistry();
console.log(registry.list()); // ['memory', 'duckdb', 'postgres']
```

The root entry point defines `StorageRegistry` / `IStorageProvider` / `IEntityStore`
and imports no database driver; `@agentix-e/entity-resolver/node` supplies the
Node providers and the `resolveStorage` default.

## Next Steps

- [Configuration and Auto-Configuration](/guide/configuration) — `PipelineConfig`, `autoConfigure`, and the Fellegi–Sunter flow
- [Results, Serialization, and Determinism](/guide/results) — result shapes and `toCanonicalResult`
- [Review Workflow](/guide/review-workflow) — human labels, persistence, and feedback
- [Benchmark Reproduction](/guide/benchmarks) — commands and metric definitions
- [Core Concepts](/guide/core-concepts) — Deep-dive into FS model, blocking, and scoring
- [Scenario: Customer Deduplication](/guide/scenario-dedupe) — Practical walkthrough with code
- [Scenario: Product Catalog Linking](/guide/scenario-linkage) — Cross-source matching
- [Storage Backends](/guide/storage-backends) — Memory, IndexedDB, DuckDB, PostgreSQL, WASM
- [Production Deployment](/guide/production) — Docker, mTLS, auth, monitoring
- [API Reference](/api/core/) — Full type-safe API documentation
- [Migrating from Splink](/guide/migration) — Migration guide for Splink users

