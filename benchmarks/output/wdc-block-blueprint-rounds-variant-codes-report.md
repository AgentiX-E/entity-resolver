# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001516): Two records refer to the same product when their titles and/or descriptions agree on the same distinctive model code, brand token, and numeric specification pattern, allowing for minor lexical variation.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 17,762,794 | 189,978 | 7,096,995 | $3.264930 |
| DesignKeys | 1 | — | — | 26,394 | 55 | 12,928 | $0.004156 |
| Entity round | 1,494 | 1,494 | 0 | 1,738,634 | 7,856 | 347,640 | $0.402512 |
| **Total** | 11,382 | — | — | 19,554,271 | 199,611 | 7,483,803 | **$3.673114** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,827 merge(s) → 2,173 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 820 values replaced, payload 56,574 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 8 |

Entity round: 2,173 units, 4402 selective key(s) (dropped 0 above s=50), 1,494 non-empty candidate lists over 20,653 unit pairs; 315 unit merge(s) → 1,858 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7991 | 0.7480 | 0.7727 | 0.9511 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6465** | **0.8560** | **0.7367** | 0.9320 | 0.9540 (477/500) | $3.673114 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 428, FP 234, FN 72, TN 3766. Reach: record round 0.8380 (419/500), entity round 0.8800 (440/500), combined 0.9540.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt codes style with code signatures and a 80-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 700.1 s.
