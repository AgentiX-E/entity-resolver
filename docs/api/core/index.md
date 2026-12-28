# @agentix-e/entity-resolver

**Stateless computation engine with WASM acceleration and DI interface contracts.**

The root entry point is the heart of the entity resolver package. It defines all algorithm logic and DI interface contracts, but performs **zero I/O** and holds **zero mutable state**.

## Installation

```bash
npm install @agentix-e/entity-resolver
```

## Key Modules

| Module | Description |
|--------|-------------|
| Pipeline | `runPipeline()` — main entry point for the ER pipeline |
| Scorers | 26 built-in comparator measures under 27 registry names (exact, levenshtein, jaro_winkler, cjk_pinyin, cjk_stroke, ensemble, org_ensemble, alias_set, etc.) |
| Blocking | 8 blocking strategies (standard, token, sorted neighborhood, multi-pass, meta-blocking, suffix arrays, extended q-grams, TF-IDF) |
| Fellegi-Sunter | EM parameter estimation, match weight computation, TF adjustment |
| Clustering | 12 algorithms (connected components, DBSCAN, unique mapping, 9 pyJedAI-ported) |
| Evaluation | 12 metrics (pairwise P/R/F1, cluster P/R/F1, B³, ARI, FMI, V-measure) |
| Preprocessing | Unicode repair, normalization, email/phone standardization |
| PPRL | Privacy-preserving record linkage via Bloom filters |
| LLM Scorer | Optional LLM-based boundary-pair scoring |
| Active Learning | Uncertainty sampling, logistic classifier, label management |
| Auto-Config | Automatic field detection and pipeline configuration |
| Incremental | Incremental add, delete, modify for live entity graphs |
| Benchmarks | 8 benchmark datasets (FEBRL, DBLP-ACM, etc.) with runner |
| Types | Core type definitions (RecordId, ScoredPair, Cluster, etc.) |

## Quick Example

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';

const result = await runPipeline(records, {
  blocking: { passes: [{ fields: ['name'], transforms: ['strip', 'lowercase'], strategy: 'token' }] },
  comparisons: [
    {
      field: 'name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
  matchThreshold: 0.7,
});
```

## Complete API Reference

→ [Full auto-generated API reference](/api/core/reference) (all exports, types, and signatures)
