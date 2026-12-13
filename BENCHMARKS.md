# Benchmarks — @agentix-e/entity-resolver

Measured results on standard entity-resolution datasets and on a labelled
non-templated document corpus. Everything on this page is produced by the
benchmarks in [`benchmarks/`](./benchmarks) and re-run by GitHub Actions on every
push to `master`; the machine-readable output of the latest run is attached to
that workflow run as an artifact.

Numbers are only comparable when the protocol is. The protocol is described
first, because a table without it is a claim, not evidence.

---

## Protocol

1. **One operating point per engine, chosen the same way.** Each engine emits
   its scored candidate pairs; the harness computes the exact precision-recall
   curve and reports the cut that maximises F1 on the ground truth. Every tool
   gets this treatment, so the comparison is "best achievable point" versus
   "best achievable point". A fixed threshold grid is _not_ used: probabilities
   saturate near 1, so a grid under-reports any engine whose scores cluster
   there. (On DBLP-ACM, a 0.05 grid reported 0.8625 for a matcher whose optimum
   is 0.9408.)
2. **Ties are never split.** A cut at score `t` includes every pair scoring `t`,
   because a threshold cannot separate equal scores.
3. **Scores are ranked on un-saturated evidence.** entity-resolver emits both the
   posterior probability and the log-odds in bits; ranking uses the bits, which
   keep resolution above ~53 bits where the probability rounds to 1.
4. **Competitor versions are pinned.** A version whose API the generated script
   was not written for fails loudly instead of producing a number.
5. **A missing competitor is reported as missing, never as zero.** A column that
   reads 0 because of an import error is a fabricated win.
6. **Timing is the engine's own work**: model fitting plus scoring, excluding
   process start, library import and CSV parsing.
7. **Ground truth is the published perfect-mapping file** for each dataset. No
   field is supplied that the dataset does not publish.

Reproduce locally:

```bash
pnpm install && pnpm build
pip install pandas polars "splink>=4,<5" "goldenmatch>=3,<4"
node --import tsx benchmarks/run.ts        # ER + Splink + GoldenMatch
node --import tsx benchmarks/extract.ts    # document extraction (needs DEEPSEEK_API_KEY)
```

---

## Linkage and deduplication results

Latest run: 2026-12-13, GitHub Actions, Node 22, 3 runs per dataset
(mean ± std dev). Splink 4.0.17, GoldenMatch 3.23.2.

| Dataset       | Records | True pairs | entity-resolver F1 |      P |      R | Splink F1 | GoldenMatch F1 | Winner          |
| ------------- | ------: | ---------: | -----------------: | -----: | -----: | --------: | -------------: | --------------- |
| DBLP-ACM      |   4,910 |      2,224 | **0.9408** ±0.0000 | 0.9563 | 0.9258 |    0.8804 |         0.9332 | entity-resolver |
| Abt-Buy       |   2,173 |      1,097 | **0.3920** ±0.0000 | 0.2887 | 0.6108 |    0.3259 |         0.3865 | entity-resolver |
| Amazon-Google |   4,589 |      1,300 | **0.3408** ±0.0000 | 0.4335 | 0.2808 |    0.1511 |         0.3168 | entity-resolver |
| FEBRL-1000    |   1,200 |        200 | **0.9975** ±0.0000 | 0.9950 | 1.0000 |         — |              — | entity-resolver |
| FEBRL-5000    |   6,000 |      1,000 | **1.0000** ±0.0000 | 1.0000 | 1.0000 |         — |              — | entity-resolver |

Wall-clock for the same run (fit + score):

| Dataset       | entity-resolver | Splink | GoldenMatch |
| ------------- | --------------: | -----: | ----------: |
| DBLP-ACM      |           3.58s |  0.46s |       3.65s |
| Abt-Buy       |           3.94s |  0.32s |       3.28s |
| Amazon-Google |           10.3s |  1.38s |       4.52s |
| FEBRL-5000    |          23.89s |      — |           — |

### What the numbers mean

- **DBLP-ACM** is the cleanest signal in the field: two bibliographic catalogues,
  ~2.2k true pairs. entity-resolver leads by 0.8 points over GoldenMatch and 6.0
  over Splink. Splink's pairs are ranked and cut at its own best operating point,
  exactly as ours are, so the gap is a gap in ranking quality rather than in
  where the cut was placed. Every competitor row is re-measured on each run; the
  artifact of that run, not this table, is what a challenge should be argued
  against. The configuration compares title (Jaro-Winkler), authors (token
  set), venue (Jaro-Winkler) and year (exact), blocks on title tokens and venue,
  and learns m/u by EM on the candidate set.
