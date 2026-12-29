# Per-pair LLM decision — wdc-products-50cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1670759 prompt + 252072 completion; cost $0.304555 + design $0.007875; $0.0694 per 1,000 pairs
- Budget: estimated $0.085814; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 85.08 | 87.80 | 86.42 | 439 | 77 | 61 | 3923 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 83.24 | 89.40 | 86.21 | 447 | 90 | 53 | 3910 |
| 0.3 | 84.06 | 88.60 | 86.27 | 443 | 84 | 57 | 3916 |
| 0.5 | 85.08 | 87.80 | 86.42 | 439 | 77 | 61 | 3923 |
| 0.7 | 85.38 | 87.60 | 86.48 | 438 | 75 | 62 | 3925 |
| 0.9 | 89.57 | 84.20 | 86.80 | 421 | 49 | 79 | 3951 |

Wall: 402670 ms; generated 2026-12-29T14:22:47.403Z.
