# Configuration Tuning Guide

This guide covers how to tune entity resolution parameters for optimal precision, recall, and performance.

## 1. Threshold Selection

The `matchThreshold` controls the decision boundary between "match" and "non-match". It is applied as the minimum match probability required for a pair to be considered a match.

### Precision-Recall Relationship

```
Precision ──→ Higher threshold = fewer false positives (high precision)
Recall    ──→ Lower threshold = fewer false negatives (high recall)

        Precision ↑
                  │  ● (threshold=0.9)
                  │     ● (0.8)
                  │        ● (0.7)
                  │           ● (0.6)
                  │              ● (0.5) ← default
                  │                 ● (0.4)
                  │                    ● (0.2)
                  └──────────────────────→ Recall
```

The default threshold of **0.5** balances precision and recall for most use cases. At 0.5, the F1 score (harmonic mean of precision and recall) is typically maximized.

### Recommended Thresholds by Use Case

| Use Case | Threshold | Rationale |
|----------|:---------:|-----------|
| **Marketing dedup** (tolerate false positives) | 0.3 – 0.5 | Missing a merge (false negative) wastes marketing spend |
| **CRM cleanup** (balanced) | 0.5 – 0.7 | Balance between missing duplicates and falsely merging |
| **Financial compliance** (zero false positives) | 0.8 – 0.95 | False merge incurs regulatory risk |
| **Healthcare records** (HIPAA) | 0.9 – 0.99 | Patient safety demands near-certainty |
| **E-commerce product matching** | 0.6 – 0.8 | Slight preference for precision over recall |
| **Academic citation linkage** | 0.4 – 0.6 | False negatives are more costly than false positives |

### How matchThreshold Relates to F1

```typescript
import { runPipeline, evaluateClustering } from '@agentix-e/entity-resolver';

// Sweep thresholds to find the optimal F1
const thresholds = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
for (const t of thresholds) {
  const result = await runPipeline(records, { ...config, matchThreshold: t });
  const metrics = evaluateClustering(result.clusters, groundTruth);
  console.log(`Threshold=${t}: P=${metrics.pairwisePrecision.toFixed(2)} R=${metrics.pairwiseRecall.toFixed(2)} F1=${metrics.pairwiseF1.toFixed(2)}`);
}
```

## 2. Blocking Strategy Selection

Blocking reduces the O(N²) comparison space to near O(N). The right strategy depends on your data characteristics.

### Strategy Comparison

| Strategy | Speed | Recall | Best For |
|----------|:-----:|:------:|----------|
| **Standard** | Very Fast | Lower | Structured data with clean, reliable blocking keys |
| **Token** | Fast | Higher | Free-text fields, multi-word values |
| **Sorted Neighborhood** | Fast | Medium | Typo-tolerant matching on sorted fields |
| **Multi-pass** | Medium | Highest | When you can't afford to miss any matches |
| **Meta-blocking** | Medium | High | Noisy blocking keys, large block sizes |
| **Suffix Arrays** | Medium | Very High | Short string fields with suffix patterns |
| **Extended Q-Grams** | Medium | High | Pattern-based blocking on substrings |
| **TF-IDF** | Slow | Highest | Text-heavy fields like product descriptions |

### When to Use Each Strategy

```typescript
import {
  standardBlocking,
  tokenBlocking,
  sortedNeighborhood,
  multiPassBlocking,
  metaBlocking,
} from '@agentix-e/entity-resolver';

// Standard: exact match on clean fields like zipcode, state, or ID prefix
const pairs1 = standardBlocking(records, {
  passes: [{ fields: ['zipcode', 'state'], transforms: ['lowercase'] }],
});

// Token: shared tokens in name or address fields
const pairs2 = tokenBlocking(records, {
  fields: ['company_name'],
  minTokenLength: 3,
});

// Sorted Neighborhood: sliding window over sorted names
const pairs3 = sortedNeighborhood(records, {
  sortKey: 'full_name',
  windowSize: 5,
});

// Multi-pass: union of multiple blocking strategies for high recall
const pairs4 = multiPassBlocking(records, [
  { type: 'standard', fields: ['email'] },
  { type: 'standard', fields: ['phone'] },
  { type: 'token', fields: ['name'] },
]);

// Meta-blocking: weight edges and prune weak blocks
const pairs5 = metaBlocking(pairs4, {
  weighting: 'ECBS',       // Edge-Centric Blocking Score
  pruning: 'WNP',           // Weighted Node Pruning
  topK: 100,
});
```

