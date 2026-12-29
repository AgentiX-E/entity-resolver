# Per-pair LLM decision — billiger-de-valid (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 2470 (in slice 2470, scored 2470, skipped 0); positives 485, negatives 1985
- Calls: 2470; neutral: unparseable 0, circuit-open 0, request-failed 4, declined 0
- Tokens: 1113678 prompt + 134353 completion; cost $0.193567 + design $0.009290; $0.0821 per 1,000 pairs
- Budget: estimated $0.056701; stopped for budget: false
- Per-pair scores stored for threshold calibration: 2470

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.15 | 74.43 | 78.99 | 361 | 68 | 124 | 1917 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 82.60 | 81.24 | 81.91 | 394 | 83 | 91 | 1902 |
| 0.3 | 82.80 | 79.38 | 81.05 | 385 | 80 | 100 | 1905 |
| 0.5 | 84.15 | 74.43 | 78.99 | 361 | 68 | 124 | 1917 |
| 0.7 | 86.32 | 67.63 | 75.84 | 328 | 52 | 157 | 1933 |
| 0.9 | 90.55 | 61.24 | 73.06 | 297 | 31 | 188 | 1954 |

Wall: 3302513 ms; generated 2026-12-29T11:19:43.957Z.
