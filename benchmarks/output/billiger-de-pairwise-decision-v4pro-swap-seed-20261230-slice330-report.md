# Per-pair LLM decision — billiger-de (deepseek / deepseek-v4-pro)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 495, scored 495, skipped 3932); positives 38, negatives 457
- Calls: 990; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 392776 prompt + 52862 completion; cost $0.363902 + design $0.000000; $0.7352 per 1,000 pairs
- Budget: estimated $0.051516; stopped for budget: false
- Per-pair scores stored for threshold calibration: 495

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 79.41 | 71.05 | 75.00 | 27 | 7 | 11 | 450 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 79.41 | 71.05 | 75.00 | 27 | 7 | 11 | 450 |
| 0.3 | 79.41 | 71.05 | 75.00 | 27 | 7 | 11 | 450 |
| 0.5 | 79.41 | 71.05 | 75.00 | 27 | 7 | 11 | 450 |
| 0.7 | 88.89 | 63.16 | 73.85 | 24 | 3 | 14 | 454 |
| 0.9 | 88.89 | 63.16 | 73.85 | 24 | 3 | 14 | 454 |

Wall: 206311 ms; generated 2026-12-29T18:31:17.820Z.
