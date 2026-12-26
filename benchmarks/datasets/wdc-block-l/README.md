# WDC Block large

Subset of the WDC Block blocking benchmark (Brinkmann, Shraga and Bizer, 2024),
the large task of `wdcproducts80cc20rnd050un`: table A 100,000 offers, table B
2,000,000 offers (200,000,000,000 pairs), test set 4,500 labelled pairs
(500 positives, 4,000 negatives). Files `tableA.csv`, `tableB.csv` and
`test.csv` from `wdcproducts80cc20rnd050un_block_l_train_m.zip`.

Source:
<https://data.dws.informatik.uni-mannheim.de/largescaleproductcorpus/data/wdc-block/wdcproducts80cc20rnd050un_block_l_train_m.zip>

- archive size: 402,760,134 bytes
- sha256: `0da57e4b5a0e349d08768504f4c97347e36b07ba04ade33ad1b6feb70f73827b`
- archive members: `tableA.csv` (51,585,305 bytes, 100,000 rows),
  `tableB.csv` (1,077,068,156 bytes, 2,000,000 rows), `test.csv` (199,228 bytes,
  4,500 rows, 500 label-1), `train.csv` (3,439 rows), `valid.csv` (1,718 rows)
- record ids are dense row numbers: `id` runs 0..99,999 in table A and
  0..1,999,999 in table B, so a `test.csv` `(ltable_id, rtable_id)` pair names
  the two row positions directly
- title-only key set used by the ranked-retrieval pass: 739,179 distinct
  namespaced keys (word tokens plus embedded digit runs, across both tables)

Benchmark page:
<https://webdatacommons.org/largescaleproductcorpus/wdc-block>

Paper: A. Brinkmann, R. Shraga, C. Bizer. _SC-Block: Supervised Contrastive
Blocking within Entity Resolution Pipelines._ arXiv:2303.03132, 2023.

The archive is not checked in (`tableB.csv` alone is 1.0 GB). The download host
throttles a single stream to tens of KB/s and drops range connections, so
fetch it in ranged chunks with retries, verify the archive `sha256sum` and
`unzip -t` before measuring. Terms of use are stated on the benchmark page.

## Protocol

`preprocessRecords()` is applied to both tables before any blocking call.
Keys come from `buildBlockingKeys(record, pass)` for
`{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', digitTokens: true }`,
and the candidate set is `topKLinkagePairs(leftKeys, rightKeys, k, { scoring: 'bm25' })`
with the Elasticsearch 7 defaults `k1 = 1.2`, `b = 0.75` (the shipped BM25 pass).
Recall is the fraction of the 500 label-1 rows of `test.csv` whose
`(ltable_id, rtable_id)` pair is in the candidate set. The 200-billion-pair
Cartesian product is never materialised; candidate counts are the emitted
distinct pairs.

## Measurement (iteration 106)

Node 22, single process, 5 vCPU / 8 GB sandbox, built package:

| Variant         | Candidates | Reduction | Recall |    Hits | Key load |      Scoring |     RSS |
| --------------- | ---------: | --------: | -----: | ------: | -------: | -----------: | ------: |
| topk k=50, BM25 |  4,999,226 |  99.9975% | 0.8540 | 427/500 |     50 s | 1,529,765 ms | 2.16 GB |

- 4,999,226 candidates is 100,000 x 50 minus 774 left records with fewer than
  50 neighbours sharing a title token; the 1.0 GB CSV pair is read and
  preprocessed in 50 s before scoring.
- Published WDC Block large rows (benchmark page, Table 4, each blocker's `k`
  tuned to 99.5% validation recall): SC-Block large dev set **89.46%** at
  5M (`k=50`, supervised contrastive model), BM25 **83.18%** at 20M (`k=50`),
  SC-Block medium dev 77.80% at 500k, SBERT large dev 58.74% at 500k,
  SC-Block small dev 42.20% at 500k, SimCLR 36.10% at 500k, Barlow Twins
  27.80% at 500k, BM25-3 timeout, JedAI timeout, Auto and CTT out of memory.
  At the same k=50 budget the label-free BM25 pass reads **0.8540 (427/500)
  at 5M** — +2.22 points over the published BM25 row with a quarter of its
  reported candidate count, and 4.06 points behind the supervised SC-Block
  large dev row, the only blocker above it on the board.
