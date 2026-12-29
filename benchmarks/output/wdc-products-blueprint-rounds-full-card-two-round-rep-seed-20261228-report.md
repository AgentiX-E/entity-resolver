# Blueprint execution rounds — WDC Products

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007366): IDENTIFIES: a product listing is identified by its brand plus the model code embedded in the title (alphanumeric tokens with digits, e.g. letter-digit-letter patterns, hyphenated SKUs, or long numeric strings); a shared brand alone is not decisive, and a shared model code is decisive even when the brand field is missing. HARMLESS: word order, punctuation, quote style, capitalization, missing brand or description, reworded descriptions, and generic words such as size or colour adjectives. VARIANT: differing model suffixes, capacity or size numbers, pack counts, colour or edition words, and generation or version digits make a different entity. SAME MEANS: same brand and same model code, with only formatting or descriptive wording differing.

Corpus: 1,990 records (996 left × 994 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,990 | 1,990 | 0 | 3,539,307 | 120,792 | 1,840,070 | $0.578041 |
| DesignKeys | 1 | — | — | 24,290 | 52 | 13,184 | $0.003501 |
| Entity round | 595 | 595 | 0 | 632,523 | 2,995 | 152,448 | $0.139947 |
| **Total** | 2,587 | — | — | 4,221,755 | 124,672 | 2,006,342 | **$0.728855** |

Record round: 1,990 non-empty lists over 24,832 distinct BM25 pairs; 1,334 merge(s) → 656 clusters.

Entity-round gate: auto — unit density 0.3296 (threshold 0.2500), entity round kept.

DesignKeys evidence: 33 merged-cluster pair(s) across 5 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 759 values replaced, payload 51,277 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 656 units, 972 selective key(s) (dropped 0 above s=50), 595 non-empty candidate lists over 6,404 unit pairs; 101 unit merge(s) → 555 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.2851 | 0.6900 | 0.4035 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.2447 | 0.7440 | 0.3683 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8822 | 0.6440 | 0.7445 | 0.9509 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7816** | **0.7800** | **0.7808** | 0.9513 | 0.9700 (485/500) | $0.728855 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 390, FP 109, FN 110, TN 3891. Reach: record round 0.9540 (477/500), entity round 0.8400 (420/500), combined 0.9700.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (656 model-written, 0 deterministic fallback); anchored prompt full style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T03:21:40.354Z; wall time 167.5 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4363 | 656 | 0.8822 | 0.6440 | 0.7445 |
| selected by both directions | 3912 | 753 | 0.9300 | 0.4780 | 0.6314 |
| title Jaccard >= 0.3 | 3195 | 827 | 0.8370 | 0.3080 | 0.4503 |
| title Jaccard >= 0.5 | 2341 | 948 | 0.7818 | 0.0860 | 0.1550 |
| title Jaccard >= 0.7 | 2055 | 989 | 0.7273 | 0.0160 | 0.0313 |
| BM25 score >= 50.85 (accepted median) | 2183 | 1050 | 0.8387 | 0.1040 | 0.1851 |
| BM25 score >= 96.17 (accepted upper quartile) | 1091 | 1460 | 0.7143 | 0.0100 | 0.0197 |
| rank <= 5 | 3645 | 717 | 0.8946 | 0.5260 | 0.6625 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2383 | 942 | 0.7705 | 0.0940 | 0.1676 |
| title Jaccard >= 0.5 and BM25 score >= median | 1871 | 1094 | 0.8824 | 0.0300 | 0.0580 |
| selected by both directions or title Jaccard >= 0.5 | 3983 | 737 | 0.8989 | 0.4980 | 0.6409 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 137 | 555 | 0.7816 | 0.7800 | 0.7808 |
| shared keys >= 2 | 80 | 597 | 0.8250 | 0.7260 | 0.7723 |
| shared keys >= 3 | 14 | 644 | 0.8800 | 0.6600 | 0.7543 |
| blocker score >= 31.40 (accepted median) | 69 | 602 | 0.8032 | 0.7100 | 0.7537 |
| blocker score >= 38.86 (accepted upper quartile) | 35 | 627 | 0.8146 | 0.6680 | 0.7341 |
| title Jaccard >= 0.5 | 16 | 644 | 0.8542 | 0.6560 | 0.7421 |
| shared keys >= 2 or title Jaccard >= 0.5 | 84 | 594 | 0.8239 | 0.7300 | 0.7741 |
| shared keys >= 2 and title Jaccard >= 0.5 | 12 | 647 | 0.8556 | 0.6520 | 0.7401 |
