# Per-pair LLM decision — billiger-de-cross-random (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3379496 prompt + 456849 completion; cost $0.781147 + design $0.000000; $0.1765 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 85.21 | 71.39 | 77.69 | 242 | 42 | 97 | 4046 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.41 | 73.45 | 78.55 | 249 | 46 | 90 | 4042 |
| 0.3 | 84.59 | 72.86 | 78.29 | 247 | 45 | 92 | 4043 |
| 0.5 | 85.21 | 71.39 | 77.69 | 242 | 42 | 97 | 4046 |
| 0.7 | 93.95 | 59.59 | 72.92 | 202 | 13 | 137 | 4075 |
| 0.9 | 93.87 | 58.70 | 72.23 | 199 | 13 | 140 | 4075 |

Wall: 557129 ms; generated 2026-12-29T18:30:57.968Z.
