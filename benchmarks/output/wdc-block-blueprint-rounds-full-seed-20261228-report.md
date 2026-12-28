# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001392): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, with brand and description corroborating rather than contradicting.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 16,482,863 | 218,112 | 6,626,127 | $3.037025 |
| DesignKeys | 1 | — | — | 26,601 | 52 | 13,056 | $0.004180 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 16,535,913 | 219,590 | 6,665,423 | **$3.042597** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,076 merge(s) → 1,924 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 824 values replaced, payload 56,903 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 12 |

Entity round: 1,924 units, 4350 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 1,924 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7726 | 0.8360 | 0.8031 | 0.9544 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7726** | **0.8360** | **0.8031** | 0.9544 | 0.9560 (478/500) | $3.042597 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 418, FP 123, FN 82, TN 3877. Reach: record round 0.8380 (419/500), entity round 0.8360 (418/500), combined 0.9560.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt full style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 536.9 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 92496 | 1924 | 0.7726 | 0.8360 | 0.8031 |
| selected by both directions | 86016 | 2231 | 0.8847 | 0.7060 | 0.7853 |
| title Jaccard >= 0.3 | 77657 | 2128 | 0.7646 | 0.7340 | 0.7490 |
| title Jaccard >= 0.5 | 50796 | 2937 | 0.7622 | 0.5320 | 0.6266 |
| title Jaccard >= 0.7 | 26669 | 4199 | 0.8623 | 0.2380 | 0.3730 |
| BM25 score >= 46.17 (accepted median) | 46248 | 3444 | 0.8237 | 0.4860 | 0.6113 |
| BM25 score >= 60.48 (accepted upper quartile) | 23124 | 5139 | 0.8537 | 0.2100 | 0.3371 |
| rank <= 5 | 34884 | 2334 | 0.8607 | 0.6920 | 0.7672 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 56522 | 2647 | 0.7704 | 0.6040 | 0.6771 |
| title Jaccard >= 0.5 and BM25 score >= median | 31327 | 4117 | 0.8213 | 0.3400 | 0.4809 |
| selected by both directions or title Jaccard >= 0.5 | 88484 | 2068 | 0.7946 | 0.7660 | 0.7800 |
