# Blueprint execution rounds — WDC Products

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007589): IDENTIFIES: a product listing is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by distinctive title tokens; a model code alone is decisive when it is long and contains digits, otherwise brand+model corroboration is needed. HARMLESS: word order, punctuation, quote/unit formatting, missing brand or description, generic words (kit, set, pack, with, for), translated generic terms, and reworded descriptions do not change identity. VARIANT: size, capacity, colour, pack count, edition, generation, model suffix/version, and numeric dimensions make a different entity. SAME MEANS: same brand and same model code (or same distinctive model token) with compatible variant attributes.

Corpus: 1,990 records (996 left × 994 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 3,547,267 | 128,731 | 1,842,785 | $0.582920 |
| DesignKeys | 1 | — | — | 25,227 | 55 | 13,568 | $0.003668 |
| Entity round | 567 | 567 | 0 | 601,848 | 2,869 | 145,280 | $0.133112 |
| **Total** | 2,559 | — | — | 4,200,742 | 132,509 | 2,002,273 | **$0.727289** |

Record round: 1,990 non-empty lists over 24,832 distinct BM25 pairs; 1,364 merge(s) → 626 clusters.

Entity-round gate: always — candidate coverage 0.9058 (threshold 0.8500), record-round unit density 0.3146; auto would keep the entity round.

DesignKeys evidence: 35 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 767 values replaced, payload 51,615 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `brand` | prefix | 4 |
| 2 | `title` | prefix | 6 |
| 3 | `title` | token | — |
| 4 | `description` | prefix | 8 |

Entity round: 626 units, 851 selective key(s) (dropped 0 above s=50), 567 non-empty candidate lists over 5,972 unit pairs; 100 unit merge(s) → 526 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.2851 | 0.6900 | 0.4035 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.2447 | 0.7440 | 0.3683 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8522 | 0.6920 | 0.7638 | 0.9524 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7074** | **0.8220** | **0.7604** | 0.9424 | 0.9680 (484/500) | $0.727289 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 411, FP 170, FN 89, TN 3830. Reach: record round 0.9540 (477/500), entity round 0.8660 (433/500), combined 0.9680.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (625 model-written, 1 deterministic fallback); anchored prompt full style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T04:29:37.612Z; wall time 161.5 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4590 | 626 | 0.8522 | 0.6920 | 0.7638 |
| selected by both directions | 4108 | 733 | 0.9345 | 0.5140 | 0.6632 |
| title Jaccard >= 0.3 | 3286 | 816 | 0.8274 | 0.3260 | 0.4677 |
| title Jaccard >= 0.5 | 2374 | 944 | 0.7500 | 0.0900 | 0.1607 |
| title Jaccard >= 0.7 | 2060 | 989 | 0.7273 | 0.0160 | 0.0313 |
| BM25 score >= 48.64 (accepted median) | 2296 | 1024 | 0.8356 | 0.1220 | 0.2129 |
| BM25 score >= 90.26 (accepted upper quartile) | 1148 | 1433 | 0.7500 | 0.0120 | 0.0236 |
| rank <= 5 | 3788 | 692 | 0.8738 | 0.5680 | 0.6885 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2420 | 937 | 0.7500 | 0.1020 | 0.1796 |
| title Jaccard >= 0.5 and BM25 score >= median | 1942 | 1074 | 0.8636 | 0.0380 | 0.0728 |
| selected by both directions or title Jaccard >= 0.5 | 4166 | 719 | 0.9078 | 0.5320 | 0.6709 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 150 | 526 | 0.7074 | 0.8220 | 0.7604 |
| shared keys >= 2 | 118 | 548 | 0.7416 | 0.7980 | 0.7688 |
| shared keys >= 3 | 31 | 602 | 0.8018 | 0.7200 | 0.7587 |
| blocker score >= 29.62 (accepted median) | 75 | 572 | 0.7525 | 0.7600 | 0.7562 |
| blocker score >= 37.47 (accepted upper quartile) | 39 | 596 | 0.7747 | 0.7220 | 0.7474 |
| title Jaccard >= 0.5 | 11 | 618 | 0.8093 | 0.6960 | 0.7484 |
| shared keys >= 2 or title Jaccard >= 0.5 | 121 | 546 | 0.7375 | 0.7980 | 0.7666 |
| shared keys >= 2 and title Jaccard >= 0.5 | 8 | 620 | 0.8150 | 0.6960 | 0.7508 |
