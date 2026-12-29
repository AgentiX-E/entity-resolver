# Per-pair LLM decision — wdc-products (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 2, circuit-open 0, request-failed 2, declined 0
- Tokens: 1690130 prompt + 254233 completion; cost $0.307860 + design $0.001078; $0.0687 per 1,000 pairs
- Budget: estimated $0.078748; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 79.39 | 87.80 | 83.38 | 439 | 114 | 61 | 3886 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 76.69 | 90.80 | 83.15 | 454 | 138 | 46 | 3862 |
| 0.3 | 77.74 | 89.40 | 83.16 | 447 | 128 | 53 | 3872 |
| 0.5 | 79.39 | 87.80 | 83.38 | 439 | 114 | 61 | 3886 |
| 0.7 | 83.33 | 83.00 | 83.17 | 415 | 83 | 85 | 3917 |
| 0.9 | 87.44 | 78.00 | 82.45 | 390 | 56 | 110 | 3944 |

Wall: 3928527 ms; generated 2026-12-29T08:30:57.962Z.
