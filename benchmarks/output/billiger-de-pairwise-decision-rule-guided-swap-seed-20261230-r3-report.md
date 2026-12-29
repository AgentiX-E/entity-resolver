# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3541558 prompt + 468261 completion; cost $0.812275 + design $0.000000; $0.1835 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.68 | 71.39 | 78.70 | 242 | 34 | 97 | 4054 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.96 | 72.27 | 78.53 | 245 | 40 | 94 | 4048 |
| 0.3 | 86.57 | 72.27 | 78.78 | 245 | 38 | 94 | 4050 |
| 0.5 | 87.68 | 71.39 | 78.70 | 242 | 34 | 97 | 4054 |
| 0.7 | 94.22 | 62.54 | 75.18 | 212 | 13 | 127 | 4075 |
| 0.9 | 93.98 | 59.88 | 73.15 | 203 | 13 | 136 | 4075 |

Wall: 505668 ms; generated 2026-12-29T23:44:27.084Z.
