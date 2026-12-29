# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3387196 prompt + 460989 completion; cost $0.784786 + design $0.000000; $0.1773 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 85.31 | 71.98 | 78.08 | 244 | 42 | 95 | 4046 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.41 | 73.45 | 78.55 | 249 | 46 | 90 | 4042 |
| 0.3 | 84.25 | 72.57 | 77.97 | 246 | 46 | 93 | 4042 |
| 0.5 | 85.31 | 71.98 | 78.08 | 244 | 42 | 95 | 4046 |
| 0.7 | 90.58 | 59.59 | 71.89 | 202 | 21 | 137 | 4067 |
| 0.9 | 90.91 | 59.00 | 71.56 | 200 | 20 | 139 | 4068 |

Wall: 625527 ms; generated 2026-12-29T17:16:05.492Z.
