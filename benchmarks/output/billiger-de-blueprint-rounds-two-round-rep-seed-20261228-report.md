# Blueprint execution rounds — Billiger.de Products (de, 80cc/050un)

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.009473): Two records describe the same entity when their brand and title agree closely on normalized tokens and their description shares the same distinctive lexical content, with numeric identifiers consistent where present.

Corpus: 1,981 records (994 left × 987 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,981 | 1,981 | 0 | 3,811,695 | 138,214 | 1,695,656 | $0.698019 |
| DesignKeys | 1 | — | — | 33,934 | 52 | 128 | $0.009491 |
| Entity round | 785 | 785 | 0 | 615,830 | 4,217 | 0 | $0.174204 |
| **Total** | 2,768 | — | — | 4,494,328 | 143,433 | 1,696,296 | **$0.891187** |

Record round: 1,981 non-empty lists over 24,600 distinct BM25 pairs; 1,150 merge(s) → 831 clusters.

Entity-round gate: always — candidate coverage 0.9446 (threshold 0.8500), record-round unit density 0.4195; auto would keep the entity round.

DesignKeys evidence: 41 merged-cluster pair(s) across 6 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 1,078 values replaced, payload 71,451 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `brand` | prefix | 4 |
| 2 | `title` | prefix | 6 |
| 3 | `title` | token | — |
| 4 | `description` | prefix | 8 |

Entity round: 831 units, 1306 selective key(s) (dropped 0 above s=50), 785 non-empty candidate lists over 6,638 unit pairs; 319 unit merge(s) → 512 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,427 | 0.1821 | 0.5988 | 0.2792 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,427 | 0.1583 | 0.8968 | 0.2690 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,427 | 0.6461 | 0.3392 | 0.4449 | 0.9352 | — | same run |
| **Blueprint two-round execution** | 4,427 | **0.3520** | **0.7788** | **0.4848** | 0.8733 | 0.9823 (333/339) | $0.891187 |

Evaluation: 4,427 official labelled pairs (339 positives; 0 skipped outside the corpus); TP 264, FP 486, FN 75, TN 3602. Reach: record round 0.9735 (330/339), entity round 0.9174 (311/339), combined 0.9823.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (831 model-written, 0 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T07:07:39.813Z; wall time 225.6 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 3042 | 831 | 0.6461 | 0.3392 | 0.4449 |
| selected by both directions | 2710 | 910 | 0.5600 | 0.1652 | 0.2551 |
| title Jaccard >= 0.3 | 2764 | 886 | 0.5328 | 0.1917 | 0.2820 |
| title Jaccard >= 0.5 | 2542 | 920 | 0.4483 | 0.1150 | 0.1831 |
| title Jaccard >= 0.7 | 2384 | 948 | 0.3333 | 0.0560 | 0.0960 |
| BM25 score >= 122.76 (accepted median) | 1528 | 1317 | 0.2121 | 0.0206 | 0.0376 |
| BM25 score >= 143.25 (accepted upper quartile) | 762 | 1626 | 0.2222 | 0.0059 | 0.0115 |
| rank <= 5 | 2773 | 868 | 0.5827 | 0.2389 | 0.3389 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2542 | 920 | 0.4483 | 0.1150 | 0.1831 |
| title Jaccard >= 0.5 and BM25 score >= median | 1476 | 1321 | 0.2069 | 0.0177 | 0.0326 |
| selected by both directions or title Jaccard >= 0.5 | 2824 | 882 | 0.5840 | 0.2153 | 0.3147 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 592 | 512 | 0.3520 | 0.7788 | 0.4848 |
| shared keys >= 2 | 460 | 577 | 0.3610 | 0.6667 | 0.4684 |
| shared keys >= 3 | 357 | 628 | 0.3872 | 0.5723 | 0.4619 |
| blocker score >= 41.34 (accepted median) | 296 | 660 | 0.3729 | 0.5280 | 0.4371 |
| blocker score >= 62.42 (accepted upper quartile) | 148 | 746 | 0.3970 | 0.3923 | 0.3947 |
| title Jaccard >= 0.5 | 124 | 752 | 0.4463 | 0.4041 | 0.4241 |
| shared keys >= 2 or title Jaccard >= 0.5 | 473 | 569 | 0.3505 | 0.6844 | 0.4635 |
| shared keys >= 2 and title Jaccard >= 0.5 | 111 | 760 | 0.4637 | 0.3953 | 0.4268 |
