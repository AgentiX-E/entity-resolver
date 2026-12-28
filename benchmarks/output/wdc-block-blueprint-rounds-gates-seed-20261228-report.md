# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001335): Two records refer to the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor punctuation, case, and formatting differences.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,831,901 | 208,944 | 5,156,591 | $2.941228 |
| DesignKeys | 1 | — | — | 26,693 | 55 | 13,056 | $0.004207 |
| Entity round | 1,382 | 1,382 | 0 | 1,184,264 | 7,192 | 150,639 | $0.296654 |
| **Total** | 11,270 | — | — | 16,069,307 | 217,480 | 5,346,526 | **$3.243423** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,977 merge(s) → 2,023 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 835 values replaced, payload 57,209 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 8 |

Entity round: 2,023 units, 4219 selective key(s) (dropped 0 above s=50), 1,382 non-empty candidate lists over 16,577 unit pairs; 257 unit merge(s) → 1,766 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.7976 | 0.8040 | 0.8008 | 0.9556 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.6215** | **0.9000** | **0.7353** | 0.9280 | 0.9660 (483/500) | $3.243423 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 450, FP 274, FN 50, TN 3726. Reach: record round 0.8380 (419/500), entity round 0.9120 (456/500), combined 0.9660.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 637.5 s.

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 480 | 1766 | 0.6215 | 0.9000 | 0.7353 |
| shared keys >= 2 | 331 | 1848 | 0.6507 | 0.8680 | 0.7438 |
| shared keys >= 3 | 118 | 1955 | 0.7173 | 0.8220 | 0.7661 |
| blocker score >= 42.78 (accepted median) | 240 | 1870 | 0.6549 | 0.8540 | 0.7413 |
| blocker score >= 64.55 (accepted upper quartile) | 121 | 1943 | 0.6678 | 0.8200 | 0.7361 |
| title Jaccard >= 0.5 | 104 | 1960 | 0.7473 | 0.8280 | 0.7856 |
| shared keys >= 2 or title Jaccard >= 0.5 | 352 | 1838 | 0.6408 | 0.8740 | 0.7394 |
| shared keys >= 2 and title Jaccard >= 0.5 | 83 | 1974 | 0.7509 | 0.8200 | 0.7839 |
