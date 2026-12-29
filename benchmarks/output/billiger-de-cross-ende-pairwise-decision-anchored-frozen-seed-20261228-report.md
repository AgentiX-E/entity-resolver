# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (frozen identity card, no design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1901667 prompt + 234866 completion; cost $0.426233 + design $0.000000; $0.0963 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 50.00 | 84.66 | 62.87 | 287 | 287 | 52 | 3801 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 42.52 | 91.45 | 58.05 | 310 | 419 | 29 | 3669 |
| 0.3 | 44.31 | 89.68 | 59.32 | 304 | 382 | 35 | 3706 |
| 0.5 | 50.00 | 84.66 | 62.87 | 287 | 287 | 52 | 3801 |
| 0.7 | 57.86 | 78.17 | 66.50 | 265 | 193 | 74 | 3895 |
| 0.9 | 63.12 | 71.68 | 67.13 | 243 | 142 | 96 | 3946 |

Wall: 324693 ms; generated 2026-12-29T17:13:57.748Z.
