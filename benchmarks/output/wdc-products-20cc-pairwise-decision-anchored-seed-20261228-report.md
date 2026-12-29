# Per-pair LLM decision — wdc-products-20cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1769600 prompt + 254744 completion; cost $0.319106 + design $0.007054; $0.0725 per 1,000 pairs
- Budget: estimated $0.084730; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 89.47 | 88.40 | 88.93 | 442 | 52 | 58 | 3948 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 86.67 | 91.00 | 88.78 | 455 | 70 | 45 | 3930 |
| 0.3 | 87.70 | 89.80 | 88.74 | 449 | 63 | 51 | 3937 |
| 0.5 | 89.47 | 88.40 | 88.93 | 442 | 52 | 58 | 3948 |
| 0.7 | 91.38 | 84.80 | 87.97 | 424 | 40 | 76 | 3960 |
| 0.9 | 95.22 | 79.60 | 86.71 | 398 | 20 | 102 | 3980 |

Wall: 396513 ms; generated 2026-12-29T14:23:00.212Z.
