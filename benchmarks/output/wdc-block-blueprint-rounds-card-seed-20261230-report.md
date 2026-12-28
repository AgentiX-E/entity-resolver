# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007877): IDENTIFIES: a product listing is identified by brand plus model code (alphanumeric tokens with digits, e.g. letter-digit-letter patterns) and by the distinctive title token sequence; a model code or brand+model pair is decisive alone, while a bare brand or generic title words need corroboration from description. HARMLESS: word order, punctuation, quotes, trademark symbols, capitalization, missing brand or description, generic words (pack, piece, set, with, for), and reworded descriptions do not change identity. VARIANT: size, capacity, colour, pack count, edition, generation, model suffix, and numeric dimensions make a different entity. SAME MEANS: same brand and same model code (or same distinctive title token set with matching numeric model tokens) denotes the same product.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 16,047,879 | 200,053 | 6,396,741 | $2.965450 |
| DesignKeys | 1 | — | — | 27,354 | 52 | 13,312 | $0.004326 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 16,102,411 | 201,126 | 6,410,693 | **$2.977653** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,915 merge(s) → 2,085 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 819 values replaced, payload 56,904 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 4 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 4 |

Entity round: 2,085 units, 3461 selective key(s) (dropped 2 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,085 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8438 | 0.7780 | 0.8096 | 0.9593 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8438** | **0.7780** | **0.8096** | 0.9593 | 0.9440 (472/500) | $2.977653 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 389, FP 72, FN 111, TN 3928. Reach: record round 0.8380 (419/500), entity round 0.7780 (389/500), combined 0.9440.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 559.6 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 83449 | 2085 | 0.8438 | 0.7780 | 0.8096 |
| selected by both directions | 74552 | 2560 | 0.9055 | 0.5940 | 0.7174 |
| title Jaccard >= 0.3 | 70841 | 2277 | 0.8557 | 0.6880 | 0.7627 |
| title Jaccard >= 0.5 | 47121 | 3051 | 0.8451 | 0.5020 | 0.6299 |
| title Jaccard >= 0.7 | 25603 | 4240 | 0.9280 | 0.2320 | 0.3712 |
| BM25 score >= 46.95 (accepted median) | 41738 | 3618 | 0.8800 | 0.4400 | 0.5867 |
| BM25 score >= 61.26 (accepted upper quartile) | 20864 | 5260 | 0.9009 | 0.2000 | 0.3273 |
| rank <= 5 | 32591 | 2532 | 0.9171 | 0.6420 | 0.7553 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 51831 | 2786 | 0.8563 | 0.5720 | 0.6859 |
| title Jaccard >= 0.5 and BM25 score >= median | 28968 | 4237 | 0.8641 | 0.3180 | 0.4649 |
| selected by both directions or title Jaccard >= 0.5 | 78217 | 2292 | 0.8596 | 0.6860 | 0.7631 |
