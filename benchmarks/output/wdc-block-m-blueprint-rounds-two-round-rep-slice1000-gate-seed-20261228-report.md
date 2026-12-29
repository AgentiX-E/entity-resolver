# Blueprint execution rounds — WDC Block medium

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007324): Two records refer to the same product when their brand and title agree on the same model identifier and their descriptions share the same distinctive model tokens, even if wording, punctuation, or minor spelling differs.

Corpus: 2,000 records (1,000 left × 1,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,985 | 1,985 | 0 | 2,821,649 | 108,188 | 1,167,941 | $0.541180 |
| DesignKeys | 1 | — | — | 25,462 | 55 | 128 | $0.007120 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 1,987 | — | — | 2,871,446 | 109,766 | 1,168,581 | **$0.555624** |

Record round: 1,985 non-empty lists over 25,313 distinct BM25 pairs; 1,258 merge(s) → 742 clusters.

Entity-round gate: auto — candidate coverage 0.7938 (threshold 0.8500), record-round unit density 0.3710; entity round skipped.

DesignKeys evidence: 43 merged-cluster pair(s) across 6 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 787 values replaced, payload 54,634 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round skipped by the gate: 742 units → 742 final clusters (the record-round partition stands).

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.9173 | 0.6880 | 0.7863 | 0.9584 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.9173** | **0.6880** | **0.7863** | 0.9584 | 0.9900 (495/500) | $0.555624 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 344, FP 31, FN 156, TN 3969. Reach: record round 0.9860 (493/500), entity round 0.8700 (435/500), combined 0.9900.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (727 model-written, 15 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T04:55:01.284Z; wall time 128.8 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4031 | 742 | 0.9173 | 0.6880 | 0.7863 |
| selected by both directions | 3586 | 865 | 0.9249 | 0.4680 | 0.6215 |
| title Jaccard >= 0.3 | 3720 | 800 | 0.9085 | 0.5760 | 0.7050 |
| title Jaccard >= 0.5 | 3168 | 888 | 0.9087 | 0.4180 | 0.5726 |
| title Jaccard >= 0.7 | 2448 | 1009 | 0.9434 | 0.2000 | 0.3300 |
| BM25 score >= 55.20 (accepted median) | 2018 | 1176 | 0.9479 | 0.1820 | 0.3054 |
| BM25 score >= 103.83 (accepted upper quartile) | 1012 | 1521 | 1.0000 | 0.0260 | 0.0507 |
| rank <= 5 | 3547 | 784 | 0.9299 | 0.6100 | 0.7367 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 3180 | 887 | 0.9091 | 0.4200 | 0.5746 |
| title Jaccard >= 0.5 and BM25 score >= median | 1899 | 1196 | 0.9342 | 0.1420 | 0.2465 |
| selected by both directions or title Jaccard >= 0.5 | 3814 | 804 | 0.9146 | 0.5780 | 0.7083 |
