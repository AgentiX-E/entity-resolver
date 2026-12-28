# Core Concepts

Understand the architecture and algorithms that power `@agentix-e/entity-resolver`.

## Architecture: Stateless Pure Computation

The core entry point (`@agentix-e/entity-resolver`) is a **pure computation engine**. It defines all algorithm logic and DI interface contracts, but performs zero I/O and holds zero mutable state.

```
f(records) → { clusters, scoredPairs, diagnostics }
```

This enables the same core to run in Node.js, browsers, Edge Functions, Deno, Bun, and Cloudflare Workers — without modification.

## Entity Resolver Pipeline

The standard ER pipeline has 5 stages:

```
Raw Data
  │
  ▼
① Preprocessing ─── normalize, clean, standardize
  │
  ▼
② Blocking ──────── reduce O(n²) to near O(n)
  │
  ▼
③ Matching ──────── score candidate pairs
  │
  ▼
④ Clustering ────── group into entities
  │
  ▼
⑤ Output ────────── clusters, scores, diagnostics
```

### ① Preprocessing

Data cleaning and normalization before matching:

```typescript
import {
  preprocessRecords,
  normalizeEmail,
  normalizePhone,
  repairUnicode,
} from '@agentix-e/entity-resolver';

const cleaned = preprocessRecords(rawRecords, {
  lowercase: true,
  strip: true,
  repairUnicode: true,
});
```

### ② Blocking

Blocking reduces the O(n²) all-pairs comparison space by excluding pairs unlikely to match:

| Strategy                | Description                       | Best For                           |
| ----------------------- | --------------------------------- | ---------------------------------- |
| **Standard Blocking**   | Exact match on blocking key       | Structured data with reliable keys |
| **Token Blocking**      | Block on shared tokens            | Free-text fields                   |
| **Sorted Neighborhood** | Sliding window over sorted data   | Typo-tolerant matching             |
| **Multi-pass Blocking** | Union of multiple blocking passes | High recall requirements           |
| **Meta-blocking**       | Weight edges by block frequency   | Noisy blocking keys                |

```typescript
import {
  standardBlocking,
  tokenBlocking,
  sortedNeighborhood,
} from '@agentix-e/entity-resolver';

// Standard: exact match on blocking key
const pairs = standardBlocking(records, { fields: ['zipcode'] });

// Sorted neighborhood: sliding window
const snPairs = sortedNeighborhood(records, {
  sortKey: 'name',
  windowSize: 5,
});
```

#### Token blocking

A composite key is the wrong shape for free text. "Canon PowerShot SD500" and
"SD500 Digital Camera" are the same product, and a key built from the first
eight characters keeps only the second record's neighbours. A token pass emits
one key per word instead, so any shared word can block:

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';

