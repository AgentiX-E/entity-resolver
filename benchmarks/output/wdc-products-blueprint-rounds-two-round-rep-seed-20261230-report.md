# Blueprint execution rounds — WDC Products

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007601): Two records refer to the same product when their brand and title agree on the same normalized product identity, or when their titles share a distinctive model code and the brand/description fields are consistent.

Corpus: 1,990 records (996 left × 994 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 2,976,137 | 113,972 | 1,303,494 | $0.552706 |
| DesignKeys | 1 | — | — | 24,726 | 55 | 128 | $0.006914 |
| Entity round | 609 | 609 | 0 | 481,462 | 3,073 | 66,816 | $0.119262 |
| **Total** | 2,601 | — | — | 3,508,609 | 117,981 | 1,370,950 | **$0.686483** |

Record round: 1,990 non-empty lists over 24,832 distinct BM25 pairs; 1,322 merge(s) → 668 clusters.

Entity-round gate: auto — unit density 0.3357 (threshold 0.2500), entity round kept.

DesignKeys evidence: 31 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 750 values replaced, payload 50,462 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `brand` | prefix | 4 |
| 2 | `title` | prefix | 6 |
| 3 | `title` | token | — |
| 4 | `description` | prefix | 8 |

Entity round: 668 units, 868 selective key(s) (dropped 0 above s=50), 609 non-empty candidate lists over 6,702 unit pairs; 130 unit merge(s) → 538 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.2851 | 0.6900 | 0.4035 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.2447 | 0.7440 | 0.3683 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8306 | 0.6080 | 0.7021 | 0.9427 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7068** | **0.7860** | **0.7443** | 0.9400 | 0.9680 (484/500) | $0.686483 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 393, FP 163, FN 107, TN 3837. Reach: record round 0.9540 (477/500), entity round 0.8280 (414/500), combined 0.9680.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (668 model-written, 0 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T03:19:37.312Z; wall time 173.4 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4166 | 668 | 0.8306 | 0.6080 | 0.7021 |
| selected by both directions | 3646 | 783 | 0.9159 | 0.4140 | 0.5702 |
| title Jaccard >= 0.3 | 3100 | 830 | 0.7842 | 0.2980 | 0.4319 |
| title Jaccard >= 0.5 | 2334 | 947 | 0.6885 | 0.0840 | 0.1497 |
| title Jaccard >= 0.7 | 2058 | 989 | 0.6154 | 0.0160 | 0.0312 |
| BM25 score >= 52.53 (accepted median) | 2086 | 1079 | 0.7963 | 0.0860 | 0.1552 |
| BM25 score >= 99.23 (accepted upper quartile) | 1042 | 1487 | 0.7143 | 0.0100 | 0.0197 |
| rank <= 5 | 3551 | 726 | 0.8475 | 0.5000 | 0.6289 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2376 | 941 | 0.6912 | 0.0940 | 0.1655 |
| title Jaccard >= 0.5 and BM25 score >= median | 1818 | 1116 | 0.8125 | 0.0260 | 0.0504 |
| selected by both directions or title Jaccard >= 0.5 | 3714 | 766 | 0.8656 | 0.4380 | 0.5817 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 205 | 538 | 0.7068 | 0.7860 | 0.7443 |
| shared keys >= 2 | 159 | 566 | 0.7299 | 0.7460 | 0.7379 |
| shared keys >= 3 | 28 | 649 | 0.8056 | 0.6300 | 0.7071 |
| blocker score >= 29.62 (accepted median) | 104 | 600 | 0.7290 | 0.6940 | 0.7111 |
| blocker score >= 40.60 (accepted upper quartile) | 53 | 633 | 0.7576 | 0.6440 | 0.6962 |
| title Jaccard >= 0.5 | 26 | 652 | 0.7893 | 0.6220 | 0.6957 |
| shared keys >= 2 or title Jaccard >= 0.5 | 166 | 562 | 0.7267 | 0.7500 | 0.7382 |
| shared keys >= 2 and title Jaccard >= 0.5 | 19 | 656 | 0.7943 | 0.6180 | 0.6952 |
