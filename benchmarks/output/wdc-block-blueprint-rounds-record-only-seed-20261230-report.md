# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001399): Two records describe the same entity when their normalized titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token set, with brand and description corroborating rather than contradicting.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 14,831,901 | 209,900 | 5,156,591 | $2.941629 |
| DesignKeys | 1 | — | — | 27,246 | 56 | 13,568 | $0.004233 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 14,886,209 | 211,373 | 5,197,039 | **$2.947261** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,986 merge(s) → 2,014 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 826 values replaced, payload 56,536 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `title` | digits | — |

Entity round: 2,014 units, 4245 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,014 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8012 | 0.8060 | 0.8036 | 0.9562 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8012** | **0.8060** | **0.8036** | 0.9562 | 0.9500 (475/500) | $2.947261 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 403, FP 100, FN 97, TN 3900. Reach: record round 0.8380 (419/500), entity round 0.8060 (403/500), combined 0.9500.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 537.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 88373 | 2014 | 0.8012 | 0.8060 | 0.8036 |
| title Jaccard >= 0.3 | 74410 | 2216 | 0.7881 | 0.7140 | 0.7492 |
| title Jaccard >= 0.5 | 48953 | 3006 | 0.7842 | 0.5160 | 0.6224 |
| title Jaccard >= 0.7 | 26080 | 4221 | 0.9008 | 0.2360 | 0.3740 |
| BM25 score >= 46.50 (accepted median) | 44188 | 3529 | 0.8566 | 0.4660 | 0.6036 |
| BM25 score >= 60.78 (accepted upper quartile) | 22101 | 5190 | 0.8947 | 0.2040 | 0.3322 |
| rank <= 5 | 33915 | 2426 | 0.8820 | 0.6580 | 0.7537 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 54252 | 2721 | 0.7967 | 0.5880 | 0.6766 |
| title Jaccard >= 0.5 and BM25 score >= median | 30199 | 4179 | 0.8663 | 0.3240 | 0.4716 |
