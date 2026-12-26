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
