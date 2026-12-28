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
pip install pandas polars "splink>=5,<6" "goldenmatch>=3,<4"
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
| Embedding comparator study (WDC Products pair-wise + multi-class grids: title, composite and continuous-tilt arms) | `node --import tsx benchmarks/embedding.ts` | Local ONNX model, zero tokens / no API key |
| Anti-leakage synthetic board (clean / light / heavy / twin; pair F1 and B³) | `node --import tsx benchmarks/antileak.ts` | Seeded generator, nonce-bound model codes, zero tokens |
| Bounded LLM escalation on the WDC multi-class band | `node --import tsx benchmarks/escalation.ts --dry-run` | Paid unless `--dry-run`; needs `DEEPSEEK_API_KEY`; sweeps `--pairs=100,200,400` (each cap under its own `--budget`) and accepts `--provider` |
| Merge policy on the WDC multi-class grid (connected components vs greedy one-to-one) | `node --import tsx benchmarks/merge-policy.ts` | Deterministic, zero tokens |

The deterministic linkage and extraction-pattern tiers spend **zero** model
tokens. Paid jobs run only on `workflow_dispatch` in CI, never on a push.

## Metric definitions

- **Pairwise precision / recall / F1.** Ground truth is the dataset's published
  perfect-mapping file. A predicted pair is a true positive when the two record
  IDs form a ground-truth pair. Predictions are the scored candidate pairs at
  the chosen cut.
- **Pair-wise labelled universe.** WDC Products publishes a fixed set of 4,500
  labelled pairs (500 matches) rather than a perfect mapping over two complete
  tables, and the Magellan/DeepMatcher catalogues publish a fixed train/valid/
  test pair split rather than a mapping over the full tables. When a dataset
  declares `labeledPairsPath`, both entity-resolver and every competitor are
  scored only on pairs in that labelled universe, with the labelled positives
  as ground truth, so unlabelled candidate pairs are never counted as false
  positives. The `L`/`R` side prefixes keep the two ID spaces disjoint because
  offer IDs are numbered from 0 on both sides. For Walmart-Amazon and
  iTunes-Amazon the universe is the published **test** split (2,049 and 109
  pairs), the partition the DeepMatcher and Ditto papers report on.
- **Multi-class formulation.** WDC Products publishes every split both
  pair-wise and multi-class over the same 1,000 offers clustered instead of
  paired (500 products, two offers each). Both boards carry the full test
  grid: 3 corner-case ratios (80/50/20%) x 3 seen/unseen ratios (0/50/100% of
  the test offers absent from the development sets), nine splits in each
  formulation, with the pair-wise and multi-class split of a cell sharing the
  exact same 1,000 offers. A
  clustering implies a pairwise decision for every pair of offers that share a
  cluster, so the harness scores those 500 implied pairs against the 500 true
  pairs with the same pairwise F1, and the competitors run their own dedupe
  mode (`dedupe_only` for Splink, `dedupe_df` for GoldenMatch). Clusters of
  size two make the pairwise and cluster views coincide; the formulation is
  therefore directly comparable across engines but not numerically comparable
  to the supervised multi-class micro-F1 in the WDC Products paper, which
  assumes a known label space. All nine cells run the one shipped WDC
  configuration, so the grid measures task difficulty rather than tuning.
- **Supervised control.** `benchmarks/supervised.ts` fits a logistic regression
  on WDC Products' published development pairs (`train_small`, 2,500 pairs /
  500 matches per corner-case ratio) and scores the same 4,500-pair labelled
  universe with the same comparison features the shipped configuration emits.
  Two feature spaces are reported: `raw` (the three continuous similarities) and
  `levels` (one-hot over the comparison ladder - the Fellegi-Sunter hypothesis
  class with weights fitted on labels rather than EM estimates). Both use the
  same best-operating-point sweep, so the gap between `levels` and the shipped
  engine is exactly the value of supervision for one fixed representation.
  The same script scores the nine multi-class splits: the same trained model
  scores the shipped blocking's candidate pairs, reported with the within-pair
  F1 and the best B-cubed clustering point. Zero tokens.
