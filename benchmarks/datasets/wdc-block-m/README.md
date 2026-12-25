# WDC Block medium

Subset of the WDC Block blocking benchmark (Brinkmann, Shraga and Bizer, 2024),
the medium task of `wdcproducts80cc20rnd050un`: table A 5,000 offers, table B
200,000 offers (1,000,000,000 pairs), test set 4,500 labelled pairs
(500 positives, 4,000 negatives), 1,174,280 unique tokens.

Source:
<https://data.dws.informatik.uni-mannheim.de/largescaleproductcorpus/data/wdc-block/wdcproducts80cc20rnd050un_block_m_train_m.zip>

- archive size: 39,629,184 bytes
- sha256: `1adc564ceab055c854dadc28af564638ff35e0cee72b7761e62d8faa79730c7b`
- archive members: `tableA.csv` (5,000 rows), `tableB.csv` (200,000 rows),
  `test.csv` (4,500 rows, 500 label-1), `train.csv` (3,439 rows), `valid.csv`
  (1,718 rows)

Benchmark page:
<https://webdatacommons.org/largescaleproductcorpus/wdc-block>

Paper: A. Brinkmann, R. Shraga, C. Bizer. *SC-Block: Supervised Contrastive
Blocking within Entity Resolution Pipelines.* arXiv:2303.03132, 2023.

The archive is not checked in: `tableB.csv` alone is 109 MB. The files are
included in the published benchmark unmodified; the download host throttles
parallel range requests (HTTP 429) and occasionally returns a truncated chunk,
so fetch it in 16 ranged chunks, verify `Content-Range` starts with
`bytes <start>-<end>/` and that each chunk has the expected byte count, and
check `unzip -t` before measuring. Terms of use are stated on the benchmark page.

## Reproduce the iteration-102 measurement

Download the archive, verify `sha256sum`, unpack it, and run with the built
package (`pnpm build` first). `preprocessRecords()` is applied to both tables
before any blocking call. Shipped passes are evaluated cross-pool: for each
pass, the corpus-wide vocabulary is `buildTokenVocabulary([...A, ...B], pass)`,
keys come from `buildBlockingKeys(record, pass, vocabulary)`, and the candidate
set is the deduplicated union of `a x b` over keys shared by both tables. A
`topk` pass is evaluated with `buildBlockingKeys(record, pass)` and
`topKLinkagePairs(leftKeys, rightKeys, k)` on
`{ fields: ['title'], transforms: ['lowercase'], strategy: 'topk', digitTokens: true }`.
Recall is the fraction of the 500 label-1 rows of `test.csv` whose
`(ltable_id, rtable_id)` pair is in the candidate set, matching records by `id`.

Iteration-102 readings (4,500-pair labelled test set, 500 positives):

| Variant | Candidates | Reduction | Recall | Hits |
| --- | ---: | ---: | ---: | ---: |
| shipped (title words + title digit runs) | 11,436,262 | 98.86% | 0.9960 | 498/500 |
| topk k=20, digit runs | 100,000 | 99.99% | 0.8260 | 413/500 |
| topk k=50, digit runs | 250,000 | 99.975% | 0.9320 | 466/500 |
| topk k=100, digit runs | 499,890 | 99.95% | 0.9660 | 483/500 |

The shipped pass takes 8.5 s and peaks at 753 MB RSS; the topk runs take
13-15 s and 0.8-1.1 GB (Node 22, single process, in-memory). Published
reference points on the same task are listed in `BENCHMARKS.md`.
