# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007777): IDENTIFIES: a product is identified by brand plus model/title code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by distinctive title tokens; a matching brand and model code is decisive, while title-only similarity needs corroboration from description or brand. HARMLESS: word order, punctuation, case, trademark symbols, parenthetical translations, missing description or brand, reworded descriptions, and generic words such as connector/cable/adapter. VARIANT: size, length, capacity, pack count, colour, edition, generation, model suffix, version, and numeric ranges make a different product. SAME MEANS: same brand and same model code, or near-identical title with corroborating brand or description.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 15,929,247 | 204,668 | 6,344,479 | $2.947341 |
| DesignKeys | 1 | — | — | 27,741 | 55 | 128 | $0.007758 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 15,984,391 | 205,356 | 6,345,247 | **$2.962877** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,963 merge(s) → 2,037 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 826 values replaced, payload 57,348 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 2,037 units, 4363 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,037 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8172 | 0.7960 | 0.8065 | 0.9576 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8172** | **0.7960** | **0.8065** | 0.9576 | 0.9480 (474/500) | $2.962877 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 398, FP 89, FN 102, TN 3911. Reach: record round 0.8380 (419/500), entity round 0.7960 (398/500), combined 0.9480.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 505.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 85751 | 2037 | 0.8172 | 0.7960 | 0.8065 |
| selected by both directions | 77436 | 2483 | 0.9199 | 0.6200 | 0.7407 |
| title Jaccard >= 0.3 | 72513 | 2243 | 0.8227 | 0.6960 | 0.7541 |
| title Jaccard >= 0.5 | 47874 | 3021 | 0.8279 | 0.5100 | 0.6312 |
| title Jaccard >= 0.7 | 25754 | 4227 | 0.9141 | 0.2340 | 0.3726 |
| BM25 score >= 46.69 (accepted median) | 42887 | 3572 | 0.8593 | 0.4520 | 0.5924 |
| BM25 score >= 61.03 (accepted upper quartile) | 21442 | 5221 | 0.8850 | 0.2000 | 0.3263 |
| rank <= 5 | 33028 | 2493 | 0.9093 | 0.6420 | 0.7526 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 52867 | 2745 | 0.8314 | 0.5820 | 0.6847 |
| title Jaccard >= 0.5 and BM25 score >= median | 29539 | 4195 | 0.8474 | 0.3220 | 0.4667 |
| selected by both directions or title Jaccard >= 0.5 | 80914 | 2238 | 0.8380 | 0.7140 | 0.7711 |
