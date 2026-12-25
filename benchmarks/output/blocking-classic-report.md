# Blocking board — classic ER benchmarks (Abt-Buy, Amazon-Google)

Generated: 2026-12-25T18:19:30.417Z. Every row runs through the SQL linkage path with the dataset's own blocking passes or a `strategy: topk` pass over title words plus embedded digit runs; recall is measured against the complete ground-truth mapping.

## Abt-Buy (1,081 × 1,092 = 1,180,452 pairs, 1,097 positives)

| Variant | Scoring | k | Candidates | Reduction | Recall | Hits | Blocking ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| shipped token blocking | token | — | 15,163 | 98.715% | 0.8897 | 976/1097 | 76 |
| topk cosine k=5 (title words + digit runs) | cosine | 5 | 5,402 | 99.542% | 0.9572 | 1050/1097 | 76 |
| topk cosine k=8 (title words + digit runs) | cosine | 8 | 8,619 | 99.270% | 0.9772 | 1072/1097 | 65 |
| topk cosine k=10 (title words + digit runs) | cosine | 10 | 10,758 | 99.089% | 0.9854 | 1081/1097 | 64 |
| topk cosine k=20 (title words + digit runs) | cosine | 20 | 21,385 | 98.188% | 0.9936 | 1090/1097 | 66 |
| topk cosine k=50 (title words + digit runs) | cosine | 50 | 51,399 | 95.646% | 0.9964 | 1093/1097 | 72 |
| topk cosine k=100 (title words + digit runs) | cosine | 100 | 94,522 | 91.993% | 0.9982 | 1095/1097 | 69 |
| topk bm25 k=5 (title words + digit runs) | bm25 | 5 | 5,402 | 99.542% | 0.9608 | 1054/1097 | 70 |
| topk bm25 k=8 (title words + digit runs) | bm25 | 8 | 8,619 | 99.270% | 0.9818 | 1077/1097 | 71 |
| topk bm25 k=10 (title words + digit runs) | bm25 | 10 | 10,758 | 99.089% | 0.9836 | 1079/1097 | 79 |
| topk bm25 k=20 (title words + digit runs) | bm25 | 20 | 21,385 | 98.188% | 0.9936 | 1090/1097 | 73 |
| topk bm25 k=50 (title words + digit runs) | bm25 | 50 | 51,399 | 95.646% | 0.9973 | 1094/1097 | 77 |
| topk bm25 k=100 (title words + digit runs) | bm25 | 100 | 94,522 | 91.993% | 0.9991 | 1096/1097 | 79 |

### Published baselines (SC-Block paper, Table 4)

| Blocker | Labels | k | Pair completeness | Candidate set |
| --- | --- | ---: | ---: | ---: |
| SC-Block | supervised | 5 | 99.51% | 5,405 |
| BM25-3 | none | 13 | 100.00% | 14,053 |
| BM25 | none | 7 | 94.66% | 7,567 |
| JedAI | none | — | 97.09% | 12,511 |
| Auto | self-supervised | 50 | 97.09% | 54,050 |
| CTT | self-supervised | 50 | 96.60% | 54,050 |
| Barlow Twins | self-supervised | 20 | 98.54% | 21,620 |
| SimCLR | self-supervised | 29 | 95.63% | 31,349 |
| SBERT | supervised | 26 | 85.92% | 28,106 |

## Amazon-Google (1,363 × 3,226 = 4,397,038 pairs, 1,300 positives)

| Variant | Scoring | k | Candidates | Reduction | Recall | Hits | Blocking ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| shipped token blocking | token | — | 30,799 | 99.300% | 0.9400 | 1222/1300 | 119 |
| topk cosine k=5 (title words + digit runs) | cosine | 5 | 6,627 | 99.849% | 0.9115 | 1185/1300 | 123 |
| topk cosine k=8 (title words + digit runs) | cosine | 8 | 10,479 | 99.762% | 0.9508 | 1236/1300 | 120 |
| topk cosine k=10 (title words + digit runs) | cosine | 10 | 13,019 | 99.704% | 0.9669 | 1257/1300 | 118 |
| topk cosine k=20 (title words + digit runs) | cosine | 20 | 25,347 | 99.424% | 0.9831 | 1278/1300 | 140 |
| topk cosine k=50 (title words + digit runs) | cosine | 50 | 59,445 | 98.648% | 0.9862 | 1282/1300 | 124 |
| topk cosine k=100 (title words + digit runs) | cosine | 100 | 110,497 | 97.487% | 0.9908 | 1288/1300 | 122 |
| topk bm25 k=5 (title words + digit runs) | bm25 | 5 | 6,627 | 99.849% | 0.9192 | 1195/1300 | 132 |
| topk bm25 k=8 (title words + digit runs) | bm25 | 8 | 10,479 | 99.762% | 0.9608 | 1249/1300 | 132 |
| topk bm25 k=10 (title words + digit runs) | bm25 | 10 | 13,019 | 99.704% | 0.9746 | 1267/1300 | 131 |
| topk bm25 k=20 (title words + digit runs) | bm25 | 20 | 25,347 | 99.424% | 0.9838 | 1279/1300 | 131 |
| topk bm25 k=50 (title words + digit runs) | bm25 | 50 | 59,445 | 98.648% | 0.9869 | 1283/1300 | 133 |
| topk bm25 k=100 (title words + digit runs) | bm25 | 100 | 110,497 | 97.487% | 0.9931 | 1291/1300 | 138 |

### Published baselines (SC-Block paper, Table 4)

| Blocker | Labels | k | Pair completeness | Candidate set |
| --- | --- | ---: | ---: | ---: |
| SC-Block | supervised | 8 | 99.57% | 10,904 |
| BM25-3 | none | 27 | 100.00% | 36,801 |
| BM25 | none | 29 | 98.72% | 39,527 |
| JedAI | none | — | 97.86% | 20,360 |
| Auto | self-supervised | 50 | 94.87% | 68,150 |
| CTT | self-supervised | 50 | 94.87% | 68,150 |
| Barlow Twins | self-supervised | 30 | 97.86% | 40,890 |
| SimCLR | self-supervised | 30 | 97.86% | 40,890 |
| SBERT | supervised | 30 | 50.85% | 40,890 |

Published rows are the SC-Block paper`s nearest-neighbour blockers with k tuned for 99.5% pair completeness on the validation split and scored on its test split; the entity-resolver rows are measured on the complete mapping of the same tables, so the comparison is the operating point (recall at a candidate-set size) rather than a like-for-like split. SC-Block and SBERT use positive labels; Auto, CTT, SimCLR and Barlow Twins are self-supervised; BM25, BM25-3 and JedAI are label-free.
