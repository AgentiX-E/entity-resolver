# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1193013 prompt + 234271 completion; cost $0.232639 + design $0.000000; $0.0523 per 1,000 pairs
- Budget: estimated $0.085765; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 27.36 | 96.55 | 42.64 | 336 | 892 | 12 | 3207 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 21.32 | 100.00 | 35.15 | 348 | 1284 | 0 | 2815 |
| 0.3 | 25.85 | 98.56 | 40.96 | 343 | 984 | 5 | 3115 |
| 0.5 | 27.36 | 96.55 | 42.64 | 336 | 892 | 12 | 3207 |
| 0.7 | 29.12 | 94.54 | 44.52 | 329 | 801 | 19 | 3298 |
| 0.9 | 50.00 | 83.33 | 62.50 | 290 | 290 | 58 | 3809 |

Wall: 435092 ms; generated 2026-12-29T09:39:55.452Z.
