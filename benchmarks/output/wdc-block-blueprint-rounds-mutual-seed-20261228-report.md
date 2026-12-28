# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001341): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,802,243 | 212,096 | 12,896,622 | $0.983760 |
| DesignKeys | 1 | — | — | 26,551 | 55 | 13,056 | $0.004167 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 14,855,243 | 213,456 | 12,935,918 | **$0.989268** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 8,020 merge(s) → 1,980 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 818 values replaced, payload 56,653 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 1,980 units, 4316 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 1,980 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7786 | 0.8160 | 0.7969 | 0.9538 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.7786** | **0.8160** | **0.7969** | 0.9538 | 0.9460 (473/500) | $0.989268 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 408, FP 116, FN 92, TN 3884. Reach: record round 0.8380 (419/500), entity round 0.8160 (408/500), combined 0.9460.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 516.2 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 89479 | 1980 | 0.7786 | 0.8160 | 0.7969 |
| selected by both directions | 82168 | 2370 | 0.8892 | 0.6580 | 0.7563 |
| title Jaccard >= 0.3 | 75388 | 2180 | 0.7612 | 0.7140 | 0.7368 |
| title Jaccard >= 0.5 | 49609 | 2968 | 0.7507 | 0.5180 | 0.6130 |
| title Jaccard >= 0.7 | 26335 | 4206 | 0.8731 | 0.2340 | 0.3691 |
| BM25 score >= 46.41 (accepted median) | 44755 | 3502 | 0.8269 | 0.4680 | 0.5977 |
| BM25 score >= 60.69 (accepted upper quartile) | 22370 | 5168 | 0.8618 | 0.2120 | 0.3403 |
| rank <= 5 | 34219 | 2396 | 0.8737 | 0.6780 | 0.7635 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 55009 | 2681 | 0.7609 | 0.5920 | 0.6659 |
| title Jaccard >= 0.5 and BM25 score >= median | 30574 | 4154 | 0.8159 | 0.3280 | 0.4679 |
| selected by both directions or title Jaccard >= 0.5 | 85123 | 2149 | 0.7877 | 0.7420 | 0.7642 |
