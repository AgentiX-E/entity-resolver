# Blueprint execution rounds — WDC Products

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007612): IDENTIFIES: a product is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by the title's distinctive model/series token; brand alone is not decisive, model code plus brand is. HARMLESS: word order, punctuation, quote/unit formatting, missing brand or description, generic words (series, kit, pack, with, for), reworded descriptions, and translated generic terms. VARIANT: capacity/size (pp, ZT, W, hp, inch), pack count, colour, edition, generation, model suffix/version letters, and numeric ranges make a different entity. SAME MEANS: same brand and same model/series code with matching variant attributes.

Corpus: 1,990 records (996 left × 994 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 3,539,307 | 129,205 | 1,840,070 | $0.581574 |
| DesignKeys | 1 | — | — | 25,247 | 55 | 13,440 | $0.003705 |
| Entity round | 584 | 584 | 0 | 619,189 | 2,948 | 149,632 | $0.136904 |
| **Total** | 2,576 | — | — | 4,209,894 | 133,282 | 2,003,782 | **$0.729796** |

Record round: 1,990 non-empty lists over 24,832 distinct BM25 pairs; 1,349 merge(s) → 641 clusters.

Entity-round gate: auto — candidate coverage 0.9111 (threshold 0.8500), record-round unit density 0.3221; entity round kept.

DesignKeys evidence: 35 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 770 values replaced, payload 52,020 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `brand` | prefix | 4 |
| 2 | `title` | prefix | 6 |
| 3 | `title` | token | — |
| 4 | `description` | prefix | 8 |

Entity round: 641 units, 851 selective key(s) (dropped 0 above s=50), 584 non-empty candidate lists over 6,256 unit pairs; 103 unit merge(s) → 538 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.2851 | 0.6900 | 0.4035 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.2447 | 0.7440 | 0.3683 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8672 | 0.6660 | 0.7534 | 0.9516 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7345** | **0.8080** | **0.7695** | 0.9462 | 0.9700 (485/500) | $0.729796 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 404, FP 146, FN 96, TN 3854. Reach: record round 0.9540 (477/500), entity round 0.8560 (428/500), combined 0.9700.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (640 model-written, 1 deterministic fallback); anchored prompt full style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T03:29:35.804Z; wall time 176.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4490 | 641 | 0.8672 | 0.6660 | 0.7534 |
| selected by both directions | 4012 | 746 | 0.9278 | 0.4880 | 0.6396 |
| title Jaccard >= 0.3 | 3252 | 821 | 0.8281 | 0.3180 | 0.4595 |
| title Jaccard >= 0.5 | 2354 | 946 | 0.7414 | 0.0860 | 0.1541 |
| title Jaccard >= 0.7 | 2056 | 989 | 0.7273 | 0.0160 | 0.0313 |
| BM25 score >= 49.73 (accepted median) | 2246 | 1036 | 0.8529 | 0.1160 | 0.2042 |
| BM25 score >= 92.72 (accepted upper quartile) | 1124 | 1444 | 0.8333 | 0.0100 | 0.0198 |
| rank <= 5 | 3723 | 704 | 0.8782 | 0.5480 | 0.6749 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2394 | 941 | 0.7500 | 0.0960 | 0.1702 |
| title Jaccard >= 0.5 and BM25 score >= median | 1914 | 1082 | 0.8571 | 0.0360 | 0.0691 |
| selected by both directions or title Jaccard >= 0.5 | 4082 | 730 | 0.9011 | 0.5100 | 0.6513 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 147 | 538 | 0.7345 | 0.8080 | 0.7695 |
| shared keys >= 2 | 110 | 564 | 0.7659 | 0.7720 | 0.7689 |
| shared keys >= 3 | 28 | 620 | 0.8180 | 0.6920 | 0.7497 |
| blocker score >= 29.37 (accepted median) | 74 | 585 | 0.7505 | 0.7340 | 0.7422 |
| blocker score >= 36.47 (accepted upper quartile) | 37 | 609 | 0.7670 | 0.6980 | 0.7309 |
| title Jaccard >= 0.5 | 19 | 628 | 0.8067 | 0.6760 | 0.7356 |
| shared keys >= 2 or title Jaccard >= 0.5 | 116 | 560 | 0.7573 | 0.7740 | 0.7656 |
| shared keys >= 2 and title Jaccard >= 0.5 | 13 | 632 | 0.8180 | 0.6740 | 0.7390 |
