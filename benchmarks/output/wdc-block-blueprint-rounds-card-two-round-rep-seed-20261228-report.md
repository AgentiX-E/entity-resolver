# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001113): IDENTIFIES: a product listing is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by the distinctive title head; a model code alone is decisive when it is long and unique, brand alone is not. HARMLESS: word order, punctuation, case, trademark symbols, parenthetical translations, missing description or brand, reworded descriptions, and generic words such as size/colour words in different order. VARIANT: different model suffix or generation, different capacity/size, pack count, colour, edition, and numeric ranges make a different entity. SAME MEANS: same brand and same model code with the same variant attributes, regardless of title wording or description.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 16,591,609 | 776,139 | 6,727,627 | $3.276267 |
| DesignKeys | 1 | — | — | 26,733 | 52 | 12,928 | $0.004249 |
| Entity round | 1,237 | 1,237 | 0 | 1,131,701 | 6,275 | 236,032 | $0.260032 |
| **Total** | 11,125 | — | — | 17,776,608 | 783,226 | 7,002,955 | **$3.541661** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,045 merge(s) → 1,955 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 836 values replaced, payload 57,237 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 1,955 units, 4162 selective key(s) (dropped 0 above s=50), 1,237 non-empty candidate lists over 13,780 unit pairs; 183 unit merge(s) → 1,772 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7837 | 0.8260 | 0.8043 | 0.9553 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6778** | **0.8960** | **0.7717** | 0.9411 | 0.9740 (487/500) | $3.541661 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 448, FP 213, FN 52, TN 3787. Reach: record round 0.8380 (419/500), entity round 0.9280 (464/500), combined 0.9740.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (1842 model-written, 113 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 724.7 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 89513 | 1955 | 0.7837 | 0.8260 | 0.8043 |
| selected by both directions | 81208 | 2344 | 0.9064 | 0.6780 | 0.7757 |
| title Jaccard >= 0.3 | 75312 | 2163 | 0.7790 | 0.7260 | 0.7516 |
| title Jaccard >= 0.5 | 49517 | 2959 | 0.7722 | 0.5220 | 0.6229 |
| title Jaccard >= 0.7 | 26340 | 4213 | 0.9225 | 0.2380 | 0.3784 |
| BM25 score >= 46.47 (accepted median) | 44759 | 3495 | 0.8473 | 0.4660 | 0.6013 |
| BM25 score >= 60.90 (accepted upper quartile) | 22380 | 5177 | 0.8879 | 0.2060 | 0.3344 |
| rank <= 5 | 34340 | 2363 | 0.8737 | 0.6780 | 0.7635 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 54958 | 2673 | 0.7801 | 0.5960 | 0.6757 |
| title Jaccard >= 0.5 and BM25 score >= median | 30573 | 4152 | 0.8497 | 0.3280 | 0.4733 |
| selected by both directions or title Jaccard >= 0.5 | 84411 | 2126 | 0.7953 | 0.7460 | 0.7699 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 302 | 1772 | 0.6778 | 0.8960 | 0.7717 |
| shared keys >= 2 | 244 | 1805 | 0.6833 | 0.8760 | 0.7677 |
| shared keys >= 3 | 78 | 1901 | 0.7266 | 0.8400 | 0.7792 |
| blocker score >= 43.67 (accepted median) | 151 | 1853 | 0.7121 | 0.8560 | 0.7775 |
| blocker score >= 62.28 (accepted upper quartile) | 76 | 1902 | 0.7304 | 0.8400 | 0.7814 |
| title Jaccard >= 0.5 | 90 | 1898 | 0.7259 | 0.8420 | 0.7796 |
| shared keys >= 2 or title Jaccard >= 0.5 | 258 | 1798 | 0.6743 | 0.8820 | 0.7643 |
| shared keys >= 2 and title Jaccard >= 0.5 | 76 | 1905 | 0.7372 | 0.8360 | 0.7835 |
