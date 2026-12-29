# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 495, scored 495, skipped 3932); positives 38, negatives 457
- Calls: 990; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 376678 prompt + 51945 completion; cost $0.087670 + design $0.000000; $0.1771 per 1,000 pairs
- Budget: estimated $0.013193; stopped for budget: false
- Per-pair scores stored for threshold calibration: 495

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 76.92 | 78.95 | 77.92 | 30 | 9 | 8 | 448 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 75.61 | 81.58 | 78.48 | 31 | 10 | 7 | 447 |
| 0.3 | 75.00 | 78.95 | 76.92 | 30 | 10 | 8 | 447 |
| 0.5 | 76.92 | 78.95 | 77.92 | 30 | 9 | 8 | 448 |
| 0.7 | 88.46 | 60.53 | 71.88 | 23 | 3 | 15 | 454 |
| 0.9 | 88.46 | 60.53 | 71.88 | 23 | 3 | 15 | 454 |

Wall: 80993 ms; generated 2026-12-29T16:11:29.537Z.
