# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.002721): IDENTIFIES: The 'brand' field is the primary identifier for this dataset, containing synthetic representations of real-world brand names (e.g., 'Nclvt', 'Ergkr', 'Fcchu'). The 'title' field contains synthetic product names that often include the brand name and model numbers. HARMLESS: Differences in the 'description' field, such as word order, punctuation, or the presence of generic filler text (e.g., 'Wfu', 'amsf', 'rtz'), do not change the identity. VARIANT: Differences in the 'title' field, such as model numbers, version numbers, or slight variations in the synthetic brand name spelling, indicate different entities. SAME MEANS: Two records represent the same entity if they share the same synthetic brand name.

Corpus: 2,000 records (1,000 left × 1,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider zhipu/glm-4.7-flashx.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,973 | 1,973 | 0 | 3,141,544 | 51,887 | 0 | $0.319343 |
| DesignKeys | 1 | — | — | 0 | 0 | 0 | $0.000000 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 1,975 | — | — | 3,168,345 | 52,294 | 0 | **$0.322064** |

Record round: 1,973 non-empty lists over 26,558 distinct BM25 pairs; 1,934 merge(s) → 66 clusters.

Entity-round gate: always — candidate coverage 0.0000 (threshold 0.8500), record-round unit density 0.0330; auto would skip the entity round.

DesignKeys skipped: the entity round is disabled (no hosted call, zero tokens).

Entity round: 66 units, 0 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 66 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 167 | 0.4800 | 0.6000 | 0.5333 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 167 | 0.2368 | 0.9000 | 0.3750 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 167 | 0.1258 | 1.0000 | 0.2235 | 0.1677 | — | same run |
| **Blueprint two-round execution** | 167 | **0.1258** | **1.0000** | **0.2235** | 0.1677 | 1.0000 (20/20) | $0.322064 |

Evaluation: 167 official labelled pairs (20 positives; 4333 skipped outside the corpus); TP 20, FP 139, FN 0, TN 8. Reach: record round 0.9000 (18/20), entity round 1.0000 (20/20), combined 1.0000.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T05:56:46.693Z; wall time 2236.8 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 12895 | 66 | 0.1258 | 1.0000 | 0.2235 |
| selected by both directions | 7602 | 577 | 0.3529 | 0.9000 | 0.5070 |
| title Jaccard >= 0.3 | 6776 | 593 | 0.2361 | 0.8500 | 0.3696 |
| title Jaccard >= 0.5 | 3282 | 1047 | 0.2895 | 0.5500 | 0.3793 |
| title Jaccard >= 0.7 | 1314 | 1507 | 0.3333 | 0.1000 | 0.1538 |
| BM25 score >= 31.41 (accepted median) | 6448 | 607 | 0.2794 | 0.9500 | 0.4318 |
| BM25 score >= 43.30 (accepted upper quartile) | 3224 | 1057 | 0.3488 | 0.7500 | 0.4762 |
| rank <= 5 | 6176 | 301 | 0.2597 | 1.0000 | 0.4124 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 4640 | 795 | 0.3091 | 0.8500 | 0.4533 |
| title Jaccard >= 0.5 and BM25 score >= median | 2866 | 1113 | 0.2973 | 0.5500 | 0.3860 |
| selected by both directions or title Jaccard >= 0.5 | 8154 | 518 | 0.3016 | 0.9500 | 0.4578 |
