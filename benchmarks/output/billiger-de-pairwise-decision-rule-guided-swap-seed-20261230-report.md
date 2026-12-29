# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3541558 prompt + 468337 completion; cost $0.812332 + design $0.000000; $0.1835 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.82 | 70.21 | 78.03 | 238 | 33 | 101 | 4055 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.37 | 72.27 | 78.27 | 245 | 42 | 94 | 4046 |
| 0.3 | 86.48 | 71.68 | 78.39 | 243 | 38 | 96 | 4050 |
| 0.5 | 87.82 | 70.21 | 78.03 | 238 | 33 | 101 | 4055 |
| 0.7 | 93.64 | 60.77 | 73.70 | 206 | 14 | 133 | 4074 |
| 0.9 | 93.49 | 59.29 | 72.56 | 201 | 14 | 138 | 4074 |

Wall: 712369 ms; generated 2026-12-29T17:15:12.163Z.
