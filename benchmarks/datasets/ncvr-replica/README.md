# NCVR replica — North Carolina voter registration dedupe board

A large real-person dedupe board built from the official North Carolina State
Board of Elections (NCSBE) statewide voter registration snapshot. It is a
*replica* of the setting behind the NCVR benchmark (Saeedi et al., 5 corrupted
sources over NC voter records), **not** the published 5-source archive: the
Leipzig download host (`dbs.uni-leipzig.de/files/datasets/saeedi/5Party-ocp20.tar.gz`)
timed out on 2026-12-26 (three probes, 12 s each, no bytes), so the corruptions
are generated locally with a documented deterministic model instead of the
published GeCo corruptions. No official NCVR number may be quoted against this
board; it exists to measure the pipeline on real registration records at scale
without committing personal data.

## Source snapshot

| Property | Value |
| --- | --- |
| Publisher | NC State Board of Elections, Voter Registration Data (public record) |
| Mirror | Hugging Face `trentmkelly/north-carolina-voter-registration`, revision `f65730bbc4dbe243e2aec6d49d2d0121e4cc94f3`, license CC-BY-SA-4.0 |
| File | `nc_voters.parquet` (600,677,679 bytes, 9,100,268 rows) |
| SHA-256 | `0b24c86969fbfe19fa6a1dfb009c8da250b3e2a81d1282d272df6ca650a790ee` |

The parquet is never committed: it contains real names, street addresses,
registration numbers and phone numbers. A run downloads it locally and writes
the derived pool to a scratch directory only.

## Board construction (deterministic)

- **Sampling.** Rows at global indices `0, 910, 1820, ...` (stride 910 over the
  9,100,268-row file) — 10,000 source voters spread across counties by the
  file's county-sorted order. `ncid` and all registration identifiers are
  dropped before the pool is written.
- **Three variants per voter.** Original (untouched fields), light copy and
  heavy copy (seeded PRNG, seed `20261226`) — 30,000 pool records, 10,000
  clusters of size 3, 30,000 true within-cluster pairs.
- **Corruption operators** (light / heavy probabilities): character
  substitution, deletion, insertion and adjacent transposition on the name and
  street strings; middle name reduced to its initial or blanked; suffix
  cleared; USPS street-suffix abbreviation (STREET→ST, AVENUE→AVE, …) and one
  dropped street token; OCR-confusable digit swaps (0/O, 1/l, 5/S, 8/B, 2/Z);
  one zip digit changed; phone one-digit edit or blank; city typo; birth year,
  party, gender or precinct blanked; case and surrounding-whitespace jitter.
  The empty strings `REMOVED` / `None` in the source are treated as missing.
- **Ground truth.** Every pair of records sharing a `cluster_id` (3 pairs per
  cluster). The pipeline never sees `cluster_id`.

## Measurements (2026-12-26)

### Blocking recall (`topKDedupePairs`, BM25, single pass)

Fields `last_name, first_name, res_street_address, res_city_desc, zip_code`
(lowercase, `digitTokens: true`, 56,576 distinct namespaced keys):

| k | Candidates | True pairs kept | Recall | Scoring |
| ---: | ---: | ---: | ---: | ---: |
| 5 | 98,267 | 26,254 | 0.8751 | 2.6 s |
| 10 | 200,879 | 26,690 | 0.8897 | 2.8 s |
| 20 | 394,479 | 26,978 | 0.8993 | 3.1 s |
| 50 | 932,156 | 27,211 | 0.9070 | 4.0 s |

BM25 beats cosine at every k (cosine k=20: 0.8971 at 410,377 candidates).
Adding `birth_year, county_desc` lifts recall to **0.9800 (29,400/30,000) in
214,251 candidates** at k=10 and **0.9858 (29,574/30,000) in 429,403** at
k=20.

### End-to-end dedupe (shipped Fellegi-Sunter EM, best-F1 point)

Blocking: `topk` BM25 pass over `last_name, first_name, res_street_address,
res_city_desc, zip_code, birth_year, county_desc`. Comparisons: Jaro-Winkler
ladders on `first_name`, `last_name`, `middle_name` and `zip_code`; exact on
`birth_year`, `county_desc`, `gender_code`, `party_cd`. (Comparing the street
address and city together lowered the k=5 F1 from 0.9609 to 0.9296 on this
corruption model — street alone 0.9464, city alone 0.9669, none 0.9609 — so
the reported configuration omits them from comparisons but keeps them in
blocking; adding the `middle_name` comparison lifts that no-location
configuration to 0.9684.)

| k | Candidates | F1 | Precision | Recall | Wall |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 102,399 | **0.9684** | 0.9878 | 0.9497 | 6.7 s |
| 10 | 214,251 | 0.9705 | 0.9852 | 0.9563 | 8.2 s |
| 20 | 429,403 | **0.9706** | 0.9797 | 0.9616 | 11.4 s |

### Same-protocol competitor arms (dedupe over the same 30,000 records, same 30,000 true pairs)

