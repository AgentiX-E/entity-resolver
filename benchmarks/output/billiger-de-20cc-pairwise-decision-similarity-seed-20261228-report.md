# Per-pair LLM decision — billiger-de-20cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4429 (in slice 4429, scored 4429, skipped 0); positives 347, negatives 4082
- Calls: 4429; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1160327 prompt + 214576 completion; cost $0.222586 + design $0.000000; $0.0503 per 1,000 pairs
- Budget: estimated $0.085258; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 56.15 | 97.41 | 71.23 | 338 | 264 | 9 | 3818 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 45.29 | 99.71 | 62.29 | 346 | 418 | 1 | 3664 |
| 0.3 | 54.27 | 98.85 | 70.07 | 343 | 289 | 4 | 3793 |
| 0.5 | 56.15 | 97.41 | 71.23 | 338 | 264 | 9 | 3818 |
| 0.7 | 58.87 | 95.68 | 72.89 | 332 | 232 | 15 | 3850 |
| 0.9 | 73.43 | 84.44 | 78.55 | 293 | 106 | 54 | 3976 |

Wall: 414678 ms; generated 2026-12-29T09:39:44.242Z.
