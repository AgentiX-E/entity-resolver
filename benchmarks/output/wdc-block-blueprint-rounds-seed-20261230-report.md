# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007994): Two records describe the same product when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,772,585 | 213,837 | 5,128,511 | $2.933751 |
| DesignKeys | 1 | — | — | 27,175 | 55 | 128 | $0.007600 |
| Entity round | 1,261 | 1,261 | 0 | 1,041,696 | 6,503 | 132,474 | $0.261023 |
| **Total** | 11,149 | — | — | 15,868,518 | 221,695 | 5,261,625 | **$3.210367** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,032 merge(s) → 1,968 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 819 values replaced, payload 56,407 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 1,968 units, 4306 selective key(s) (dropped 0 above s=50), 1,261 non-empty candidate lists over 14,461 unit pairs; 215 unit merge(s) → 1,753 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| **Blueprint two-round execution** | 4,500 | **0.6159** | **0.8980** | **0.7307** | 0.9264 | 0.9700 (485/500) | $3.210367 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 449, FP 280, FN 51, TN 3720. Reach: record round 0.8380 (419/500), entity round 0.9160 (458/500), combined 0.9700.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 793.3 s.
