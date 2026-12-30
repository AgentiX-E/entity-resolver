# Configuration and Auto-Configuration

This page describes the `PipelineConfig` shape, what `autoConfigure` returns,
how to override it, and how the Fellegi–Sunter model turns comparisons into a
score and a threshold decision.

## PipelineConfig

```typescript
interface PipelineConfig {
  blocking: { passes: readonly BlockingPass[] };
  comparisons: readonly ComparisonSpec[];
  matchThreshold: number;           // probability-space cut in [0, 1]
  tfFields?: readonly string[];     // term-frequency correction fields
  autoConfigure?: boolean;          // set by autoConfigure(); does not replace the fields above
  boundaryGate?: BoundaryGateConfig; // optional LLM gate at the decision margin
  mergePolicy?: MergePolicy;        // 'connected' (default) or 'unique' (one-to-one)
}

interface BlockingPass {
  fields: readonly string[];
  transforms: readonly BlockingTransform[]; // e.g. 'strip', 'lowercase'
  strategy?: BlockingStrategy;              // default: 'composite'
  minTokenLength?: number;
  maxTokenFrequency?: number;
}

interface ComparisonSpec {
  field: string;
  name?: string;                    // comparison identity; defaults to field
  textFields?: readonly string[];   // embedding_cosine only: compose these fields' text
  scorerName: string;               // e.g. 'exact', 'jaro_winkler', 'idf_cosine', 'embedding_cosine'
  levels: readonly ComparisonLevel[]; // ordered: the first satisfied level wins
}

interface ComparisonLevel {
  label: string;
  threshold?: number;               // score >= threshold matches this level
  isExact?: boolean;                // compare raw text instead of a score
  isNull?: boolean;                 // level for a missing value on either side
}
```

Two comparison names may read the same field with different scorers — a lexical
and a semantic view of one title, for instance. Give each an explicit `name`
(`title`, `title_semantic`); the name keys the EM probabilities and the SQL
level columns, while `field` still selects the record value.

For a text-fitted comparison, `textFields` widens that semantic view beyond one
column: the listed fields are trimmed, blanks skipped and the values joined
with single spaces in order to form the text that is embedded and compared.
The measured best variant on the WDC Products pair-wise grid composes `title`
and `description` on a ladder calibrated to the longer text's cosine range
(`0.93 / 0.88 / 0.82 / 0.72 / 0.55`); on the same nine cells it improves 9/9
with a much larger margin than the title-only view (see the ablations table
in `BENCHMARKS.md`).

### Pipeline-fitted comparisons (`idf_cosine`, `embedding_cosine`)

These two are resolved by the pipeline, not by the stateless scorer registry,
because they need the corpus before they can score a pair:

- `idf_cosine` weights tokens by smoothed inverse document frequency; the
  pipeline profiles the fields the configuration names.
- `embedding_cosine` compares the cosine of the two values' embeddings through
  an **injected** `IEmbeddingProvider` — no vendor is imported and no
  environment variable is read by the core. Naming it without a provider fails
  loudly instead of scoring zero.

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';
import { TransformersEmbeddingProvider } from '@agentix-e/entity-resolver/node';

const provider = new TransformersEmbeddingProvider({
  modelId: 'Xenova/bge-small-en-v1.5', // or any IEmbeddingProvider (local or API)
  batchSize: 32,
});

