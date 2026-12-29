# Per-pair LLM decision — wdc-products (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1615170 prompt + 245724 completion; cost $0.294994 + design $0.001040; $0.0658 per 1,000 pairs
- Budget: estimated $0.078710; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 83.20 | 85.20 | 84.19 | 426 | 86 | 74 | 3914 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 82.57 | 86.20 | 84.34 | 431 | 91 | 69 | 3909 |
| 0.3 | 82.79 | 85.60 | 84.17 | 428 | 89 | 72 | 3911 |
| 0.5 | 83.20 | 85.20 | 84.19 | 426 | 86 | 74 | 3914 |
| 0.7 | 84.46 | 82.60 | 83.52 | 413 | 76 | 87 | 3924 |
| 0.9 | 88.32 | 75.60 | 81.47 | 378 | 50 | 122 | 3950 |

Wall: 473742 ms; generated 2026-12-29T07:03:27.697Z.
