# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1780017 prompt + 237032 completion; cost $0.315630 + design $0.000000; $0.0710 per 1,000 pairs
- Budget: estimated $0.085765; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 82.94 | 69.83 | 75.82 | 243 | 50 | 105 | 4049 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 82.94 | 69.83 | 75.82 | 243 | 50 | 105 | 4049 |
| 0.3 | 82.94 | 69.83 | 75.82 | 243 | 50 | 105 | 4049 |
| 0.5 | 82.94 | 69.83 | 75.82 | 243 | 50 | 105 | 4049 |
| 0.7 | 83.28 | 68.68 | 75.28 | 239 | 48 | 109 | 4051 |
| 0.9 | 83.22 | 68.39 | 75.08 | 238 | 48 | 110 | 4051 |

Wall: 476516 ms; generated 2026-12-29T13:25:57.998Z.
