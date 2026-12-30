---
layout: home

hero:
  name: Entity Resolver
  text: Industry-Leading ER for Node.js & Browser
  tagline: Stateless pure-computation engine with WASM acceleration. TypeScript-first. Zero I/O in core. Runs anywhere.
  image:
    src: /logo.svg
    alt: Entity Resolver
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: View on GitHub
      link: https://github.com/AgentiX-E/entity-resolver

features:
  - icon: 🧠
    title: Fellegi-Sunter Probabilistic Model
    details: Full EM algorithm for m/u parameter estimation with match weight computation, term frequency adjustment, and field independence diagnostics.
  - icon: ⚡
    title: WASM Acceleration
    details: 5 Rust-compiled scoring kernels (Levenshtein, Jaro, Jaro-Winkler, Dice, Soundex) with auto-fallback to pure JS. ~5x speedup.
  - icon: 🔌
    title: Stateless Core + DI
    details: Pure computation engine with DI interface contracts. Same core runs in Node.js, browsers, Edge Functions, Deno, Bun, and Cloudflare Workers.
  - icon: 🔒
    title: PPRL & Privacy-First
    details: Privacy-Preserving Record Linkage via Bloom filter encoding with SHA256-salted hashing. GDPR/HIPAA compliant out of the box.
  - icon: 🤖
    title: LLM-Powered Scoring
    details: Optional LLM scorer for boundary-pair resolution. Uses DeepSeek API — configurable via environment variable, never in code.
  - icon: 📊
    title: 12 Evaluation Metrics
    details: Pairwise P/R/F1, cluster P/R/F1, B³ P/R/F1, ARI, FMI, V-measure. Full diagnostic waterfall with histograms and m/u charts.
  - icon: 🗄️
    title: 5 Storage Backends
    details: In-memory (zero-dependency), IndexedDB (durable browser default), DuckDB embedded (Node.js), PostgreSQL with mTLS, DuckDB WASM (browser, worker memory or OPFS persistence) with 5-tier bundle distribution. Contracts live in core; hosts can inject their own IStorageProvider.
  - icon: 🚀
    title: Production Ready
    details: Docker images, Hono REST API, MCP tools, auth middleware, rate limiting, health monitoring, incremental update engine.
---

## Quick Example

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

console.log(result.clusters);      // Map<clusterId, { clusterId, memberIds, cohesion }>
console.log(result.scoredPairs);   // pairwise probabilities and log-odds weights
console.log(result.diagnostics);   // learned m/u parameters, weight histogram
```

## By the Numbers

| Metric | Value |
|--------|-------|
| Entry points | 8 (root + `extract`, `node`, `browser`, `visual`, `studio`, `server`, `cli`) |
| Scorers | 27 entries, 26 measures (exact, levenshtein, damerau_levenshtein, jaro, jaro_winkler, dice, jaccard, overlap, lcs, soundex, double_metaphone, token_sort, token_set, digit_token_set, cjk_pinyin, cjk_org, cjk_stroke, tfidf_cosine, qgram_tfidf, qgram_jaccard, ensemble, org_ensemble, alias_set, numeric_diff, date_diff, boolean_match, radial) |
| Blocking Strategies | 8 (Standard, Token, Sorted Neighborhood, Multi-pass, Meta-blocking, Suffix Arrays, Extended Q-Grams, TF-IDF) |
| Clustering Algorithms | 12 (Connected Components, DBSCAN, Unique Mapping + 9 pyJedAI algorithms) |
| Evaluation Metrics | 12 (Pairwise, Cluster, B³, ARI, FMI, V-measure) |
| WASM Kernels | 5 (Rust → WASM, ~5x speedup) |
| Storage Backends | 5 (Memory, IndexedDB, DuckDB, PostgreSQL, DuckDB WASM) |
| Benchmarked Datasets | 28 (FEBRL 5000, DBLP-ACM, DBLP-Scholar, Walmart-Amazon, iTunes-Amazon, Abt-Buy, Amazon-Google, WDC Products nine-cell pair-wise and nine-cell multi-class grids, WDC Offers, Cora + Synthetic 1M) |
| Scalability | Linear O(N) scaling verified 1K→1M at ~400K rec/s (20% dup) |
| Test Coverage (package) | ≥95% per dimension (statements, branches, functions, lines), enforced by CI |
| Total Tests | 5,400+ |
| Linkage Mode | ✅ Two-source matching for Leipzig clean-clean datasets |
