# Scenario: Cross-Source Record Linkage

This walkthrough covers matching records across two separate datasets — a common task when joining data from different providers who use different schemas and identifiers.

## 1. Introduction: Cross-Source Matching vs Deduplication

| Aspect | Deduplication | Cross-Source Linkage |
|--------|:------------:|:--------------------:|
| Input | Single dataset | Two datasets (left + right) |
| Matching | Within the same source | Only across sources |
| Example | Finding duplicates in a CRM | Matching DBLP papers to ACM citations |
| Key constraint | O(N²) within single dataset | O(|left| × |right|) cross-product |
| Output | Clusters of duplicates | Matched pairs across sources |

In linkage mode, records from the same source are never compared — only cross-source pairs are generated, making it more efficient than deduplication for two-source problems.

## 2. Loading Data: DBLP-ACM Example

The DBLP-ACM benchmark is the classic record linkage dataset. DBLP and ACM are two bibliographic databases with overlapping paper entries but different schemas:

```typescript
import { readFileSync } from 'node:fs';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';
import { runSqlLinkage, autoConfigure, evaluateClustering } from '@agentix-e/entity-resolver';

// Load DBLP (2616 papers in benchmark)
const dblpRaw = readFileSync('./benchmarks/datasets/DBLP-ACM/DBLP2.csv', 'utf-8');
const dblp = parseCSV(dblpRaw);

// Load ACM (2294 papers)
const acmRaw = readFileSync('./benchmarks/datasets/DBLP-ACM/ACM.csv', 'utf-8');
const acm = parseCSV(acmRaw);

console.log(`Loaded ${dblp.length} DBLP records + ${acm.length} ACM records`);
// → Loaded 2616 DBLP records + 2294 ACM records

// Load ground truth for evaluation (2224 true matches)
const truthRaw = readFileSync('./benchmarks/datasets/DBLP-ACM/DBLP-ACM_perfectMapping.csv', 'utf-8');
const groundTruth = parseGroundTruth(truthRaw);

// Helper: simple CSV parser
function parseCSV(raw: string): Record<string, string>[] {
  const lines = raw.trim().split('\n');
  const headers = lines[0]!.split(',').map(h => h.trim());
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim());
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => { rec[h] = values[i] ?? ''; });
    return rec;
  });
}
```

### Using pandas (Python bridge) for data loading

If your data is in pandas, export to parquet and use DuckDB's native reader:

```typescript
import { DuckDBInstance } from '@duckdb/node-api';

const db = await DuckDBInstance.create(':memory:');
const conn = await db.connect();
await conn.run("CREATE TABLE dblp AS SELECT * FROM read_parquet('dblp.parquet')");
await conn.run("CREATE TABLE acm AS SELECT * FROM read_parquet('acm.parquet')");
```

## 3. Configuring the Pipeline

The DBLP-ACM schema differs between sources. Configure comparisons that handle these differences:

```typescript
const config = {
  blocking: {
    passes: [
      // Block 1: match on year + first author initial
      { fields: ['year'], transforms: ['strip'] },
      // Block 2: match on title tokens (handles word reordering)
      { fields: ['title'], transforms: ['lowercase', 'strip'] },
    ],
  },
  comparisons: [
    {
      field: 'title',
      scorerName: 'jaro_winkler',
      levels: [
        { name: 'exact_match' },
        { name: 'similar' },
        { name: 'different' },
      ],
    },
    {
      field: 'authors',
      scorerName: 'token_sort',
      levels: [
        { name: 'exact_match' },
        { name: 'partial_match' },
        { name: 'different' },
      ],
    },
    {
      field: 'year',
      scorerName: 'exact',
      levels: [
        { name: 'match' },
        { name: 'near' },
        { name: 'different' },
      ],
    },
    {
      field: 'venue',
      scorerName: 'levenshtein',
      levels: [
        { name: 'exact_match' },
        { name: 'similar' },
        { name: 'different' },
      ],
    },
  ],
  matchThreshold: 0.5,
};
```

