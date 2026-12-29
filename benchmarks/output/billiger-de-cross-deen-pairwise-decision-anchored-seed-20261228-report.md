# Per-pair LLM decision — billiger-de-cross-deen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1831278 prompt + 231744 completion; cost $0.321340 + design $0.010462; $0.0749 per 1,000 pairs
- Budget: estimated $0.095701; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 43.90 | 90.27 | 59.07 | 306 | 391 | 33 | 3697 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 39.87 | 93.51 | 55.91 | 317 | 478 | 22 | 3610 |
| 0.3 | 41.39 | 91.45 | 56.99 | 310 | 439 | 29 | 3649 |
| 0.5 | 43.90 | 90.27 | 59.07 | 306 | 391 | 33 | 3697 |
| 0.7 | 47.37 | 87.61 | 61.49 | 297 | 330 | 42 | 3758 |
| 0.9 | 51.67 | 82.01 | 63.40 | 278 | 260 | 61 | 3828 |

Wall: 396893 ms; generated 2026-12-29T15:23:12.443Z.
