# @agentix-e/entity-resolver

**Entity resolution for Node.js and the browser — DuckDB-powered, TypeScript-first.**

Find the records that describe the same real-world thing across one or many
datasets, without unique identifiers. The engine runs Fellegi-Sunter
probabilistic matching with EM-estimated parameters, pushes blocking and scoring
into DuckDB for scale, and ships the same core to Node.js, the browser and edge
runtimes.

```bash
npm install @agentix-e/entity-resolver
```

One package, one install. Each runtime or surface is a subpath entry point, so
you only pull in the code your workload needs:

| Import                               | Runtime                          | Adds                                                                                    |
| ------------------------------------ | -------------------------------- | --------------------------------------------------------------------------------------- |
| `@agentix-e/entity-resolver`         | any JS runtime                   | core engine: pipeline, scorers, blocking, clustering, evaluation, PPRL, active learning |
| `@agentix-e/entity-resolver/node`    | Node.js                          | DuckDB / PostgreSQL stores, `resolveStorage`, SQL backends                              |
| `@agentix-e/entity-resolver/browser` | browser                          | IndexedDB + DuckDB WASM stores, `resolveBrowserStorage`, worker pool                    |
| `@agentix-e/entity-resolver/extract` | any JS runtime                   | document and text entity extraction (patterns + optional ONNX + optional LLM)           |
| `@agentix-e/entity-resolver/visual`  | browser / DOM                    | diagnostic data API, headless state machines, Web Components                            |
| `@agentix-e/entity-resolver/studio`  | browser / DOM                    | interactive pair-review session for human-in-the-loop labelling                          |
| `@agentix-e/entity-resolver/server`  | Node.js                          | stateless HTTP / MCP service                                                            |
| `@agentix-e/entity-resolver/cli`     | Node.js (bin: `entity-resolver`) | command-line tool                                                                       |

Optional model runtimes (`@xenova/transformers`, `@huggingface/transformers`,
`gliner`, `@duckdb/duckdb-wasm`) are optional peer dependencies, loaded lazily
and only by the features that need them.

## Quick start

```ts
import { runPipeline, autoConfigure } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

const records = [
  { name: 'John Smith', city: 'NYC' },
  { name: 'Jon Smith', city: 'NYC' },
  { name: 'Jane Doe', city: 'LA' },
];

// Auto-detect fields and blocking strategy
const { config } = autoConfigure(records);

// Fast path: in-memory pipeline (small datasets)
const result = await runPipeline(records, config);

// Scale path: DuckDB SQL pushdown (large datasets)
const backend = new NodeDuckDBBackend(':memory:');
const sqlResult = await runPipeline(records, config, { sqlBackend: backend });
await backend.close();

console.log(result.clusters); // Map<clusterId, { memberIds, cohesion }>
```

