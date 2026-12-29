# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3387196 prompt + 460467 completion; cost $0.784455 + design $0.000000; $0.1772 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.81 | 70.80 | 77.17 | 240 | 43 | 99 | 4045 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.12 | 73.45 | 78.43 | 249 | 47 | 90 | 4041 |
| 0.3 | 84.72 | 71.98 | 77.83 | 244 | 44 | 95 | 4044 |
| 0.5 | 84.81 | 70.80 | 77.17 | 240 | 43 | 99 | 4045 |
| 0.7 | 89.95 | 58.11 | 70.61 | 197 | 22 | 142 | 4066 |
| 0.9 | 89.91 | 57.82 | 70.38 | 196 | 22 | 143 | 4066 |

Wall: 503681 ms; generated 2026-12-29T23:35:21.143Z.