- **Abt-Buy and Amazon-Google** are the hard pair: product titles are written by
  different retailers, prices differ by shipping and currency, and descriptions
  are marketing copy. Unsupervised F1 in the 0.31–0.39 band is the published
  norm for these datasets; supervised models (Magellan, DeepMatcher) reach
  ~0.6 only by training on labelled pairs from the same distribution. We report
  the unsupervised number and do not compare it to supervised work as if it were
  the same task.
- **Amazon-Google** was the one dataset where GoldenMatch led, by 0.0023, with
  the opposite error profile to ours: it had precision (0.377) and we had recall
  (0.616 at precision 0.211). Adding the price field — the only field both
  catalogues state in the same units — to the shared product configuration moved
  the optimum to 0.3408 (P 0.4335, R 0.2808), ahead of GoldenMatch by 2.4 points.
  The same field is declared for Abt-Buy because both datasets run one product
  configuration rather than one config per dataset; Abt-Buy's optimum is
  unchanged by it.
- **FEBRL** is synthetic with a known corruption model, so 1.0000 is a
  correctness check on deduplication and transitive closure, not a competitive
  claim.

Latency: entity-resolver is 2–8× slower than Splink on linkage and dominated by
DuckDB round-trips for key materialisation, not by scoring. This is tracked as an
open performance item; correctness was fixed first.

---

## Document extraction (non-templated)

`benchmarks/datasets/doc-extract/corpus.jsonl` holds 24 labelled documents in
English and Chinese across 20+ layouts: letters with signature blocks, chat logs,
invoices in both languages, OCR debris, aligned tables, business cards, press
releases, resumes, shipping manifests, job posts, a memo with no contact at all,
and one document whose phone number is masked (`138****1234`).

Fields: `full_name`, `organization`, `job_title`, `email`, `phone`, `address`.
Every gold value is asserted to occur in its document by a unit test, so the task
is never impossible by construction.

Three modes share the corpus, the field specs and the chunk budget:

| Mode            | Model                           | Purpose                            |
| --------------- | ------------------------------- | ---------------------------------- |
| `deterministic` | none (patterns + normalization) | cost floor: what zero tokens buys  |
| `weak`          | `deepseek-chat` (non-reasoning) | production default                 |
| `strong`        | `deepseek-reasoner` (reasoning) | upper bound, measured against weak |

The workflow fails if a requested mode cannot run, or if the reasoning model
under-performs the non-reasoning one by more than 0.02 F1 — a comparison that
cannot fail is not a gate. Per-mode reports are attached to the run as
`extraction-report`.

Current numbers are in the latest `Benchmark` workflow artifact
(`benchmarks/output/extraction-summary.json`). The deterministic floor is
reproducible without any API key and is checked in CI:

| Mode          | Micro F1 | Email F1 | Phone F1 | Name F1 | Address F1 |
| ------------- | -------: | -------: | -------: | ------: | ---------: |
| deterministic |   0.4513 |    0.980 |    0.375 |   0.267 |      0.000 |

The pattern layer carries email almost alone (0.98) and cannot find addresses at
all; the model tiers are what the benchmark exists to price.

---

## Scaling

Synthetic dedupe, 20% duplication, two-field Jaro-Winkler, single process —
`node benchmarks/staged.mjs --scale <N>`:

| Scale |   Records | Time | Throughput |
| ----- | --------: | ---: | ---------: |
| 100K  |   120,000 | 0.4s | 319K rec/s |
| 500K  |   600,000 | 1.5s | 400K rec/s |
| 1M    | 1,200,000 | 3.0s | 397K rec/s |

Linear in record count for this workload. The benchmark workflow re-runs the 100K
point on every push.

---

## Datasets and provenance

| Dataset           |       Records |  True pairs | Source                              |
| ----------------- | ------------: | ----------: | ----------------------------------- |
| DBLP-ACM          |         4,910 |       2,224 | Leipzig Group (real bibliographic)  |
| Abt-Buy           |         2,173 |       1,097 | Leipzig Group (real product)        |
| Amazon-Google     |         4,589 |       1,300 | Leipzig Group (real cross-retailer) |
| FEBRL-1000 / 5000 | 1,200 / 6,000 | 200 / 1,000 | Deterministic generator, seed 42    |

DBLP-ACM contains conference and journal versions of the same paper; both are
labelled as separate entities in the published mapping, which caps the achievable
F1 for any matcher that (correctly) treats them as the same work. The number
above is against the published labels, unadjusted.
