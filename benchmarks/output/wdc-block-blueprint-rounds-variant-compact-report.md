# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001350): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 12,428,291 | 196,426 | 4,357,329 | $2.464373 |
| DesignKeys | 1 | — | — | 26,593 | 52 | 12,928 | $0.004210 |
| Entity round | 1,368 | 1,368 | 0 | 1,011,663 | 7,294 | 133,757 | $0.252622 |
| **Total** | 11,256 | — | — | 13,492,996 | 205,098 | 4,530,254 | **$2.722556** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,916 merge(s) → 2,084 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 824 values replaced, payload 57,172 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 2,084 units, 4441 selective key(s) (dropped 0 above s=50), 1,368 non-empty candidate lists over 17,293 unit pairs; 318 unit merge(s) → 1,766 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7572 | 0.7360 | 0.7465 | 0.9444 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.5882** | **0.8400** | **0.6919** | 0.9169 | 0.9680 (484/500) | $2.722556 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 420, FP 294, FN 80, TN 3706. Reach: record round 0.8380 (419/500), entity round 0.8780 (439/500), combined 0.9680.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 48-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 692.8 s.
