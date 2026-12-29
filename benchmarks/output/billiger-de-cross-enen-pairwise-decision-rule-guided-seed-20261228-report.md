# Per-pair LLM decision — billiger-de-cross-enen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1616860 prompt + 222200 completion; cost $0.288603 + design $0.000000; $0.0652 per 1,000 pairs
- Budget: estimated $0.085239; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 88.76 | 65.19 | 75.17 | 221 | 28 | 118 | 4060 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 88.76 | 65.19 | 75.17 | 221 | 28 | 118 | 4060 |
| 0.3 | 88.76 | 65.19 | 75.17 | 221 | 28 | 118 | 4060 |
| 0.5 | 88.76 | 65.19 | 75.17 | 221 | 28 | 118 | 4060 |
| 0.7 | 88.52 | 63.72 | 74.10 | 216 | 28 | 123 | 4060 |
| 0.9 | 89.54 | 63.13 | 74.05 | 214 | 25 | 125 | 4063 |

Wall: 384088 ms; generated 2026-12-29T15:22:39.129Z.
