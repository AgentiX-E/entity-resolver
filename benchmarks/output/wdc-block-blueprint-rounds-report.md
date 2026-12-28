# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001415): Two records describe the same product when their titles and/or descriptions agree on the same distinctive model code, brand token, and product-name wording, with brand and description corroborating rather than contradicting.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,802,243 | 202,123 | 5,141,941 | $2.933751 |
| DesignKeys | 1 | — | — | 26,632 | 52 | 0 | $0.007479 |
| Entity round | 1,399 | 1,399 | 0 | 1,222,739 | 7,231 | 143,872 | $0.309148 |
| **Total** | 11,287 | — | — | 16,078,063 | 210,886 | 5,312,053 | **$3.251792** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,932 merge(s) → 2,068 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 818 values replaced, payload 56,889 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 8 |

Entity round: 2,068 units, 4291 selective key(s) (dropped 0 above s=50), 1,399 non-empty candidate lists over 17,485 unit pairs; 257 unit merge(s) → 1,811 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| **Blueprint two-round execution** | 4,500 | **0.6478** | **0.8680** | **0.7419** | 0.9329 | 0.9660 (483/500) | $3.251792 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 434, FP 236, FN 66, TN 3764. Reach: record round 0.8380 (419/500), entity round 0.8940 (447/500), combined 0.9660.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; the entity-round tie-break substitutes token Jaccard for the record-round blocker score; the token budget stopped early: no; wall time 552.8 s.