### Choice by Data Characteristics

| Data Profile | Recommended Strategy |
|--------------|---------------------|
| Clean, structured (e.g., CRM export) | Standard on email or ID |
| Dirty, free-text (e.g., web scraped) | Token + Multi-pass |
| Typo-heavy names | Sorted Neighborhood on name |
| Large datasets (100K+) | Standard with multiple passes |
| Unknown data quality | Multi-pass with meta-blocking |

### Blocking Analysis

Use the built-in blocking analyzer to verify your strategy captures enough true matches:

```typescript
import { analyzeBlockingRule, verifyBlockingRecall } from '@agentix-e/entity-resolver';

// Check reduction ratio (lower is better — fewer pairs to compare)
const analysis = analyzeBlockingRule(records, {
  passes: [{ fields: ['zipcode'] }],
});
console.log(`Reduction ratio: ${analysis.reductionRatio}`);

// Verify against ground truth
const recall = verifyBlockingRecall(records, groundTruthPairs, {
  passes: [{ fields: ['last_name', 'first_name'] }],
});
console.log(`Blocking recall: ${(recall * 100).toFixed(1)}%`);
```

## 3. Scorer Selection

Choose the right scorer for each field type. The scorer determines how similarity is measured between two field values.

### Scorer by Field Type

| Field Type | Recommended Scorer | Why |
|------------|-------------------|-----|
| Email | `exact` | Emails should match exactly (normalized) |
| Full Name | `jaro_winkler` | Handles typos, prefixes, transpositions |
| Company Name | `token_sort` | Word-order independent comparison |
| Address | `levenshtein` | Edit-distance tolerant for abbreviations |
| Phone Number | `exact` (after normalizePhone) | Digits only comparison |
| Date of Birth | `date_diff` | Handles format variations, computes day difference |
| Price / Amount | `numeric_diff` | Normalized numeric difference percentage |
| Product Title | `idf_cosine` | Corpus-weighted token cosine: word-order free, and a shared rare token outweighs a shared common one |
| Product Title model codes | `digit_token_set` | Jaccard over the runs of two or more digits inside a value: `T111.417.37.441.05` vs `.06` scores 4/6, an exact code 1.0. A second comparison on the same field with `name: 'title_digits'`; worth +0.0803 F1 on Abt-Buy and +0.0654 mean over the nine WDC Products grids, and negative on Amazon-Google, so measure per family |
| Author / Actor List | `idf_cosine` | A short list of rare tokens; one differing surname has to outweigh two that agree |
| Free Text Description | `token_set` | Token overlap, order-independent |
| Boolean Flags | `boolean_match` | Simple equality |
| Geospatial (lat/lng) | `radial` | Great-circle distance |
| Chinese Names (script / romanisation variants) | `cjk_pinyin` | Bridges Hanzi, pinyin, homophones and Traditional/Simplified spellings |
| Japanese / Korean Names (script / romanisation variants) | `cjk_pinyin` | Bridges kana, Hepburn romaji, Hangul and Revised/conventional Romanization in either name order |
| CJK Organisations (script / legal-form / abbreviation variants) | `cjk_org` | Strips legal forms, splits alias components, romanises and compares brand cores; abbreviations match at unit boundaries, shared prefixes and conflicting ordinals/branches do not |
| CJK Names / Brands (OCR glyph confusions, missed or added strokes) | `cjk_stroke` | Compares per-character stroke sequences from the embedded decomposition table; pair with `stroke` blocking on name/organisation so one-stroke pairs share a key without sharing a character |
| CJK Text (addresses, titles, descriptions) | `token_set` or `idf_cosine` (Hanzi) or `cjk_pinyin` (Kana/Hangul) | CJK bigrams plus Traditional → Simplified folding; `jaro_winkler`/`levenshtein` remain character-level fallbacks |

