# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1186415 prompt + 232825 completion; cost $0.231322 + design $0.000000; $0.0523 per 1,000 pairs
- Budget: estimated $0.085239; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 30.57 | 95.87 | 46.36 | 325 | 738 | 14 | 3350 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 21.71 | 99.41 | 35.64 | 337 | 1215 | 2 | 2873 |
| 0.3 | 28.40 | 97.94 | 44.03 | 332 | 837 | 7 | 3251 |
| 0.5 | 30.57 | 95.87 | 46.36 | 325 | 738 | 14 | 3350 |
| 0.7 | 32.81 | 92.92 | 48.50 | 315 | 645 | 24 | 3443 |
| 0.9 | 53.77 | 82.01 | 64.95 | 278 | 239 | 61 | 3849 |

Wall: 468597 ms; generated 2026-12-29T07:07:13.383Z.