const result = await runPipeline(records, {
  blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
  comparisons: [
    { field: 'title', name: 'title_lexical', scorerName: 'idf_cosine',
      levels: [{ label: 'strong', threshold: 0.9 }, { label: 'weak', threshold: 0.5 }] },
    { field: 'title', name: 'title_semantic', scorerName: 'embedding_cosine',
      textFields: ['title', 'description'],
      levels: [
        { label: 'very_strong', threshold: 0.93 },
        { label: 'strong', threshold: 0.88 },
        { label: 'moderate', threshold: 0.82 },
        { label: 'weak', threshold: 0.72 },
        { label: 'distant', threshold: 0.55 },
      ] },
  ],
  matchThreshold: 0.5,
}, { embedding: { provider, maxTexts: 4096, cache: new Map() } });
```

`textFields` composes the text of every embedding comparison on that field (all
comparisons sharing a field must declare the same list); blank-only records
stay missing instead of being embedded as an empty string. A lexical scorer
that carries `textFields` is rejected rather than silently ignoring it.

`embedding` options: `provider` (required), `maxTexts` (hard cap on distinct
texts sent to the model in one run, checked **before** the first call, default
4096), `cache` (optional `Map<string, Float32Array>` shared across runs; keys
include provider, field and text) and `batchSize` (texts per `embed` call,
default 64). Blank values are never embedded; values are trimmed so whitespace
variants share one vector. The same option is accepted by `runSqlLinkage` and
`runSqlPipeline` as their fifth argument, where the vectors are materialised
once per run and the per-pair cosine is computed in SQL.

### Shipped semantic view preset

The calibrated ladders are exported so a caller does not copy thresholds from a
document. `withSemanticView` appends one `embedding_cosine` comparison beside
the lexical view of the same field, without mutating the input, and picks the
ladder from the text width (`TITLE_SEMANTIC_LEVELS` for one field,
`COMPOSED_SEMANTIC_LEVELS` for a composed list):

```typescript
import { withSemanticView } from '@agentix-e/entity-resolver';

// Title-only view: levels 0.9 / 0.75 / 0.6 / 0.45 / 0.3, name `title_semantic`.
const titleConfig = withSemanticView(config, { field: 'title' });

// Composite view: embeds `title + description`, levels 0.93 / 0.88 / 0.82 / 0.72 / 0.55.
const compositeConfig = withSemanticView(config, {
  field: 'title',
  extraFields: ['description'],
});
```

Both default the comparison name to `${field}_semantic`, so the semantic
evidence keys its own EM parameters and level column instead of overwriting
the lexical view's. Pass `name` to rename it, `levels` to override the ladder,
or call `semanticComparisonSpec(options)` directly to get the `ComparisonSpec`
without a configuration. A duplicate comparison key is rejected rather than
merged. The benchmark embedding study builds its variants through this same
preset, so the measured ladder and the shipped ladder are one constant.

The ablation numbers in `BENCHMARKS.md` were measured on these presets with
the local ONNX encoder (`Xenova/bge-small-en-v1.5`): +0.0039 mean F1 on 8/9
pair-wise cells for the title view, +0.0150 on 9/9 for the composite view.

The measured composite view is the shipped default semantic preset:
`withCompositeSemanticView(config)` appends the `title + description`
comparison (composed ladder included, name `title_semantic`) without spelling
the two defaults out. It won all nine pair-wise and all nine multi-class WDC
Products cells, so a caller who wants the measured semantic view reaches for
this helper; `field`, `extraFields`, `name` and `levels` remain overridable,
and `withSemanticView` still offers the title-only view.

### Continuous-score aggregation (label-free exponential tilt)

The default Fellegi-Sunter estimator turns each comparison into a discrete
level and learns one weight per level, so two pairs in the same level score
identically even when their raw similarities differ. `continuousAggregation`
fits a label-free exponential tilt of the chance score distribution instead:
the match density is modelled as `m(x) = u(x) * exp(theta . x) / Z(theta)` over
the raw similarity vector `x`, with `u` estimated from random record pairs; the
pair log-odds is the linear form `logit(prior) - log Z(theta) + theta . x` in
log2 bits. It uses no labels, no provider calls and no API key, and the same
model runs on the in-memory path and in SQL pushdown (including `exact`,
`embedding_cosine` and `idf_cosine` raw scores).

```typescript
import { withContinuousAggregation } from '@agentix-e/entity-resolver';

