# Blocking board — classic ER benchmarks (Abt-Buy, Amazon-Google, Walmart-Amazon)

Generated: 2026-12-26T00:25:50.430Z. Every row runs through the SQL linkage path with the dataset's own blocking passes or a `strategy: topk` pass over word keys (plus embedded digit runs) or character tri-grams.

## Abt-Buy (1,081 × 1,092 = 1,180,452 pairs, 1,097 mapped positives)

| Variant | Scoring | k | Candidates | Reduction | Recall | Hits | Blocking ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| shipped token blocking | token | — | 15,163 | 98.715% | 0.8897 | 976/1097 | 86 |
| topk cosine k=5 (word keys + digit runs) | cosine | 5 | 5,402 | 99.542% | 0.9572 | 1050/1097 | 78 |
| topk bm25 k=5 (word keys + digit runs) | bm25 | 5 | 5,402 | 99.542% | 0.9608 | 1054/1097 | 82 |
| bm253 topk k=5 (trigram keys, bm25) | bm25 | 5 | 5,405 | 99.542% | 0.9617 | 1055/1097 | 198 |
| topk cosine k=8 (word keys + digit runs) | cosine | 8 | 8,619 | 99.270% | 0.9772 | 1072/1097 | 77 |
| topk bm25 k=8 (word keys + digit runs) | bm25 | 8 | 8,619 | 99.270% | 0.9818 | 1077/1097 | 83 |
| bm253 topk k=8 (trigram keys, bm25) | bm25 | 8 | 8,648 | 99.267% | 0.9772 | 1072/1097 | 190 |
| topk cosine k=10 (word keys + digit runs) | cosine | 10 | 10,758 | 99.089% | 0.9854 | 1081/1097 | 82 |
| topk bm25 k=10 (word keys + digit runs) | bm25 | 10 | 10,758 | 99.089% | 0.9836 | 1079/1097 | 82 |
| bm253 topk k=10 (trigram keys, bm25) | bm25 | 10 | 10,810 | 99.084% | 0.9790 | 1074/1097 | 194 |
| topk cosine k=12 (word keys + digit runs) | cosine | 12 | 12,894 | 98.908% | 0.9872 | 1083/1097 | 80 |
| topk bm25 k=12 (word keys + digit runs) | bm25 | 12 | 12,894 | 98.908% | 0.9863 | 1082/1097 | 82 |
| bm253 topk k=12 (trigram keys, bm25) | bm25 | 12 | 12,972 | 98.901% | 0.9790 | 1074/1097 | 187 |
| topk cosine k=20 (word keys + digit runs) | cosine | 20 | 21,385 | 98.188% | 0.9936 | 1090/1097 | 76 |
| topk bm25 k=20 (word keys + digit runs) | bm25 | 20 | 21,385 | 98.188% | 0.9936 | 1090/1097 | 84 |
| bm253 topk k=20 (trigram keys, bm25) | bm25 | 20 | 21,620 | 98.168% | 0.9872 | 1083/1097 | 191 |
| topk cosine k=50 (word keys + digit runs) | cosine | 50 | 51,399 | 95.646% | 0.9964 | 1093/1097 | 86 |
| topk bm25 k=50 (word keys + digit runs) | bm25 | 50 | 51,399 | 95.646% | 0.9973 | 1094/1097 | 85 |
| bm253 topk k=50 (trigram keys, bm25) | bm25 | 50 | 54,050 | 95.421% | 0.9927 | 1089/1097 | 187 |
| topk cosine k=100 (word keys + digit runs) | cosine | 100 | 94,522 | 91.993% | 0.9982 | 1095/1097 | 84 |
| topk bm25 k=100 (word keys + digit runs) | bm25 | 100 | 94,522 | 91.993% | 0.9991 | 1096/1097 | 86 |
| bm253 topk k=100 (trigram keys, bm25) | bm25 | 100 | 108,083 | 90.844% | 0.9927 | 1089/1097 | 194 |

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

## Amazon-Google (1,363 × 3,226 = 4,397,038 pairs, 1,300 mapped positives)