### Configuration Examples

```typescript
const config = {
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
        { label: 'strong_match', threshold: 0.9 },
        { label: 'moderate_match', threshold: 0.8 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      field: 'company',
      scorerName: 'token_sort',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      field: 'address',
      scorerName: 'levenshtein',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      field: 'price',
      scorerName: 'numeric_diff',
      levels: [{ label: 'close_match', threshold: 0.95 }],
    },
    {
      field: 'signup_date',
      scorerName: 'date_diff',
      levels: [
        { label: 'same_day', threshold: 0.99 },
        { label: 'near_match', threshold: 0.9 },
      ],
    },
  ],
};
```

Two warnings about that table. First, a scorer has to exist on the backend you
are using: `dice`, `jaccard`, `tfidf_cosine`, `soundex` and `double_metaphone`
have no faithful SQL translation and are rejected by the SQL pipeline rather
than silently replaced by something else — `token_set`, `idf_cosine` and
`cjk_pinyin` and `cjk_org` are the measures that work on both. `cjk_pinyin` and
`cjk_org` on the SQL path are registered as scalar UDFs by the backend
(`ISqlBackend.createFunction`; the Node DuckDB backend implements both), and a
backend without UDF support raises an explicit error. Second, `idf_cosine` needs the corpus (see below);
a configuration that names it inside a hand-built comparison without corpus
statistics fails loudly instead of scoring every pair zero.

### Corpus-weighted comparison (`idf_cosine`)

A token's informativeness depends on the corpus, not on the pair: "canon" is in
half the catalogue and separates almost nothing, "sd500" is in one record and
separates almost everything. `idf_cosine` weights each token by its smoothed
inverse document frequency — `ln((N + 1) / (df + 0.5))` — and compares two
values by the cosine of their weighted token vectors.

```typescript
const result = await runPipeline(records, {
  blocking: { passes: [{ fields: ['title'], transforms: ['lowercase'], strategy: 'token' }] },
  comparisons: [
    {
      field: 'title',
      scorerName: 'idf_cosine',
      levels: [
        { label: 'strong_match', threshold: 0.95 },
        { label: 'moderate_match', threshold: 0.7 },
        { label: 'weak_match', threshold: 0.4 },
      ],
    },
  ],
  matchThreshold: 0.5,
});
```

Nothing else is required: the pipeline profiles exactly the fields that name a
corpus-fitted scorer, builds one vector per record, and reuses it for every
candidate pair. On the standard product corpora this is worth +10.5 F1 points
over unweighted token overlap (Abt-Buy 0.4558 → 0.5603) and +2.3 on
Amazon-Google; both numbers are in `BENCHMARKS.md`, measured by removing the
weighting and changing nothing else.

Three properties are worth knowing before you reach for it:

- **The statistics are batch-scoped.** They describe the records you passed in,
  which is the only corpus an unsupervised run has. A later batch with a
  different vocabulary re-weights its own tokens; nothing is persisted, so two
  batches are not scored on a common scale unless you score them together.
- **A single-token value always scores 1 against another single-token value that
  matches, and 0 against one that does not.** Cosine normalises away magnitude,
  so this measure ranks sets of tokens, not quantities. That is what a title
  comparison wants and what a free-text comparison often does not.
- **Empty values score 0, not 1.** Absence of evidence is not agreement, which
  is also the rule the pipeline applies to a missing field.

### Missing values are not disagreements

A blank value is its own comparison outcome, not a `not_match`. When a
comparison spec has no `isNull` level, the engine assigns the reserved
`missing` label (level index −2) to a pair in which either side is null,
undefined or blank after trimming, and EM learns a separate m/u for it. If the
spec declares a level with `isNull: true`, that level wins instead, matching
Splink's contract. The implicit `missing` row is left out of the monotonic
level ordering (PAVA), so an unobserved field cannot inflate or dilute a
disagreement weight. Both the JavaScript matcher and the DuckDB SQL pushdown
apply the same test.