Key configuration decisions:
- **Title**: `jaro_winkler` handles minor spelling variations and word transpositions
- **Authors**: `token_sort` handles different author order formats (e.g., "J. Smith, M. Jones" vs "Jones, M.; Smith, J.")
- **Year**: `exact` with level-based comparison (same year, off-by-one, different)
- **Venue**: `levenshtein` handles abbreviated venue names ("VLDB" vs "Very Large Data Bases")

### Chinese and cross-script records

When the two catalogues disagree on script or romanisation, use the shared CJK
tokenizer, the `cjk_fold` blocking transform and the `cjk_pinyin` / `cjk_org`
scorers:

```typescript
const chineseVariantConfig = {
  blocking: {
    passes: [
      // Traditional and Simplified spellings share bigram keys.
      { fields: ['name'], transforms: ['cjk_fold'], strategy: 'token' },
      { fields: ['organization'], transforms: ['cjk_fold'], strategy: 'token' },
      // Pinyin-only rows still share a city token or a reformatted contact.
      { fields: ['city'], transforms: ['cjk_fold'], strategy: 'token' },
      { fields: ['email'], transforms: ['lowercase'], strategy: 'token' },
      { fields: ['phone'], transforms: ['digits_only'], strategy: 'token' },
    ],
  },
  comparisons: [
    {
      field: 'name',
      // Links 张伟 / 張偉 / Zhang Wei / Wei Zhang and homophones like 张玮.
      scorerName: 'cjk_pinyin',
      levels: [
        { label: 'strong_match', threshold: 0.99 },
        { label: 'moderate_match', threshold: 0.85 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      // Brand-core comparison across scripts and legal forms: 上海凌云科技股份有限公司
      // matches Shanghai Lingyun Keji and 联信信息 matches 广州联信信息有限责任公司,
      // while 西安盛世建材 vs 西安盛世电子 (0.5) stays below weak_match.
      field: 'organization',
      scorerName: 'cjk_org',
      levels: [
        { label: 'strong_match', threshold: 0.95 },
        { label: 'moderate_match', threshold: 0.8 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      // Token-set handles uppercase and reversed email local parts.
      field: 'email',
      scorerName: 'token_set',
      levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'moderate_match', threshold: 0.75 }],
    },
    {
      // Fullwidth digits and country/spacing formats fold to the same tokens.
      field: 'phone',
      scorerName: 'token_set',
      levels: [
        { label: 'strong_match', threshold: 0.99 },
        { label: 'moderate_match', threshold: 0.75 },
        { label: 'weak_match', threshold: 0.6 },
      ],
    },
    {
      field: 'city',
      scorerName: 'token_set',
      levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'weak_match', threshold: 0.5 }],
    },
  ],
  matchThreshold: 0.5,
};
```

The CJK tokenizer, Traditional → Simplified folding, pinyin readings and
Hepburn/Revised-Romanization tables are embedded in the core engine (no
runtime I/O). `cjk_pinyin` and `cjk_org` run in memory and, on the SQL pipeline,
through scalar UDFs registered by the backend (`NodeDuckDBBackend` implements
`createFunction`). The Chinese-variants corpus in
`benchmarks/datasets/chinese-variants` scores **1.0000** F1 with this
configuration against 0.4918 for Splink and 0.3333 for GoldenMatch. The
real-world `benchmarks/datasets/chinese-hospital-aliases` board (346 registered
institutions and 749 Hanzi aliases, CC BY 4.0 from `pppfff/cn-hospital-aliases`
v1.0.0) scores **0.9330** F1 with `cjk_org` on `organization` and `token_set`
on `city`/`province`, against 0.6736 for Splink and 0.0000 for GoldenMatch
(its blocking leaves the Hanzi alias pairs out of the candidate set).

The generated `benchmarks/datasets/chinese-field-ambiguity` board isolates
each field: every hard negative shares four fields with a true pair and differs
in one. It scores **1.0000** F1 (Splink 1.0000, GoldenMatch 0.3846), and
dropping any single comparison drops F1 to 0.7143, giving per-field ablations
a non-saturated ruler alongside the real-world boards.

