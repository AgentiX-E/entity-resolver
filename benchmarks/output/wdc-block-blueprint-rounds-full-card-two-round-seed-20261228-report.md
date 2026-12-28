# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001125): IDENTIFIES: a product listing is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by the distinctive title head; a model code alone is decisive when it is long and unique, brand alone is not. HARMLESS: word order, punctuation, case, trademark symbols, parenthetical translations, reworded descriptions, missing description or brand, and generic words such as connector/cable/kit. VARIANT: size, capacity, colour, pack count, edition, generation, model suffix, and numeric ranges make a different entity. SAME MEANS: same brand and same model code, or same distinctive title head with matching model tokens, denote the same product.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 17,540,665 | 211,901 | 7,768,103 | $3.042823 |
| DesignKeys | 1 | — | — | 27,049 | 55 | 13,056 | $0.004307 |
| Entity round | 1,266 | 1,266 | 0 | 1,394,002 | 6,468 | 403,066 | $0.291464 |
| **Total** | 11,154 | — | — | 18,988,281 | 219,213 | 8,210,593 | **$3.339719** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,030 merge(s) → 1,970 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 831 values replaced, payload 57,784 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 1,970 units, 4300 selective key(s) (dropped 0 above s=50), 1,266 non-empty candidate lists over 14,304 unit pairs; 166 unit merge(s) → 1,804 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7903 | 0.8140 | 0.8020 | 0.9553 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6667** | **0.8760** | **0.7571** | 0.9376 | 0.9680 (484/500) | $3.339719 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 438, FP 219, FN 62, TN 3781. Reach: record round 0.8380 (419/500), entity round 0.9120 (456/500), combined 0.9680.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt full style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 572.5 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 89390 | 1970 | 0.7903 | 0.8140 | 0.8020 |
| selected by both directions | 81892 | 2340 | 0.9178 | 0.6700 | 0.7746 |
| title Jaccard >= 0.3 | 75310 | 2170 | 0.7763 | 0.7220 | 0.7482 |
| title Jaccard >= 0.5 | 49609 | 2969 | 0.7827 | 0.5260 | 0.6292 |
| title Jaccard >= 0.7 | 26399 | 4213 | 0.8750 | 0.2380 | 0.3742 |
| BM25 score >= 46.40 (accepted median) | 44695 | 3497 | 0.8464 | 0.4740 | 0.6077 |
| BM25 score >= 60.83 (accepted upper quartile) | 22352 | 5183 | 0.8803 | 0.2060 | 0.3339 |
| rank <= 5 | 34069 | 2397 | 0.8862 | 0.6700 | 0.7631 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 54967 | 2685 | 0.7926 | 0.5960 | 0.6804 |
| title Jaccard >= 0.5 and BM25 score >= median | 30577 | 4156 | 0.8557 | 0.3320 | 0.4784 |
| selected by both directions or title Jaccard >= 0.5 | 84761 | 2143 | 0.8087 | 0.7440 | 0.7750 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 292 | 1804 | 0.6667 | 0.8760 | 0.7571 |
| shared keys >= 2 | 192 | 1863 | 0.7018 | 0.8520 | 0.7696 |
| shared keys >= 3 | 53 | 1936 | 0.7446 | 0.8220 | 0.7814 |
| blocker score >= 43.72 (accepted median) | 146 | 1876 | 0.6858 | 0.8380 | 0.7543 |
| blocker score >= 60.04 (accepted upper quartile) | 73 | 1919 | 0.6946 | 0.8280 | 0.7555 |
| title Jaccard >= 0.5 | 58 | 1936 | 0.7560 | 0.8240 | 0.7885 |
| shared keys >= 2 or title Jaccard >= 0.5 | 209 | 1855 | 0.6977 | 0.8540 | 0.7680 |
| shared keys >= 2 and title Jaccard >= 0.5 | 41 | 1945 | 0.7607 | 0.8200 | 0.7892 |
