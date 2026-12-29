# Per-pair LLM decision — billiger-de-50cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4418 (in slice 4418, scored 4418, skipped 0); positives 326, negatives 4092
- Calls: 4418; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1988773 prompt + 226964 completion; cost $0.342021 + design $0.009778; $0.0796 per 1,000 pairs
- Budget: estimated $0.094646; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4418

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 59.50 | 88.34 | 71.11 | 288 | 196 | 38 | 3896 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 55.58 | 91.72 | 69.21 | 299 | 239 | 27 | 3853 |
| 0.3 | 56.41 | 90.49 | 69.49 | 295 | 228 | 31 | 3864 |
| 0.5 | 59.50 | 88.34 | 71.11 | 288 | 196 | 38 | 3896 |
| 0.7 | 61.49 | 86.20 | 71.78 | 281 | 176 | 45 | 3916 |
| 0.9 | 67.02 | 78.53 | 72.32 | 256 | 126 | 70 | 3966 |

Wall: 445817 ms; generated 2026-12-29T13:15:40.359Z.
