# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001287): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token set, with brand agreement reinforcing the match.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 15,701,869 | 206,519 | 6,243,743 | $2.909838 |
| DesignKeys | 1 | — | — | 27,014 | 55 | 12,928 | $0.004329 |
| Entity round | 1,339 | 1,339 | 0 | 1,288,429 | 6,923 | 314,493 | $0.284416 |
| **Total** | 11,227 | — | — | 17,043,761 | 214,672 | 6,597,404 | **$3.199869** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,987 merge(s) → 2,013 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 819 values replaced, payload 57,371 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 8 |

Entity round: 2,013 units, 4254 selective key(s) (dropped 0 above s=50), 1,339 non-empty candidate lists over 16,365 unit pairs; 251 unit merge(s) → 1,762 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7835 | 0.7960 | 0.7897 | 0.9529 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6124** | **0.8880** | **0.7249** | 0.9251 | 0.9640 (482/500) | $3.199869 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 444, FP 281, FN 56, TN 3719. Reach: record round 0.8380 (419/500), entity round 0.9040 (452/500), combined 0.9640.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt codes style with no code signatures and a 80-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 691.9 s.
