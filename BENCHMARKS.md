# Performance and benchmark results

Measured results on standard entity-resolution datasets and on a labelled
non-templated document corpus. Every number on this page is produced by the
harness under [`benchmarks/`](./benchmarks) and re-run by the GitHub Actions
Benchmark workflow on every push to `master`; the latest run's machine-readable
output is attached to that workflow run as an artifact. Commands, dataset
provenance and metric definitions are in the
[benchmark guide](./docs/guide/benchmarks.md).

## Protocol

1. **One operating point per engine, chosen the same way.** Each engine emits
   scored candidate pairs; the harness computes the exact precision-recall curve
   and reports the cut that maximises F1 on the ground truth. Every tool gets
   this treatment, so the comparison is "best achievable point" versus "best
   achievable point". A fixed threshold grid is not used: probabilities saturate
   near 1, so a grid under-reports any engine whose scores cluster there.
2. **Ties are never split.** A cut at score `t` includes every pair scoring `t`.
3. **Scores are ranked on un-saturated evidence.** entity-resolver emits both
   the posterior probability and the log-odds in bits; ranking uses the bits,
   which keep resolution above ~53 bits where the probability rounds to 1.
4. **Competitor versions are pinned**, and a missing competitor is reported as
   missing, never as zero.
5. **Timing is the engine's own work**: model fitting plus scoring, excluding
   process start, library import and CSV parsing.
6. **Ground truth is the published perfect-mapping file** for each dataset; no
   field is supplied that the dataset does not publish.
7. **Pair-wise datasets are scored on their labelled universe.** Both
   entity-resolver and the competitors are scored only on the labelled pairs, so
   unlabelled candidates never count as false positives. For Walmart-Amazon and
   iTunes-Amazon the universe is the published test split (2,049 and 109 pairs).
8. **Stochastic competitors report a seeded mean.** Splink samples pairs to
   estimate u, so the harness runs seeds 42/43/44 and reports mean ± std dev;
   entity-resolver is deterministic and reports σ = 0.
9. **All execution paths estimate the same parameters.** The in-memory
   pipeline, the SQL pushdown path and the streaming SQL source path run the
   same estimator over the same candidate pairs and the same deterministic
   chance sample.

## Throughput

| Scale  | Records       | Time     | Throughput     |
| ------ | ------------- | -------- | -------------- |
| 100K   | 120,000       | 0.4s     | 319K rec/s     |
| 500K   | 600,000       | 1.5s     | 400K rec/s     |
| **1M** | **1,200,000** | **3.0s** | **397K rec/s** |

_2-field `jaro_winkler`, DuckDB SQL pushdown, 20% duplication rate, warm-up plus
3-iteration mean. Higher duplication rates yield lower throughput (~28K rec/s at
heavy density) because more pairs survive the inline prefix filter._

## Linkage and deduplication

Zero-configuration pipeline, latest run 2026-12-25, Node 22, three runs per
dataset (mean ± std dev). Splink 5.0.0 runs seeds 42/43/44; GoldenMatch 3.28.0
runs its zero-config weighted controller. Both competitors are re-measured by
the same harness on every run.