| Variant | Scoring | k | Candidates | Reduction | Recall | Hits | Blocking ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| shipped token blocking | token | — | 30,799 | 99.300% | 0.9400 | 1222/1300 | 131 |
| topk cosine k=5 (word keys + digit runs) | cosine | 5 | 6,627 | 99.849% | 0.9115 | 1185/1300 | 165 |
| topk bm25 k=5 (word keys + digit runs) | bm25 | 5 | 6,627 | 99.849% | 0.9200 | 1196/1300 | 157 |
| bm253 topk k=5 (trigram keys, bm25) | bm25 | 5 | 6,799 | 99.845% | 0.9069 | 1179/1300 | 447 |
| topk cosine k=8 (word keys + digit runs) | cosine | 8 | 10,479 | 99.762% | 0.9508 | 1236/1300 | 143 |
| topk bm25 k=8 (word keys + digit runs) | bm25 | 8 | 10,479 | 99.762% | 0.9615 | 1250/1300 | 159 |
| bm253 topk k=8 (trigram keys, bm25) | bm25 | 8 | 10,876 | 99.753% | 0.9531 | 1239/1300 | 443 |
| topk cosine k=10 (word keys + digit runs) | cosine | 10 | 13,019 | 99.704% | 0.9669 | 1257/1300 | 143 |
| topk bm25 k=10 (word keys + digit runs) | bm25 | 10 | 13,019 | 99.704% | 0.9746 | 1267/1300 | 156 |
| bm253 topk k=10 (trigram keys, bm25) | bm25 | 10 | 13,594 | 99.691% | 0.9638 | 1253/1300 | 439 |
| topk cosine k=12 (word keys + digit runs) | cosine | 12 | 15,538 | 99.647% | 0.9777 | 1271/1300 | 148 |
| topk bm25 k=12 (word keys + digit runs) | bm25 | 12 | 15,538 | 99.647% | 0.9792 | 1273/1300 | 158 |
| bm253 topk k=12 (trigram keys, bm25) | bm25 | 12 | 16,312 | 99.629% | 0.9723 | 1264/1300 | 446 |
| topk cosine k=20 (word keys + digit runs) | cosine | 20 | 25,347 | 99.424% | 0.9831 | 1278/1300 | 143 |
| topk bm25 k=20 (word keys + digit runs) | bm25 | 20 | 25,347 | 99.424% | 0.9838 | 1279/1300 | 160 |
| bm253 topk k=20 (trigram keys, bm25) | bm25 | 20 | 27,184 | 99.382% | 0.9862 | 1282/1300 | 440 |
| topk cosine k=50 (word keys + digit runs) | cosine | 50 | 59,445 | 98.648% | 0.9862 | 1282/1300 | 166 |
| topk bm25 k=50 (word keys + digit runs) | bm25 | 50 | 59,445 | 98.648% | 0.9869 | 1283/1300 | 163 |
| bm253 topk k=50 (trigram keys, bm25) | bm25 | 50 | 67,901 | 98.456% | 0.9915 | 1289/1300 | 440 |
| topk cosine k=100 (word keys + digit runs) | cosine | 100 | 110,497 | 97.487% | 0.9908 | 1288/1300 | 151 |
| topk bm25 k=100 (word keys + digit runs) | bm25 | 100 | 110,497 | 97.487% | 0.9931 | 1291/1300 | 161 |
| bm253 topk k=100 (trigram keys, bm25) | bm25 | 100 | 135,570 | 96.917% | 0.9954 | 1294/1300 | 462 |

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

## Walmart-Amazon (2,554 × 22,074 = 56,376,996 pairs, 193 test-split positives)

