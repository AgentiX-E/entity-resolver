# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007842): IDENTIFIES: a product record is identified by brand plus a model/part code (alphanumeric tokens with digits, hyphens, slashes, e.g. model suffixes) and by the title's distinctive token sequence; a brand alone or a generic title word is not decisive, but brand+model code or a long distinctive title is. HARMLESS: word order, punctuation, case, missing description or brand, generic words (for/with/and), translated generic words, reworded descriptions, and formatting of the same code. VARIANT: different model suffix, capacity/size (WG, W, V, inch), pack count, colour, edition, generation, or numeric code makes a different entity. SAME MEANS: same brand and same model/part code (or same distinctive title token set) denotes the same product.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 16,136,853 | 205,149 | 6,439,098 | $2.981829 |
| DesignKeys | 1 | — | — | 27,564 | 55 | 128 | $0.007709 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 16,192,001 | 205,869 | 6,439,866 | **$2.997379** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,947 merge(s) → 2,053 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 827 values replaced, payload 56,467 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 2,053 units, 4371 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,053 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8069 | 0.7940 | 0.8004 | 0.9560 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8069** | **0.7940** | **0.8004** | 0.9560 | 0.9480 (474/500) | $2.997379 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 397, FP 95, FN 103, TN 3905. Reach: record round 0.8380 (419/500), entity round 0.7940 (397/500), combined 0.9480.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 470.7 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 86000 | 2053 | 0.8069 | 0.7940 | 0.8004 |
| selected by both directions | 77876 | 2475 | 0.9049 | 0.6280 | 0.7414 |
| title Jaccard >= 0.3 | 72801 | 2254 | 0.8070 | 0.6940 | 0.7462 |
| title Jaccard >= 0.5 | 48205 | 3030 | 0.8056 | 0.5140 | 0.6276 |
| title Jaccard >= 0.7 | 26060 | 4230 | 0.9291 | 0.2360 | 0.3764 |
| BM25 score >= 46.62 (accepted median) | 43011 | 3570 | 0.8621 | 0.4500 | 0.5913 |
| BM25 score >= 60.97 (accepted upper quartile) | 21501 | 5228 | 0.8919 | 0.1980 | 0.3241 |
| rank <= 5 | 33138 | 2491 | 0.8978 | 0.6500 | 0.7541 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 53176 | 2757 | 0.8089 | 0.5840 | 0.6783 |
| title Jaccard >= 0.5 and BM25 score >= median | 29641 | 4205 | 0.8736 | 0.3180 | 0.4663 |
| selected by both directions or title Jaccard >= 0.5 | 81073 | 2246 | 0.8174 | 0.7160 | 0.7633 |