For Japanese and Korean records the same scorer romanises kana (Hepburn) and
Hangul (Revised Romanization, with conventional passport surname spellings such
as `Kim`/`Lee`/`Park`) and folds Japanese long vowels, so
`たなか たろう` / `Tanaka Taro` and `김민수` / `Kim Min-su` both score 1.0. Use
the `cjk_romanize` blocking transform on kana/Hangul fields so
`ミナトデンキ`, `Minato Denki` and `MinatoDenki` share a blocking key:

```typescript
const japaneseKoreanConfig = {
  blocking: {
    passes: [
      { fields: ['name'], transforms: ['cjk_romanize'], strategy: 'token' },
      { fields: ['organization'], transforms: ['cjk_romanize'], strategy: 'token' },
      { fields: ['city'], transforms: ['cjk_romanize'], strategy: 'token' },
      { fields: ['email'], transforms: ['lowercase'], strategy: 'token' },
      { fields: ['phone'], transforms: ['digits_only'], strategy: 'token' },
    ],
  },
  comparisons: [
    { field: 'name', scorerName: 'cjk_pinyin', levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'moderate_match', threshold: 0.9 }, { label: 'weak_match', threshold: 0.6 }] },
    { field: 'organization', scorerName: 'cjk_pinyin', levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'moderate_match', threshold: 0.85 }, { label: 'weak_match', threshold: 0.6 }] },
    { field: 'email', scorerName: 'token_set', levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'moderate_match', threshold: 0.75 }] },
    { field: 'phone', scorerName: 'token_set', levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'moderate_match', threshold: 0.75 }, { label: 'weak_match', threshold: 0.6 }] },
    { field: 'city', scorerName: 'cjk_pinyin', levels: [{ label: 'strong_match', threshold: 0.99 }, { label: 'weak_match', threshold: 0.6 }] },
  ],
  matchThreshold: 0.5,
};
```

On `benchmarks/datasets/japanese-korean-variants` this scores 1.0000 F1 against
0.1550 for Splink and 0.1010 for GoldenMatch, neither of which normalises kana
or Hangul.

## 4. Running the Linkage with DuckDB

```typescript
import { runSqlLinkage } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

const backend = new NodeDuckDBBackend(':memory:');
const start = performance.now();

const result = await runSqlLinkage(dblp, acm, config, backend);

console.log(`Linkage completed in ${(performance.now() - start).toFixed(0)}ms`);
console.log(`Total cross-source pairs: ${result.pairs.length}`);
console.log(`Statistics:`, result.statistics);

await backend.close();
```

### Expected Output (DBLP-ACM benchmark)

```
Linkage completed in 3500ms
Total cross-source pairs: 2224
Statistics: {
  totalPairsCompared: 52416,
  pairsAboveThreshold: 2224,
  executionTimeMs: 3450,
  reductionRatio: 0.991  // 99.1% of possible pairs eliminated by blocking
}
```

## 5. Interpreting Results

### Scored Pairs

Each pair is a cross-source match with a confidence score:

```typescript
// Top 5 matches by score
const topMatches = result.pairs
  .sort((a, b) => b.score - a.score)
  .slice(0, 5);

for (const pair of topMatches) {
  const dblpPaper = dblp[Number(pair.leftId)];
  const acmPaper = acm[Number(pair.rightId)];
  console.log(`Score: ${pair.score.toFixed(3)}`);
  console.log(`  DBLP: "${dblpPaper.title}" by ${dblpPaper.authors}`);
  console.log(`  ACM:  "${acmPaper.title}" by ${acmPaper.authors}`);
  console.log();
}
```

### Cluster Analysis

Linkage results contain `clusters` grouping records that match across sources:

```typescript
console.log(`Clusters: ${result.clusters.size}`);
let multiMatch = 0;
for (const [, cluster] of result.clusters) {
  if (cluster.memberIds.length > 2) {
    multiMatch++;
    console.log(`Multi-match cluster: ${cluster.memberIds.length} records`);
  }
}
console.log(`Clusters with >2 records: ${multiMatch}`);
```

