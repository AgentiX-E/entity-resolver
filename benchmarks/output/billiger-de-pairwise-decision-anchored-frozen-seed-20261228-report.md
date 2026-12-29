# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (frozen identity card, no design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1978848 prompt + 237520 completion; cost $0.439365 + design $0.000000; $0.0992 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 53.75 | 84.66 | 65.75 | 287 | 247 | 52 | 3841 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 42.37 | 90.86 | 57.79 | 308 | 419 | 31 | 3669 |
| 0.3 | 45.05 | 89.97 | 60.04 | 305 | 372 | 34 | 3716 |
| 0.5 | 53.75 | 84.66 | 65.75 | 287 | 247 | 52 | 3841 |
| 0.7 | 61.54 | 75.52 | 67.81 | 256 | 160 | 83 | 3928 |
| 0.9 | 65.25 | 72.57 | 68.72 | 246 | 131 | 93 | 3957 |

Wall: 328237 ms; generated 2026-12-29T17:13:26.222Z.
