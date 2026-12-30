# Architecture

`@agentix-e/entity-resolver` ships as **one package** whose root entry point is a
pure computation engine and whose subpath entry points add one runtime or surface
each. This page explains how the pieces fit so you can tell which import you
need and what it costs you in bundle size and dependencies.

## Design principle: a stateless core

The root entry point (`@agentix-e/entity-resolver`) defines every algorithm and
every dependency-injection contract, performs **zero I/O**, and holds no mutable
state:

```
f(records) → { clusters, scoredPairs, diagnostics }
```

The same core therefore runs in Node.js, browsers, edge functions, Deno, Bun and
Cloudflare Workers without a code change. Anything that touches a database, a
file, the network or the DOM lives in a subpath behind an interface.

## Entry-point dependency graph

```
@agentix-e/entity-resolver                    (stateless, zero I/O — interfaces + algorithms)
  ├── ./node                                  (DuckDB · PostgreSQL · SQL backends)
  │     ├── ./server                          (REST + MCP service)
  │     └── ./cli                             (command line, also uses ./extract)
  ├── ./browser                               (IndexedDB · DuckDB WASM · worker pool)
  │     └── ./studio                          (pair review; also uses ./visual types)
  ├── ./extract                               (pattern + ONNX + LLM cascade)
  └── ./visual                                (framework-agnostic Web Components; core types only)
```

Subpaths import the core through relative module paths inside the package and
never re-export another runtime's adapter, so importing the root in a browser
bundle never pulls in DuckDB Node or PostgreSQL.

## Interface contracts

```typescript
interface IDataSource {
  read(options?: ReadOptions): AsyncIterable<Record<string, unknown>>;
  estimatedCount(): Promise<number>;
}

interface IEntityStore {
  readonly degraded?: boolean;
  getEntity(id: EntityId): Promise<EntityRecord | null>;
  queryNeighbors(id: EntityId, hops?: number): Promise<EntityRecord[]>;
  upsertEntity(entity: EntityRecord): Promise<void>;
  deleteEntity(id: EntityId): Promise<void>;
  applyMerge(from: EntityId, into: EntityId): Promise<void>;
  applySplit(entityId: EntityId, memberGroups: EntityId[][]): Promise<void>;
}

interface IConfigStore {
  load(name: string): Promise<StoredConfig | null>;
  save(name: string, config: PipelineConfig): Promise<void>;
  list(): Promise<string[]>;
  delete(name: string): Promise<void>;
}

interface IStorageProvider<TConfig = unknown> {
  readonly name: string;
  readonly persistent: boolean;
  isPersistent?(config?: TConfig): boolean;
  create(config?: TConfig): Promise<IEntityStore>;
}

interface ISqlBackend {
  query(sql: string, params?: unknown[]): Promise<SqlRow[]>;
  createTempTable(records: readonly Record<string, unknown>[], config: TempTableConfig): Promise<void>;
  streamToTable(source: AsyncIterable<Record<string, unknown>>, config: TempTableConfig, batchSize?: number): Promise<void>;
  rowCount(tableName: string): Promise<number>;
  dropTempTable(name: string): Promise<void>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
  createFunction?(name: string, fn: (...args: unknown[]) => unknown): Promise<void>;
}

interface IScorer {
  readonly name: string;
  readonly kernelized: boolean;
  score(a: unknown, b: unknown, field: FieldMetadata): number;
}
```

### Persistence layer

The root defines the runtime-neutral policy — `StorageRegistry` (name →
`IStorageProvider`) and `resolveEntityStore()` — and imports no database driver.
The runtime subpaths ship the built-in providers and a resolver around it:

- **Node.js** (`resolveStorage`, `createNodeStorageRegistry`): `DuckDBStore`
  (`duckdb`), `PgEntityStore` (`postgres`), `MemoryEntityStore` (`memory`).
  `'auto'` resolves to `duckdb`; a failing engine falls back to memory with
  `degraded: true`.
- **Browser** (`resolveBrowserStorage`, `createBrowserStorageRegistry`):
  `IndexedDbEntityStore` (`indexeddb`, the durable `'auto'` default),
  `DuckDBWasmStore` (`duckdb-wasm`, worker memory or an OPFS-backed database with
  `persistence: 'opfs'`), `MemoryEntityStore` (`memory`).
- **Memory (core)**: `MemoryEntityStore` and `MemoryConfigStore` — pure JS
  reference implementations.
- **SQL engines**: `DuckDbSqlBackend`, `NodeDuckDBBackend`, `PgSqlBackend`
  implement `ISqlBackend`.

Hosts inject their own engine at three levels — a ready `IEntityStore`, an
`IStorageProvider`, or a `StorageRegistry` — without coupling the pipeline to a
database. Resolution metadata (`backend`, `persistent`, `degraded`) always
describes the store that is actually serving. See
[Storage Backends](/guide/storage-backends).

## WASM acceleration

WASM acceleration is an internal module of the root entry point
(`src/matching/scorers/wasm/`). At startup the `ScorerRegistry` detects WASM
availability:

- WASM available → Rust-compiled kernels (~5× faster);
- WASM unavailable → pure-JS fallback, transparent and zero-config.

The compiled binaries ship inside the package too; no platform-specific optional
package is installed. The Rust source lives in the repository for contributors.

## Fellegi-Sunter model

The core implements the Fellegi-Sunter model with EM parameter estimation:

- **m-probability**: P(observation | records match) — data quality;
- **u-probability**: P(observation | records do not match) — coincidence;
- **match weight**: `log2(m/u)` per field, additive across independent fields;
- **match probability**: `2^M / (1 + 2^M)`.