Read your own data, tune comparisons and pick a storage backend in the
[5-minute guide](https://agentix-e.github.io/entity-resolver/guide/getting-started).

## What you get

- **Fellegi-Sunter matching** with EM-estimated m/u probabilities, additive match
  weights in bits, and term-frequency adjustment.
- **Comparators (27 entries, 26 measures):**
  `exact` · `levenshtein` · `damerau_levenshtein` · `jaro` · `jaro_winkler` · `dice` · `jaccard` · `overlap` · `lcs` · `soundex` · `double_metaphone` · `token_sort` · `token_set` · `digit_token_set` · `cjk_pinyin` · `cjk_org` · `cjk_stroke` · `tfidf_cosine` · `qgram_tfidf` · `qgram_jaccard` · `ensemble` · `org_ensemble` · `alias_set` · `numeric_diff` · `date_diff` · `boolean_match` · `radial`
  — plus the corpus-fitted `idf_cosine` and the injectable `embedding_cosine`.
- **Blocking that scales**: 8 strategies (Standard, Token, Sorted Neighborhood,
  Multi-Pass, Meta-blocking, Suffix Arrays, Extended Q-Grams, TF-IDF), automatic
  ranked `topk` retrieval, and an inline prefix filter against pair explosion.
- **Clustering**: 12 algorithms, including connected components, DBSCAN, unique
  mapping and the pyJedAI family; merge policy is configurable.
- **Evaluation**: 12 metrics (pairwise, cluster, B-cubed, ARI, FMI, V-measure)
  and a diagnostic waterfall for weight and m/u inspection.
- **Storage**: contract-first persistence — memory, IndexedDB, DuckDB, DuckDB
  WASM and PostgreSQL, with a resolver per runtime and host-injectable providers.
- **Privacy**: privacy-preserving record linkage (PPRL) over Bloom filters.
- **WASM acceleration** for the hot simulators, with a transparent pure-JS
  fallback — no native install step.
- **Optional LLM assistance** (per-pair scoring, boundary gate) that is
  provider-agnostic, off by default, and bounded by explicit token budgets.
- **Determinism**: `toCanonicalResult(result)` sorts every collection and drops
  wall-clock fields so `JSON.stringify` is reproducible across runs.

## Performance

| Scale  | Records       | Time  | Throughput     |
| ------ | ------------- | ----- | -------------- |
| 100K   | 120,000       | 0.4 s | 319K rec/s     |
| 500K   | 600,000       | 1.5 s | 400K rec/s     |
| **1M** | **1,200,000** | 3.0 s | **397K rec/s** |

Zero-configuration accuracy on standard benchmarks (best operating point, three
runs): DBLP-ACM **0.9860** F1 (Splink 0.8680, GoldenMatch 0.9666), WDC Products
pair-wise grid 0.5211 mean F1 (Splink 0.2595), Chinese-variants 1.0000 (Splink
0.4918). Protocol, per-dataset tables and the optional LLM numbers are in
[BENCHMARKS.md](./BENCHMARKS.md).

## Documentation

| I want to…                              | Read                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| install and run something in 5 minutes  | [Getting Started](https://agentix-e.github.io/entity-resolver/guide/getting-started)          |
| understand matching, blocking, scoring  | [Core Concepts](https://agentix-e.github.io/entity-resolver/guide/core-concepts)              |
| configure comparisons and thresholds    | [Configuration](https://agentix-e.github.io/entity-resolver/guide/configuration)              |
| pick a database or browser store        | [Storage Backends](https://agentix-e.github.io/entity-resolver/guide/storage-backends)        |
| improve accuracy on my data             | [Tuning Guide](https://agentix-e.github.io/entity-resolver/guide/tuning)                      |
| link two catalogues                     | [Gazetteer Linking](https://agentix-e.github.io/entity-resolver/guide/link) · [Product Catalogue Scenario](https://agentix-e.github.io/entity-resolver/guide/scenario-linkage) |
| deduplicate customers                   | [Customer Deduplication Scenario](https://agentix-e.github.io/entity-resolver/guide/scenario-dedupe) |
| extract entities from documents         | [Entity Extraction](https://agentix-e.github.io/entity-resolver/guide/extract) · [Document Extraction](https://agentix-e.github.io/entity-resolver/guide/document-extraction) |
| add a model at the decision boundary    | [LLM-Assisted Matching](https://agentix-e.github.io/entity-resolver/guide/scenario-llm)       |
| link without revealing raw values       | [PPRL Scenario](https://agentix-e.github.io/entity-resolver/guide/scenario-pprl)              |
| deploy, monitor, harden                 | [Production](https://agentix-e.github.io/entity-resolver/guide/production) · [Security](https://agentix-e.github.io/entity-resolver/guide/security) |
| review pairs with a human in the loop   | [Review Workflow](https://agentix-e.github.io/entity-resolver/guide/review-workflow)          |
| migrate from Splink or GoldenMatch      | [Migration](https://agentix-e.github.io/entity-resolver/guide/migration)                      |
| reproduce the benchmarks                | [Benchmark Reproduction](https://agentix-e.github.io/entity-resolver/guide/benchmarks)        |
| browse every exported symbol            | [API Reference](https://agentix-e.github.io/entity-resolver/api/core/)                        |

## Architecture in one picture

```
@agentix-e/entity-resolver                     core engine (zero I/O, DI contracts)
├── ./node                                     DuckDB · PostgreSQL · SQL backends
│   ├── ./server                               REST + MCP (depends on node)
│   └── ./cli                                  command-line (bin: entity-resolver)
├── ./browser                                  IndexedDB · DuckDB WASM · Web Workers
│   └── ./studio                               interactive pair review
├── ./extract                                  pattern + ONNX + LLM extraction cascade
└── ./visual                                   data API · headless · Web Components
```

More detail in the [Architecture](https://agentix-e.github.io/entity-resolver/guide/architecture)
guide and the [Contributing](https://agentix-e.github.io/entity-resolver/guide/contributing)
guide.

## Requirements

Node.js >= 22 for the Node entry points; any modern browser for `./browser`,
`./visual` and `./studio`. The root entry point has no runtime dependency on
Node.js or the DOM.

## License

MIT © Lambertyan