### Chinese, Japanese and Korean variants

The shared tokenizer folds Traditional to Simplified, emits overlapping CJK
bigrams for `token_set`/`idf_cosine`, and preserves voiced kana; the `cjk_fold`
blocking transform folds Chinese composite keys; the `cjk_romanize` blocking
transform builds one compact key from kana, Hangul and romaji (`ミナトデンキ`,
`Minato Denki`, `MinatoDenki`); `cjk_pinyin` scores names across Hanzi/pinyin,
kana/romaji and Hangul/Revised or conventional Romanization in either order,
including homophones, long-vowel spellings and transliteration typos; and
`cjk_stroke` measures visual stroke-sequence similarity for OCR-style glyph
confusions (`侯`/`候`, `未`/`末`, `陈`/`阵`) and the `stroke` blocking transform
gives each Hanzi its stroke sequence and single-stroke deletions as `hz…`
keys; `cjk_org` compares organisation brand cores after stripping legal forms and
romanising (`上海凌云科技股份有限公司` vs `Shanghai Lingyun Keji`,
`联信信息` vs `广州联信信息有限责任公司`), which also keeps two companies sharing
a prefix apart (`西安盛世建材` vs `西安盛世电子`, 0.5). A production
configuration from the Chinese-variants benchmark:

```typescript
const config = {
  comparisons: [
    {
      field: 'name',
      scorerName: 'cjk_pinyin',
      levels: [
        { label: 'strong_match', threshold: 0.99 },
        { label: 'moderate_match', threshold: 0.85 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      field: 'organization',
      scorerName: 'cjk_org',
      levels: [
        { label: 'strong_match', threshold: 0.95 },
        { label: 'moderate_match', threshold: 0.8 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      field: 'email',
      scorerName: 'token_set',
      levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'moderate_match', threshold: 0.75 }],
    },
    {
      field: 'phone',
      scorerName: 'token_set',
      levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'moderate_match', threshold: 0.75 }, { label: 'weak_match', threshold: 0.6 }],
    },
    {
      field: 'city',
      scorerName: 'token_set',
      levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'weak_match', threshold: 0.5 }],
    },
  ],
  blocking: {
    passes: [
      { fields: ['name'], transforms: ['cjk_fold'], strategy: 'token' },
      { fields: ['organization'], transforms: ['cjk_fold'], strategy: 'token' },
      { fields: ['email'], transforms: ['lowercase'], strategy: 'token' },
      { fields: ['phone'], transforms: ['digits_only'], strategy: 'token' },
      { fields: ['city'], transforms: ['cjk_fold'], strategy: 'token' },
    ],
  },
  matchThreshold: 0.5,
};
```

On the Chinese-variants linkage corpus this configuration scores **1.0000** F1
(P = R = 1.0000, 1,918 candidate pairs). Replacing the organisation `cjk_org`
scorer with `jaro_winkler` drops F1 to 0.8911, with `cjk_pinyin` to 0.9730,
and with the bigram `idf_cosine` to 0.9945; with the organisation scorer
correct the other fields are redundant on this fixture, so replacing any one of
them leaves F1 at 1.0000. The first blocking pass alone reaches recall 0.6556
(F1 0.7919), so the five passes stay. The corpus definition is
`benchmarks/datasets/chinese-variants`.

A separate per-field ambiguity board
(`benchmarks/datasets/chinese-field-ambiguity`, 20 groups of five entities that
share four fields and differ in one) scores **1.0000** F1 with the same
configuration. Unlike the saturated Chinese-variants fixture, dropping `name`,
`organization`, `email`, `phone` or `city` each lowers F1 by 0.2857 (80 false
positives), so the per-field ablation measures every comparison.

