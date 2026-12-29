# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3541558 prompt + 467693 completion; cost $0.811918 + design $0.000000; $0.1834 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 88.32 | 71.39 | 78.96 | 242 | 32 | 97 | 4056 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.96 | 72.27 | 78.53 | 245 | 40 | 94 | 4048 |
| 0.3 | 87.14 | 71.98 | 78.84 | 244 | 36 | 95 | 4052 |
| 0.5 | 88.32 | 71.39 | 78.96 | 242 | 32 | 97 | 4056 |
| 0.7 | 93.15 | 60.18 | 73.12 | 204 | 15 | 135 | 4073 |
| 0.9 | 92.92 | 58.11 | 71.51 | 197 | 15 | 142 | 4073 |

Wall: 510135 ms; generated 2026-12-29T23:35:07.912Z.
