# Blueprint execution rounds — WDC Products 20cc

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.006920): Two records describe the same entity when their brand and title agree on the same normalized product identity, or when their titles share a long distinctive token sequence and their descriptions corroborate the same model or specification.

Corpus: 1,990 records (997 left × 993 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 3,139,890 | 117,691 | 1,357,855 | $0.586420 |
| DesignKeys | 1 | — | — | 23,313 | 49 | 128 | $0.006516 |
| Entity round | 599 | 599 | 0 | 540,844 | 3,011 | 48,256 | $0.140540 |
| **Total** | 2,591 | — | — | 3,727,976 | 121,581 | 1,406,751 | **$0.740396** |

Record round: 1,990 non-empty lists over 26,349 distinct BM25 pairs; 1,331 merge(s) → 659 clusters.

Entity-round gate: always — unit density 0.3312 (threshold 0.2500), auto would keep the entity round.

DesignKeys evidence: 27 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 697 values replaced, payload 48,752 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 4 |
| 2 | `title` | token | — |
| 3 | `brand` | value | — |
| 4 | `description` | prefix | 8 |

Entity round: 659 units, 855 selective key(s) (dropped 0 above s=50), 599 non-empty candidate lists over 7,770 unit pairs; 87 unit merge(s) → 572 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4380 | 0.6000 | 0.5063 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3449 | 0.7580 | 0.4740 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.9405 | 0.6640 | 0.7784 | 0.9580 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8408** | **0.7920** | **0.8157** | 0.9602 | 0.9780 (489/500) | $0.740396 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 396, FP 75, FN 104, TN 3925. Reach: record round 0.9440 (472/500), entity round 0.8560 (428/500), combined 0.9780.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (659 model-written, 0 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T03:19:45.426Z; wall time 173.8 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4306 | 659 | 0.9405 | 0.6640 | 0.7784 |
| selected by both directions | 3956 | 745 | 0.9806 | 0.5060 | 0.6675 |
| title Jaccard >= 0.3 | 3608 | 765 | 0.9461 | 0.4560 | 0.6154 |
| title Jaccard >= 0.5 | 2712 | 898 | 0.9804 | 0.2000 | 0.3322 |
| title Jaccard >= 0.7 | 2268 | 963 | 1.0000 | 0.0740 | 0.1378 |
| BM25 score >= 52.36 (accepted median) | 2156 | 1083 | 0.9683 | 0.1220 | 0.2167 |
| BM25 score >= 91.35 (accepted upper quartile) | 1078 | 1467 | 1.0000 | 0.0120 | 0.0237 |
| rank <= 5 | 3934 | 690 | 0.9557 | 0.6040 | 0.7402 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2732 | 895 | 0.9810 | 0.2060 | 0.3405 |
| title Jaccard >= 0.5 and BM25 score >= median | 1912 | 1115 | 0.9677 | 0.0600 | 0.1130 |
| selected by both directions or title Jaccard >= 0.5 | 4028 | 728 | 0.9745 | 0.5360 | 0.6916 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 139 | 572 | 0.8408 | 0.7920 | 0.8157 |
| shared keys >= 2 | 112 | 590 | 0.8489 | 0.7640 | 0.8042 |
| shared keys >= 3 | 25 | 642 | 0.9072 | 0.6840 | 0.7799 |
| blocker score >= 27.58 (accepted median) | 70 | 611 | 0.8538 | 0.7240 | 0.7835 |
| blocker score >= 37.33 (accepted upper quartile) | 36 | 632 | 0.8625 | 0.6900 | 0.7667 |
| title Jaccard >= 0.5 | 24 | 644 | 0.9218 | 0.6840 | 0.7853 |
| shared keys >= 2 or title Jaccard >= 0.5 | 113 | 589 | 0.8492 | 0.7660 | 0.8055 |
| shared keys >= 2 and title Jaccard >= 0.5 | 23 | 645 | 0.9216 | 0.6820 | 0.7839 |
