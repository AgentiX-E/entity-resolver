# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 4, declined 0
- Tokens: 1947183 prompt + 248521 completion; cost $0.342244 + design $0.001332; $0.0773 per 1,000 pairs
- Budget: estimated $0.087097; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 52.10 | 89.08 | 65.75 | 310 | 285 | 38 | 3814 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 45.83 | 93.10 | 61.42 | 324 | 383 | 24 | 3716 |
| 0.3 | 48.04 | 91.38 | 62.97 | 318 | 344 | 30 | 3755 |
| 0.5 | 52.10 | 89.08 | 65.75 | 310 | 285 | 38 | 3814 |
| 0.7 | 57.83 | 85.92 | 69.13 | 299 | 218 | 49 | 3881 |
| 0.9 | 66.02 | 78.74 | 71.82 | 274 | 141 | 74 | 3958 |

Wall: 3735023 ms; generated 2026-12-29T11:19:55.764Z.
