# Blocking board — WDC Block small

Generated: 2026-12-26T00:26:32.390Z. Tables A/B: 5,000 × 5,000 = 25,000,000 pairs; test set 4,500 pairs, 500 positives.

## Candidate-set variants (shipped WDC Products pair-wise passes)

| Variant | Candidates | Reduction | Recall | Hits | Blocking ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| shipped (title, title digit runs) | 302,270 | 98.79% | 0.9440 | 472/500 | 461 |
| title word pass only | 272,198 | 98.91% | 0.9300 | 465/500 | 363 |
| + description word pass | 1,082,601 | 95.67% | 0.9600 | 480/500 | 2,951 |
| frequency ceiling 500 | 1,237,259 | 95.05% | 0.9980 | 499/500 | 503 |
| cosine top-k k=50 (title words, no digit runs) | 243,403 | 99.03% | 0.9760 | 488/500 | 495 |
| cosine top-k k=50 (title words + digit runs) | 244,783 | 99.02% | 0.9820 | 491/500 | 433 |
| cosine top-k k=80 (title words + digit runs) | 384,938 | 98.46% | 0.9900 | 495/500 | 459 |
| bm25 top-k k=50 (title words + digit runs) | 244,783 | 99.02% | 0.9840 | 492/500 | 530 |
| bm253 top-k k=50 (trigram keys, bm25) | 249,948 | 99.00% | 0.9680 | 484/500 | 1,879 |
| bm253 top-k k=100 (trigram keys, bm25) | 499,788 | 98.00% | 0.9860 | 493/500 | 1,666 |

## End-to-end on the labelled test universe (shipped configuration)

| Metric | Value |
| --- | ---: |
| Labelled universe | 4,500 |
| Labelled pairs in candidates | 1,739 |
| Precision | 0.3728 |
| Recall | 0.8380 |
| F1 | 0.5160 |
| Cut (bits) | -2.6837 |
| Total ms | 3,922 |

## Ranked-retrieval variants end-to-end on the same universe

| Variant | In universe | Precision | Recall | F1 | Cut (bits) | Total ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| cosine top-k k=50 (title words, no digit runs) | 1,850 | 0.3682 | 0.8520 | 0.5142 | -2.3175 | 3,856 |
| cosine top-k k=50 (title words + digit runs) | 1,845 | 0.3685 | 0.8600 | 0.5159 | -2.1465 | 3,635 |
| cosine top-k k=80 (title words + digit runs) | 1,916 | 0.3680 | 0.8640 | 0.5161 | -3.0156 | 3,750 |

## Published baseline (WDC Block small, Table 4 of the SC-Block paper)

| Blocker | k | Recall | Candidate set |
| --- | ---: | ---: | ---: |
| BM25 | 50 | 96.86% | 250,000 |
| BM25-3 | 50 | 94.17% | 250,000 |
| SC-Block (large dev) | 14 | 93.50% | 70,000 |
| SC-Block (medium dev) | 50 | 92.60% | 250,000 |
| SC-Block (small dev) | 50 | 71.75% | 250,000 |

Published rows are nearest-neighbour blockers with k tuned for 99.5% recall on the validation split; the shipped rows are token blocking with a document-frequency ceiling, and the `cosine top-k` rows are entity-resolver's own ranked-retrieval pass (`strategy: topk`, idf-weighted cosine over title words plus embedded digit runs, no fitted k). Protocol differs, so the comparison is the operating point (recall at a candidate-set size), not a like-for-like leaderboard row.
