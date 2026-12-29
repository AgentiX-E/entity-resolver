# Per-pair LLM decision — billiger-de-valid (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 2470 (in slice 2470, scored 2470, skipped 0); positives 485, negatives 1985
- Calls: 2470; neutral: unparseable 1, circuit-open 0, request-failed 2, declined 0
- Tokens: 646501 prompt + 126076 completion; cost $0.125831 + design $0.000000; $0.0509 per 1,000 pairs
- Budget: estimated $0.047411; stopped for budget: false
- Per-pair scores stored for threshold calibration: 2470

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 66.27 | 91.55 | 76.88 | 444 | 226 | 41 | 1759 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 54.23 | 97.73 | 69.76 | 474 | 400 | 11 | 1585 |
| 0.3 | 64.08 | 93.81 | 76.15 | 455 | 255 | 30 | 1730 |
| 0.5 | 66.27 | 91.55 | 76.88 | 444 | 226 | 41 | 1759 |
| 0.7 | 67.52 | 87.01 | 76.04 | 422 | 203 | 63 | 1782 |
| 0.9 | 82.12 | 67.22 | 73.92 | 326 | 71 | 159 | 1914 |

Wall: 3328951 ms; generated 2026-12-29T11:20:12.306Z.
