# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001297): Two records describe the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, with numeric and alphanumeric identifiers matching after normalization.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,822,015 | 208,432 | 5,153,915 | $2.938919 |
| DesignKeys | 1 | — | — | 26,563 | 52 | 13,056 | $0.004169 |
| Entity round | 1,305 | 1,305 | 0 | 1,107,930 | 6,759 | 140,412 | $0.277675 |
| **Total** | 11,193 | — | — | 15,982,957 | 216,443 | 5,333,623 | **$3.222061** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,988 merge(s) → 2,012 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 828 values replaced, payload 56,735 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 2,012 units, 4340 selective key(s) (dropped 0 above s=50), 1,305 non-empty candidate lists over 15,487 unit pairs; 229 unit merge(s) → 1,783 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7886 | 0.8060 | 0.7972 | 0.9544 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6341** | **0.8840** | **0.7385** | 0.9304 | 0.9680 (484/500) | $3.222061 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 442, FP 255, FN 58, TN 3745. Reach: record round 0.8380 (419/500), entity round 0.9060 (453/500), combined 0.9680.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 655.2 s.
