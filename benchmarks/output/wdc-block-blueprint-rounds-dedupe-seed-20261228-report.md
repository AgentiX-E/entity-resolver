# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001292): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,651 | 9,651 | 0 | 8,557,704 | 124,925 | 1,956,445 | $1.955601 |
| DesignKeys | 1 | — | — | 26,680 | 56 | 12,928 | $0.004236 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,653 | — | — | 8,610,833 | 126,168 | 1,995,613 | **$1.961129** |

Record round: 9,651 non-empty lists over 137,241 distinct BM25 pairs; 8,223 merge(s) → 1,777 clusters.

DesignKeys evidence: 48 merged-cluster pair(s) across 6 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 819 values replaced, payload 56,911 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `title` | digits | — |

Entity round: 1,777 units, 4057 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 1,777 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.6551 | 0.9040 | 0.7597 | 0.9364 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6551** | **0.9040** | **0.7597** | 0.9364 | 0.9640 (482/500) | $1.961129 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 452, FP 238, FN 48, TN 3762. Reach: record round 0.8380 (419/500), entity round 0.9040 (452/500), combined 0.9640.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; record-round pair dedupe on (each unordered pair decided once); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 519.3 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 45732 | 1777 | 0.6551 | 0.9040 | 0.7597 |
| title Jaccard >= 0.3 | 38465 | 2012 | 0.6511 | 0.7800 | 0.7097 |
| title Jaccard >= 0.5 | 25178 | 2865 | 0.6659 | 0.5500 | 0.6024 |
| title Jaccard >= 0.7 | 13245 | 4176 | 0.7933 | 0.2380 | 0.3662 |
| BM25 score >= 46.32 (accepted median) | 22867 | 3378 | 0.7183 | 0.5100 | 0.5965 |
| BM25 score >= 60.46 (accepted upper quartile) | 11433 | 5083 | 0.7419 | 0.2300 | 0.3511 |
| rank <= 5 | 25348 | 1827 | 0.6567 | 0.8800 | 0.7521 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 27977 | 2558 | 0.6688 | 0.6340 | 0.6509 |
| title Jaccard >= 0.5 and BM25 score >= median | 15553 | 4078 | 0.7362 | 0.3460 | 0.4707 |
