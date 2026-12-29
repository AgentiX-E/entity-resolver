# Per-pair LLM decision — billiger-de-cross-random (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1689748 prompt + 228097 completion; cost $0.300485 + design $0.000000; $0.0679 per 1,000 pairs
- Budget: estimated $0.085239; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 88.93 | 66.37 | 76.01 | 225 | 28 | 114 | 4060 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 88.93 | 66.37 | 76.01 | 225 | 28 | 114 | 4060 |
| 0.3 | 88.93 | 66.37 | 76.01 | 225 | 28 | 114 | 4060 |
| 0.5 | 88.93 | 66.37 | 76.01 | 225 | 28 | 114 | 4060 |
| 0.7 | 89.07 | 64.90 | 75.09 | 220 | 27 | 119 | 4061 |
| 0.9 | 88.98 | 64.31 | 74.66 | 218 | 27 | 121 | 4061 |

Wall: 385645 ms; generated 2026-12-29T15:22:55.547Z.
