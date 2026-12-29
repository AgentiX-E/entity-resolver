# Blueprint execution rounds — WDC Products 50cc

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007961): Two records describe the same product when their brand and title agree on the same model or product line, or when their titles share a distinctive model code and their descriptions corroborate the same product attributes.

Corpus: 1,990 records (993 left × 997 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 3,072,875 | 116,880 | 1,331,895 | $0.573857 |
| DesignKeys | 1 | — | — | 24,947 | 50 | 128 | $0.006974 |
| Entity round | 571 | 571 | 0 | 485,152 | 2,879 | 0 | $0.137052 |
| **Total** | 2,563 | — | — | 3,610,278 | 120,868 | 1,332,535 | **$0.725844** |

Record round: 1,990 non-empty lists over 25,777 distinct BM25 pairs; 1,352 merge(s) → 638 clusters.

Entity-round gate: always — unit density 0.3206 (threshold 0.2500), auto would keep the entity round.

DesignKeys evidence: 30 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 747 values replaced, payload 52,524 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 4 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | digits | — |

Entity round: 638 units, 806 selective key(s) (dropped 0 above s=50), 571 non-empty candidate lists over 6,688 unit pairs; 91 unit merge(s) → 547 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.3870 | 0.5960 | 0.4693 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3324 | 0.6840 | 0.4474 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.9103 | 0.6900 | 0.7850 | 0.9580 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7981** | **0.8220** | **0.8099** | 0.9571 | 0.9780 (489/500) | $0.725844 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 411, FP 104, FN 89, TN 3896. Reach: record round 0.9640 (482/500), entity round 0.8700 (435/500), combined 0.9780.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (638 model-written, 0 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T03:19:46.947Z; wall time 158.6 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4487 | 638 | 0.9103 | 0.6900 | 0.7850 |
| selected by both directions | 4082 | 737 | 0.9414 | 0.5140 | 0.6649 |
| title Jaccard >= 0.3 | 3405 | 796 | 0.8884 | 0.3820 | 0.5343 |
| title Jaccard >= 0.5 | 2647 | 909 | 0.9239 | 0.1700 | 0.2872 |
| title Jaccard >= 0.7 | 2199 | 970 | 0.9667 | 0.0580 | 0.1094 |
| BM25 score >= 51.54 (accepted median) | 2244 | 1069 | 0.8929 | 0.1500 | 0.2568 |
| BM25 score >= 96.56 (accepted upper quartile) | 1122 | 1458 | 1.0000 | 0.0220 | 0.0431 |
| rank <= 5 | 3916 | 680 | 0.9102 | 0.6080 | 0.7290 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2683 | 904 | 0.9278 | 0.1800 | 0.3015 |
| title Jaccard >= 0.5 and BM25 score >= median | 1974 | 1110 | 0.8974 | 0.0700 | 0.1299 |
| selected by both directions or title Jaccard >= 0.5 | 4139 | 723 | 0.9301 | 0.5320 | 0.6768 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 148 | 547 | 0.7981 | 0.8220 | 0.8099 |
| shared keys >= 2 | 123 | 563 | 0.8268 | 0.8020 | 0.8142 |
| shared keys >= 3 | 20 | 626 | 0.8892 | 0.7060 | 0.7871 |
| blocker score >= 32.04 (accepted median) | 74 | 594 | 0.8378 | 0.7540 | 0.7937 |
| blocker score >= 39.62 (accepted upper quartile) | 37 | 615 | 0.8592 | 0.7200 | 0.7835 |
| title Jaccard >= 0.5 | 24 | 624 | 0.8812 | 0.7120 | 0.7876 |
| shared keys >= 2 or title Jaccard >= 0.5 | 126 | 561 | 0.8171 | 0.8040 | 0.8105 |
| shared keys >= 2 and title Jaccard >= 0.5 | 21 | 626 | 0.8942 | 0.7100 | 0.7915 |