### Diagnostics

```typescript
if (result.diagnostics) {
  // EM-estimated m/u parameters
  for (const [field, params] of Object.entries(result.diagnostics.muParameters)) {
    console.log(`${field}: m=${params.m.toFixed(2)} u=${params.u.toFixed(3)}`);
  }

  // Waterfall data — score distribution
  const histogram = result.diagnostics.waterfall;
  for (const bin of histogram) {
    console.log(`[${bin.rangeLow.toFixed(1)}-${bin.rangeHigh.toFixed(1)}]: ${bin.count} pairs`);
  }
}
```

## 6. Evaluation: Using evaluateClustering

Compare your linkage result against the ground truth:

```typescript
import { evaluateClustering } from '@agentix-e/entity-resolver';

// Build predicted clusters from linkage pairs
const predictedClusters = new Map<string, { memberIds: (string | number)[] }>();
for (const pair of result.pairs) {
  const key = `${pair.leftId}-${pair.rightId}`;
  predictedClusters.set(key, {
    memberIds: [String(pair.leftId), `acm_${pair.rightId}`],
  });
}

// Ground truth clusters
const groundClusters = new Map<string, { memberIds: (string | number)[] }>();
for (const [dblpId, acmId] of groundTruth.entries()) {
  groundClusters.set(`gt_${dblpId}`, {
    memberIds: [String(dblpId), `acm_${acmId}`],
  });
}

const metrics = evaluateClustering(predictedClusters, groundClusters);

console.log('╔══════════════════════════╗');
console.log('║   Linkage Evaluation     ║');
console.log('╠══════════════════════════╣');
console.log(`║ Precision:  ${(metrics.pairwisePrecision * 100).toFixed(1)}%        ║`);
console.log(`║ Recall:     ${(metrics.pairwiseRecall * 100).toFixed(1)}%        ║`);
console.log(`║ F1 Score:   ${(metrics.pairwiseF1 * 100).toFixed(1)}%        ║`);
console.log('╚══════════════════════════╝');
```

### Cross-Validation

For robust evaluation, use k-fold cross-validation:

```typescript
import { crossValidate } from '@agentix-e/entity-resolver';

const allRecords = [...dblp, ...acm];
const report = await crossValidate(allRecords, groundTruth, {
  folds: 5,
  config,
  sqlBackend: backend,
});

console.log(`Mean F1: ${(report.meanF1 * 100).toFixed(1)}%`);
console.log(`Std Dev: ${(report.stdF1 * 100).toFixed(1)}%`);
for (const [i, fold] of report.folds.entries()) {
  console.log(`Fold ${i + 1}: P=${(fold.precision * 100).toFixed(1)}% R=${(fold.recall * 100).toFixed(1)}%`);
}
```

## Complete Runable Example

```typescript
import { readFileSync } from 'node:fs';
import { runSqlLinkage, evaluateClustering, autoConfigure } from '@agentix-e/entity-resolver';
import { NodeDuckDBBackend } from '@agentix-e/entity-resolver/node';

async function main() {
  // 1. Load data
  const dblp = parseCSV(readFileSync('DBLP2.csv', 'utf-8'));
  const acm = parseCSV(readFileSync('ACM.csv', 'utf-8'));

  // 2. Auto-configure from data
  const autoResult = autoConfigure([...dblp.slice(0, 100), ...acm.slice(0, 100)]);
  console.log(`Auto-detected ${autoResult.fields.length} fields`);

  // 3. Run linkage
  const backend = new NodeDuckDBBackend(':memory:');
  const result = await runSqlLinkage(dblp, acm, autoResult.config, backend);

  // 4. Report results
  console.log(`Found ${result.pairs.length} cross-source matches`);
  console.log(`Top match score: ${result.pairs[0]?.score ?? 0}`);

  await backend.close();
}

main().catch(console.error);
```
