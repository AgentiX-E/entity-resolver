# Blueprint execution rounds — WDC Products multi-class

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007783): Two records refer to the same entity when their brand and title/description share the same distinctive product identifiers (model codes, numeric SKUs, and brand tokens) with high lexical agreement, not merely similar generic wording.

Corpus: 1,000 records (500 left × 500 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,000 | 1,000 | 0 | 1,536,277 | 58,686 | 126,464 | $0.422937 |
| DesignKeys | 1 | — | — | 22,887 | 50 | 128 | $0.006397 |
| Entity round | 486 | 486 | 0 | 370,120 | 2,438 | 7,296 | $0.102819 |
| **Total** | 1,488 | — | — | 1,956,148 | 62,104 | 134,400 | **$0.539936** |

Record round: 1,000 non-empty lists over 12,802 distinct BM25 pairs; 477 merge(s) → 523 clusters.

Entity-round gate: always — candidate coverage 0.9293 (threshold 0.8500), record-round unit density 0.5230; auto would keep the entity round.

DesignKeys evidence: 28 merged-cluster pair(s) across 4 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 724 values replaced, payload 47,992 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 4 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | digits | — |

Entity round: 523 units, 662 selective key(s) (dropped 0 above s=50), 486 non-empty candidate lists over 4,676 unit pairs; 32 unit merge(s) → 491 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.9157 | 0.7820 | 0.8436 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.9696 | 0.5740 | 0.7211 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.9976 | 0.8420 | 0.9132 | 0.9822 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.9977** | **0.8840** | **0.9374** | 0.9869 | 0.9840 (492/500) | $0.539936 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 442, FP 1, FN 58, TN 3999. Reach: record round 0.9800 (490/500), entity round 0.9280 (464/500), combined 0.9840.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (523 model-written, 0 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T04:29:54.831Z; wall time 93.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 915 | 523 | 0.9976 | 0.8420 | 0.9132 |
| selected by both directions | 772 | 625 | 1.0000 | 0.7040 | 0.8263 |
| title Jaccard >= 0.3 | 421 | 778 | 0.9946 | 0.3680 | 0.5372 |
| title Jaccard >= 0.5 | 122 | 937 | 0.9792 | 0.0940 | 0.1715 |
| title Jaccard >= 0.7 | 24 | 987 | 0.8889 | 0.0160 | 0.0314 |
| BM25 score >= 33.20 (accepted median) | 459 | 756 | 0.9952 | 0.4160 | 0.5867 |
| BM25 score >= 42.75 (accepted upper quartile) | 229 | 877 | 0.9903 | 0.2040 | 0.3383 |
| rank <= 5 | 786 | 565 | 0.9974 | 0.7680 | 0.8678 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 286 | 848 | 0.9920 | 0.2480 | 0.3968 |
| title Jaccard >= 0.5 and BM25 score >= median | 100 | 950 | 0.9737 | 0.0740 | 0.1375 |
| selected by both directions or title Jaccard >= 0.5 | 780 | 617 | 0.9972 | 0.7100 | 0.8294 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 38 | 491 | 0.9977 | 0.8840 | 0.9374 |
| shared keys >= 2 | 33 | 495 | 0.9977 | 0.8800 | 0.9352 |
| shared keys >= 3 | 11 | 513 | 0.9977 | 0.8520 | 0.9191 |
| blocker score >= 32.03 (accepted median) | 19 | 506 | 0.9977 | 0.8600 | 0.9237 |
| blocker score >= 38.72 (accepted upper quartile) | 10 | 513 | 0.9976 | 0.8460 | 0.9156 |
| title Jaccard >= 0.5 | 6 | 518 | 0.9976 | 0.8440 | 0.9144 |
| shared keys >= 2 or title Jaccard >= 0.5 | 34 | 494 | 0.9977 | 0.8800 | 0.9352 |
| shared keys >= 2 and title Jaccard >= 0.5 | 5 | 519 | 0.9976 | 0.8440 | 0.9144 |
