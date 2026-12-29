# Per-pair LLM decision — billiger-de-cross-deen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3388082 prompt + 458845 completion; cost $0.783661 + design $0.000000; $0.1770 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.14 | 71.98 | 77.58 | 244 | 46 | 95 | 4042 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 83.17 | 74.34 | 78.50 | 252 | 51 | 87 | 4037 |
| 0.3 | 84.51 | 74.04 | 78.93 | 251 | 46 | 88 | 4042 |
| 0.5 | 84.14 | 71.98 | 77.58 | 244 | 46 | 95 | 4042 |
| 0.7 | 90.95 | 59.29 | 71.79 | 201 | 20 | 138 | 4068 |
| 0.9 | 90.78 | 58.11 | 70.86 | 197 | 20 | 142 | 4068 |

Wall: 597356 ms; generated 2026-12-29T18:30:58.112Z.