### Term-frequency adjustment

High-frequency values (a common surname, a common city) receive reduced match
weights. The correction is applied in log-odds space, after per-field weights are
summed and before the probability is taken: multiplying probabilities instead
destroys the resolution the bits carry.

### Corpus-fitted comparison (`idf_cosine`)

A token's informativeness is a property of the corpus, so this comparison cannot
be computed from a pair alone. The pipeline collects the fields named by
corpus-fitted comparisons, builds `df`/`N` once per run, materialises one
IDF-weighted token vector per record — in memory for the JavaScript backend, as a
`MAP(token → weight)` column for the SQL pushdown — and scores a pair by the
cosine of its two vectors. Two consequences are deliberate:

- **The comparison layer, not the scorer registry, resolves it.** A registry
  scorer receives two values and field metadata only, so an `idf_cosine` spec is
  routed to the corpus before the registry is consulted, and a pipeline that did
  not build statistics fails loudly instead of reporting "no evidence" for every
  pair.
- **The statistics are batch-scoped.** There is no persisted IDF state, so two
  runs are comparable only when they describe the same corpus. That is the honest
  definition for an unsupervised engine and it is what makes a run reproducible.

## Boundary gate (optional, last stage before clustering)

The one place a model participates in matching. It runs between scoring and
clustering, reads the pairs nearest the decision threshold, and **only removes**:
a rejected pair is dropped, a confirmed pair keeps the score the Fellegi-Sunter
model gave it. The step is fail-open — an unanswered pair stays.

Three other designs were measured and lost, which is why the gate looks the way
it does:

| Design | Why it lost |
| --- | --- |
| Fixed score band `[0.3, 0.7]` | The posterior is bimodal, not bell-shaped: on Abt-Buy a `[0.4, 0.8]` band holds 0 of 400 pairs, so the feature is off while looking on |
| Top-K most confident pairs | Spends the budget where the lexical matcher is already right: +0.0034 F1, inside the noise |
| Substitute the model's score | Discards the calibrated posterior; the gain was a same-size re-cut in disguise |

Selection is one-sided: the `pairsPerRun` weakest pairs at or above
`matchThreshold`. One-sided because the gate can only remove, and because a band
needs a distribution the caller does not have. Cost is bounded by two explicit
settings, `pairsPerRun` and `tokenBudget`, and the run reports what it read, what
it decided and what it spent on `result.boundaryGate`. The four neutral causes
(`unparseable`, `circuitOpen`, `requestFailed`, `declined`) are a field on each
verdict rather than text to pattern-match, so a broken run cannot be read as a
confident one.

## Comparators (27 entries, 26 measures)

`exact`, `levenshtein`, `damerau_levenshtein`, `jaro`, `jaro_winkler`, `dice`,
`jaccard`, `overlap`, `lcs`, `soundex`, `double_metaphone`, `token_sort`,
`token_set`, `digit_token_set`, `cjk_pinyin`, `cjk_org`, `cjk_stroke`,
`tfidf_cosine`, `qgram_tfidf`, `qgram_jaccard`, `ensemble`, `org_ensemble`,
`alias_set`, `numeric_diff`, `date_diff`, `boolean_match`, `radial`.

`digit_token_set` is the Jaccard index over runs of two or more digits in two
values (product model codes: `T111.417.37.441.05` vs `...06` scores 4/6, an exact
code 1.0, a value without a two-digit run 0). `idf_cosine` is a comparison
available to configurations, resolved from corpus statistics rather than the
registry. All token-level scorers share one tokenisation rule — lowercase, fold
diacritics, split on non-alphanumerics, keep Unicode letters — implemented once
in `matching/tokenize.ts` and once in the SQL generator, pinned together by a
parity test against a real engine.

Blocking transforms include `cjk_fold`, `cjk_romanize`, `transliterate` (Cyrillic,
Greek, Arabic and Hebrew to lower-case Latin), `pinyin`, `stroke` and
`compact_boundaries`.

## Clustering, blocking, evaluation

**Clustering algorithms (12):** three base algorithms — Connected Components
(union-find closure), DBSCAN, Unique Mapping — plus nine pyJedAI-ported
algorithms: Center, Best Match, Merge Center, Correlation, Cut (Gomory-Hu),
Markov (MCL), Kiraly MSM, Ricochet SR, Row-Column.

**Blocking strategies (8):** Standard, Token, Sorted Neighborhood, Multi-Pass,
Meta-blocking, Suffix Arrays, Extended Q-Grams, TF-IDF.

**Evaluation metrics (12):** `pairwisePrecision`, `pairwiseRecall`,
`pairwiseF1`, `clusterPrecision`, `clusterRecall`, `clusterF1`,
`bCubedPrecision`, `bCubedRecall`, `bCubedF1`, `adjustedRandIndex`,
`fowlkesMallowsIndex`, `vMeasure` — verified against Python ER-Evaluation output
to < 1e-6.

## Visual layer

The `./visual` entry point is framework-agnostic and embeddable in layers:

- **Layer 1: data API** — pure functions returning typed JSON; render with D3,
  ECharts, Chart.js, Recharts or anything else.
- **Layer 2: headless components** — renderless state machines; you provide the
  rendering.
- **Layer 3: themeable Web Components** — `<er-waterfall>`, `<er-histogram>`,
  `<er-cluster-explorer>`, `<er-mu-chart>`, `<er-evaluation-radar>`, with ≥20 CSS
  custom properties; works in React, Vue, Svelte and plain HTML.
- **Layer 4: interactive labelling** — `<er-labeling-session>`,
  `<er-pair-review>` through the `./studio` entry point.