Real-world hospital aliases exercise the same scorer beyond the fixture. The
`Chinese-Hospital-Aliases` board (`benchmarks/datasets/chinese-hospital-aliases`,
346 registered institutions × 749 Hanzi aliases, CC BY 4.0 from
`pppfff/cn-hospital-aliases` v1.0.0) uses `cjk_org` on `organization` with
`token_set` on `city`/`province` and scores **0.9330** F1 (P 1.0000,
R 0.8745) against 0.6736 for Splink and 0.0000 for GoldenMatch. Conventional
abbreviations (`浙大一院`, `南京鼓楼医院`, `上海六院`), campus qualifiers and
list punctuation are matched by `cjk_org`; the remaining errors are mostly
historical names, numeric PLA codes (`301医院`) and two-character initialisms
(`北肿`) that share no surface form with the registered name.

Japanese and Korean records use the same scorer with `cjk_romanize` blocking on
the script-bearing fields:

```typescript
const japaneseKoreanConfig = {
  comparisons: [
    { field: 'name', scorerName: 'cjk_pinyin', levels: [
      { label: 'strong_match', threshold: 0.99 },
      { label: 'moderate_match', threshold: 0.9 },
      { label: 'weak_match', threshold: 0.6 },
    ] },
    { field: 'organization', scorerName: 'cjk_pinyin', levels: [
      { label: 'strong_match', threshold: 0.99 },
      { label: 'moderate_match', threshold: 0.85 },
      { label: 'weak_match', threshold: 0.6 },
    ] },
    { field: 'email', scorerName: 'token_set', levels: [
      { label: 'strong_match', threshold: 0.99 },
      { label: 'moderate_match', threshold: 0.75 },
    ] },
    { field: 'phone', scorerName: 'token_set', levels: [
      { label: 'strong_match', threshold: 0.99 },
      { label: 'moderate_match', threshold: 0.75 },
      { label: 'weak_match', threshold: 0.6 },
    ] },
    { field: 'city', scorerName: 'cjk_pinyin', levels: [
      { label: 'strong_match', threshold: 0.99 },
      { label: 'weak_match', threshold: 0.6 },
    ] },
  ],
  blocking: {
    passes: [
      { fields: ['name'], transforms: ['cjk_romanize'], strategy: 'token' },
      { fields: ['organization'], transforms: ['cjk_romanize'], strategy: 'token' },
      { fields: ['email'], transforms: ['lowercase'], strategy: 'token' },
      { fields: ['phone'], transforms: ['digits_only'], strategy: 'token' },
      { fields: ['city'], transforms: ['cjk_romanize'], strategy: 'token' },
    ],
  },
  matchThreshold: 0.5,
};
```

On the Japanese/Korean-variants linkage corpus this configuration scores 1.0000
F1; replacing `cjk_romanize` with `cjk_fold` or `lowercase` in blocking drops
recall to 0.9444 and F1 to 0.9714, and replacing the name `cjk_pinyin` scorer
with `jaro_winkler` drops F1 to 0.9357. Splink 5.0.0 and GoldenMatch 3.28.0
score 0.1550 and 0.1010 on the same fixture because neither normalises
kana/Hangul. The ablation rows are in `BENCHMARKS.md`; the corpus definition is
`benchmarks/datasets/japanese-korean-variants`.

### Ensemble Scorer

The built-in `ensemble` scorer takes the maximum of three independent signals
(Jaro–Winkler, token-sort, and phonetic Soundex at weight 0.8) so one weak
signal cannot pull down a strong one. Reference it by name in a comparison:

```typescript
const config = {
  comparisons: [
    {
      field: 'name',
      scorerName: 'ensemble',
      levels: [
        { label: 'strong_match', threshold: 0.9 },
        { label: 'moderate_match', threshold: 0.7 },
        { label: 'weak_match', threshold: 0.5 },
      ],
    },
  ],
};
```

For a custom combination, the scorer object is exported and implements
`IScorer`:

```typescript
import { ensembleScorer } from '@agentix-e/entity-resolver';

const similarity = ensembleScorer.score('Jon Smith', 'John Smyth', {
  name: 'name',
  semanticType: 'name',
  cardinality: 1000,
  isNumeric: false,
});
```

