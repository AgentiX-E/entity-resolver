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
  scorerName: string;               // e.g. 'exact', 'jaro_winkler', 'idf_cosine'
  levels: readonly ComparisonLevel[]; // ordered: the first satisfied level wins
}

interface ComparisonLevel {
  label: string;
  threshold?: number;               // score >= threshold matches this level
  isExact?: boolean;                // compare raw text instead of a score
  isNull?: boolean;                 // level for a missing value on either side
}
```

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
