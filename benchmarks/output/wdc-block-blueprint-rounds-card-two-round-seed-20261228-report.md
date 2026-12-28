# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001082): IDENTIFIES: a product listing is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by the distinctive title head; a model code alone is decisive when it is long and unique, short codes need brand corroboration. HARMLESS: word order, punctuation, case, trademark symbols, parenthetical translations, reworded descriptions, missing description or brand, and generic words such as connector/plug/cable. VARIANT: different model suffix, size or diameter, capacity, pack count, colour, generation, version, and different numeric codes make a different entity. SAME MEANS: same brand and same model code, or same distinctive title head with matching model tokens.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 15,899,589 | 205,688 | 6,329,950 | $2.943126 |
| DesignKeys | 1 | — | — | 26,868 | 52 | 13,312 | $0.004190 |
| Entity round | 1,359 | 1,359 | 0 | 1,338,617 | 7,041 | 313,856 | $0.298678 |
| **Total** | 11,247 | — | — | 17,291,639 | 213,467 | 6,683,486 | **$3.247077** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,966 merge(s) → 2,034 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 823 values replaced, payload 57,428 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 8 |

Entity round: 2,034 units, 4266 selective key(s) (dropped 0 above s=50), 1,359 non-empty candidate lists over 16,739 unit pairs; 278 unit merge(s) → 1,756 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8053 | 0.7940 | 0.7996 | 0.9558 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6014** | **0.8900** | **0.7177** | 0.9222 | 0.9640 (482/500) | $3.247077 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 445, FP 295, FN 55, TN 3705. Reach: record round 0.8380 (419/500), entity round 0.9060 (453/500), combined 0.9640.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 635.3 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 86289 | 2034 | 0.8053 | 0.7940 | 0.7996 |
| selected by both directions | 78228 | 2469 | 0.8971 | 0.6100 | 0.7262 |
| title Jaccard >= 0.3 | 73041 | 2235 | 0.7968 | 0.6980 | 0.7441 |
| title Jaccard >= 0.5 | 48364 | 3016 | 0.7932 | 0.5140 | 0.6238 |
| title Jaccard >= 0.7 | 25971 | 4225 | 0.9147 | 0.2360 | 0.3752 |
| BM25 score >= 46.59 (accepted median) | 43149 | 3555 | 0.8631 | 0.4540 | 0.5950 |
| BM25 score >= 60.93 (accepted upper quartile) | 21573 | 5207 | 0.8938 | 0.2020 | 0.3295 |
| rank <= 5 | 33153 | 2476 | 0.8856 | 0.6500 | 0.7497 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 53363 | 2741 | 0.8049 | 0.5860 | 0.6782 |
| title Jaccard >= 0.5 and BM25 score >= median | 29736 | 4189 | 0.8689 | 0.3180 | 0.4656 |
| selected by both directions or title Jaccard >= 0.5 | 81430 | 2234 | 0.8161 | 0.7100 | 0.7594 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 493 | 1756 | 0.6014 | 0.8900 | 0.7177 |
| shared keys >= 2 | 336 | 1853 | 0.6494 | 0.8520 | 0.7370 |
| shared keys >= 3 | 114 | 1964 | 0.7176 | 0.8080 | 0.7601 |
| blocker score >= 43.89 (accepted median) | 247 | 1867 | 0.6406 | 0.8340 | 0.7246 |
| blocker score >= 61.78 (accepted upper quartile) | 125 | 1949 | 0.6739 | 0.8100 | 0.7357 |
| title Jaccard >= 0.5 | 108 | 1966 | 0.7324 | 0.8100 | 0.7692 |
| shared keys >= 2 or title Jaccard >= 0.5 | 364 | 1835 | 0.6309 | 0.8580 | 0.7271 |
| shared keys >= 2 and title Jaccard >= 0.5 | 80 | 1984 | 0.7472 | 0.8040 | 0.7746 |
