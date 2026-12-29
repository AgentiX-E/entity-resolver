# Per-pair LLM decision — wdc-products-50cc-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 860172 prompt + 220540 completion; cost $0.182227 + design $0.000000; $0.0405 per 1,000 pairs
- Budget: estimated $0.077666; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 74.68 | 93.20 | 82.92 | 466 | 158 | 34 | 3842 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 56.84 | 98.00 | 71.95 | 490 | 372 | 10 | 3628 |
| 0.3 | 71.92 | 95.80 | 82.16 | 479 | 187 | 21 | 3813 |
| 0.5 | 74.68 | 93.20 | 82.92 | 466 | 158 | 34 | 3842 |
| 0.7 | 77.33 | 91.40 | 83.78 | 457 | 134 | 43 | 3866 |
| 0.9 | 90.18 | 80.80 | 85.23 | 404 | 44 | 96 | 3956 |

Wall: 380521 ms; generated 2026-12-29T13:48:14.083Z.
