# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.001284): Two records denote the same entity when their titles and/or descriptions agree on the same distinctive product name, model code, or brand-plus-model token sequence, allowing for minor lexical variation and punctuation differences.

Corpus: 2,000 records (1,000 left × 1,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 1,973 | 1,973 | 0 | 3,024,012 | 122,577 | 457,827 | $0.782833 |
| DesignKeys | 1 | — | — | 25,022 | 55 | 12,928 | $0.003771 |
| Entity round | 583 | 583 | 0 | 390,286 | 2,929 | 37,632 | $0.101027 |
| **Total** | 2,558 | — | — | 3,465,769 | 126,730 | 534,627 | **$0.888916** |

Record round: 1,973 non-empty lists over 26,558 distinct BM25 pairs; 1,183 merge(s) → 817 clusters.

Entity-round gate: auto — unit density 0.4085 (threshold 0.2500), entity round kept.

DesignKeys evidence: 39 merged-cluster pair(s) across 6 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 756 values replaced, payload 53,239 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 817 units, 1596 selective key(s) (dropped 0 above s=50), 583 non-empty candidate lists over 4,704 unit pairs; 36 unit merge(s) → 781 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 167 | 0.4800 | 0.6000 | 0.5333 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 167 | 0.2368 | 0.9000 | 0.3750 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 167 | 0.8696 | 1.0000 | 0.9302 | 0.9820 | — | same run |
| **Blueprint two-round execution** | 167 | **0.7143** | **1.0000** | **0.8333** | 0.9521 | 1.0000 (20/20) | $0.888916 |

Evaluation: 167 official labelled pairs (20 positives; 4333 skipped outside the corpus); TP 20, FP 8, FN 0, TN 139. Reach: record round 0.9000 (18/20), entity round 1.0000 (20/20), combined 1.0000.

Protocol notes: anchored decisions return a candidate subset applied locally; entity-round representatives are model-written (790 model-written, 27 deterministic fallback); anchored prompt plain style with code signatures and a 80-character value cap; identity card sentence style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token or cost budget stopped early: no; generated at 2026-12-29T03:20:20.867Z; wall time 174.9 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 4686 | 817 | 0.8696 | 1.0000 | 0.9302 |
| selected by both directions | 4078 | 966 | 0.9412 | 0.8000 | 0.8649 |
| title Jaccard >= 0.3 | 3768 | 943 | 0.8500 | 0.8500 | 0.8500 |
| title Jaccard >= 0.5 | 2352 | 1220 | 0.7857 | 0.5500 | 0.6471 |
| title Jaccard >= 0.7 | 1153 | 1570 | 1.0000 | 0.1000 | 0.1818 |
| BM25 score >= 42.41 (accepted median) | 2357 | 1225 | 0.8824 | 0.7500 | 0.8108 |
| BM25 score >= 55.09 (accepted upper quartile) | 1173 | 1546 | 1.0000 | 0.3500 | 0.5185 |
| rank <= 5 | 3677 | 850 | 0.8636 | 0.9500 | 0.9048 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 2658 | 1129 | 0.8421 | 0.8000 | 0.8205 |
| title Jaccard >= 0.5 and BM25 score >= median | 1557 | 1437 | 0.8000 | 0.4000 | 0.5333 |
| selected by both directions or title Jaccard >= 0.5 | 4242 | 910 | 0.8500 | 0.8500 | 0.8500 |

**Entity-merge gate sweep (same entity decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 43 | 781 | 0.7143 | 1.0000 | 0.8333 |
| shared keys >= 2 | 30 | 793 | 0.7143 | 1.0000 | 0.8333 |
| shared keys >= 3 | 9 | 809 | 0.7407 | 1.0000 | 0.8511 |
| blocker score >= 40.82 (accepted median) | 22 | 799 | 0.7407 | 1.0000 | 0.8511 |
| blocker score >= 47.32 (accepted upper quartile) | 12 | 806 | 0.7407 | 1.0000 | 0.8511 |
| title Jaccard >= 0.5 | 10 | 808 | 0.7407 | 1.0000 | 0.8511 |
| shared keys >= 2 or title Jaccard >= 0.5 | 30 | 793 | 0.7143 | 1.0000 | 0.8333 |
| shared keys >= 2 and title Jaccard >= 0.5 | 10 | 808 | 0.7407 | 1.0000 | 0.8511 |