- **Embedding comparator study.** `benchmarks/embedding.ts` runs the shipped
  WDC configuration against three variants on both WDC Products grids (the nine
  pair-wise splits and the nine multi-class splits, each split scored with the
  same best-F1 operating point and, for multi-class, the best B-cubed
  clustering point). The semantic variants are a title-only `embedding_cosine`
  comparison and a composite one whose `textFields` compose `title` and
  `description` under a ladder calibrated to the longer text's cosine range
  (`0.93 / 0.88 / 0.82 / 0.72 / 0.55`); both are named `title_semantic` so they
  sit beside the lexical view in the EM parameter map, and both are built with
  the product's own `withCompositeSemanticView` / `withSemanticView` presets,
  so the study and a shipped configuration read the same ladder constants. The
  third arm enables label-free continuous aggregation
  (`withContinuousAggregation`, an exponential tilt on the raw comparison
  scores) beside the lexical baseline; it calls no provider and costs zero
  texts. The encoder is local (`Xenova/bge-small-en-v1.5`, 384-d, quantized
  ONNX) through the provider-agnostic contract: zero tokens, no API key, one
  shared vector cache across all eighteen cells and both variants, and a
  per-run budget cap (`maxTexts`, default 4096) checked before the first model
  call.
- **Best B-cubed point.** On a multi-class split the harness sweeps the same
  score ranking over clustering cuts: pairs are merged in descending score
  order by union-find, ties are never split, and B-cubed precision, recall and
  F1 over the full record assignment are evaluated at each merge group. The
  predicted and reference clusterings are also scored with the product's own
  `evaluateClustering` (ARI, pairwise, V-measure), which agrees with the
  incremental assignment in the tests.
- **Anti-leakage board.** `benchmarks/antileak.ts` generates four deterministic
  boards (`clean`, `light`, `heavy`, `twin`) with the EMBench scenario idea:
  every model code carries a nonce minted from the seed, so no pretraining corpus
  or published label can contain the offers, and each positive has a same-brand,
  same-series distractor that only the model code separates. `light` applies one
  typographic mutation, an optional token permutation and a small price drift;
  `heavy` applies two mutations, always permutes and drops the description on
  part of the offers; `twin` makes entity pairs identical on every field except
  the last character of the model code, so the code alone must keep their
  clusters apart. Each tier reports pair F1 over the labelled universe and the
  best B-cubed point over every scored pair (structural clusters derived from
  record ids by `antiLeakClusterLabel`). `auditAntiLeak` re-checks the nonce
  binding, the model-code bijection, the twin invariant and the
  universe/positivity consistency before any score is reported. Zero tokens.
- **Bounded escalation.** `benchmarks/escalation.ts` runs the shipped
  `boundaryGate` through `runPipeline` on a multi-class WDC Products split: the
  best B-cubed cut of the label-free ranking is converted to a probability
  threshold, the gate reads at most `pairsPerRun` weakest pairs at or above it
  under an explicit `tokenBudget`, and the cell reports B-cubed at the fixed
  cut before the gate, after the gate and after a same-size drop-by-score
  control, plus tokens and USD per 1,000 pairs against the 2026 published
  escalation ladder. `--pairs` takes one cap or a comma-separated list, each cap
  runs under its own `tokenBudget`, and the report carries a `Cap` column;
  `--provider` defaults to `deepseek` and selects the shipped provider adapter;
  `--merge-policy=connected|unique` chooses the clustering rule applied to both
  the baseline and the gated ranking (the report adds a `Merge` column);
  `--dry-run` selects without calling the provider.
- **Merge policy.** `benchmarks/merge-policy.ts` runs the shipped pipeline once
  per multi-class split (SQL pushdown path) and scores the same ranking under
  connected components (`mergePolicy: 'connected'`, the default) and greedy
  one-to-one matching (`mergePolicy: 'unique'`, product `uniqueMapping`). It
  reports the best B-cubed point for each policy and B-cubed at the fixed
  connected-components best cut (converted from log-odds to probability), so the
  policy is measured apart from the cut position. Zero tokens.