| Variant | Scoring | k | Candidates | Reduction | Recall | Hits | Blocking ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| shipped token blocking | token | — | 754,986 | 98.661% | 0.9948 | 192/193 | 983 |
| topk cosine k=5 (word keys + digit runs) | cosine | 5 | 12,770 | 99.977% | 0.9585 | 185/193 | 2,523 |
| topk bm25 k=5 (word keys + digit runs) | bm25 | 5 | 12,770 | 99.977% | 0.9585 | 185/193 | 2,691 |
| bm253 topk k=5 (trigram keys, bm25) | bm25 | 5 | 12,770 | 99.977% | 0.9534 | 184/193 | 9,480 |
| topk cosine k=8 (word keys + digit runs) | cosine | 8 | 20,432 | 99.964% | 0.9793 | 189/193 | 2,416 |
| topk bm25 k=8 (word keys + digit runs) | bm25 | 8 | 20,432 | 99.964% | 0.9741 | 188/193 | 2,679 |
| bm253 topk k=8 (trigram keys, bm25) | bm25 | 8 | 20,432 | 99.964% | 0.9689 | 187/193 | 8,535 |
| topk cosine k=10 (word keys + digit runs) | cosine | 10 | 25,540 | 99.955% | 0.9793 | 189/193 | 2,346 |
| topk bm25 k=10 (word keys + digit runs) | bm25 | 10 | 25,540 | 99.955% | 0.9793 | 189/193 | 2,763 |
| bm253 topk k=10 (trigram keys, bm25) | bm25 | 10 | 25,540 | 99.955% | 0.9741 | 188/193 | 8,338 |
| topk cosine k=12 (word keys + digit runs) | cosine | 12 | 30,648 | 99.946% | 0.9845 | 190/193 | 2,319 |
| topk bm25 k=12 (word keys + digit runs) | bm25 | 12 | 30,648 | 99.946% | 0.9896 | 191/193 | 2,554 |
| bm253 topk k=12 (trigram keys, bm25) | bm25 | 12 | 30,648 | 99.946% | 0.9741 | 188/193 | 8,299 |
| topk cosine k=20 (word keys + digit runs) | cosine | 20 | 51,080 | 99.909% | 0.9948 | 192/193 | 2,527 |
| topk bm25 k=20 (word keys + digit runs) | bm25 | 20 | 51,080 | 99.909% | 0.9896 | 191/193 | 2,721 |
| bm253 topk k=20 (trigram keys, bm25) | bm25 | 20 | 51,080 | 99.909% | 0.9948 | 192/193 | 8,129 |
| topk cosine k=50 (word keys + digit runs) | cosine | 50 | 127,700 | 99.773% | 0.9948 | 192/193 | 2,371 |
| topk bm25 k=50 (word keys + digit runs) | bm25 | 50 | 127,700 | 99.773% | 0.9948 | 192/193 | 2,506 |
| bm253 topk k=50 (trigram keys, bm25) | bm25 | 50 | 127,700 | 99.773% | 1.0000 | 193/193 | 8,044 |
| topk cosine k=100 (word keys + digit runs) | cosine | 100 | 255,400 | 99.547% | 1.0000 | 193/193 | 2,281 |
| topk bm25 k=100 (word keys + digit runs) | bm25 | 100 | 255,400 | 99.547% | 1.0000 | 193/193 | 2,558 |
| bm253 topk k=100 (trigram keys, bm25) | bm25 | 100 | 255,400 | 99.547% | 1.0000 | 193/193 | 8,165 |

### Published baselines (SC-Block paper, Table 4)

| Blocker | Labels | k | Pair completeness | Candidate set |
| --- | --- | ---: | ---: | ---: |
| SC-Block | supervised | 12 | 96.89% | 30,648 |
| BM25-3 | none | 12 | 98.96% | 30,648 |
| BM25 | none | 21 | 98.96% | 53,634 |
| JedAI | none | — | 98.45% | 172,250 |
| Auto | self-supervised | 50 | 93.26% | 127,700 |
| CTT | self-supervised | 50 | 92.23% | 127,700 |
| Barlow Twins | self-supervised | 26 | 98.45% | 66,404 |
| SimCLR | self-supervised | 23 | 96.37% | 58,742 |
| SBERT | supervised | 50 | 49.22% | 127,700 |

Published rows are the SC-Block paper`s nearest-neighbour blockers with k tuned for 99.5% pair completeness on the validation split and scored on its test split. Abt-Buy and Amazon-Google entity-resolver rows are measured on the complete mapping of the same tables, so for them the comparison is the operating point (recall at a candidate-set size) rather than a like-for-like split; Walmart-Amazon rows use the paper`s own test split (193 positives), so they are like-for-like with the published numbers. SC-Block and SBERT use positive labels; Auto, CTT, SimCLR and Barlow Twins are self-supervised; BM25, BM25-3 and JedAI are label-free.
