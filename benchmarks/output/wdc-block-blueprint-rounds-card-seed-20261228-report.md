# Blueprint execution rounds — WDC Block small

Identity card (DesignRules, one hosted call over 400 pseudonymized records, $0.007720): IDENTIFIES: a product listing is identified by brand plus model code or part number embedded in the title (alphanumeric tokens with digits, e.g. letter-digit-letter patterns, hyphenated codes, parenthesized codes); a matching brand and a matching model code are decisive together, while brand alone or a generic title alone needs corroboration from description. HARMLESS: word order, punctuation, capitalization, trademark symbols, missing description or brand, reworded generic words, and translated generic terms do not change identity. VARIANT: different model suffix, capacity, size, colour, pack count, edition, generation, or numeric specification makes a different entity. SAME MEANS: same brand and same model/part code, or near-identical title with matching distinctive alphanumeric tokens.

Corpus: 10,000 records (5,000 left × 5,000 right, annotation columns excluded); BM25 k=20 mutual-neighbour lists, candidate cap 59, selectivity s=50; provider deepseek/deepseek-chat.

| Round | Calls | Parsed | Failed | Prompt tok | Completion tok | Cached tok | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Record round | 9,886 | 9,886 | 0 | 16,018,221 | 201,712 | 6,384,435 | $2.960943 |
| DesignKeys | 1 | — | — | 26,863 | 52 | 12,928 | $0.004286 |
| Entity round | 0 | 0 | 0 | 0 | 0 | 0 | $0.000000 |
| **Total** | 9,888 | — | — | 16,071,649 | 202,434 | 6,397,363 | **$2.972949** |

Record round: 9,886 non-empty lists over 137,241 distinct BM25 pairs; 7,926 merge(s) → 2,074 clusters.

DesignKeys evidence: 49 merged-cluster pair(s) across 7 differing-field strata, 40 kept-apart pair(s), 200 random record(s); 830 values replaced, payload 57,416 characters, dropped 0 pair(s) / 0 record(s) for the budget.

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 8 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 6 |
| 4 | `description` | prefix | 10 |

Entity round: 2,074 units, 4400 selective key(s) (dropped 0 above s=50), 0 non-empty candidate lists over 0 unit pairs; 0 unit merge(s) → 2,074 final clusters.

| Reading | Pairs evaluated | Precision | Recall | F1 | Accuracy | Reach | Cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-token Fellegi–Sunter base (best cut) | 4,500 | 0.4595 | 0.5680 | 0.5081 | — | — | $0 |
| Zero-token base at fixed 0.5 cut | 4,500 | 0.3096 | 0.8540 | 0.4545 | — | — | $0 |
| Blueprint record round only (entity round disabled) | 4,500 | 0.8337 | 0.7820 | 0.8070 | 0.9584 | — | same run |
| **Blueprint two-round execution** | 4,500 | **0.8337** | **0.7820** | **0.8070** | 0.9584 | 0.9420 (471/500) | $2.972949 |

Evaluation: 4,500 official labelled pairs (500 positives; 0 skipped outside the corpus); TP 391, FP 78, FN 109, TN 3922. Reach: record round 0.8380 (419/500), entity round 0.7820 (391/500), combined 0.9420.

Protocol notes: anchored decisions return a candidate subset applied locally; representatives are the deterministic longest-value merge of each cluster; anchored prompt plain style with code signatures and a 80-character value cap; identity card structured style; record-round pair dedupe off (each list decided independently); entity-round candidate lists rank by shared selective keys then by the maximum record-round BM25 score over member pairs (the paper's blocker-score tie-break); the token budget stopped early: no; wall time 486.0 s.

**Record-merge gate sweep (same record decisions, same labelled pairs, zero extra tokens)**

| Gate | Accepted edges | Clusters | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| all accepted edges | 84282 | 2074 | 0.8337 | 0.7820 | 0.8070 |
| selected by both directions | 75370 | 2511 | 0.9032 | 0.6160 | 0.7325 |
| title Jaccard >= 0.3 | 71532 | 2274 | 0.8265 | 0.6860 | 0.7497 |
| title Jaccard >= 0.5 | 47449 | 3043 | 0.8350 | 0.5060 | 0.6301 |
| title Jaccard >= 0.7 | 25670 | 4233 | 0.9274 | 0.2300 | 0.3686 |
| BM25 score >= 46.88 (accepted median) | 42143 | 3603 | 0.8745 | 0.4460 | 0.5907 |
| BM25 score >= 61.17 (accepted upper quartile) | 21087 | 5247 | 0.9018 | 0.2020 | 0.3301 |
| rank <= 5 | 32726 | 2513 | 0.8989 | 0.6400 | 0.7477 |
| title Jaccard >= 0.5 or BM25 score >= upper quartile | 52289 | 2773 | 0.8430 | 0.5800 | 0.6872 |
| title Jaccard >= 0.5 and BM25 score >= median | 29164 | 4228 | 0.8649 | 0.3200 | 0.4672 |
| selected by both directions or title Jaccard >= 0.5 | 79001 | 2271 | 0.8512 | 0.6980 | 0.7670 |
