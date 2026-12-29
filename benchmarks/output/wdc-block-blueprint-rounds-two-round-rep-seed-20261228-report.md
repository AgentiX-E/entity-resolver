# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001343): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 15,494,263 | 761,136 | 6,150,342 | $3.108185 |
| DesignKeys | 1 | — | — | 26,540 | 55 | 13,056 | $0.004164 |
| Entity round | 1,327 | 1,327 | 0 | 1,079,588 | 6,855 | 135,924 | $0.270911 |
| **Total** | 11,215 | — | — | 16,626,840 | 769,354 | 6,325,562 | **$3.384602** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,989 merge(s) → 2,011 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 827 values replaced, payload 56,723 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 8 |

Entity round: 2,011 units, 4108 selective key(s) (dropped 0 above s=50), 1,327 non-empty candidate lists over 15,006 unit pairs; 224 unit merge(s) → 1,787 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8080 | 0.8080 | 0.8080 | 0.9573 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6697** | **0.8880** | **0.7635** | 0.9389 | 0.9680 (484/500) | $3.384602 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 444, FP 219, FN 56, TN 3781. Reach: record round 0.8380 (419/500), entity round 0.9120 (456/500), combined 0.9680.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (1898 model-written, 113 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 713.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 87909 | 2011 | 0.8080 | 0.8080 | 0.8080 |
| selected by both directions | 80066 | 2415 | 0.8992 | 0.6420 | 0.7491 |
| title Jaccard >= 0.3 | 74024 | 2211 | 0.7946 | 0.7120 | 0.7511 |
| title Jaccard >= 0.5 | 48738 | 3000 | 0.8037 | 0.5160 | 0.6285 |
| title Jaccard >= 0.7 | 25959 | 4226 | 0.9280 | 0.2320 | 0.3712 |
| BM25 score >= 46.55 (accepted median) | 43957 | 3539 | 0.8545 | 0.4580 | 0.5964 |
| BM25 score >= 60.84 (accepted upper quartile) | 21980 | 5199 | 0.9352 | 0.2020 | 0.3322 |
| rank <= 5 | 33764 | 2441 | 0.9011 | 0.6560 | 0.7593 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 54026 | 2719 | 0.8116 | 0.5860 | 0.6806 |
| title Jaccard >= 0.5 and BM25 score >= median | 30089 | 4181 | 0.8610 | 0.3220 | 0.4687 |
| selected by both directions or title Jaccard >= 0.5 | 83264 | 2200 | 0.8303 | 0.7240 | 0.7735 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 413 | 1787 | 0.6697 | 0.8880 | 0.7635 |
| shared keys >= 2 | 299 | 1848 | 0.6939 | 0.8660 | 0.7705 |
| shared keys >= 3 | 95 | 1949 | 0.7321 | 0.8200 | 0.7736 |
| blocker score >= 44.11 (accepted median) | 207 | 1885 | 0.7281 | 0.8460 | 0.7826 |
| blocker score >= 59.91 (accepted upper quartile) | 104 | 1944 | 0.7340 | 0.8280 | 0.7782 |
| title Jaccard >= 0.5 | 129 | 1932 | 0.7482 | 0.8380 | 0.7906 |
| shared keys >= 2 or title Jaccard >= 0.5 | 331 | 1830 | 0.6807 | 0.8740 | 0.7653 |
| shared keys >= 2 and title Jaccard >= 0.5 | 97 | 1951 | 0.7587 | 0.8300 | 0.7927 |