| Dataset                      |  Records | True pairs | entity-resolver F1 |      P |      R | Splink F1      | GoldenMatch F1   | Winner          |
| ---------------------------- | -------: | ---------: | -----------------: | -----: | -----: | -------------- | ---------------- | --------------- |
| DBLP-ACM                     |    4,910 |      2,224 |          **0.9860** | 0.9918 | 0.9802 | 0.8680 ±0.0107 | 0.9666           | entity-resolver |
| DBLP-Scholar                 |   66,879 |      5,347 |          **0.8231** | 0.8666 | 0.7838 | 0.7822 ±0.0179 | 0.7867           | entity-resolver |
| WDC-Products                 |    1,990 |        500 |          **0.4347** | 0.3168 | 0.6920 | 0.2334 ±0.0000 | 0.1479           | entity-resolver |
| WDC-Products-50cc            |    1,990 |        500 |          **0.5000** | 0.4094 | 0.6420 | 0.2580 ±0.0000 | 0.2597           | entity-resolver |
| WDC-Products-20cc            |    1,990 |        500 |          **0.5447** | 0.4774 | 0.6340 | 0.2302 ±0.0000 | 0.4415           | entity-resolver |
| WDC-Products-HalfSeen        |    1,987 |        500 |          **0.4972** | 0.3843 | 0.7040 | 0.2595 ±0.0000 | 0.2871           | entity-resolver |
| WDC-Products-Unseen          |    1,986 |        500 |          **0.4608** | 0.3512 | 0.6700 | 0.2579 ±0.0000 | 0.2591           | entity-resolver |
| WDC-Products-50cc-HalfSeen   |    1,989 |        500 |          **0.5320** | 0.4844 | 0.5900 | 0.2520 ±0.0000 | 0.3030           | entity-resolver |
| WDC-Products-50cc-Unseen     |    1,989 |        500 |          **0.5338** | 0.4277 | 0.7100 | 0.2338 ±0.0000 | 0.3267           | entity-resolver |
| WDC-Products-20cc-HalfSeen   |    1,990 |        500 |          **0.5910** | 0.5696 | 0.6140 | 0.3055 ±0.0000 | 0.5355           | entity-resolver |
| WDC-Products-20cc-Unseen     |    1,989 |        500 |          **0.5961** | 0.5201 | 0.6980 | 0.3051 ±0.0000 | 0.3568           | entity-resolver |
| WDC-Products-Multi           |    1,000 |        500 |          **0.3594** | 0.3263 | 0.4000 | 0.1493 ±0.0000 | 0.0736           | entity-resolver |
| WDC-Products-Multi-HalfSeen  |    1,000 |        500 |          **0.4396** | 0.3387 | 0.6260 | 0.2288 ±0.0000 | 0.0964           | entity-resolver |
| WDC-Products-Multi-Unseen    |    1,000 |        500 |          **0.4062** | 0.3420 | 0.5000 | 0.1859 ±0.0000 | 0.1048           | entity-resolver |
| WDC-Products-Multi-50cc      |    1,000 |        500 |          **0.4468** | 0.4362 | 0.4580 | 0.2097 ±0.0000 | 0.1068           | entity-resolver |
| WDC-Products-Multi-50cc-Half |    1,000 |        500 |          **0.4970** | 0.4359 | 0.5780 | 0.2149 ±0.0000 | 0.1042           | entity-resolver |
| WDC-Products-Multi-50cc-Uns  |    1,000 |        500 |          **0.4828** | 0.4232 | 0.5620 | 0.2026 ±0.0000 | 0.1063           | entity-resolver |
| WDC-Products-Multi-20cc      |    1,000 |        500 |          **0.4929** | 0.4685 | 0.5200 | 0.2004 ±0.0000 | 0.1074           | entity-resolver |
| WDC-Products-Multi-20cc-Half |    1,000 |        500 |          **0.5603** | 0.5335 | 0.5900 | 0.2616 ±0.0000 | 0.1203           | entity-resolver |
| WDC-Products-Multi-20cc-Uns  |    1,000 |        500 |          **0.5510** | 0.5138 | 0.5940 | 0.2648 ±0.0000 | 0.1129           | entity-resolver |
| Walmart-Amazon               |   24,628 |        193 |          **0.7085** | 0.8968 | 0.5855 | 0.1672 ±0.0014 | 0.4792           | entity-resolver |
| Walmart-Amazon-Dn7           |   24,628 |        153 |          **0.6403** | 0.7120 | 0.5817 | 0.1448 ±0.0000 | 0.4013           | entity-resolver |
| iTunes-Amazon                |   62,830 |         27 |          **0.9643** | 0.9310 | 1.0000 | 0.8632 ±0.0336 | 0.8519           | entity-resolver |
| Abt-Buy                      |    2,173 |      1,097 |          **0.6497** | 0.7527 | 0.5716 | 0.3259 ±0.0000 | 0.5664           | entity-resolver |
| Amazon-Google                |    4,589 |      1,300 |          **0.5661** | 0.4982 | 0.6554 | 0.2390 ±0.0167 | 0.4202           | entity-resolver |
| Chinese-Variants             |      240 |         90 |          **1.0000** | 1.0000 | 1.0000 | 0.4918 ±0.0000 | 0.2000           | entity-resolver |
| Chinese-Hospital-Aliases     |    1,095 |        749 |          **0.9330** | 1.0000 | 0.8745 | 0.6736 ±0.0000 | 0.0000 (0 pairs) | entity-resolver |
| Chinese-Glyph-Variants       |      480 |        180 |          **1.0000** | 1.0000 | 1.0000 | 0.6466 ±0.0000 | 0.8350           | entity-resolver |
| Chinese-Field-Ambiguity      |      200 |        100 |          **1.0000** | 1.0000 | 1.0000 | 1.0000 ±0.0000 | 0.5556           | tie (Splink)    |
| Japanese-Korean-Variants     |      240 |         90 |          **1.0000** | 1.0000 | 1.0000 | 0.1550 ±0.0000 | 0.1053           | entity-resolver |
| FEBRL-3                      |    5,000 |      6,538 |          **0.9982** | 0.9982 | 0.9983 | 0.8690 ±0.0001 | 0.9731           | entity-resolver |
| FEBRL-4                      |   10,000 |      5,000 |          **0.9996** | 0.9994 | 0.9998 | 0.8884 ±0.0000 | 0.9911           | entity-resolver |

WDC Products contributes nine pair-wise splits (three corner-case ratios crossed
with three seen/unseen ratios) and nine multi-class splits over the same 1,000
offers; the mean over the nine pair-wise cells is **0.5211** and over the nine
multi-class cells **0.4707**, against Splink 0.2595 / 0.2131 and GoldenMatch
0.3242 / 0.1036.

