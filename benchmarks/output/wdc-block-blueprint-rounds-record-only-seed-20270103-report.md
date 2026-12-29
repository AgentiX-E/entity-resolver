# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.008092): Two records denote the same entity when their brand, title, and description agree on the same distinctive product identity, typically sharing a brand token and a model or part code, rather than merely sharing generic category words.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,831,901 | 206,750 | 5,156,591 | $2.940306 |
| DesignKeys | 1 | — | — | 27,225 | 55 | 128 | $0.007614 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 14,886,018 | 208,450 | 5,157,231 | **$2.956012** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,961 merge(s) → 2,039 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 828 values replaced, payload 57,112 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 2,039 units, 4359 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,039 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7988 | 0.7940 | 0.7964 | 0.9549 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7988** | **0.7940** | **0.7964** | 0.9549 | 0.9460 (473/500) | $2.956012 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 397, FP 100, FN 103, TN 3900. Reach: record round 0.8380 (419/500), entity round 0.7940 (397/500), combined 0.9460.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T01:46:15.729Z; wall time 536.4 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 86802 | 2039 | 0.7988 | 0.7940 | 0.7964 |
| selected by both directions | 79002 | 2477 | 0.8928 | 0.6160 | 0.7290 |
| title Jaccard >= 0.3 | 73090 | 2243 | 0.7905 | 0.7020 | 0.7436 |
| title Jaccard >= 0.5 | 48014 | 3029 | 0.7791 | 0.5080 | 0.6150 |
| title Jaccard >= 0.7 | 25654 | 4229 | 0.9048 | 0.2280 | 0.3642 |
| BM25 score >= 46.50 (accepted median) | 43402 | 3560 | 0.8571 | 0.4560 | 0.5953 |
| BM25 score >= 60.70 (accepted upper quartile) | 21704 | 5202 | 0.8860 | 0.2020 | 0.3290 |
| rank <= 5 | 33443 | 2469 | 0.8737 | 0.6500 | 0.7454 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 53209 | 2747 | 0.7902 | 0.5800 | 0.6690 |
| title Jaccard >= 0.5 and BM25 score >= median | 29704 | 4199 | 0.8548 | 0.3180 | 0.4636 |
| selected by both directions or title Jaccard >= 0.5 | 82310 | 2238 | 0.8055 | 0.7040 | 0.7513 |
