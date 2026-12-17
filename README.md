# entity-resolver

**Entity resolution for Node.js and the browser — DuckDB-powered, TypeScript-first.**

Identifies duplicate records across datasets without unique identifiers. Runs Fellegi-Sunter probabilistic matching with DuckDB SQL pushdown. Verified linear O(N) scaling from 1K to 1M records at ~400K rec/s (20% duplication rate).

```bash
npm install @agentix-e/entity-resolver-core @agentix-e/entity-resolver-node
```

## Performance

| Scale | Records | Time | Throughput |
|-------|--------|------|-----------|
| 100K  | 120,000 | 0.4s | 319K rec/s |
| 500K  | 600,000 | 1.5s | 400K rec/s |
| **1M** | **1,200,000** | **3.0s** | **397K rec/s** |

*2-field jaro_winkler, DuckDB SQL pushdown, 20% duplication rate. Measured with warm-up, 3-iteration mean. Higher duplication rates yield lower throughput (see [BENCHMARKS.md](BENCHMARKS.md) for high-density benchmarks at ~28K rec/s).*

## Quick Start

```ts
import { runPipeline, autoConfigure } from '@agentix-e/entity-resolver-core';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver-node';

const records = [
  { name: 'John Smith', city: 'NYC' },
  { name: 'Jon Smith',  city: 'NYC' },
  { name: 'Jane Doe',   city: 'LA'  },
];

// Auto-detect fields and blocking strategy
const { config } = autoConfigure(records);

// Fast path: in-memory pipeline (<10K records)
const result = await runPipeline(records, config);

// Scale path: DuckDB SQL pushdown (≥10K records)
const be = new NodeDuckDBBackend(':memory:');
const sqlResult = await runPipeline(records, config, { sqlBackend: be });
await be.close();
```

## Persistence Layer

Persistence is contract-first: `entity-resolver-core` defines `IEntityStore` and
`IStorageProvider` plus `StorageRegistry`/`resolveEntityStore`, and imports no
database driver. Runtime packages provide environment defaults and allow hosts to
inject their own engine without coupling the pipeline to a database:

```ts
import { resolveStorage } from '@agentix-e/entity-resolver-node';

// Node default: embedded DuckDB (in-memory unless duckdbPath is set)
const { store, persistent, degraded } = await resolveStorage();

// Durable embedded file, or PostgreSQL
const durable = await resolveStorage({ backend: 'duckdb', duckdbPath: './er.duckdb' });
const pg = await resolveStorage({
  backend: 'postgres',
  pgConfig: { host: 'pg.internal', database: 'er', user: 'er', password: process.env.PG_PASSWORD },
});

// Host-defined engine: inject a ready store or an IStorageProvider
const custom = await resolveStorage({ store: myEntityStore, backend: 'my-engine', persistent: true });
```

The browser package mirrors the same contract with `resolveBrowserStorage()`
(`memory` / `indexeddb` / `duckdb-wasm`), defaulting `'auto'` to durable
IndexedDB. DuckDB WASM gains opt-in OPFS persistence (`persistence: 'opfs'`).
Resolution results report `backend`, `persistent` and `degraded`; failed engines
fall back to memory unless `fallbackToMemory: false`.
See [docs/guide/storage-backends.md](docs/guide/storage-backends.md).

## Features

**Pipeline:**
- Fellegi-Sunter Expectation-Maximization with m/u probability estimation
- DuckDB SQL pushdown: blocking → comparison → scoring in C++ engine
- Inline prefix filter prevents O(N²) pair explosion on diverse datasets
- Automatic configuration detection from dataset field types

**Comparators (23 entries, 22 measures):**
`exact` · `levenshtein` · `damerau_levenshtein` · `jaro` · `jaro_winkler` · `dice` · `jaccard` · `overlap` · `lcs` · `soundex` · `double_metaphone` · `token_sort` · `token_set` · `cjk_pinyin` · `cjk_org` · `tfidf_cosine` · `qgram_tfidf` · `qgram_jaccard` · `ensemble` · `numeric_diff` · `date_diff` · `boolean_match` · `radial`

