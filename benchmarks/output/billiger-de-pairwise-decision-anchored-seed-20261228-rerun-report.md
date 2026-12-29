# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 2124939 prompt + 225786 completion; cost $0.360713 + design $0.001766; $0.0819 per 1,000 pairs
- Budget: estimated $0.087005; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 46.13 | 84.37 | 59.65 | 286 | 334 | 53 | 3754 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 42.98 | 89.38 | 58.05 | 303 | 402 | 36 | 3686 |
| 0.3 | 44.14 | 86.73 | 58.51 | 294 | 372 | 45 | 3716 |
| 0.5 | 46.13 | 84.37 | 59.65 | 286 | 334 | 53 | 3754 |
| 0.7 | 47.22 | 80.24 | 59.45 | 272 | 304 | 67 | 3784 |
| 0.9 | 57.01 | 71.98 | 63.62 | 244 | 184 | 95 | 3904 |

Wall: 410055 ms; generated 2026-12-29T15:26:56.189Z.
