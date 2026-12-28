# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001343): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=30 mutual-neighbour lists, candidate cap 80, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,938 | 9,938 | 0 | 20,986,510 | 235,912 | 13,123,502 | $2.668183 |
| DesignKeys | 1 | — | — | 26,629 | 52 | 13,056 | $0.004188 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,940 | — | — | 21,039,588 | 237,272 | 13,162,798 | **$2.673714** |

Record round: 9,938 non-empty lists over 204,799 distinct BM25 pairs; 8,037 merge(s) → 1,963 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 826 values replaced, payload 57,107 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 12 |

Entity round: 1,963 units, 4371 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 1,963 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7720 | 0.8260 | 0.7981 | 0.9536 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7720** | **0.8260** | **0.7981** | 0.9536 | 0.9660 (483/500) | $2.673714 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 413, FP 122, FN 87, TN 3878. Reach: record round 0.9040 (452/500), entity round 0.8260 (413/500), combined 0.9660.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 584.1 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 100979 | 1963 | 0.7720 | 0.8260 | 0.7981 |
| title Jaccard >= 0.3 | 82743 | 2156 | 0.7609 | 0.7320 | 0.7462 |
| title Jaccard >= 0.5 | 52744 | 2950 | 0.7661 | 0.5240 | 0.6223 |
| title Jaccard >= 0.7 | 27228 | 4195 | 0.8750 | 0.2380 | 0.3742 |
| BM25 score >= 44.88 (accepted median) | 50495 | 3335 | 0.8235 | 0.5040 | 0.6253 |
| BM25 score >= 58.25 (accepted upper quartile) | 25246 | 4953 | 0.8551 | 0.2360 | 0.3699 |
| rank <= 5 | 34251 | 2406 | 0.8667 | 0.6760 | 0.7596 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 59234 | 2640 | 0.7798 | 0.6020 | 0.6795 |
| title Jaccard >= 0.5 and BM25 score >= median | 33831 | 4016 | 0.8273 | 0.3640 | 0.5056 |