- **One parameter-estimation chain, pinned across paths.** The in-memory path,
  the SQL pushdown path and the streaming SQL source path fit the same
  level-wise model on the same candidate pairs with the same chance-agreement
  sample: 40,000 independent uniform record pairs over the full product
  (`sampleChancePairs`), deduplicated and independent of file order. The sample
  is deliberately pair-level rather than a `perSide × perSide` cross of a few
  hundred records: a record cross caps a sparse field's effective observations
  at the record count, which moved Walmart-Amazon F1 between 0.6644 and 0.7085
  across draws; independent pair sampling reproduces 0.7085 and returns
  iTunes-Amazon to 0.9643. `sql-parity.test.ts` pins the two paths to the same
  candidate list, weights (1e-4), and clustering on a real DuckDB; the same
  protocol is applied to `DatasetResult.clusterMetrics` for entity-resolver and
  the competitors (best B-cubed over each engine's own scored pairs).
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
- **GoldenMatch runs its zero-config weighted controller.** `gm.dedupe_df` is
  called on every shared non-id column (the path its published DBLP-ACM claim
  is measured on), and every scored pair it returns is swept at its own best
  operating point exactly like the entity-resolver and Splink columns.
- **Missing competitor = missing, not zero.** A competitor that fails to import
  is reported as missing rather than as a zero score.

## Datasets and provenance

The linkage corpora live under `benchmarks/datasets/`:

- **DBLP-ACM**, **Abt-Buy**, **Amazon-Google** — standard Magellan benchmark
  datasets with their published perfect-mapping files. DBLP-ACM is scored with
  its own six-level title / IDF-cosine author / venue-ensemble / exact-year
  configuration and title-token plus year-composite blocking; preprocessing
  decodes HTML character references before comparison so the ACM side's
  `Per-&#197;ke` meets DBLP's `Per-Åke`.
- **DBLP-Scholar** — the larger Leipzig bibliographic pair (2,616 DBLP records
  against 64,263 Scholar records, 5,347 matches). The published CSVs are
  normalised by `benchmarks/datasets/DBLP-Scholar/prepare.py` to strip the
  UTF-8 BOM and quoted first header. It is scored with its own bibliographic
  configuration (title `token_set`, author `idf_cosine`, venue Jaro-Winkler,
  year exact; title/author token and venue composite blocking).
- **WDC-Products(-HalfSeen/-Unseen)(-50cc/-20cc variants)** — the nine
  pair-wise splits of the WDC Products test grid: three corner-case ratios
  (80/50/20%) crossed with the seen (0%), half-seen (50%) and unseen (100%)
  test-offer ratios. Each publishes 4,500 labelled pairs (500 matches) over
  the same 1,000 offers as its multi-class counterpart.
  `benchmarks/datasets/wdc-products/prepare.py` materialises a split into
  linkage tables and the labelled universe; the harness restricts scoring to
  that universe.
- **WDC-Products-Multi(-50cc/-20cc)(-HalfSeen/-Unseen)** — the nine multi-class
  splits of the WDC Products test grid: three corner-case ratios crossed with
  the seen (0%), half-seen (50%) and unseen (100%) test-offer ratios. Each
  carries 1,000 offers as 500 clusters of two and is scored as a dedupe task.
  `benchmarks/datasets/wdc-products/multi_prepare.py` writes `offers.csv`,
  `cluster_labels.csv` and the within-cluster `positive_mapping.csv` from the
  published `*_gs.json.gz` gold-standard file.
- **Walmart-Amazon** — Magellan/DeepMatcher cross-retailer catalogue (2,554
  Walmart rows against 22,074 Amazon rows) scored on its fixed test split
  (2,049 pairs, 193 matches). `benchmarks/datasets/Walmart-Amazon/prepare.py`
  writes the side-prefixed linkage tables and the labelled universe.
- **iTunes-Amazon** — Magellan/DeepMatcher music catalogue (6,907 iTunes rows
  against 55,923 Amazon rows) scored on its fixed test split (109 pairs, 27
  matches). The tables are the repository's existing `Magellan-iTunes.csv` and
  `Magellan-Amazon.csv`; `benchmarks/datasets/iTunes-Amazon/prepare.py` writes
  the side-prefixed tables and the labelled universe.
- **FEBRL-1000 / FEBRL-5000** — generated with the published FEBRL generator
  configuration in `benchmarks/configs/standard.ts`.
- **Chinese-Variants**, **Japanese-Korean-Variants**, **Chinese-Field-Ambiguity**
  — repository-authored script-variant corpora with generators under
  `benchmarks/datasets/*/generate.py`.
- **Chinese-Glyph-Variants** — deterministic glyph-confusion corpus (480 rows,
  180 true pairs: name/org OCR-style glyph errors, 8 opaque pairs, glyph twins,
  same-organisation and unrelated distractors) with provenance in
  `benchmarks/datasets/chinese-glyph-variants/SOURCE.md`.
- **Chinese-Hospital-Aliases** — real-world alias corpus with provenance in
  `benchmarks/datasets/chinese-hospital-aliases/SOURCE.md`.

Document extraction corpora are JSONL files under
`benchmarks/datasets/doc-extract/`; each file is labelled and versioned with the
repository. See `BENCHMARKS.md` for the full per-iteration history and ablation
tables.