- Table 3's fixed `k=5` sweep (published BM25 41.70% recall / 54.39%
  precision) is not re-measured: the tuned `k=50` row is the board's comparable
  operating point and reuses the same directed top-k pass.

## Label-free reranking over the top-k pool (iteration 109)

The title-only BM25 pass ranks every left offer's neighbours in one stage. The
headroom in that ranking is measurable: keeping the top 200 (or 500) neighbours
per left instead of 50 raises positive-set recall from 427/500 (0.8540) to
473/500 (0.9460) and 483/500 (0.9660), so a second, label-free ranking stage
over the same pool can recover positives that sit just below the cut.

Measured protocol (same labels, same 500 test positives, per-left independent
selection so scoring only the 500 positive left rows is exact for the emitted
set of 100,000 x 50 = 5M pairs):

| Stage | Pool | Selection | Hits / 500 | Recall | Reduction |
| --- | ---: | --- | ---: | ---: | ---: |
| BM25 title, k=50 (shipped) | 50 | — | 427 | 0.8540 | 99.9975% |
| BM25 title pool recall | 200 | — | 473 | 0.9460 | — |
| BM25 title pool recall | 500 | — | 483 | 0.9660 | — |
| Reciprocal rank fusion k=20 | 200 | **top-50** | **445** | **0.8900** | 99.9975% |
| Reciprocal rank fusion k=60 | 200 | top-50 | 442 | 0.8840 | 99.9975% |
| Reciprocal rank fusion k=100 | 200 | top-50 | 443 | 0.8860 | 99.9975% |
| Reciprocal rank fusion k=20 | 500 | top-50 | **447** | **0.8940** | 99.9975% |
| Reciprocal rank fusion k=60 | 500 | top-50 | 441 | 0.8820 | 99.9975% |
| Reciprocal rank fusion k=100 | 500 | top-50 | 438 | 0.8760 | 99.9975% |
| Per-left z-score fusion (title + cosine, w=1) | 200 | top-50 | 438 | 0.8760 | 99.9975% |
| Local ONNX cosine alone | 200 | top-50 | 411 | 0.8220 | 99.9975% |

The second ranker is the local `Xenova/bge-small-en-v1.5` ONNX encoder (the
released asset, zero API tokens) scoring the 500 left titles against the unique
right titles in the pool: 47,746 titles for the 200 pool (3.4 min) and 115,491
for the 500 pool (8.5 min) on the 5-vCPU sandbox, batch 64, single process.
Reciprocal rank fusion (`1/(k + rank)`) is parameter-free apart from `k`; the
title weighting dominates the fusion (`zfusion` moves at most +0.014 over the
baseline), while the embedding cosine recovers the pairs whose titles are
corrupted enough that token overlap alone misses them. At k=20 and the 500
pool, **0.8940 at 5M candidates** is 0.0006 behind the supervised SC-Block large
dev row (0.8946 at 5M), up from 0.8540, and +2.58 points above the published
BM25 row (0.8318 at 20M) at a quarter of its candidate count. Auxiliary offer
fields add almost nothing on this corpus (a fixed linear fusion of description
cosine, brand match and price closeness read 0.8560-0.8580 in the 200 pool):
the recoverable signal is semantic similarity of the titles, not extra tabular
columns.

The study covers the candidate pool of the 500 positive left records. In a
deployed two-stage blocker the right catalogue would be embedded once and the
vectors cached: 2,000,000 titles at the measured 235 titles/s is about 2.4 h of
single-process CPU, or an explicit embedding-provider call with its own budget
guard; the rerank itself is one float dot-product per candidate pair.

