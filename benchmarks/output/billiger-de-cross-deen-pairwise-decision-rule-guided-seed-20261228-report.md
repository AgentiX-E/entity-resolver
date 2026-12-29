# Per-pair LLM decision — billiger-de-cross-deen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1694041 prompt + 228610 completion; cost $0.301216 + design $0.000000; $0.0680 per 1,000 pairs
- Budget: estimated $0.085239; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.26 | 66.67 | 75.59 | 226 | 33 | 113 | 4055 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 87.26 | 66.67 | 75.59 | 226 | 33 | 113 | 4055 |
| 0.3 | 87.26 | 66.67 | 75.59 | 226 | 33 | 113 | 4055 |
| 0.5 | 87.26 | 66.67 | 75.59 | 226 | 33 | 113 | 4055 |
| 0.7 | 88.14 | 65.78 | 75.34 | 223 | 30 | 116 | 4058 |
| 0.9 | 88.10 | 65.49 | 75.13 | 222 | 30 | 117 | 4058 |

Wall: 393788 ms; generated 2026-12-29T15:20:48.741Z.
