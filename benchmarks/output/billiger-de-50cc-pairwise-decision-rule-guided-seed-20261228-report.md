# Per-pair LLM decision — billiger-de-50cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4418 (in slice 4418, scored 4418, skipped 0); positives 326, negatives 4092
- Calls: 4418; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1767873 prompt + 229549 completion; cost $0.311820 + design $0.000000; $0.0706 per 1,000 pairs
- Budget: estimated $0.084868; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4418

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 91.51 | 72.70 | 81.03 | 237 | 22 | 89 | 4070 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 91.51 | 72.70 | 81.03 | 237 | 22 | 89 | 4070 |
| 0.3 | 91.51 | 72.70 | 81.03 | 237 | 22 | 89 | 4070 |
| 0.5 | 91.51 | 72.70 | 81.03 | 237 | 22 | 89 | 4070 |
| 0.7 | 91.34 | 71.17 | 80.00 | 232 | 22 | 94 | 4070 |
| 0.9 | 91.30 | 70.86 | 79.79 | 231 | 22 | 95 | 4070 |

Wall: 435659 ms; generated 2026-12-29T13:38:32.339Z.
