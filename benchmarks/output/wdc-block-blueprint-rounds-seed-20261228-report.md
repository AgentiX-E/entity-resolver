# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001246): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,802,243 | 211,545 | 5,143,349 | $2.937353 |
| DesignKeys | 1 | — | — | 26,451 | 55 | 12,928 | $0.004172 |
| Entity round | 1,346 | 1,346 | 0 | 1,130,673 | 6,976 | 144,768 | $0.283037 |
| **Total** | 11,234 | — | — | 15,985,816 | 219,654 | 5,327,285 | **$3.225807** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,011 merge(s) → 1,989 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 822 values replaced, payload 56,540 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 8 |

Entity round: 1,989 units, 4193 selective key(s) (dropped 0 above s=50), 1,346 non-empty candidate lists over 15,727 unit pairs; 225 unit merge(s) → 1,764 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| **Blueprint two-round execution** | 4,500 | **0.6155** | **0.8900** | **0.7277** | 0.9260 | 0.9640 (482/500) | $3.225807 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 445, FP 278, FN 55, TN 3722. Reach: record round 0.8380 (419/500), entity round 0.9100 (455/500), combined 0.9640.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 678.5 s.
