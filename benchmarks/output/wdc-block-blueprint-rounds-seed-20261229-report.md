# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007842): Two records refer to the same product when their titles share a distinctive model or brand token and their brand, description, or title structure corroborates the same product identity.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,742,927 | 211,713 | 5,116,588 | $2.927559 |
| DesignKeys | 1 | — | — | 27,056 | 56 | 128 | $0.007567 |
| Entity round | 1,359 | 1,359 | 0 | 1,116,136 | 6,965 | 60,416 | $0.300219 |
| **Total** | 11,247 | — | — | 15,913,076 | 219,741 | 5,177,644 | **$3.243186** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,042 merge(s) → 1,958 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 825 values replaced, payload 56,571 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `title` | digits | — |

Entity round: 1,958 units, 4212 selective key(s) (dropped 0 above s=50), 1,359 non-empty candidate lists over 16,399 unit pairs; 221 unit merge(s) → 1,737 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| **Blueprint two-round execution** | 4,500 | **0.6211** | **0.9180** | **0.7409** | 0.9287 | 0.9740 (487/500) | $3.243186 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 459, FP 280, FN 41, TN 3720. Reach: record round 0.8380 (419/500), entity round 0.9380 (469/500), combined 0.9740.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 665.9 s.
