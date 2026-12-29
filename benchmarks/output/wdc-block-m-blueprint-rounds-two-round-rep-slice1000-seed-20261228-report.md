# Blueprint execution rounds — WDC Block medium

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001109): Two records refer to the same product when their brand, title, and description agree on the same normalized product identity, allowing for minor spelling, punctuation, and formatting variation.

Corpus: 2,000 records (1,000 left × 1,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,985 | 1,985 | 0 | 2,811,724 | 110,461 | 1,163,566 | $0.540458 |
| DesignKeys | 1 | — | — | 25,352 | 55 | 12,544 | $0.003961 |
| Entity round | 593 | 593 | 0 | 373,493 | 3,009 | 70,528 | $0.088069 |
| **Total** | 2,580 | — | — | 3,234,904 | 114,457 | 1,270,830 | **$0.633596** |

Record round: 1,985 non-empty lists over 25,313 distinct BM25 pairs; 1,264 merge(s) → 736 clusters.

Entity-round gate: always — candidate coverage 0.8057 (threshold 0.8500), record-round unit density 0.3680; auto would skip the entity round.

DesignKeys evidence: 43 merged-cluster pair(s) across 6 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 773 values replaced, payload 54,249 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 8 |

Entity round: 736 units, 1273 selective key(s) (dropped 0 above s=50), 593 non-empty candidate lists over 4,822 unit pairs; 89 unit merge(s) → 647 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8969 | 0.6960 | 0.7838 | 0.9573 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7704** | **0.8120** | **0.7907** | 0.9522 | 0.9900 (495/500) | $0.633596 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 406, FP 121, FN 94, TN 3879. Reach: record round 0.9860 (493/500), entity round 0.8740 (437/500), combined 0.9900.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (721 model-written, 15 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T05:34:34.366Z; wall time 158.4 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4052 | 736 | 0.8969 | 0.6960 | 0.7838 |
| selected by both directions | 3562 | 870 | 0.9237 | 0.4600 | 0.6142 |
| title Jaccard >= 0.3 | 3722 | 795 | 0.8845 | 0.5820 | 0.7021 |
| title Jaccard >= 0.5 | 3178 | 886 | 0.8936 | 0.4200 | 0.5714 |
| title Jaccard >= 0.7 | 2460 | 1009 | 0.9439 | 0.2020 | 0.3328 |
| BM25 score >= 55.20 (accepted median) | 2031 | 1174 | 0.9388 | 0.1840 | 0.3077 |
| BM25 score >= 103.83 (accepted upper quartile) | 1020 | 1520 | 1.0000 | 0.0280 | 0.0545 |
| rank <= 5 | 3540 | 776 | 0.9035 | 0.6180 | 0.7340 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 3194 | 885 | 0.8941 | 0.4220 | 0.5734 |
| title Jaccard >= 0.5 and BM25 score >= median | 1902 | 1197 | 0.9324 | 0.1380 | 0.2404 |
| selected by both directions or title Jaccard >= 0.5 | 3802 | 805 | 0.9025 | 0.5740 | 0.7017 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 149 | 647 | 0.7704 | 0.8120 | 0.7907 |
| shared keys >= 2 | 122 | 663 | 0.7837 | 0.7900 | 0.7869 |
| shared keys >= 3 | 24 | 721 | 0.8599 | 0.7120 | 0.7790 |
| blocker score >= 38.96 (accepted median) | 76 | 685 | 0.8137 | 0.7600 | 0.7859 |
| blocker score >= 47.08 (accepted upper quartile) | 39 | 708 | 0.8261 | 0.7220 | 0.7705 |
| title Jaccard >= 0.5 | 73 | 692 | 0.7927 | 0.7420 | 0.7665 |
| shared keys >= 2 or title Jaccard >= 0.5 | 126 | 660 | 0.7765 | 0.7920 | 0.7842 |
| shared keys >= 2 and title Jaccard >= 0.5 | 69 | 695 | 0.8009 | 0.7400 | 0.7692 |