## 4. Match Weight Interpretation

### The log2(m/u) Formula

The Fellegi-Sunter model computes a match weight for each comparison:

```
weight = log₂(m / u)

where:
  m = P(observation | records match)     — data quality indicator
  u = P(observation | records do NOT match) — coincidence indicator
```

The total match weight is the **sum** of all individual field weights (assuming independence):

```
totalWeight = Σ log₂(mᵢ / uᵢ)
```

The match probability is derived from the total weight:

```
P(match) = 2^totalWeight / (1 + 2^totalWeight)
```

### How to Read Match Weights

| Total Weight | P(match) | Interpretation |
|:------------:|:--------:|----------------|
| > 20 | > 99.9999% | Near-certain match |
| 10 – 20 | 99.9% – 99.9999% | Very strong evidence |
| 5 – 10 | 97% – 99.9% | Strong evidence |
| 2 – 5 | 80% – 97% | Moderate evidence |
| 0 – 2 | 50% – 80% | Weak evidence |
| -2 – 0 | 20% – 50% | Evidence against match |
| < -2 | < 20% | Strong evidence against |

### Example: e-commerce product matching

```typescript
import { computeMatchWeight, weightToProbability } from '@agentix-e/entity-resolver';

// Product A:  "iPhone 14 Pro 256GB Black" ($999)
// Product B:  "Apple iPhone 14 Pro 256GB" ($989)

// Per-field weights (these come from EM estimation):
const weights = {
  title: 5.2,     // log₂(m/u) ≈ 5.2 → m ≈ 36× more likely for matches → strong signal
  brand: 3.1,     // "Apple" prefix match
  price: 1.8,     // $10 difference → moderate agreement
  color: -0.5,    // A has "Black", B missing → slight disagreement
};

const total = 5.2 + 3.1 + 1.8 + (-0.5); // = 9.6
const probability = weightToProbability(total);
console.log(`P(match) = ${(probability * 100).toFixed(1)}%`); // ≈ 99.87%
```

### Term Frequency Adjustment

Agreement on a common value is weak evidence: two records called "Smith" agree
by coincidence far more often than two records called "Xylophone". The
correction is a **log-odds term added to the match weight**, computed per agreed
field:

```
correction = log2( mean_df² / (df_left × df_right) )
```

where `df` is how many records carry that value on each side and `mean_df` is the
field's average document frequency. An average value earns nothing, a value
twice as common as average on both sides costs about two bits, a unique pair
earns about two bits.

Turn it on per field. It applies to the in-memory pipeline and to both SQL paths
(`runSqlPipeline`, `runSqlLinkage`):

```typescript
import type { PipelineConfig } from '@agentix-e/entity-resolver';

const config: PipelineConfig = {
  comparisons: [
    {
      field: 'last_name',
      scorerName: 'jaro_winkler',
      levels: [{ label: 'exact', threshold: 0.95 }, { label: 'near', threshold: 0.8 }],
    },
  ],
  blocking: { passes: [{ fields: ['last_name'], transforms: ['lowercase'] }] },
  matchThreshold: 0.5,
  // Bibliographic and registry data: values repeat heavily.
  tfFields: ['last_name'],
};
```

When it pays, measured on the standard datasets:

| Corpus | Fields repeating? | Effect on F1 |
| ------ | ----------------- | -----------: |
| DBLP-ACM (venues, authors) | yes | +1.5 points |
| Abt-Buy (product titles) | no — values are near-unique | 0.0000 |
| Amazon-Google (product titles) | partly | −0.5 points |

A field whose values are almost all distinct has `mean_df ≈ 1`, so the
correction evaluates to zero and enabling it is harmless. The cost on
Amazon-Google comes from its repeated manufacturer and description values, where
the correction moves the optimal cut without improving the ordering — measure
before enabling it on a new corpus.

The pure helpers are exported if you want to apply the adjustment yourself:

