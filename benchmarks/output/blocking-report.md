# Blocking board — WDC Block small

Generated: 2026-12-25T14:23:39.364Z. Tables A/B: 5,000 × 5,000 = 25,000,000 pairs; test set 4,500 pairs, 500 positives.

## Candidate-set variants (shipped WDC Products pair-wise passes)

| Variant | Candidates | Reduction | Recall | Hits | Blocking ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| shipped (title, title digit runs) | 302,270 | 98.79% | 0.9440 | 472/500 | 452 |
| title word pass only | 272,198 | 98.91% | 0.9300 | 465/500 | 407 |
| + description word pass | 1,082,601 | 95.67% | 0.9600 | 480/500 | 3,182 |
| frequency ceiling 500 | 1,237,259 | 95.05% | 0.9980 | 499/500 | 591 |

## End-to-end on the labelled test universe (shipped configuration)

| Metric | Value |
| --- | ---: |
| Labelled universe | 4,500 |
| Labelled pairs in candidates | 1,739 |
| Precision | 0.3728 |
| Recall | 0.8380 |
| F1 | 0.5160 |
| Cut (bits) | -2.6837 |
| Total ms | 4,118 |

## Published baseline (WDC Block small, Table 4 of the SC-Block paper)

| Blocker | k | Recall | Candidate set |
| --- | ---: | ---: | ---: |
| BM25 | 50 | 96.86% | 250,000 |
| BM25-3 | 50 | 94.17% | 250,000 |
| SC-Block (large dev) | 14 | 93.50% | 70,000 |
| SC-Block (medium dev) | 50 | 92.60% | 250,000 |
| SC-Block (small dev) | 50 | 71.75% | 250,000 |

Published rows are nearest-neighbour blockers with k tuned for 99.5% recall on the validation split; the shipped rows are token blocking with a document-frequency ceiling. Protocol differs, so the comparison is the operating point (recall at a candidate-set size), not a like-for-like leaderboard row.
