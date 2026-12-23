# Benchmark Reproduction

Every number published in `BENCHMARKS.md` is produced by a script in
`benchmarks/` and re-run by the GitHub Actions Benchmark workflow on every push
to `master`. This page lists the commands and the exact metric definitions.

## Prerequisites

```bash
pnpm install
pnpm build
```

Python baselines need:

```bash
pip install pandas polars "splink>=4,<5" "goldenmatch>=3,<4"
```

## Commands

| What | Command | Notes |
| --- | --- | --- |
| Linkage & dedupe (entity-resolver + Splink + GoldenMatch) | `node --import tsx benchmarks/run.ts` | Deterministic, zero model tokens |
| Splink comparison harness | `python3 benchmarks/staged_bench.py` | Requires Splink |
| DBLP-ACM / Amazon-Google quick check | `node benchmarks/leipzig.mjs` | Legacy harness, same ground truth |
| Synthetic scaling (500K / 1M) | `node benchmarks/run.mjs 500K` | Synthetic, 20% duplication |
| Document extraction | `node --import tsx benchmarks/extract.ts` | Needs `DEEPSEEK_API_KEY` |
| Boundary gate study | `node --import tsx benchmarks/rerank.ts --dataset Abt-Buy --top 600` | Paid; needs `DEEPSEEK_API_KEY` |

The deterministic linkage and extraction-pattern tiers spend **zero** model
tokens. Paid jobs run only on `workflow_dispatch` in CI, never on a push.

## Metric definitions

- **Pairwise precision / recall / F1.** Ground truth is the dataset's published
  perfect-mapping file. A predicted pair is a true positive when the two record
  IDs form a ground-truth pair. Predictions are the scored candidate pairs at
  the chosen cut.
- **Pair-wise labelled universe.** WDC Products publishes a fixed set of 4,500
  labelled pairs (500 matches) rather than a perfect mapping over two complete
  tables. When a dataset declares `labeledPairsPath`, both entity-resolver and
  every competitor are scored only on pairs in that labelled universe, with the
  labelled positives as ground truth, so unlabelled candidate pairs are never
  counted as false positives. The WDC side prefixes (`L`/`R`) keep the two ID
  spaces disjoint because 990 offer IDs appear on both sides of the split.
- **Best-F1 operating point.** For every engine the harness computes the exact
  precision–recall curve over all candidate pairs and reports the cut that
  maximises F1 on the ground truth. Every engine is scored the same way, so the
  comparison is best achievable point versus best achievable point. A fixed
  threshold grid is not used because probabilities saturate near 1.
- **Ties are never split.** A cut at score `t` includes every pair scoring `t`,
  because a threshold cannot separate equal scores.
- **Ranking uses log-odds in bits.** `scoredPairs` carry both a probability and
  a `weight` (log2 odds). Ranking and threshold sweeps use `weight`, which keeps
  resolution above the point where the probability rounds to 1.
- **Timing** is the engine's own work — model fitting plus scoring — excluding
  process start, library import, and CSV parsing.
- **Splink runs are seeded.** Splink's u-estimation samples random record pairs,
  so the harness runs seeds 42, 43 and 44 and reports mean ± stdDev; the
  u-estimation call receives the seed explicitly.
- **Missing competitor = missing, not zero.** A competitor that fails to import
  is reported as missing rather than as a zero score.

## Datasets and provenance

The linkage corpora live under `benchmarks/datasets/`:

- **DBLP-ACM**, **Abt-Buy**, **Amazon-Google** — standard Magellan benchmark
  datasets with their published perfect-mapping files.
- **DBLP-Scholar** — the larger Leipzig bibliographic pair (2,616 DBLP records
  against 64,263 Scholar records, 5,347 matches). The published CSVs are
  normalised by `benchmarks/datasets/DBLP-Scholar/prepare.py` to strip the
  UTF-8 BOM and quoted first header. It is scored with its own bibliographic
  configuration (title `token_set`, author `idf_cosine`, venue Jaro-Winkler,
  year exact; title/author token and venue composite blocking).
- **WDC-Products** — WDC Products 80% corner-case split, pair-wise formulation
  (4,500 labelled pairs, 500 matches). `benchmarks/datasets/wdc-products/prepare.py`
  materialises the pair-wise split into linkage tables and the labelled
  universe; the harness restricts scoring to that universe.
- **FEBRL-1000 / FEBRL-5000** — generated with the published FEBRL generator
  configuration in `benchmarks/configs/standard.ts`.
- **Chinese-Variants**, **Japanese-Korean-Variants**, **Chinese-Field-Ambiguity**
  — repository-authored script-variant corpora with generators under
  `benchmarks/datasets/*/generate.py`.
- **Chinese-Hospital-Aliases** — real-world alias corpus with provenance in
  `benchmarks/datasets/chinese-hospital-aliases/SOURCE.md`.

Document extraction corpora are JSONL files under
`benchmarks/datasets/doc-extract/`; each file is labelled and versioned with the
repository. See `BENCHMARKS.md` for the full per-iteration history and ablation
tables.
