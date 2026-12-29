# Per-pair LLM decision — billiger-de-50cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided-card (identity card from the design call)
- Labelled pairs: 4418 (in slice 4418, scored 4418, skipped 0); positives 326, negatives 4092
- Calls: 4418; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 2386393 prompt + 229830 completion; cost $0.398490 + design $0.001266; $0.0905 per 1,000 pairs
- Budget: estimated $0.086134; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4418

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 92.27 | 65.95 | 76.92 | 215 | 18 | 111 | 4074 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 92.27 | 65.95 | 76.92 | 215 | 18 | 111 | 4074 |
| 0.3 | 92.27 | 65.95 | 76.92 | 215 | 18 | 111 | 4074 |
| 0.5 | 92.27 | 65.95 | 76.92 | 215 | 18 | 111 | 4074 |
| 0.7 | 92.24 | 65.64 | 76.70 | 214 | 18 | 112 | 4074 |
| 0.9 | 91.89 | 62.58 | 74.45 | 204 | 18 | 122 | 4074 |

Wall: 456358 ms; generated 2026-12-29T14:10:14.724Z.