const result = await runPipeline(records, {
  blocking: {
    passes: [
      // One key per token: canon, powershot, sd500, digital, camera
      { fields: ['title'], transforms: ['lowercase'], strategy: 'token' },
      // Composite passes still work alongside, and union with the token one.
      { fields: ['country'], transforms: ['strip', 'lowercase'] },
    ],
  },
  comparisons: [
    { field: 'title', scorerName: 'token_set', levels: [{ label: 'match', threshold: 0.6 }] },
  ],
  matchThreshold: 0.5,
});
```

Two knobs control token selectivity, and both are corpus-wide rather than
per-record:

| Option              | Default                    | Effect                                                                                |
| ------------------- | -------------------------- | ------------------------------------------------------------------------------------- |
| `minTokenLength`    | 2                          | Drops single characters, which form the largest blocks and separate almost nothing    |
| `maxTokenFrequency` | 1% of the corpus, floor 32 | Stop-word ceiling: a word carried by more records than this creates a quadratic block |

Raising `maxTokenFrequency` widens the candidate set and therefore the recall
ceiling; the ceiling is what you are trading against runtime, so measure recall
on a sample before assuming the default is too tight.

#### Model codes in blocking

A single word-token pass loses product codes two ways: a frequent number
(`250` in `WD 250GB`) is pruned by `maxTokenFrequency`, and an alphanumeric
code (`FE20mm`) is split differently from its spaced spelling (`FE 20mm`). The
`digit_runs` transform emits every digit run as a token of its own
(`Sony FE 20mm f/1.8` → `20 1 8`), so the two spellings share `20` even when the
word tokens do not. It is a schema-agnostic version of the model-word blocking
scheme that Vandic et al. (2020) found strongest on web product data:

```typescript
blocking: {
  passes: [
    { fields: ['title'], transforms: ['lowercase'], strategy: 'token' },
    // Second pass on digit runs: recovers model codes the word pass prunes.
    { fields: ['title'], transforms: ['digit_runs'], strategy: 'token' },
  ],
}
```

On the WDC Products pair-wise grid the second pass raises labelled-positive
candidate recall from 0.906–0.966 to 0.940–0.974 and the nine-cell mean F1 from
0.5179 to 0.5211 (+0.0033, 7/9 cells) for 1.8k–3.3k extra candidates per split.
On a negative-heavy candidate pool (the multi-class grid) the same pass costs
0.0028 mean, so enable it where a missed positive is the expensive error — the
configuration in `benchmarks/suites/accuracy.ts` does exactly that.

#### Chinese, Japanese and Korean text

`token_set`, `idf_cosine` and blocking token passes share one tokenizer on both
the JavaScript and SQL paths: compatibility forms fold to ASCII, diacritics are
stripped, lowercase is applied, Traditional Chinese folds to Simplified
(OpenCC's 3,563-character table is embedded, with no runtime I/O), Latin/digit
runs stay whole words, and CJK runs produce overlapping bigrams (`星辰科技` →
`星辰`, `辰科`, `科技`) so `星辰科技` shares tokens with `北京星辰科技有限公司`.
A text containing kana skips accent stripping on both paths, because NFKD
decomposition would otherwise drop the voicing mark and fold `が` into `か`.

For a composite (non-token) blocking pass on Chinese data use the `cjk_fold`
transform, which applies the same compatibility/lowercase/Traditional→Simplified
fold before the key is built:

```typescript
blocking: {
  passes: [
    { fields: ['name'], transforms: ['cjk_fold'], strategy: 'token' },
    // composite key on the folded full value
    { fields: ['organization'], transforms: ['cjk_fold'] },
  ],
}
```

For Japanese and Korean records use `cjk_romanize`: it romanises kana with
Hepburn (including digraphs, small `っ` and the long-vowel mark), romanises
Hangul syllable by syllable with Revised Romanization, folds Japanese macron and
wāpuro long vowels, rewrites conventional Korean passport spellings (`Kim`,
`Lee`, `Park`, `Choi`, `Jung`) and drops separators, so `ミナトデンキ`,
`Minato Denki` and `MinatoDenki` share one blocking key:

```typescript
blocking: {
  passes: [
    { fields: ['name'], transforms: ['cjk_romanize'], strategy: 'token' },
    { fields: ['organization'], transforms: ['cjk_romanize'], strategy: 'token' },
  ],
}
```

Names written in different scripts or romanisations need the `cjk_pinyin`
scorer: it transliterates Hanzi with the embedded pypinyin table (including
polyphonic characters), romanises kana and Hangul, and compares both the
concatenated phonetic key and the order-insensitive unit set, so `张伟`, `張偉`,
`Zhang Wei` and `Wei Zhang` all score 1.0, homophones such as `张玮` score 1.0
as well, and `たなか たろう` matches `Tanaka Taro` while `김민수` matches
`Kim Min-su`. On the SQL pipeline the Node/DuckDB backend registers it as a
scalar UDF through `ISqlBackend.createFunction`; a backend without that
capability fails loudly instead of scoring zero. See
[`scenario-linkage.md`](./scenario-linkage.md#chinese-and-cross-script-records)
for a complete configuration.

Organisation fields need `cjk_org` instead: it strips Chinese/Japanese/Korean
and Latin legal forms (`股份有限公司`, `株式会社`, `Corp`, `Ltd`, …), romanises
with the same tables, returns 1 when the brand cores match across scripts
(`上海凌云科技股份有限公司` vs `Shanghai Lingyun Keji`) or when the shorter core
is an abbreviation of the longer at phonetic-unit boundaries (`联信信息` vs
`广州联信信息有限责任公司`), splits parallel and parenthetical Hanzi aliases,
and accepts a region or education-affiliation prefix around a shared hospital
brand (`北京宣武医院` vs `首都医科大学宣武医院`). Contradicting numbers or
ordinals, differing same-head bodies and district/county branch qualifiers cap
the score below the weak level; otherwise it falls back to multiset Jaccard over
phonetic units, so two companies sharing a city and prefix (`西安盛世建材` vs
`西安盛世电子`, 0.5) stay apart. It is registered on the SQL pipeline the same
way as `cjk_pinyin`.

OCR and scanner noise land on visually confusable characters (`侯`/`候`,
`陈`/`阵`, `未`/`末`, `清`/`请`) whose pinyin differs and whose surface
bigrams share nothing. `cjk_stroke` compares the characters' stroke sequences
from an embedded 20,901-character decomposition table (Traditional → Simplified
folded, punctuation ignored): equal strokes score 1, `1 - editDistance /
longestSequence` otherwise, averaged over the best alignment offset. A
two-character name differing only in `侯`/`候` scores 0.95; an unrelated
substitution scores near 0.5. Pair it with the `stroke` blocking transform,
which emits each Hanzi character's stroke sequence and every single-stroke
deletion as `hz…` tokens so a one-stroke pair shares a blocking key without
sharing any character or pinyin syllable.

### ③ Matching: Fellegi-Sunter Model

The core matching engine implements the **Fellegi-Sunter probabilistic model** with EM (Expectation-Maximization) parameter estimation:

| Parameter             | Meaning                                | Interpretation                                                |
| --------------------- | -------------------------------------- | ------------------------------------------------------------- |
| **m-probability**     | P(observation \| records match)        | Measures data quality — high m means reliable matching field  |
| **u-probability**     | P(observation \| records do NOT match) | Measures coincidence — high u means common value, weak signal |
| **Match weight**      | log₂(m/u) per field                    | Summed across independent fields                              |
| **Match probability** | 2^M / (1 + 2^M)                        | Posterior probability given total weight M                    |

`M` includes the prior, `log₂(λ/(1-λ))`. A score threshold therefore reads as a
posterior probability: 0.5 means "more likely a match than not", given how
common matches are in the candidate set. Training estimates `λ` from the
candidate set itself, `m` from the candidates and `u` from pairs drawn without
blocking — the chance-agreement rate has to be measured on pairs that were
never selected for agreeing.

A missing value on either side is a third outcome, not a disagreement. A spec
without an `isNull` level assigns the reserved `missing` label (level index −2)
to null, undefined or blank values, and EM learns a separate weight for it; a
level marked `isNull: true` claims those values instead. The implicit missing
row is excluded from the monotonic level ordering, so absent evidence neither
inflates nor dilutes a disagreement. The JavaScript and SQL paths test absence
with the same trimmed-value rule.

Levels are ordered strongest-first by their position in the comparison spec,
followed by `not_match` and then `missing`. The monotonic projection (PAVA) uses
that order to enforce higher `m` and lower `u` for stronger evidence; labels
outside the built-in vocabulary such as `very_close`/`close`/`same_order` must
therefore reach the estimator through `levelRanksFromSpecs`, which the pipeline
entry points already do.

```typescript
import { trainFromLevels, scoreLevelRow, priorLogOdds } from '@agentix-e/entity-resolver';

