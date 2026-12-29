# Blueprint execution rounds — WDC Products

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001248): Two records describe the same entity when their title and/or brand strings are near-identical after normalization, or when they share a distinctive brand plus a strongly overlapping title token set, with description similarity used only as corroboration.

Corpus: 1,990 records (996 left × 994 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 2,988,077 | 111,379 | 1,309,993 | $0.553323 |
| DesignKeys | 1 | — | — | 24,114 | 55 | 13,184 | $0.003453 |
| Entity round | 612 | 612 | 0 | 484,290 | 3,100 | 66,944 | $0.120033 |
| **Total** | 2,604 | — | — | 3,522,000 | 115,700 | 1,415,465 | **$0.678057** |

Record round: 1,990 non-empty lists over 24,832 distinct BM25 pairs; 1,313 merge(s) → 677 clusters.

DesignKeys evidence: 31 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 744 values replaced, payload 50,550 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `brand` | prefix | 4 |
| 2 | `title` | prefix | 6 |
| 3 | `title` | token | — |
| 4 | `description` | prefix | 8 |

Entity round: 677 units, 904 selective key(s) (dropped 0 above s=50), 612 non-empty candidate lists over 6,660 unit pairs; 134 unit merge(s) → 543 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.2851 | 0.6900 | 0.4035 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.2447 | 0.7440 | 0.3683 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8319 | 0.5940 | 0.6931 | 0.9416 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6980** | **0.7720** | **0.7331** | 0.9376 | 0.9660 (483/500) | $0.678057 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 386, FP 167, FN 114, TN 3833. Reach: record round 0.9540 (477/500), entity round 0.8100 (405/500), combined 0.9660.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (677 model-written, 0 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T01:50:39.162Z; wall time 162.8 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4105 | 677 | 0.8319 | 0.5940 | 0.6931 |
| selected by both directions | 3626 | 789 | 0.9136 | 0.4020 | 0.5583 |
| title Jaccard >= 0.3 | 3076 | 834 | 0.7849 | 0.2920 | 0.4257 |
| title Jaccard >= 0.5 | 2326 | 949 | 0.6949 | 0.0820 | 0.1467 |
| title Jaccard >= 0.7 | 2058 | 989 | 0.6154 | 0.0160 | 0.0312 |
| BM25 score >= 53.21 (accepted median) | 2054 | 1087 | 0.8039 | 0.0820 | 0.1488 |
| BM25 score >= 100.40 (accepted upper quartile) | 1028 | 1495 | 0.7143 | 0.0100 | 0.0197 |
| rank <= 5 | 3521 | 732 | 0.8419 | 0.4900 | 0.6195 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2370 | 943 | 0.6970 | 0.0920 | 0.1625 |
| title Jaccard >= 0.5 and BM25 score >= median | 1792 | 1124 | 0.8462 | 0.0220 | 0.0429 |
| selected by both directions or title Jaccard >= 0.5 | 3688 | 773 | 0.8659 | 0.4260 | 0.5710 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 212 | 543 | 0.6980 | 0.7720 | 0.7331 |
| shared keys >= 2 | 162 | 573 | 0.7325 | 0.7340 | 0.7333 |
| shared keys >= 3 | 28 | 655 | 0.8026 | 0.6180 | 0.6983 |
| blocker score >= 30.68 (accepted median) | 107 | 608 | 0.7300 | 0.6760 | 0.7020 |
| blocker score >= 41.18 (accepted upper quartile) | 54 | 642 | 0.7579 | 0.6200 | 0.6821 |
| title Jaccard >= 0.5 | 28 | 660 | 0.7896 | 0.6080 | 0.6870 |
| shared keys >= 2 or title Jaccard >= 0.5 | 169 | 569 | 0.7244 | 0.7360 | 0.7302 |
| shared keys >= 2 and title Jaccard >= 0.5 | 21 | 664 | 0.8016 | 0.6060 | 0.6902 |
