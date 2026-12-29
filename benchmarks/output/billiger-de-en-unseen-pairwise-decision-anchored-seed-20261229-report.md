# Per-pair LLM decision — billiger-de-en-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1783414 prompt + 226047 completion; cost $0.313024 + design $0.009789; $0.0726 per 1,000 pairs
- Budget: estimated $0.095554; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 49.52 | 88.22 | 63.43 | 307 | 313 | 41 | 3786 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 46.58 | 89.94 | 61.37 | 313 | 359 | 35 | 3740 |
| 0.3 | 47.34 | 89.66 | 61.97 | 312 | 347 | 36 | 3752 |
| 0.5 | 49.52 | 88.22 | 63.43 | 307 | 313 | 41 | 3786 |
| 0.7 | 54.95 | 84.48 | 66.59 | 294 | 241 | 54 | 3858 |
| 0.9 | 61.56 | 77.30 | 68.54 | 269 | 168 | 79 | 3931 |

Wall: 440246 ms; generated 2026-12-29T13:16:43.253Z.