```typescript
import {
  buildTermFrequencies,
  computeTermFrequencyCorrection,
  TFAdjustmentLookup,
} from '@agentix-e/entity-resolver';

// The second argument is a list of fields, not a single field.
const frequencies = buildTermFrequencies(records, ['last_name']);
const lookup = new TFAdjustmentLookup(frequencies);

const bits = computeTermFrequencyCorrection(
  lookup.getFrequency('last_name', 'Smith'),
  lookup.getFrequency('last_name', 'Smith'),
  lookup.meanFrequency('last_name'),
);
console.log(`${bits.toFixed(2)} bits of extra evidence`); // negative when common
```

> **Behaviour change:** until this release the adjustment multiplied the match
> probability by a factor below one, once per enabled field. Four fields at 0.4 turned a 0.99
> match into 0.025, so a fixed threshold silently rejected confident matches.
> Evidence adds in log-odds, so it is added to the weight and squashed to a
> probability once, at the end.

## 5. EM Parameter Tuning

The Expectation-Maximization algorithm estimates m/u probabilities from comparison vectors.

### Parameters

```typescript
import {
  estimateParameters,
  levelRanksFromSpecs,
} from '@agentix-e/entity-resolver';

const result = estimateParameters(comparisonVectors, {
  maxIterations: 30,   // Default: 30. Max EM iterations before stopping.
  epsilon: 1e-6,       // Default: 1e-6. Stop when |Δ log-likelihood| < this.
  numRestarts: 1,      // Default: 1. Multiple starts to avoid local optima.
  seed: 42,            // Default: 42. Deterministic restart seed.
  maxPairs: 100_000,   // Default: unlimited. Hash-sampled pair cap.
  fixedU: false,       // Default: false. Hold u at a random-pair estimate.
  levelRanks: levelRanksFromSpecs(comparisonSpecs), // Declared level order.
});
```

### Parameter Guidelines

| Parameter | When to Increase | When to Decrease |
|-----------|-----------------|------------------|
| `maxIterations` | Parameters not converging (check `result.converged`) | Speed is more important than precision |
| `epsilon` | — | Parameters oscillating without convergence |
| `numRestarts` | Results inconsistent between runs | Performance is critical |
| `maxPairs` | Large datasets, good parameter estimates needed | Memory constrained |

### Declared Level Ordering

EM enforces the Fellegi-Sunter monotonicity constraint with Pool Adjacent
Violators (PAVA): stronger levels must have higher `m` and lower `u` than weaker
ones. The estimator can only know which label is stronger from the comparison
spec, so callers that configure custom labels — such as `very_close`, `close`
and `same_order` for a numeric price — should pass `levelRanks`:

```typescript
const specs = [
  {
    field: 'price',
    scorerName: 'numeric_diff',
    levels: [
      { label: 'very_close', threshold: 0.995 },
      { label: 'close', threshold: 0.95 },
      { label: 'same_order', threshold: 0.8 },
    ],
  },
];

const result = estimateParameters(comparisonVectors, {
  levelRanks: levelRanksFromSpecs(specs),
});
```

Levels are ranked in declared order (index 0 is strongest), followed by
`not_match` and then the implicit `missing` outcome. Pipeline entry points
(`runPipeline`, `runLinkage`, `gazetteerMatch`, `trainFromLevels`,
`runSqlPipeline` and the SQL runner) build this map from their comparison specs
automatically; the built-in name table remains the fallback for standard labels
when `estimateParameters` is called directly.

### Interpreting EM Output

```typescript
console.log(`Converged: ${result.converged}`);
console.log(`Iterations: ${result.iterations}`);
console.log(`Log-likelihood: ${result.logLikelihood}`);

// m-probabilities — how well a field:level agrees for true matches
for (const [levelKey, m] of result.parameters.mProbabilities) {
  const u = result.parameters.uProbabilities.get(levelKey) ?? 0;
  console.log(`${levelKey}: m=${m.toFixed(3)} u=${u.toFixed(3)}`);
  // High m (>0.8): reliable evidence for true matches
  // High u (>0.1): common values, weak signal for distinguishing matches
}
```

## 6. Performance — DuckDB SQL Pushdown vs In-Memory

