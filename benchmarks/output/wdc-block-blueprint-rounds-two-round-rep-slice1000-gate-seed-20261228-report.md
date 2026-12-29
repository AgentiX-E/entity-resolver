# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001335): Two records refer to the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor punctuation, case, and formatting differences.

Corpus: 2,000 records (1,000 left × 1,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,973 | 1,973 | 0 | 3,029,931 | 118,637 | 457,833 | $0.782834 |
| DesignKeys | 1 | — | — | 25,158 | 55 | 12,928 | $0.003809 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 1,975 | — | — | 3,081,538 | 119,981 | 497,001 | **$0.787978** |

Record round: 1,973 non-empty lists over 26,558 distinct BM25 pairs; 1,182 merge(s) → 818 clusters.

Entity-round gate: auto — candidate coverage 0.7311 (threshold 0.8500), record-round unit density 0.4090; entity round skipped.

DesignKeys evidence: 40 merged-cluster pair(s) across 6 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 769 values replaced, payload 53,673 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 8 |

Entity round skipped by the gate: 818 units → 818 final clusters (the record-round partition stands).

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 167 | 0.4800 | 0.6000 | 0.5333 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 167 | 0.2368 | 0.9000 | 0.3750 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 167 | 0.8696 | 1.0000 | 0.9302 | 0.9820 | — | same run |
| **Blueprint two-round execution** | 167 | **0.8696** | **1.0000** | **0.9302** | 0.9820 | 1.0000 (20/20) | $0.787978 |

Evaluation: 167 official labelled pairs (20 positives; 4333 skipped outside the corpus); TP 20, FP 3, FN 0, TN 144. Reach: record round 0.9000 (18/20), entity round 1.0000 (20/20), combined 1.0000.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (791 model-written, 27 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T03:29:42.026Z; wall time 132.6 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4704 | 818 | 0.8696 | 1.0000 | 0.9302 |
| selected by both directions | 4078 | 959 | 0.9333 | 0.7000 | 0.8000 |
| title Jaccard >= 0.3 | 3754 | 945 | 0.8500 | 0.8500 | 0.8500 |
| title Jaccard >= 0.5 | 2343 | 1222 | 0.7857 | 0.5500 | 0.6471 |
| title Jaccard >= 0.7 | 1155 | 1571 | 1.0000 | 0.1000 | 0.1818 |
| BM25 score >= 42.28 (accepted median) | 2352 | 1221 | 0.8824 | 0.7500 | 0.8108 |
| BM25 score >= 54.75 (accepted upper quartile) | 1181 | 1541 | 1.0000 | 0.4000 | 0.5714 |
| rank <= 5 | 3658 | 855 | 0.9000 | 0.9000 | 0.9000 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2645 | 1131 | 0.8421 | 0.8000 | 0.8205 |
| title Jaccard >= 0.5 and BM25 score >= median | 1559 | 1434 | 0.8000 | 0.4000 | 0.5333 |
| selected by both directions or title Jaccard >= 0.5 | 4239 | 907 | 0.8421 | 0.8000 | 0.8205 |
