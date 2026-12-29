# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1693598 prompt + 230940 completion; cost $0.301802 + design $0.000000; $0.0682 per 1,000 pairs
- Budget: estimated $0.085239; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 85.08 | 62.24 | 71.89 | 211 | 37 | 128 | 4051 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.08 | 62.24 | 71.89 | 211 | 37 | 128 | 4051 |
| 0.3 | 85.08 | 62.24 | 71.89 | 211 | 37 | 128 | 4051 |
| 0.5 | 85.08 | 62.24 | 71.89 | 211 | 37 | 128 | 4051 |
| 0.7 | 85.66 | 61.65 | 71.70 | 209 | 35 | 130 | 4053 |
| 0.9 | 85.95 | 61.36 | 71.60 | 208 | 34 | 131 | 4054 |

Wall: 373961 ms; generated 2026-12-29T15:21:35.457Z.
