# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001335): Two records refer to the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor punctuation, case, and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 15,458,044 | 181,912 | 6,192,163 | $2.844230 |
| DesignKeys | 1 | — | — | 26,538 | 52 | 12,928 | $0.004195 |
| Entity round | 1,768 | 1,768 | 0 | 1,827,298 | 9,504 | 420,092 | $0.409772 |
| **Total** | 11,656 | — | — | 17,338,329 | 192,757 | 6,651,423 | **$3.259531** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,776 merge(s) → 2,224 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 822 values replaced, payload 56,866 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 4 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 4 |

Entity round: 2,224 units, 3539 selective key(s) (dropped 2 above s=50), 1,768 non-empty candidate lists over 25,329 unit pairs; 419 unit merge(s) → 1,805 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7532 | 0.6960 | 0.7235 | 0.9409 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6089** | **0.8440** | **0.7075** | 0.9224 | 0.9560 (478/500) | $3.259531 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 422, FP 271, FN 78, TN 3729. Reach: record round 0.8380 (419/500), entity round 0.8820 (441/500), combined 0.9560.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt codes style with code signatures and a 48-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 724.4 s.
