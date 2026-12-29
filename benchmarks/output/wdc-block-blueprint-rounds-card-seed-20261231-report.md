# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007590): IDENTIFIES: a product listing is identified by brand plus model/title tokens and any embedded model code (alphanumeric runs with digits, e.g. letter-digit-letter patterns); a shared brand alone is not decisive, a shared model code plus brand is. HARMLESS: word order, punctuation, case, diacritics, generic words (kit, set, pack, with, for), reworded descriptions, missing description or brand, and formatting of codes. VARIANT: capacity, wattage, size, pack count, colour, edition, generation, and model suffix/version digits make a different product. SAME MEANS: same brand and same model code or near-identical title tokens describing the same product variant.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 15,909,475 | 210,053 | 6,334,432 | $2.946598 |
| DesignKeys | 1 | — | — | 26,535 | 55 | 128 | $0.007421 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 15,962,571 | 210,855 | 6,335,200 | **$2.961609** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,992 merge(s) → 2,008 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 814 values replaced, payload 56,490 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 8 |

Entity round: 2,008 units, 4214 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,008 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7824 | 0.7980 | 0.7901 | 0.9529 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7824** | **0.7980** | **0.7901** | 0.9529 | 0.9460 (473/500) | $2.961609 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 399, FP 111, FN 101, TN 3889. Reach: record round 0.8380 (419/500), entity round 0.7980 (399/500), combined 0.9460.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 477.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 88438 | 2008 | 0.7824 | 0.7980 | 0.7901 |
| selected by both directions | 81002 | 2372 | 0.9038 | 0.6580 | 0.7616 |
| title Jaccard >= 0.3 | 74637 | 2206 | 0.7714 | 0.7020 | 0.7351 |
| title Jaccard >= 0.5 | 49120 | 2984 | 0.7658 | 0.5100 | 0.6122 |
| title Jaccard >= 0.7 | 26197 | 4215 | 0.9286 | 0.2340 | 0.3738 |
| BM25 score >= 46.53 (accepted median) | 44224 | 3532 | 0.8321 | 0.4560 | 0.5891 |
| BM25 score >= 60.83 (accepted upper quartile) | 22110 | 5192 | 0.8850 | 0.2000 | 0.3263 |
| rank <= 5 | 33738 | 2433 | 0.8965 | 0.6580 | 0.7589 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 54390 | 2710 | 0.7775 | 0.5800 | 0.6644 |
| title Jaccard >= 0.5 and BM25 score >= median | 30300 | 4165 | 0.8429 | 0.3220 | 0.4660 |
| selected by both directions or title Jaccard >= 0.5 | 84038 | 2166 | 0.7987 | 0.7300 | 0.7628 |
