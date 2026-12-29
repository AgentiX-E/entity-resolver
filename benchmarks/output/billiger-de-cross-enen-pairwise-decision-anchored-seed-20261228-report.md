# Per-pair LLM decision — billiger-de-cross-enen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1940031 prompt + 232971 completion; cost $0.336875 + design $0.009290; $0.0782 per 1,000 pairs
- Budget: estimated $0.094529; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 35.68 | 89.68 | 51.05 | 304 | 548 | 35 | 3540 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 32.01 | 92.92 | 47.62 | 315 | 669 | 24 | 3419 |
| 0.3 | 33.92 | 90.86 | 49.40 | 308 | 600 | 31 | 3488 |
| 0.5 | 35.68 | 89.68 | 51.05 | 304 | 548 | 35 | 3540 |
| 0.7 | 40.03 | 84.07 | 54.23 | 285 | 427 | 54 | 3661 |
| 0.9 | 48.51 | 76.70 | 59.43 | 260 | 276 | 79 | 3812 |

Wall: 463878 ms; generated 2026-12-29T15:25:06.885Z.
