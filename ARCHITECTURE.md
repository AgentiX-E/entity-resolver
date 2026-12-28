# Architecture — @agentix-e/entity-resolver

## Design Principle: Stateless Core

The root entry point (`@agentix-e/entity-resolver`) is a **pure computation engine**. It defines all algorithm logic and DI (Dependency Injection) interface contracts, but performs zero I/O and holds zero mutable state.

```
f(records) → {clusters, matchPairs, scores, diagnostics}
```

This enables the same core to run in Node.js, browsers, Edge Functions, Deno, Bun, and Cloudflare Workers — without modification.

## Interface Contracts (DI)

All I/O and persistence concerns are externalized through interfaces defined in the root entry point:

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

### Persistence Layer

The root entry point also defines the runtime-neutral persistence resolution:
`StorageRegistry` (name → `IStorageProvider`) and `resolveEntityStore()`.
The core imports no database driver. The runtime subpaths ship built-in providers
and a resolver around that policy:

- **Node.js** (`resolveStorage`, `createNodeStorageRegistry`): `DuckDBStore`
  (`duckdb`), `PgEntityStore` (`postgres`), `MemoryEntityStore` (`memory`).
  Default for `'auto'` is `duckdb`; failures fall back to memory with
  `degraded: true`.
- **Browser** (`resolveBrowserStorage`, `createBrowserStorageRegistry`):
  `IndexedDbEntityStore` (`indexeddb`, durable default for `'auto'`),
  `DuckDBWasmStore` (`duckdb-wasm`, worker memory or OPFS-backed database when
  `persistence: 'opfs'`), `MemoryEntityStore` (`memory`).
- **Memory (core)**: `MemoryEntityStore`, `MemoryConfigStore` — pure JS reference
  implementations.
- **SQL engines**: `DuckDbSqlBackend`, `NodeDuckDBBackend`, `PgSqlBackend`
  (implement `ISqlBackend`).

Hosts can inject their own engine at three levels — a ready `IEntityStore`, an
`IStorageProvider`, or a `StorageRegistry` — without coupling the pipeline to a
specific database. Resolution metadata (`backend`, `persistent`, `degraded`)
always describes the store that is actually serving. See
[docs/guide/storage-backends.md](docs/guide/storage-backends.md).

## Entry-Point Dependency Graph

One published package (`@agentix-e/entity-resolver`) exposes a stateless core at
the root and one subpath per runtime or surface:

```
@agentix-e/entity-resolver                    (stateless, zero I/O — DI interfaces + algorithms)
  ├── ./node                                  (DuckDB · PostgreSQL · SQL backends)
  │     ├── ./server                          (REST + MCP service)
  │     └── ./cli                             (command line, also uses ./extract)
  ├── ./browser                               (IndexedDB · DuckDB WASM · worker pool)
  │     └── ./studio                          (pair review; also uses ./visual types)
  ├── ./extract                               (pattern + ONNX + LLM cascade)
  └── ./visual                                (framework-agnostic Web Components; core types only)
```

Every subpath imports the core through relative module paths inside the package;
no subpath re-exports another runtime's adapter, so importing the root in a
browser bundler never pulls in DuckDB Node or PostgreSQL.

## WASM Acceleration

WASM acceleration is an **internal module** of the root entry point (`src/matching/scorers/wasm/`). At startup, the `ScorerRegistry` auto-detects WASM availability:

- WASM available → Rust-accelerated scorers (~5x faster)
- WASM unavailable → Pure JS fallback (transparent, zero-config)

The compiled WASM scorers ship inside the package under `dist/matching/scorers/wasm/scorers/`; no platform-specific optional package is installed.

## Fellegi-Sunter Probabilistic Model

The core matching engine implements the Fellegi-Sunter model with EM (Expectation-Maximization) parameter estimation:

- **m-probability**: P(observation | records match) — measures data quality
- **u-probability**: P(observation | records do not match) — measures coincidence
- **Match weight**: `log2(m/u)` per field, additive across independent fields
- **Match probability**: `2^M / (1 + 2^M)`

### Term Frequency Adjustment

High-frequency values (e.g., common surname "Smith") receive reduced match weights to prevent false positives.
The correction is applied in log-odds space, after the per-field weights are
summed and before the probability is taken: multiplying probabilities instead
destroyed the resolution the bits carry.

### Corpus-Fitted Comparison (`idf_cosine`)

A token's informativeness is a property of the corpus, so this comparison is the
one place where a score cannot be computed from a pair alone. The pipeline
collects the fields named by corpus-fitted comparisons, builds `df`/`N` once per
run, materialises one IDF-weighted token vector per record — in memory for the
JavaScript backend, as a `MAP(token → weight)` column for the SQL pushdown — and
scores a pair by the cosine of its two vectors.

Two consequences are deliberate:

- **The comparison layer, not the scorer registry, resolves it.** A registry
  scorer receives two values and a field's metadata and nothing else; a
  `idf_cosine` spec is routed to the corpus before the registry is consulted, and
  a pipeline that did not build statistics fails loudly rather than reporting
  "no evidence" for every pair.
- **The statistics are batch-scoped.** There is no persisted IDF state, so two
  runs are comparable only when they describe the same corpus, or when the
  corpus is passed together. This is the honest definition for an unsupervised
  engine and it is what makes a run reproducible.

### Boundary Gate (optional, last stage before clustering)

