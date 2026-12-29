# Per-pair LLM decision — billiger-de-cross-enen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 495, scored 495, skipped 3932); positives 38, negatives 457
- Calls: 990; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 359738 prompt + 49681 completion; cost $0.083780 + design $0.000000; $0.1693 per 1,000 pairs
- Budget: estimated $0.013193; stopped for budget: false
- Per-pair scores stored for threshold calibration: 495

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.29 | 76.32 | 80.56 | 29 | 5 | 9 | 452 |
| 0.3 | 84.85 | 73.68 | 78.87 | 28 | 5 | 10 | 452 |
| 0.5 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |
| 0.7 | 100.00 | 65.79 | 79.37 | 25 | 0 | 13 | 457 |
| 0.9 | 100.00 | 57.89 | 73.33 | 22 | 0 | 16 | 457 |

Wall: 71613 ms; generated 2026-12-29T16:12:50.786Z.