// Level rows are what the SQL layer materialises: one level index per field.
const trained = trainFromLevels(levelRows, comparisons, { randomRows });
const weight = scoreLevelRow([2, 1], comparisons, trained.parameters); // log₂ posterior odds
```

```typescript
import {
  estimateParameters,
  levelRanksFromSpecs,
  computeMatchWeight,
  weightToProbability,
} from '@agentix-e/entity-resolver';

// EM estimation from comparison vectors
const emResult = estimateParameters(comparisonVectors, {
  maxIterations: 30,
  epsilon: 1e-6,
  // Custom level labels need their declared order for the monotonicity
  // projection; pipelines derive it from their comparison specs.
  levelRanks: levelRanksFromSpecs(comparisons),
});

// Compute match weight from parameters
const weight = computeMatchWeight(comparisonVector, emResult.parameters);
const probability = weightToProbability(weight.aggregateWeight);
```

#### Match Weight Interpretation

| Weight Range | Interpretation                 |
| ------------ | ------------------------------ |
| > 10         | Very strong evidence for match |
| 5 – 10       | Strong evidence                |
| 0 – 5        | Weak evidence                  |
| < 0          | Evidence against match         |

### ④ Scoring: 27 Registry Entries (26 Measures)

| #   | Scorer                | Type      | Algorithm                                  |
| --- | --------------------- | --------- | ------------------------------------------ |
| 1   | `exact`               | String    | Exact match                                |
| 2   | `levenshtein`         | String    | Edit distance (normalized)                 |
| 3   | `damerau_levenshtein` | String    | Edit distance with transpositions          |
| 4   | `jaro`                | String    | Jaro similarity                            |
| 5   | `jaro_winkler`        | String    | Jaro-Winkler (prefix bonus)                |
| 6   | `dice`                | String    | Dice coefficient                           |
| 7   | `jaccard`             | String    | Jaccard index                              |
| 8   | `overlap`             | String    | Overlap coefficient                        |
| 9   | `lcs`                 | String    | Longest Common Subsequence ratio           |
| 10  | `soundex`             | String    | Phonetic encoding                          |
| 11  | `double_metaphone`    | String    | Improved phonetic encoding                 |
| 12  | `token_sort`          | String    | Token sort ratio                           |
| 13  | `token_set`           | Text      | Token-set Jaccard (CJK-aware tokenizer)    |
| 14  | `digit_token_set`     | Identifier| Jaccard over runs of 2+ digits (model codes)|
| 15  | `cjk_pinyin`          | Text      | Hanzi/pinyin and kana/Hangul romanisation  |
| 16  | `cjk_org`             | Text      | Cross-script organisation brand-core match |
| 17  | `cjk_stroke`          | Text      | CJK glyph/stroke sequence similarity       |
| 18  | `tfidf_cosine`        | Text      | TF-IDF cosine similarity                   |
| 19  | `qgram_tfidf`         | Text      | Q-gram TF-IDF (legacy alias)               |
| 20  | `qgram_jaccard`       | Text      | Q-gram Jaccard                             |
| 21  | `ensemble`            | Composite | Weighted ensemble of multiple scorers      |
| 22  | `org_ensemble`        | Composite | Ensemble plus legal-form-stripped brand cores |
| 23  | `alias_set`           | Text      | Exact agreement over recorded alias lists   |
| 24  | `numeric_diff`        | Numeric   | Normalized numeric difference              |
| 25  | `date_diff`           | Date      | Date difference in days                    |
| 26  | `boolean_match`       | Boolean   | Boolean equality                           |
| 27  | `radial`              | Numeric   | Radial distance for geospatial coordinates |

27 entries, 26 distinct measures (`qgram_tfidf` is a legacy alias for
`qgram_jaccard`).

Two further comparisons are pipeline-fitted and therefore not in the registry:
`idf_cosine` (corpus-weighted token cosine) and `embedding_cosine`
(provider-agnostic embedding cosine — pass a provider as
`{ embedding: { provider } }` to `runPipeline`, `runSqlLinkage` or
`runSqlPipeline`).

### ⑤ Clustering

Once pairwise scores are computed, clustering groups records into entities:

```typescript
import {
  connectedComponents,
  dbscanClustering,
  uniqueMapping,
} from '@agentix-e/entity-resolver';