The one place a model participates in matching. It runs between scoring and
clustering, reads the pairs nearest the decision threshold, and **only removes**:
a rejected pair is dropped, a confirmed pair keeps the score the Fellegi-Sunter
model gave it. The step is fail-open — an unanswered pair stays.

Three designs were measured before this one shipped, and each is documented where
its code is (`pipeline/boundary-gate.ts`), because every one of them looks
reasonable until the numbers are in:

| Design | Why it lost |
| --- | --- |
| Fixed score band `[0.3, 0.7]` | The posterior is bimodal, not bell-shaped: on Abt-Buy a `[0.4, 0.8]` band holds 0 of 400 pairs, so the feature is off while looking on |
| Top-K most confident pairs | Spends the budget where the lexical matcher is already right: +0.0034 F1, inside the noise |
| Substitute the model's score | Discards the calibrated posterior; the gain was a same-size re-cut in disguise |

Selection is one-sided: the `pairsPerRun` weakest pairs at or above
`matchThreshold`, the caller's own operating point. One-sided because the gate can
only remove — a verdict about a pair the cut already rejected cannot change the
clustering — and one-sided because a band, or a symmetric window, needs a
distribution the caller does not have. Cost is bounded by two explicit
settings, `pairsPerRun` and `tokenBudget`, and the run reports what it read, what
it decided and what it spent on `result.boundaryGate`. The four neutral causes
(`unparseable`, `circuitOpen`, `requestFailed`, `declined`) are a field on each
verdict rather than text for the caller to pattern-match, so a broken run cannot
be read as a confident one.

Linkage rebases the right-hand pool's ids before prompting and maps the verdicts
back, which is the same arithmetic the benchmark used to measure every linkage
number.

## Comparators (27 entries, 26 measures)

`exact`, `levenshtein`, `damerau_levenshtein`, `jaro`, `jaro_winkler`, `dice`, `jaccard`, `overlap`, `lcs`, `soundex`, `double_metaphone`, `token_sort`, `token_set`, `digit_token_set`, `cjk_pinyin`, `cjk_org`, `cjk_stroke`, `tfidf_cosine`, `qgram_tfidf`, `qgram_jaccard`, `ensemble`, `org_ensemble`, `alias_set`, `numeric_diff`, `date_diff`, `boolean_match`, `radial`.

`digit_token_set` is the Jaccard index over the runs of two or more digits in
two values (product model codes: `T111.417.37.441.05` vs `.06` scores 4/6, an
exact code 1.0, a value without a two-digit run 0).

Blocking transforms include `cjk_fold`, `cjk_romanize`, `transliterate` (Cyrillic, Greek, Arabic and Hebrew to lower-case Latin, punctuation and word boundaries preserved), `pinyin` (Hanzi runs to pinyin syllables plus a concatenated syllable token), `stroke` (per-Hanzi stroke sequences and single-stroke deletions prefixed `hz`) and `compact_boundaries` (compact concatenations of digit-bearing two/three-word windows).

`idf_cosine` is a comparison available to configurations, resolved from corpus
statistics rather than the registry (above). All token-level scorers share
one tokenisation rule — lowercase, fold diacritics, split on non-alphanumerics,
keep Unicode letters — implemented once in `matching/tokenize.ts` and once in the
SQL generator, and pinned together by a parity test against a real engine.

## Clustering Algorithms (12)

**Base algorithms (3):**
1. **Connected Components** — Union-Find transitive closure
2. **DBSCAN** — Density-based with adaptive epsilon
3. **Unique Mapping** — Greedy one-to-one assignment

**pyJedAI-ported algorithms (9):**
Center, Best Match, Merge Center, Correlation, Cut (Gomory-Hu), Markov (MCL), Kiraly MSM, Ricochet SR, Row-Column

## Blocking Strategies (8)

Standard, Token, Sorted Neighborhood, Multi-Pass, Meta-blocking, Suffix Arrays, Extended Q-Grams, TF-IDF

## Evaluation System (12 Metrics)

`pairwisePrecision`, `pairwiseRecall`, `pairwiseF1`, `clusterPrecision`, `clusterRecall`, `clusterF1`, `bCubedPrecision`, `bCubedRecall`, `bCubedF1`, `adjustedRandIndex`, `fowlkesMallowsIndex`, `vMeasure`

All metrics verified against Python ER-Evaluation output (error < 1e-6).

## Visual Layer (Framework-Agnostic, Embeddable)

The `./visual` entry point uses a progressive 3-layer design:

- **Layer 1: Data API** — Pure functions returning typed JSON. Users render with D3/ECharts/Chart.js/Recharts.
- **Layer 2: Headless Components** — Renderless state machines. Users provide their own rendering.
- **Layer 3: Themeable Web Components** — `<er-waterfall>`, `<er-histogram>`, `<er-cluster-explorer>`, `<er-mu-chart>`, `<er-evaluation-radar>`. ≥20 CSS Custom Properties. Works in React, Vue, Svelte, vanilla HTML.
- **Layer 4: Interactive Labeling** — `<er-labeling-session>`, `<er-pair-review>` (via the `./studio` entry point, which depends on the core, `./visual` and `./browser`).

## Iteration History (Complete — I0 through I19 + O1-O5)

| Phase | Iterations | Status |
|-------|-----------|--------|
| Foundation (I0-I11) | 12 iterations | ✅ Complete |
| Extract Pipeline (I12-I19) | 8 iterations | ✅ Complete |
| Enterprise Hardening (O1-O5) | 5 iterations | ✅ Complete |

See [BENCHMARKS.md](BENCHMARKS.md) for current benchmark results.
