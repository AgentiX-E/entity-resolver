# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.002724): IDENTIFIES: brand (synthetic code), title (synthetic product name), description (synthetic details). HARMLESS: word order in title/description, punctuation, missing description, generic words like 'amsf' (and), 'ml' (with), 'r' (at). VARIANT: model suffixes, capacity numbers, version numbers, 'Zhrxq' (model) vs 'Gurz' (type) vs 'Okvzoxsmvt' (type), 'Afrknmtn Arlu' (generic description). SAME MEANS: records with the same synthetic brand and title are the same product.

Corpus: 2,000 records (1,000 left × 1,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider zhipu/glm-4.7-flashx.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,973 | 1,973 | 0 | 3,413,818 | 39,421 | 0 | $0.345324 |
| DesignKeys | 1 | — | — | 25,145 | 70 | 0 | $0.002521 |
| Entity round | 138 | 138 | 0 | 95,658 | 1,408 | 0 | $0.009707 |
| **Total** | 2,113 | — | — | 3,561,422 | 41,338 | 0 | **$0.360276** |

Record round: 1,973 non-empty lists over 26,558 distinct BM25 pairs; 1,713 merge(s) → 287 clusters.

Entity-round gate: always — candidate coverage 0.4808 (threshold 0.8500), record-round unit density 0.1435; auto would skip the entity round.

DesignKeys evidence: 39 merged-cluster pair(s) across 6 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 768 values replaced, payload 52,939 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 4 |
| 2 | `title` | digits | — |
| 3 | `title` | token | — |
| 4 | `title` | token | — |
| 5 | `title` | token | — |

Entity round: 287 units, 647 selective key(s) (dropped 0 above s=50), 138 non-empty candidate lists over 398 unit pairs; 55 unit merge(s) → 232 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 167 | 0.4800 | 0.6000 | 0.5333 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 167 | 0.2368 | 0.9000 | 0.3750 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 167 | 0.2500 | 1.0000 | 0.4000 | 0.6407 | — | same run |
| **Blueprint two-round execution** | 167 | **0.2410** | **1.0000** | **0.3883** | 0.6228 | 1.0000 (20/20) | $0.360276 |

Evaluation: 167 official labelled pairs (20 positives; 4333 skipped outside the corpus); TP 20, FP 63, FN 0, TN 84. Reach: record round 0.9000 (18/20), entity round 1.0000 (20/20), combined 1.0000.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt full style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T07:03:31.648Z; wall time 1206.1 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 8315 | 287 | 0.2500 | 1.0000 | 0.4000 |
| selected by both directions | 5254 | 750 | 0.4857 | 0.8500 | 0.6182 |
| title Jaccard >= 0.3 | 5431 | 686 | 0.2833 | 0.8500 | 0.4250 |
| title Jaccard >= 0.5 | 2886 | 1087 | 0.3333 | 0.5500 | 0.4151 |
| title Jaccard >= 0.7 | 1232 | 1522 | 0.3333 | 0.1000 | 0.1538 |
| BM25 score >= 35.64 (accepted median) | 4158 | 868 | 0.3529 | 0.9000 | 0.5070 |
| BM25 score >= 47.83 (accepted upper quartile) | 2081 | 1275 | 0.4615 | 0.6000 | 0.5217 |
| rank <= 5 | 4979 | 458 | 0.2941 | 1.0000 | 0.4545 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 3597 | 922 | 0.3617 | 0.8500 | 0.5075 |
| title Jaccard >= 0.5 and BM25 score >= median | 2290 | 1212 | 0.3448 | 0.5000 | 0.4082 |
| selected by both directions or title Jaccard >= 0.5 | 5794 | 671 | 0.3600 | 0.9000 | 0.5143 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 79 | 232 | 0.2410 | 1.0000 | 0.3883 |
| shared keys >= 2 | 65 | 243 | 0.2410 | 1.0000 | 0.3883 |
| shared keys >= 3 | 0 | 287 | 0.2500 | 1.0000 | 0.4000 |
| blocker score >= 30.37 (accepted median) | 41 | 258 | 0.2410 | 1.0000 | 0.3883 |
| blocker score >= 40.10 (accepted upper quartile) | 21 | 271 | 0.2469 | 1.0000 | 0.3960 |
| title Jaccard >= 0.5 | 0 | 287 | 0.2500 | 1.0000 | 0.4000 |
| shared keys >= 2 or title Jaccard >= 0.5 | 65 | 243 | 0.2410 | 1.0000 | 0.3883 |
| shared keys >= 2 and title Jaccard >= 0.5 | 0 | 287 | 0.2500 | 1.0000 | 0.4000 |
