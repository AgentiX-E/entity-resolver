# Blueprint execution rounds — WDC Products

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007404): Two records refer to the same product entity when their titles and/or descriptions describe the same item, as evidenced by strongly matching brand, title, and description text, with model codes and numeric specifications treated as supporting rather than decisive signals.

Corpus: 1,990 records (996 left × 994 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 2,852,757 | 14,416 | 1,114,791 | $0.523899 |
| DesignKeys | 1 | — | — | 24,045 | 55 | 128 | $0.006723 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 1,992 | — | — | 2,902,321 | 15,395 | 1,115,431 | **$0.538027** |

Record round: 1,990 non-empty lists over 24,832 distinct BM25 pairs; 1,323 merge(s) → 667 clusters.

DesignKeys evidence: 31 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 752 values replaced, payload 50,635 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `brand` | prefix | 4 |
| 2 | `title` | prefix | 6 |
| 3 | `title` | token | — |
| 4 | `description` | prefix | 8 |

Entity round: 667 units, 975 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 667 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.2851 | 0.6900 | 0.4035 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.2447 | 0.7440 | 0.3683 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8508 | 0.6160 | 0.7146 | 0.9453 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8508** | **0.6160** | **0.7146** | 0.9453 | 0.9560 (478/500) | $0.538027 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 308, FP 54, FN 192, TN 3946. Reach: record round 0.9540 (477/500), entity round 0.6160 (308/500), combined 0.9560.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T01:46:07.290Z; wall time 103.1 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4220 | 667 | 0.8508 | 0.6160 | 0.7146 |
| selected by both directions | 3748 | 774 | 0.9156 | 0.4340 | 0.5889 |
| title Jaccard >= 0.3 | 3144 | 830 | 0.8361 | 0.3060 | 0.4480 |
| title Jaccard >= 0.5 | 2344 | 948 | 0.7857 | 0.0880 | 0.1583 |
| title Jaccard >= 0.7 | 2058 | 989 | 0.7273 | 0.0160 | 0.0313 |
| BM25 score >= 51.86 (accepted median) | 2110 | 1070 | 0.8654 | 0.0900 | 0.1630 |
| BM25 score >= 98.23 (accepted upper quartile) | 1056 | 1480 | 0.7500 | 0.0120 | 0.0236 |
| rank <= 5 | 3629 | 720 | 0.8904 | 0.5200 | 0.6566 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2388 | 941 | 0.7778 | 0.0980 | 0.1741 |
| title Jaccard >= 0.5 and BM25 score >= median | 1848 | 1106 | 0.9333 | 0.0280 | 0.0544 |
| selected by both directions or title Jaccard >= 0.5 | 3808 | 760 | 0.9008 | 0.4540 | 0.6037 |
