# Per-pair LLM decision — billiger-de-cross-random (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1862401 prompt + 228042 completion; cost $0.324634 + design $0.009996; $0.0756 per 1,000 pairs
- Budget: estimated $0.095235; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 43.42 | 84.66 | 57.40 | 287 | 374 | 52 | 3714 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 40.45 | 89.38 | 55.70 | 303 | 446 | 36 | 3642 |
| 0.3 | 42.01 | 87.61 | 56.79 | 297 | 410 | 42 | 3678 |
| 0.5 | 43.42 | 84.66 | 57.40 | 287 | 374 | 52 | 3714 |
| 0.7 | 44.11 | 82.89 | 57.58 | 281 | 356 | 58 | 3732 |
| 0.9 | 50.41 | 73.16 | 59.69 | 248 | 244 | 91 | 3844 |

Wall: 376767 ms; generated 2026-12-29T15:26:24.203Z.
