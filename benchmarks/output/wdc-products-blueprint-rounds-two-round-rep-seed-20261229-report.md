# Blueprint execution rounds — WDC Products

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007493): Two records describe the same entity when their brand and title agree on the same product identity, or when their titles share a distinctive model code and their descriptions corroborate the same product.

Corpus: 1,990 records (996 left × 994 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 2,972,157 | 115,792 | 1,300,961 | $0.552994 |
| DesignKeys | 1 | — | — | 25,094 | 55 | 128 | $0.007017 |
| Entity round | 605 | 605 | 0 | 481,995 | 3,053 | 75,520 | $0.117210 |
| **Total** | 2,597 | — | — | 3,505,281 | 119,691 | 1,377,121 | **$0.684714** |

Record round: 1,990 non-empty lists over 24,832 distinct BM25 pairs; 1,324 merge(s) → 666 clusters.

DesignKeys evidence: 32 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 763 values replaced, payload 51,620 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `brand` | prefix | 4 |
| 2 | `title` | prefix | 6 |
| 3 | `title` | token | — |
| 4 | `description` | prefix | 8 |

Entity round: 666 units, 873 selective key(s) (dropped 0 above s=50), 605 non-empty candidate lists over 6,682 unit pairs; 147 unit merge(s) → 519 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.2851 | 0.6900 | 0.4035 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.2447 | 0.7440 | 0.3683 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8338 | 0.6120 | 0.7059 | 0.9433 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6678** | **0.8000** | **0.7279** | 0.9336 | 0.9680 (484/500) | $0.684714 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 400, FP 199, FN 100, TN 3801. Reach: record round 0.9540 (477/500), entity round 0.8300 (415/500), combined 0.9680.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (666 model-written, 0 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T02:03:57.506Z; wall time 178.5 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4174 | 666 | 0.8338 | 0.6120 | 0.7059 |
| selected by both directions | 3658 | 783 | 0.9204 | 0.4160 | 0.5730 |
| title Jaccard >= 0.3 | 3116 | 829 | 0.7895 | 0.3000 | 0.4348 |
| title Jaccard >= 0.5 | 2338 | 947 | 0.7213 | 0.0880 | 0.1569 |
| title Jaccard >= 0.7 | 2058 | 988 | 0.6154 | 0.0160 | 0.0312 |
| BM25 score >= 52.42 (accepted median) | 2088 | 1078 | 0.8113 | 0.0860 | 0.1555 |
| BM25 score >= 99.19 (accepted upper quartile) | 1044 | 1486 | 0.7143 | 0.0100 | 0.0197 |
| rank <= 5 | 3580 | 721 | 0.8528 | 0.5100 | 0.6383 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2380 | 941 | 0.7164 | 0.0960 | 0.1693 |
| title Jaccard >= 0.5 and BM25 score >= median | 1816 | 1115 | 0.8667 | 0.0260 | 0.0505 |
| selected by both directions or title Jaccard >= 0.5 | 3724 | 766 | 0.8730 | 0.4400 | 0.5851 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 232 | 519 | 0.6678 | 0.8000 | 0.7279 |
| shared keys >= 2 | 179 | 551 | 0.7000 | 0.7560 | 0.7269 |
| shared keys >= 3 | 35 | 641 | 0.7955 | 0.6380 | 0.7081 |
| blocker score >= 30.68 (accepted median) | 117 | 587 | 0.6952 | 0.6980 | 0.6966 |
| blocker score >= 42.23 (accepted upper quartile) | 58 | 627 | 0.7431 | 0.6420 | 0.6888 |
| title Jaccard >= 0.5 | 32 | 645 | 0.7767 | 0.6260 | 0.6932 |
| shared keys >= 2 or title Jaccard >= 0.5 | 185 | 547 | 0.6972 | 0.7600 | 0.7273 |
| shared keys >= 2 and title Jaccard >= 0.5 | 26 | 649 | 0.7814 | 0.6220 | 0.6927 |
