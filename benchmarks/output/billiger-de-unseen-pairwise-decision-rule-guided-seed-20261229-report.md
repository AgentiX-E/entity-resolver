# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1780017 prompt + 235109 completion; cost $0.315050 + design $0.000000; $0.0708 per 1,000 pairs
- Budget: estimated $0.085765; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 85.22 | 71.26 | 77.62 | 248 | 43 | 100 | 4056 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.22 | 71.26 | 77.62 | 248 | 43 | 100 | 4056 |
| 0.3 | 85.22 | 71.26 | 77.62 | 248 | 43 | 100 | 4056 |
| 0.5 | 85.22 | 71.26 | 77.62 | 248 | 43 | 100 | 4056 |
| 0.7 | 85.31 | 70.11 | 76.97 | 244 | 42 | 104 | 4057 |
| 0.9 | 85.56 | 69.83 | 76.90 | 243 | 41 | 105 | 4058 |

Wall: 465002 ms; generated 2026-12-29T13:38:19.375Z.
