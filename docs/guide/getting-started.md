# Getting Started

Get your first entity resolver pipeline running in under 5 minutes.

## Installation

```bash
npm install @agentix-e/entity-resolver
```

One package ships every runtime adapter as a subpath entry point:

| Import | Use it for |
|--------|------------|
| `@agentix-e/entity-resolver` | the computation engine (always available) |
| `@agentix-e/entity-resolver/node` | Node.js file I/O, DuckDB, PostgreSQL, SQL backends |
| `@agentix-e/entity-resolver/browser` | durable IndexedDB, DuckDB WASM, Web Workers |
| `@agentix-e/entity-resolver/extract` | document and text entity extraction |
| `@agentix-e/entity-resolver/visual` | diagnostic charts and Web Components |
| `@agentix-e/entity-resolver/studio` | interactive pair-review UI |
| `@agentix-e/entity-resolver/server` | stateless HTTP / MCP service |
| `@agentix-e/entity-resolver/cli` | `entity-resolver` command-line tool |

Optional model runtimes (`@xenova/transformers`, `@huggingface/transformers`,
`gliner`, `@duckdb/duckdb-wasm`) are optional peers — install only the ones your
workload uses.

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

// 2. Auto-configure comparisons and blocking
const comparisons = headers.map((h) => ({
  field: h.trim(),
  scorer: 'jaro_winkler' as const,
  weight: 1.0 / headers.length,
}));

// 3. Run the pipeline
const result = await runPipeline(records, {
  blocking: {
    passes: [{
      fields: headers.map(h => h.trim()).slice(0, 2),
      transforms: ['strip', 'lowercase'],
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
    passes: [{ fields: ['name', 'dob'], transforms: ['strip', 'lowercase'] }],
  },
  comparisons: [
    { field: 'name', scorer: 'jaro_winkler', weight: 0.5 },
    { field: 'dob',  scorer: 'exact',        weight: 0.5 },
  ],
  matchThreshold: 0.7,
  autoConfigure: true,
});

// result.clusters contains grouped record IDs
// result.scoredPairs contains pairwise probabilities
// result.diagnostics contains waterfall and charts data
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
const result = await runSqlLinkage(dblp, acm, config, backend);
// result.pairs: cross-source pairs only (no dblp↔dblp or acm↔acm)
await backend.close();
```

## Next Steps

- [Core Concepts](/guide/core-concepts) — Deep-dive into FS model, blocking, and scoring
- [Scenario: Customer Deduplication](/guide/scenario-dedupe) — Practical walkthrough with code
- [Scenario: Product Catalog Linking](/guide/scenario-linkage) — Cross-source matching
- [Storage Backends](/guide/storage-backends) — Memory, IndexedDB, DuckDB, PostgreSQL, WASM
- [Production Deployment](/guide/production) — Docker, mTLS, auth, monitoring
- [API Reference](/api/core/) — Full type-safe API documentation
- [Migrating from Splink](/guide/migration) — Migration guide for Splink users

