# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001229): Two records refer to the same product when their titles share a distinctive model or brand token and their brand, description, or numeric identifiers agree closely enough to rule out a coincidental lexical overlap.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,792,357 | 212,754 | 5,137,204 | $2.936641 |
| DesignKeys | 1 | — | — | 27,197 | 52 | 13,184 | $0.004315 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 14,846,511 | 213,813 | 5,177,140 | **$2.942185** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,032 merge(s) → 1,968 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 823 values replaced, payload 56,631 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 1,968 units, 4306 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 1,968 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7801 | 0.8300 | 0.8043 | 0.9551 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7801** | **0.8300** | **0.8043** | 0.9551 | 0.9500 (475/500) | $2.942185 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 415, FP 117, FN 85, TN 3883. Reach: record round 0.8380 (419/500), entity round 0.8300 (415/500), combined 0.9500.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 581.5 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 89829 | 1968 | 0.7801 | 0.8300 | 0.8043 |
| title Jaccard >= 0.3 | 75439 | 2174 | 0.7707 | 0.7260 | 0.7477 |
| title Jaccard >= 0.5 | 49402 | 2968 | 0.7706 | 0.5240 | 0.6238 |
| title Jaccard >= 0.7 | 26119 | 4208 | 0.8939 | 0.2360 | 0.3734 |
| BM25 score >= 46.30 (accepted median) | 44922 | 3479 | 0.8421 | 0.4800 | 0.6115 |
| BM25 score >= 60.45 (accepted upper quartile) | 22458 | 5143 | 0.8640 | 0.2160 | 0.3456 |
| rank <= 5 | 34311 | 2369 | 0.8543 | 0.6800 | 0.7572 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 54886 | 2677 | 0.7792 | 0.6000 | 0.6780 |
| title Jaccard >= 0.5 and BM25 score >= median | 30520 | 4142 | 0.8376 | 0.3300 | 0.4735 |