### When to Use Each

| Mode | Best For | Limit |
|------|----------|-------|
| **In-Memory (JS)** | < 10,000 records | O(N²) at high duplication rates |
| **DuckDB SQL Pushdown** | >= 10,000 records | Requires DuckDB node backend |

### Performance Characteristics

```typescript
import { runPipeline } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

// In-memory: fast for small datasets, simple setup
const result1 = await runPipeline(records, config);

// SQL pushdown: linear scaling for large datasets
const backend = new NodeDuckDBBackend(':memory:');
const result2 = await runPipeline(records, config, { sqlBackend: backend });
await backend.close();

// Persistent DuckDB: survives restarts
const persistent = new NodeDuckDBBackend('/data/er_store.duckdb');
const result3 = await runPipeline(records, config, { sqlBackend: persistent });
```

### Prefix Filter (Inline Deduplication)

The SQL pipeline uses an inline prefix filter to prevent O(N²) pair explosion:

```typescript
const config = {
  blocking: {
    passes: [{ fields: ['name'], transforms: ['lowercase'] }],
  },
  // Prefix filter reduces pairs when blocking produces large blocks
  // Automatically enabled in SQL mode
};
```

For diverse datasets with low duplication rates, the prefix filter can reduce pair count by 80-99%.

### Benchmark Data (synthetic, 20% duplication)

| Records | In-Memory Time | SQL Pushdown Time | Throughput |
|--------:|:--------------:|:-----------------:|:----------:|
| 10,000 | 0.05s | 0.08s | ~200K rec/s |
| 100,000 | 1.2s | 0.4s | ~250K rec/s |
| 500,000 | — | 1.5s | ~333K rec/s |
| 1,000,000 | — | 3.0s | ~333K rec/s |

## 7. Memory Sizing

### How Much RAM for How Many Records

Memory usage depends on dataset size, duplication rate, and pipeline mode.

#### In-Memory Mode

| Records | Duplication Rate | Approx RAM |
|--------:|:----------------:|:----------:|
| 1,000 | 5% | ~50 MB |
| 10,000 | 5% | ~200 MB |
| 10,000 | 50% | ~800 MB |
| 50,000 | 20% | ~2 GB |
| 100,000 | 20% | ~4 GB |

Formula: `RAM ≈ (records × fieldCount × avgFieldSize) + (pairs × 16 bytes)`

#### DuckDB SQL Pushdown

| Records | Approx RAM |
|--------:|:----------:|
| 100,000 | ~100 MB |
| 1,000,000 | ~300 MB |
| 10,000,000 | ~800 MB |

SQL pushdown is significantly more memory-efficient because:
- Pair generation happens in C++ engine
- Streaming comparison avoids materializing all pairs
- Aggregation is performed in DuckDB

### Memory Monitoring

```typescript
import { checkMemory, isMemoryHigh } from '@agentix-e/entity-resolver';

// Check if memory is above threshold
if (isMemoryHigh(0.85)) {
  console.warn('Memory usage above 85% — consider switching to SQL mode');
}

// Get detailed snapshot
const snapshot = checkMemory({
  maxHeapRatio: 0.9,
  maxRSS: 2 * 1024 * 1024 * 1024, // 2GB
});
console.log(snapshot);

// Estimate memory for blocking
import { estimateBlockingMemory } from '@agentix-e/entity-resolver';
const est = estimateBlockingMemory(records, { passes: [{ fields: ['name'] }] });
console.log(`Estimated blocking memory: ${(est / 1024 / 1024).toFixed(1)} MB`);
```

### Docker / K8s Limits

```yaml
# Recommended resource limits for different scales
# Small (up to 100K records)
resources:
  requests:
    memory: '256Mi'
  limits:
    memory: '512Mi'

# Medium (100K — 1M records, using DuckDB SQL)
resources:
  requests:
    memory: '512Mi'
  limits:
    memory: '1Gi'

# Large (1M+ records, with PostgreSQL backend)
resources:
  requests:
    memory: '1Gi'
  limits:
    memory: '2Gi'
```
