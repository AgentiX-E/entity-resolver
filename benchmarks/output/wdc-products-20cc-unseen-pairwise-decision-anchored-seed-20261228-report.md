# Per-pair LLM decision — wdc-products-20cc-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1751088 prompt + 251564 completion; cost $0.315666 + design $0.007393; $0.0718 per 1,000 pairs
- Budget: estimated $0.085160; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.81 | 92.20 | 89.95 | 461 | 64 | 39 | 3936 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 86.08 | 94.00 | 89.87 | 470 | 76 | 30 | 3924 |
| 0.3 | 87.24 | 93.00 | 90.03 | 465 | 68 | 35 | 3932 |
| 0.5 | 87.81 | 92.20 | 89.95 | 461 | 64 | 39 | 3936 |
| 0.7 | 88.74 | 89.80 | 89.26 | 449 | 57 | 51 | 3943 |
| 0.9 | 92.37 | 84.80 | 88.43 | 424 | 35 | 76 | 3965 |

Wall: 452145 ms; generated 2026-12-29T13:24:14.945Z.
