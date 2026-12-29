# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 495, scored 495, skipped 3932); positives 38, negatives 457
- Calls: 990; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 393766 prompt + 52848 completion; cost $0.090780 + design $0.000000; $0.1834 per 1,000 pairs
- Budget: estimated $0.013193; stopped for budget: false
- Per-pair scores stored for threshold calibration: 495

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.71 | 78.95 | 82.19 | 30 | 5 | 8 | 452 |
| 0.3 | 85.29 | 76.32 | 80.56 | 29 | 5 | 9 | 452 |
| 0.5 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |
| 0.7 | 92.59 | 65.79 | 76.92 | 25 | 2 | 13 | 455 |
| 0.9 | 92.00 | 60.53 | 73.02 | 23 | 2 | 15 | 455 |

Wall: 81781 ms; generated 2026-12-29T16:09:47.500Z.
