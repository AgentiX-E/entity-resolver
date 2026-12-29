# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1770779 prompt + 233742 completion; cost $0.313414 + design $0.000000; $0.0708 per 1,000 pairs
- Budget: estimated $0.085239; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 89.56 | 65.78 | 75.85 | 223 | 26 | 116 | 4062 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 89.56 | 65.78 | 75.85 | 223 | 26 | 116 | 4062 |
| 0.3 | 89.56 | 65.78 | 75.85 | 223 | 26 | 116 | 4062 |
| 0.5 | 89.56 | 65.78 | 75.85 | 223 | 26 | 116 | 4062 |
| 0.7 | 90.12 | 64.60 | 75.26 | 219 | 24 | 120 | 4064 |
| 0.9 | 90.83 | 64.31 | 75.30 | 218 | 22 | 121 | 4066 |

Wall: 395845 ms; generated 2026-12-29T15:20:16.802Z.