Blocking quality (share of true pairs retained in the candidate set) and the
corpus-scale studies are measured by the same harness. The shipped configuration
uses the tolerant token passes; ranked `topk` retrieval (`scoring: 'bm25'`) with
an optional embedding rerank is opt-in.

## Ablations

Measured on the zero-configuration pipeline by removing or replacing one
component and holding the rest of the configuration fixed. The tuning and
configuration guides cite these rows.

| Component | Board | Effect |
| --- | --- | --- |
| Corpus-fitted `idf_cosine` | Abt-Buy | F1 0.4558 → **0.5603** (+10.5); Amazon-Google +2.3 |
| Composite semantic view (`embedding_cosine` over `title + description`) | WDC Products pair-wise, nine cells | mean F1 +0.0150 (9/9 cells); title-only view +0.0039 (8/9); local ONNX encoder |
| `mergePolicy: 'unique'` (greedy one-to-one) | WDC Products multi-class, nine cells | mean B³ +0.0407 at the best point (9/9); +0.0115 at the fixed connected-components cut (9/9) |
| `cjk_org` → `jaro_winkler` / `cjk_pinyin` / `idf_cosine` | Chinese-Variants | F1 1.0000 → 0.8911 / 0.9730 / 0.9945 |
| One blocking pass instead of five | Chinese-Variants | recall 0.6556, F1 0.7919 |
| `cjk_romanize` → `cjk_fold` or `lowercase` | Japanese-Korean-Variants | recall 0.9444, F1 0.9714 |
| `cjk_pinyin` → `jaro_winkler` on the name field | Japanese-Korean-Variants | F1 0.9357 (Splink 0.1550, GoldenMatch 0.1010) |

## Document extraction

Pattern-first extraction with an optional model tier, measured on a labelled
non-templated document corpus (`benchmarks/datasets/doc-extract/`):

| Setting                                   | Micro F1 | Model tokens |
| ----------------------------------------- | -------: | -----------: |
| Deterministic pattern layer (six corpora) |   1.0000 |            0 |
| Weak model tier (48-document trap corpus) |   0.9646 |        small |
| Reasoning tier (same corpus)              |   1.0000 |     moderate |

A one-prompt zero-shot chat baseline reads 0.9444 on the same corpus and four
open-source NER engines read 0.41–0.51. Identifier-labelled phone numbers and
dated employer-first CV roles are refused at zero tokens in every tier.

## Optional LLM-assisted matching

Opt-in, zero tokens unless a gate is enabled. Billiger.de 80cc/050un (4,427
labelled pairs, `deepseek-chat`, temperature 0):

| Setting                          |             de→de F1 |            en→de F1 | Cost per 1,000 pairs |
| -------------------------------- | -------------------: | ------------------: | -------------------: |
| `promptStyle: 'rule-guided'`     |                75.85 |               71.89 |                $0.09 |
| `+ bidirectional: true`          | 78.03 (mean 78.65\*) | 78.08 (mean 77.58\*) |                $0.18 |
| `+ crossLingual: true` (single)  |                75.92 |               75.21 |                $0.09 |
| `thinking: 'enabled'` (487-pair) |                67.42 |                   — |                  ~2× |
| Published GPT-5.2 rule-guided    |                79.59 |               78.87 |         not reported |
| Published GPT-5.2 simple         |                68.42 |               67.98 |         not reported |
| Best published supervised        |                58.01 |               53.21 |            no tokens |

\*Four full-board reruns of the same configuration: de 78.65 ± 0.43, en→de 77.58
± 0.38; 0.14–0.43% of pairwise decisions differ between runs at temperature 0.
The gap to published GPT-5.2 is 0.94 / 1.29 F1.

The per-pair protocol with a distilled identity card reaches **0.8419** on WDC
Products 80cc/Seen (4,500 pairs, $0.296); without a card, the same protocol
reaches **0.6536** on Billiger.de 80cc/050un. The boundary gate (pairs nearest
the decision threshold) is the only stage where a model participates in the
default pipeline: it can remove a pair but never changes the calibrated score,
and stays off unless enabled. See [LLM-assisted matching](./docs/guide/scenario-llm.md)
for the measured settings and their cost controls.

## Reproduce

```bash
pnpm install && pnpm build
node --import tsx benchmarks/run.ts        # ER + Splink + GoldenMatch
node --import tsx benchmarks/extract.ts    # document extraction (needs DEEPSEEK_API_KEY)
```

Python baselines need `pip install pandas polars "splink>=5,<6" "goldenmatch>=3,<4"`.
Paid arms run only on `workflow_dispatch`, with explicit budgets. The full
command list, dataset provenance and metric definitions are in the
[benchmark guide](./docs/guide/benchmarks.md).