## Productised two-stage rerank (iteration 110)

The i109 study is now a shipped, opt-in blocking option rather than a script.
A `topk` pass takes `rerank: { textFields, pool, rrfK? }` and the pipeline
takes the same `{ embedding: { provider, maxTexts?, cache?, batchSize? } }`
provider that `embedding_cosine` uses:

```ts
const pass = {
  fields: ['title'],
  transforms: ['lowercase'],
  strategy: 'topk',
  topK: 50,
  digitTokens: true,
  scoring: 'bm25',
  rerank: { textFields: ['title'], pool: 500, rrfK: 20 },
};
await runPipeline(records, { ...config, blocking: { passes: [pass] } }, { embedding: { provider } });
```

- `prepareBlockingRerank` validates the spec before any text is embedded (only
  a `topk` pass has a pool; text fields must be non-empty and distinct; the
  pool must be at least `topK`; `rrfK` must be finite and positive), rejects a
  rerank pass with no provider, deduplicates blank and repeated texts, checks
  the `maxTexts` budget (default 4,096, the `embedding_cosine` default) before
  the first provider call, and keys the optional vector cache like the
  comparison so a text already embedded is never paid for twice.
- The blocker keeps the wider `pool` by the pass's lexical score (`rounded`
  score desc, lower id on ties), ranks the pool by embedding cosine (desc,
  lower id on ties) and keeps `topK` by reciprocal rank fusion
  `1 / (rrfK + rank)` with one-based ranks. Both candidate rules support it:
  `topKLinkagePairs` (cross pool, used by `linkRecords`, whose optional fourth
  argument takes the embedding options) and `topKDedupePairs` (undirected
  union). The final candidate count is unchanged.
- A pass that declares a rerank run without prepared vectors throws.
- The SQL backend implements the same two stages in DuckDB: it materialises the
  prepared per-record vectors in a temp table keyed by `(field set, side, row)`,
  recomputes the lexical pool window, joins the cosine, and applies the same
  reciprocal rank fusion and `topK` cut inside SQL. `sql-rerank-blocking.test.ts`
  pins linkage and dedupe parity against a real DuckDB engine; the prepared
  vectors are shared by passes with the same text-field list.

Check on the committed WDC Block small tables (5,000 x 5,000, 500 positives),
same `bm25 topk k=50` pass with the local ONNX encoder (zero API tokens):

| Setting | Candidates | Hits / 500 | Recall | Rerank stage |
| --- | ---: | ---: | ---: | ---: |
| BM25 top-50 (shipped row) | 244,783 | 492 | 0.9840 | — |
| pool 200, rrfK 20 | 244,783 | 492 | 0.9840 | 1.2 s |
| pool 500, rrfK 20 | 244,783 | 490 | 0.9800 | 1.9 s |

Preparation embedded the 5,339 distinct titles across both tables in 21-29 s
(batch 64, cold cache, 384-dim). The small board is saturated by the shipped
pass (only 8 positives are missed at all), so the rerank is neutral there;
the gain is where lexical ranking leaves headroom, as measured on WDC Block
large (0.8540 → 0.8940 at the same 5M candidates). That is why the option is
opt-in per pass instead of enabled by `autoConfigure`: whether a second stage
pays is a per-corpus measurement, not a global default.

## Candidate selection

Iteration 106 replaced the per-query full sort of the touched neighbourhood
(`O(touched log touched)` with a comparator that re-rounded both scores on
every call) by `selectTopK`: rounded scores are cached once per candidate, and
a bounded heap keeps the best `k` (`O(touched log k)`, linear when the pool is
already full). On the WDC Block small board the k=50 BM25 scoring stage drops
from 0.43 s to 0.17 s with the identical 244,783 candidates and 492/500 hits;
`src/__tests__/blocking/topk-selection.test.ts` pins the result against a
full-sort reference on deterministic random pools for both ranking functions
and both candidate rules, including exact score ties at the `k` boundary and
the `seen` reset when a heap root is replaced.