// Connected Components: transitive closure
const cc = connectedComponents(scoredPairs, 0.7);

// DBSCAN: density-based
const dbscan = dbscanClustering(scoredPairs, { eps: 0.3, minPts: 2 });

// Unique Mapping: 1-to-1 correspondence
const um = uniqueMapping(scoredPairs, 0.7);
```

### ⑥ Evaluation: 12 Metrics

```typescript
import { evaluateClustering } from '@agentix-e/entity-resolver';

const metrics = evaluateClustering(predictedClusters, groundTruthClusters);

// Pairwise metrics
metrics.pairwisePrecision; // Precision of predicted pairs
metrics.pairwiseRecall; // Recall of true pairs
metrics.pairwiseF1; // F1 score

// Cluster metrics
metrics.clusterPrecision; // Cluster-level precision
metrics.clusterRecall; // Cluster-level recall
metrics.clusterF1; // Cluster-level F1

// B³ metrics (entity-level)
metrics.b3Precision;
metrics.b3Recall;
metrics.b3F1;

// Agreement metrics
metrics.adjustedRandIndex; // ARI: chance-corrected Rand index
metrics.fowlkesMallows; // FMI: geometric mean of pairwise P/R
metrics.vMeasure; // Harmonic mean of homogeneity & completeness
```

## DI Interface Contracts

All I/O and persistence concerns are externalized through interfaces defined in `core`:

```typescript
interface IScorer {
  readonly name: string;
  score(a: unknown, b: unknown, field: FieldMetadata): number;
}

interface IEntityStore {
  getEntity(id: EntityId): Promise<EntityRecord | null>;
  queryNeighbors(id: EntityId, hops?: number): Promise<EntityRecord[]>;
  upsertEntity(entity: EntityRecord): Promise<void>;
  deleteEntity(id: EntityId): Promise<void>;
  applyMerge(from: EntityId, into: EntityId): Promise<void>;
  applySplit(entityId: EntityId, members: EntityId[][]): Promise<void>;
}
```

## WASM Acceleration

WASM is an **internal module** of the core entry point. At startup, the scorer registry auto-detects WASM availability:

- **WASM available** → Rust-accelerated scorers (~5x faster)
- **WASM unavailable** → Pure JS fallback (transparent, zero-config)

Five scoring kernels are compiled from Rust to WASM: Levenshtein, Jaro, Jaro-Winkler, Dice, Soundex.

## PPRL: Privacy-Preserving Record Linkage

For GDPR/HIPAA compliance, PPRL enables matching without sharing plaintext data:

```typescript
import { encodeBloomFilter, diceCoefficient } from '@agentix-e/entity-resolver';

const config = { filterSize: 1024, hashFunctions: 10, ngramSize: 2, hmacKey: 'my-secret-salt' };
const bf1 = encodeBloomFilter({ name: 'John Smith' }, ['name'], config);
const bf2 = encodeBloomFilter({ name: 'Jon Smyth' }, ['name'], config);
const similarity = diceCoefficient(bf1, bf2); // Dice coefficient on Bloom filters
```
