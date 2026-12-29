# Per-pair LLM decision — wdc-block-m (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 1, circuit-open 0, request-failed 1, declined 0
- Tokens: 1673169 prompt + 239170 completion; cost $0.301230 + design $0.008075; $0.0687 per 1,000 pairs
- Budget: estimated $0.085337; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 80.55 | 87.80 | 84.02 | 439 | 106 | 61 | 3894 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 78.12 | 91.40 | 84.24 | 457 | 128 | 43 | 3872 |
| 0.3 | 78.56 | 89.40 | 83.63 | 447 | 122 | 53 | 3878 |
| 0.5 | 80.55 | 87.80 | 84.02 | 439 | 106 | 61 | 3894 |
| 0.7 | 83.20 | 84.20 | 83.70 | 421 | 85 | 79 | 3915 |
| 0.9 | 86.65 | 81.80 | 84.16 | 409 | 63 | 91 | 3937 |

Wall: 3730733 ms; generated 2026-12-29T08:32:31.415Z.