**CJK & cross-script linkage:**
- Embedded OpenCC Traditional→Simplified, pypinyin and Hepburn/Revised-Romanization tables (no runtime I/O)
- Shared CJK-aware tokenizer (overlapping bigrams, voiced kana preserved) across the JS and DuckDB SQL paths
- `cjk_pinyin` scorer linking Hanzi, pinyin, kana, Hangul and romaji spellings in either name order; `cjk_org` scorer comparing legal-form-stripped brand cores across scripts and abbreviations; `cjk_fold` and `cjk_romanize` blocking transforms
- Chinese-variants benchmark: 1.0000 F1 vs Splink 0.4918 and GoldenMatch 0.3333
- Japanese/Korean-variants benchmark: 1.0000 F1 vs Splink 0.1550 and GoldenMatch 0.1010
- Chinese-hospital-aliases benchmark: 0.9231 F1 vs Splink 0.6736 and GoldenMatch 0.4517
- Chinese-field-ambiguity benchmark: 1.0000 F1; every dropped comparison costs 0.2857 F1 (Splink 1.0000, GoldenMatch 0.3846)

**Non-templated document extraction (`entity-resolver-extract`):**
- Pattern-first extraction of `full_name`, `organization`, `job_title`, `email`, `phone`, `address` from free-form documents; the model is asked only for fields the pattern layer cannot resolve, and every value is verified against the text
- Deterministic layer 1.0000 micro F1 on six labelled corpora at zero tokens; on the 48-document semantic-trap reasoning corpus the weak tier scores 0.9646 and the reasoning tier 1.0000 (+0.0354, `--strong-gate=require` passed), against 0.9444 for a one-prompt zero-shot chat baseline and 0.41–0.51 for four open-source NER engines; identifier-labelled phone numbers and dated employer-first CV roles are refused at zero tokens in every tier
- Provider-agnostic `LlmProvider`/`EmbeddingProvider` contracts with weak and reasoning tiers measured on the same pipeline

**Scoring:**
- WASM Rust scorers (~5x speedup verified per scorer) via `strsimkit`
- Native JS fallback via `fastest-levenshtein`
- SQL-native via DuckDB UDFs

**Uniquely Browser-Capable:**
- Durable IndexedDB storage and DuckDB WASM with optional OPFS persistence
- Web Worker pool for parallel scoring
- Privacy-Preserving Record Linkage (PPRL)
- MCP integration for AI-assisted matching

## Packages

| Package | Role |
|---------|------|
| `entity-resolver-core` | Pipeline, algorithms, types — zero I/O |
| `entity-resolver-node` | DuckDB Node + PostgreSQL backends |
| `entity-resolver-browser` | IndexedDB + DuckDB WASM stores + Web Worker pool |
| `entity-resolver-studio` | Web UI for interactive ER |
| `entity-resolver-server` | REST API |
| `entity-resolver-cli` | Command-line interface |
| `entity-resolver-link` | Pairwise linkage |
| `entity-resolver-extract` | Document entity extraction (patterns + LLM) |
| `entity-resolver-visual` | Chart components |

## Architecture

```
entity-resolver-core (contracts only)
    ├── entity-resolver-node     (DuckDB Node · PostgreSQL)
    └── entity-resolver-browser  (IndexedDB · DuckDB WASM · Web Workers)
            ├── entity-resolver-server
            ├── entity-resolver-studio
            └── entity-resolver-cli
```

## Benchmark

```bash
node benchmarks/run.mjs 500K     # synthetic benchmark
node benchmarks/leipzig.mjs       # DBLP-ACM, Amazon-Google
python3 benchmarks/staged_bench.py  # Splink comparison
```

| Dataset | Records | ER | Splink |
|---------|--------|:--:|:--:|
| DBLP-ACM | 4,910 | 3.5s | 3.8s |
| Synthetic 500K (20% dup) | 600,000 | 1.5s | 0.6s |
| Synthetic 1M (20% dup) | 1,200,000 | 3.0s | — |

## vs Splink

| | entity-resolver | Splink |
|---|---|:--:|
| Browser/WASM | ✅ | ❌ |
| PPRL | ✅ | ❌ |
| MCP | ✅ | ❌ |
| Comparison types | 19 | 19 |
| Visual diagnostics | ⏳ | ✅ |
| Backends | DuckDB + PG | 5 |

## License

MIT
