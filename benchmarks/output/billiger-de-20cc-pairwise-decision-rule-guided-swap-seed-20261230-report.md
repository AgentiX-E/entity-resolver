# Per-pair LLM decision — billiger-de-20cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4429 (in slice 4429, scored 4429, skipped 0); positives 347, negatives 4082
- Calls: 8858; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3489910 prompt + 459545 completion; cost $0.799277 + design $0.000000; $0.1805 per 1,000 pairs
- Budget: estimated $0.117922; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4429

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 88.67 | 76.66 | 82.23 | 266 | 34 | 81 | 4048 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 88.06 | 78.67 | 83.11 | 273 | 37 | 74 | 4045 |
| 0.3 | 88.52 | 77.81 | 82.82 | 270 | 35 | 77 | 4047 |
| 0.5 | 88.67 | 76.66 | 82.23 | 266 | 34 | 81 | 4048 |
| 0.7 | 92.58 | 68.30 | 78.61 | 237 | 19 | 110 | 4063 |
| 0.9 | 92.40 | 66.57 | 77.39 | 231 | 19 | 116 | 4063 |

Wall: 532348 ms; generated 2026-12-29T18:31:20.651Z.