| Tool | Configuration | Predicted / scored pairs | Best F1 (P / R) | Elapsed |
| --- | --- | ---: | --- | ---: |
| entity-resolver | topk BM25 k=20 + FS EM (8 comparisons) | 429,403 candidates, 0.9706 | **0.9706** (0.9797 / 0.9616) | 11.4 s |
| Splink 5.0.0 | dedupe_only, 9 comparisons (JW names/street/city, Levenshtein zip, exact birth/county/gender/party), 4 blocking rules (last_name, zip, birth_year, phone), EM on last_name | 618,547 pairs ≥ 0.01 | 0.9038 (0.9461 / 0.8651) at 27,432 pairs | 52.7 s |
| GoldenMatch 3.28.0 | zero-config `dedupe_df` | 168,368 scored pairs | 0.6495 (0.8953 / 0.5096) at 17,075 pairs | 14.2 s |

The best-F1 cut is chosen on the ground truth for every tool (the suite's
protocol) over the pairs the tool itself emits.

### Zero-config finding

`autoConfigure` on the same schema (label column withheld) typed the
qualified `res_street_address` / `res_city_desc` columns as `text` and, with
three name fields, left `middle_name` as the blocking fallback with a Soundex
transform; on 30,000 records that fallback's block sizes exceed the heap. The
fallback fix marks every name field as consumed so the fallback lands on
`zip_code`; on a 3,000-record slice the zero-config F1 moves 0.9051 → 0.9088.
Attempting to type qualified street/city columns as address/city was measured
and reverted: adding address and city comparisons drew F1 down to 0.8843 on the
same slice (the FS model's missing/missing outcome and shared-household
addresses over-weight them), so the existing semantic typing stands.

### Zero-config progression (i108, i109)

The tuned configuration above was the ceiling for this board before i109; the
product's zero-config path is now measured against it after the detector changes:

| Run (30,000 records) | Blocking | F1 | P / R | Candidate pairs | Wall |
| --- | --- | ---: | --- | ---: | ---: |
| after i107 fallback fix | deterministic name/phone/zip passes | 0.8611 | 0.9616 / 0.7796 | 1,910,924 | 58.8 s |
| i108 | ranked `topk` BM25 k=20 over 13 informative fields + exact category comparisons, no default `tfFields` | 0.9674 | 0.9778 / 0.9572 | 408,392 | 23.2 s |
| i109 | same pass + graded Jaro-Winkler comparison on the schema-named postcode | **0.9778** | 0.9882 / 0.9677 | 408,392 | 23.5 s |

Blocking recall of the auto pass is 0.9921 (29,763/30,000 true pairs in the
candidate set), versus 0.8747 for the deterministic passes on the 3,000-record
slice (`0.9088 -> 0.9795 -> 0.9866` F1 there). The i109 row comes from one
principled change: a column the schema names as a postcode (`zip`, `zip_code`,
`postcode`) is compared with a Jaro-Winkler ladder instead of `exact`, because a
single transposed or OCR-confused digit still leaves most of a postal code,
while a column only guessed to be a postcode from its shape (a four-digit
`birth_year`) keeps the exact comparison, since a neighbouring year is a
different fact rather than a typo. The zero-config path now exceeds the hand
tuned 0.9706 by 0.0072.

Ablation on the 30,000-record pool (same blocking, same EM):

| Variant | F1 | Delta vs i108 |
| --- | ---: | ---: |
| i108 baseline | 0.9674 | — |
| Jaro-Winkler on first/last/middle names only | 0.9673 | -0.0001 |
| Jaro-Winkler on zip only | **0.9778** | **+0.0104** |
| Jaro-Winkler on names and zip | 0.9776 | +0.0102 |
| Jaro-Winkler on zip and phone | 0.9769 | +0.0095 |
| Jaro-Winkler on zip and the value-detected year | 0.9763 | +0.0089 |
| Jaro-Winkler on zip, dropping `race_code` | 0.9766 | +0.0092 |
| phone comparison dropped (with zip exact) | 0.9623 | -0.0051 |
| k=30 instead of k=20 (with zip Jaro-Winkler) | 0.9774 | +0.0100 |

The same change leaves synthetic FEBRL-5000 at 1.0000 F1 (72,665 scored pairs at
the best cut, 2.8 s per run) and moves the 3,000-record slice from 0.9795 to
0.9866 (P 0.9913 / R 0.9820, 39,966 candidates).

## Reproduce

1. Fetch the parquet and check its SHA-256 (`0b24c869...`).
2. Sample `stride = 910` over the parquet's row order as `[id, field...]`,
   keeping 10,000 voters; write the 30,000-record pool with the corruption
   model above (seed `20261226`), dropping `ncid`.
3. Blocking: `preprocessRecords`, then
   `buildBlockingKeys(record, { fields, transforms: ['lowercase'], strategy: 'topk', digitTokens: true, scoring: 'bm25', topK })`,
   then `topKDedupePairs(keys, k, { scoring: 'bm25' })`; recall over the
   within-`cluster_id` pairs.
4. End-to-end: `runPipeline(records, config)` with the comparison and blocking
   configuration above; score with the benchmark best-F1 search.
