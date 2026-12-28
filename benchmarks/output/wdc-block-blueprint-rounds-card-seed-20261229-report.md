# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007815): IDENTIFIES: a product is identified by brand plus model code or SKU (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by the distinctive title tokens; a model code alone is decisive when it is long and unique, short codes need brand corroboration. HARMLESS: word order, punctuation, case, trademark symbols, parenthetical translations, missing description or brand, reworded descriptions, and generic words (kit, set, pack, with, for) do not change identity. VARIANT: size, capacity, colour, pack count, edition, generation, model suffix or revision letter, and numeric measurements make a different entity. SAME MEANS: same brand and same model code (or same distinctive title token set) denote the same product.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 16,008,335 | 206,849 | 6,380,460 | $2.961334 |
| DesignKeys | 1 | — | — | 27,020 | 55 | 13,184 | $0.004266 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 16,062,428 | 207,846 | 6,394,284 | **$2.973416** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,977 merge(s) → 2,023 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 816 values replaced, payload 56,386 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 2,023 units, 4347 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,023 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8044 | 0.7980 | 0.8012 | 0.9560 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8044** | **0.7980** | **0.8012** | 0.9560 | 0.9500 (475/500) | $2.973416 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 399, FP 97, FN 101, TN 3903. Reach: record round 0.8380 (419/500), entity round 0.7980 (399/500), combined 0.9500.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 569.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 86845 | 2023 | 0.8044 | 0.7980 | 0.8012 |
| selected by both directions | 78756 | 2442 | 0.9054 | 0.6320 | 0.7444 |
| title Jaccard >= 0.3 | 73455 | 2226 | 0.8121 | 0.7000 | 0.7519 |
| title Jaccard >= 0.5 | 48430 | 3008 | 0.8101 | 0.5120 | 0.6275 |
| title Jaccard >= 0.7 | 25924 | 4225 | 0.9286 | 0.2340 | 0.3738 |
| BM25 score >= 46.61 (accepted median) | 43436 | 3555 | 0.8496 | 0.4520 | 0.5901 |
| BM25 score >= 60.97 (accepted upper quartile) | 21719 | 5216 | 0.8929 | 0.2000 | 0.3268 |
| rank <= 5 | 33374 | 2473 | 0.9124 | 0.6460 | 0.7564 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 53553 | 2733 | 0.8179 | 0.5840 | 0.6814 |
| title Jaccard >= 0.5 and BM25 score >= median | 29843 | 4184 | 0.8519 | 0.3220 | 0.4673 |
| selected by both directions or title Jaccard >= 0.5 | 82068 | 2202 | 0.8280 | 0.7220 | 0.7714 |
