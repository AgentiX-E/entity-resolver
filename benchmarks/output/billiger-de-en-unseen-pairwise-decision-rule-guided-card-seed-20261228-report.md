# Per-pair LLM decision — billiger-de-en-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided-card (identity card from the design call)
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 2339289 prompt + 234221 completion; cost $0.393137 + design $0.001299; $0.0887 per 1,000 pairs
- Budget: estimated $0.087064; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.17 | 67.24 | 74.76 | 234 | 44 | 114 | 4055 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.17 | 67.24 | 74.76 | 234 | 44 | 114 | 4055 |
| 0.3 | 84.17 | 67.24 | 74.76 | 234 | 44 | 114 | 4055 |
| 0.5 | 84.17 | 67.24 | 74.76 | 234 | 44 | 114 | 4055 |
| 0.7 | 84.31 | 66.38 | 74.28 | 231 | 43 | 117 | 4056 |
| 0.9 | 84.31 | 66.38 | 74.28 | 231 | 43 | 117 | 4056 |

Wall: 474421 ms; generated 2026-12-29T14:09:05.787Z.