// Explicit opt-in; the input config is not mutated.
const config = withContinuousAggregation(pipelineConfig, {
  prior: 0.03,        // prior match probability inside the candidate pool
  ridge: 0.01,        // L2 penalty on the tilt weights
  iterations: 80,     // outer EM iterations
  samplePerSide: 400, // records sampled per side for the chance pairs
});
```

The defaults above are what `withContinuousAggregation(config)` writes. The
low-level building blocks (`fitContinuousTilt`, `continuousTiltWeight`,
`sampleRecordIndices`, `resolveContinuousAggregation`) are exported as well,
and the configuration option is named `continuousAggregation`. Measured on the
WDC Products multi-class grid the tilt recovers the supervised raw headroom
without labels (+0.0187 pair F1 on 8/9 cells and +0.0198 B-cubed on 9/9); on
the pair-wise labelled universe it trades on seen cells (mean -0.0131 F1, 1/9
positive), so it ships as an explicit mode rather than replacing the discrete
estimator by default. It degrades when stacked on top of the composite semantic
view (the semantic ladder's level weights carry more information than a linear
cosine term), so enable it for lexical-only clustering workloads.

### Merge policy

`mergePolicy` decides how accepted pairs become clusters after scoring. The
default, `'connected'`, takes the transitive closure of the accepted pairs
(`connectedComponents`): an entity with three or more records stays whole, and a
single false-positive bridge joins two entities into one cluster.
`'unique'` runs greedy one-to-one matching (`uniqueMapping`): pairs are read in
descending score order and a pair is merged only when neither record has been
merged yet, so each record joins at most one other.

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';

const result = await runPipeline(records, {
  ...config,
  mergePolicy: 'unique', // one-to-one matching; default is 'connected'
});
```

`clusterScoredPairs(pairs, totalRecords, threshold, policy)` is the exported
dispatcher that the in-memory path, the SQL pushdown path and
`runPipelineFromSqlSource` all call, and an unknown policy throws
`ClusteringError` from the dispatcher and `ValidationError` from the pipeline
runners before any engine work.

Measured on the nine WDC Products multi-class cells (1,000 offers, 500
reference clusters of exactly two offers each), `'unique'` gains **+0.0407 mean
B³ at the best point (9/9 cells)** and **+0.0115 at the fixed connected-
components cut (9/9)** with the identical ranking and zero model tokens (see
the ablations table in `BENCHMARKS.md`). It is opt-in because one-to-one matching caps an entity at two
records: on catalogues where one entity legitimately owns three or more records
(authors, organisations, a product sold by many retailers), closure keeps those
records together while `'unique'` leaves the extra records unmerged. Choose
`'unique'` when the catalogue is dominated by two-record entities or when
false-positive bridges are the dominant error; keep `'connected'` otherwise.

### Local embedding model assets

The quantized encoder is not bundled in the npm package. `.github/workflows/model-release.yml`
packages the pinned `Xenova/bge-small-en-v1.5` snapshot with a SHA-256 manifest and
publishes it as the `embedding-latest` GitHub Release asset
(`entity-resolver-embed-bge-small-en-v1.5.zip`). The downloader verifies every
file against the embedded manifest before the model directory becomes visible
to Transformers.js, reuses a verified cache without network access, and
supports `ER_PROXY_*` / `HTTPS_PROXY` proxies, retries, progress callbacks and
custom mirrors (`source: 'custom'` or `ER_EMBEDDING_MODEL_URL`).

```typescript
import { createLocalEmbeddingProvider } from '@agentix-e/entity-resolver/node';

// Downloads once into the cache (or reuses it), then loads offline.
const { provider } = await createLocalEmbeddingProvider({
  // Optional: cacheDir, source: 'custom', url, proxy, onProgress, force
  batchSize: 32,
});
const result = await runPipeline(records, config, { embedding: { provider } });
```

`TransformersEmbeddingProvider` also accepts `localModelPath` and `offline: true`
directly when the model directory is provisioned by another process. The
benchmark embedding study and the validation job of the model release workflow
exercise this same path, so the product runs on the exact asset the study measured.

`matchThreshold` is compared against the posterior probability (and the
aggregate similarity score) in `[0, 1]`. The Fellegi–Sunter `weight` is
log-odds in bits; do not pass a bit value as `matchThreshold`.

## What `autoConfigure` returns

