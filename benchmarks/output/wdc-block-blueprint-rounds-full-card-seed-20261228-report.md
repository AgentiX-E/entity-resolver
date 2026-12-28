# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001108): IDENTIFIES: a product is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit patterns) and by the title's distinctive model/series token; brand alone or title alone needs corroboration. HARMLESS: word order, punctuation, case, spacing, trademark symbols, parenthetical translations, reworded descriptions, missing description or brand, and generic words (kit, set, pack, with, and). VARIANT: different model suffix, capacity, size, colour, pack count, generation, edition, or numeric spec (e.g. 6.7 vs 4.7, 3CZ vs 2CZ) makes a different entity. SAME MEANS: same brand and same model code/series token, with no conflicting variant attribute.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 17,688,955 | 219,003 | 7,847,745 | $3.067257 |
| DesignKeys | 1 | — | — | 26,486 | 55 | 13,056 | $0.004149 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 17,742,006 | 219,806 | 7,887,169 | **$3.072514** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,092 merge(s) → 1,908 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 822 values replaced, payload 56,741 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 1,908 units, 4250 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 1,908 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7586 | 0.8420 | 0.7981 | 0.9527 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7586** | **0.8420** | **0.7981** | 0.9527 | 0.9560 (478/500) | $3.072514 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 421, FP 134, FN 79, TN 3866. Reach: record round 0.8380 (419/500), entity round 0.8420 (421/500), combined 0.9560.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt full style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 540.6 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 92945 | 1908 | 0.7586 | 0.8420 | 0.7981 |
| selected by both directions | 85982 | 2208 | 0.8821 | 0.7180 | 0.7916 |
| title Jaccard >= 0.3 | 78096 | 2113 | 0.7475 | 0.7400 | 0.7437 |
| title Jaccard >= 0.5 | 51117 | 2914 | 0.7542 | 0.5400 | 0.6294 |
| title Jaccard >= 0.7 | 26799 | 4195 | 0.8623 | 0.2380 | 0.3730 |
| BM25 score >= 46.17 (accepted median) | 46567 | 3435 | 0.8271 | 0.4880 | 0.6138 |
| BM25 score >= 60.40 (accepted upper quartile) | 23241 | 5130 | 0.8492 | 0.2140 | 0.3419 |
| rank <= 5 | 34996 | 2311 | 0.8660 | 0.6980 | 0.7730 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 56847 | 2631 | 0.7652 | 0.6060 | 0.6763 |
| title Jaccard >= 0.5 and BM25 score >= median | 31624 | 4102 | 0.8317 | 0.3460 | 0.4887 |
| selected by both directions or title Jaccard >= 0.5 | 88485 | 2045 | 0.7890 | 0.7780 | 0.7835 |
