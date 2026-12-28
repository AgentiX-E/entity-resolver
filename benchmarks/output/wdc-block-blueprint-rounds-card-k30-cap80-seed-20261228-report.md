# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001107): IDENTIFIES: a product listing is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by the distinctive title head; a model code alone is decisive when it is long and unique, short codes need brand corroboration. HARMLESS: word order, punctuation, case, trademark symbols, parenthetical translations, reworded descriptions, missing description or brand, and generic words such as connector/cable/kit. VARIANT: different model suffix, size or length, capacity, colour, pack count, edition, generation, or version number makes a different product. SAME MEANS: same brand and same model code, or near-identical title head with matching numeric tokens, denote the same product.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=30 mutual-neighbour lists, candidate cap 80, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,938 | 9,938 | 0 | 22,139,318 | 231,538 | 8,890,283 | $4.055904 |
| DesignKeys | 1 | — | — | 26,606 | 55 | 13,056 | $0.004183 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,940 | — | — | 22,192,489 | 232,339 | 8,929,707 | **$4.061193** |

Record round: 9,938 non-empty lists over 204,799 distinct BM25 pairs; 8,009 merge(s) → 1,991 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 820 values replaced, payload 56,922 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 1,991 units, 4326 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 1,991 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7825 | 0.8060 | 0.7941 | 0.9536 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7825** | **0.8060** | **0.7941** | 0.9536 | 0.9640 (482/500) | $4.061193 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 403, FP 112, FN 97, TN 3888. Reach: record round 0.9040 (452/500), entity round 0.8060 (403/500), combined 0.9640.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 572.2 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 98814 | 1991 | 0.7825 | 0.8060 | 0.7941 |
| selected by both directions | 89530 | 2380 | 0.8953 | 0.6500 | 0.7532 |
| title Jaccard >= 0.3 | 81260 | 2178 | 0.7792 | 0.7200 | 0.7484 |
| title Jaccard >= 0.5 | 51994 | 2954 | 0.7676 | 0.5220 | 0.6214 |
| title Jaccard >= 0.7 | 27031 | 4197 | 0.8947 | 0.2380 | 0.3760 |
| BM25 score >= 45.02 (accepted median) | 49421 | 3358 | 0.8333 | 0.5000 | 0.6250 |
| BM25 score >= 58.40 (accepted upper quartile) | 24707 | 4984 | 0.8931 | 0.2340 | 0.3708 |
| rank <= 5 | 33529 | 2449 | 0.8874 | 0.6620 | 0.7583 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 58159 | 2657 | 0.7839 | 0.6020 | 0.6810 |
| title Jaccard >= 0.5 and BM25 score >= median | 33376 | 4021 | 0.8257 | 0.3600 | 0.5014 |
| selected by both directions or title Jaccard >= 0.5 | 93010 | 2153 | 0.7983 | 0.7440 | 0.7702 |