```typescript
import { autoConfigure, runPipeline } from '@agentix-e/entity-resolver';

const { fields, config, confidence, warnings } = autoConfigure(records);
```

| Field | Meaning |
| --- | --- |
| `fields` | Detected columns: `name`, `semanticType`, `confidence`, `cardinality`, `nullRatio`, `isNumeric`, `avgLength`, `sampleValues` |
| `config` | A complete `PipelineConfig`: `blocking.passes`, `comparisons`, `matchThreshold`, `tfFields`, `autoConfigure: true` |
| `confidence` | Mean per-field detection confidence in `[0, 1]` |
| `warnings` | Human-readable notes for low-confidence fields and empty datasets |

`autoConfigure` is a **starting point, not a lock**. The returned `config` is a
plain object; override any part of it before calling `runPipeline`:

```typescript
const { config } = autoConfigure(records);

const tuned = {
  ...config,
  // Keep detected blocking, replace comparisons with your own domain knowledge.
  comparisons: [
    {
      field: 'email',
      scorerName: 'exact',
      levels: [{ label: 'match', isExact: true }],
    },
    {
      field: 'full_name',
      scorerName: 'jaro_winkler',
      levels: [
        { label: 'strong_match', threshold: 0.95 },
        { label: 'moderate_match', threshold: 0.8 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
  ],
  // Raise the cut if precision matters more than recall.
  matchThreshold: 0.8,
  // Drop term-frequency correction if your values are not repeated vocabulary.
  tfFields: [],
};

const result = await runPipeline(records, tuned);
```

The `autoConfigure` boolean on the config is metadata only; the pipeline uses
the explicit `blocking`, `comparisons`, `matchThreshold`, and `tfFields` values
you pass. There is no hidden second pass that re-derives them.

### Choosing levels

Levels are evaluated in array order and the **first** level whose threshold is
met wins; the remaining levels are never tested. List levels from strongest to
weakest:

```typescript
levels: [
  { label: 'exact_match', threshold: 0.95 },
  { label: 'moderate_match', threshold: 0.7 },
  { label: 'weak_match', threshold: 0.4 },
]
```

A pair that satisfies none of them is labelled `not_match`. A pair with a
missing value on either side is labelled `missing` (or the label of a level
with `isNull: true`, if the spec declares one) — absence is its own outcome,
not a disagreement.

### Blocking

A blocking pass builds a key from the listed fields and only compares records
that share a key. Multiple passes are unioned, so extra passes buy recall at
the cost of more candidate pairs. `strategy` defaults to `composite` (the
concatenated key); `token` emits one key per token and supports
`minTokenLength` / `maxTokenFrequency` to suppress oversized blocks.

## Fellegi–Sunter in one page

1. **Comparison vectors.** For each candidate pair, every `ComparisonSpec`
   produces a level label (e.g. `title:strong_match`) from its raw scorer
   value.
2. **EM estimation.** `runPipeline` estimates `m` (probability of a level given
   a true match) and `u` (probability given a non-match) with
   Expectation–Maximization, starting from an exponential `m` prior and a
   deterministic seed. The prior match probability is `lambda`.
3. **Match weight.** Each pair accumulates log-odds in bits:

   ```
   weight = log2(lambda / (1 - lambda)) + Σ log2(m_level / u_level)
   ```

4. **Probability.** The weight is squashed once at the end:

   ```
   probability = 2^weight / (1 + 2^weight)
   ```

   `score` and `probability` saturate near 1 above roughly 53 bits, so
   `weight` keeps resolution when you rank pairs or sweep thresholds.
5. **Term-frequency correction.** When `tfFields` is set, repeated values in
   those fields add a term-frequency correction in log-odds space before the
   final squash.
6. **Clustering.** Pairs whose `score` or `probability` is at or above
   `matchThreshold` are unioned into connected components; records with no
   such edge are returned in `singletons`.

`diagnostics.muParameters` exposes the learned per-field `m`/`u` tables, and
`diagnostics.matchWeightDistribution` is a histogram of the accumulated
weights, so you can inspect what EM learned instead of treating it as a black
box.
