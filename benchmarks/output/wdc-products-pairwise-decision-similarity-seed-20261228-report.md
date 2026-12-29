# Per-pair LLM decision — wdc-products (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 868170 prompt + 231091 completion; cost $0.186323 + design $0.000000; $0.0414 per 1,000 pairs
- Budget: estimated $0.077670; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 65.61 | 95.00 | 77.61 | 475 | 249 | 25 | 3751 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 45.02 | 98.60 | 61.82 | 493 | 602 | 7 | 3398 |
| 0.3 | 61.56 | 96.40 | 75.14 | 482 | 301 | 18 | 3699 |
| 0.5 | 65.61 | 95.00 | 77.61 | 475 | 249 | 25 | 3751 |
| 0.7 | 71.01 | 92.60 | 80.38 | 463 | 189 | 37 | 3811 |
| 0.9 | 85.71 | 82.80 | 84.23 | 414 | 69 | 86 | 3931 |

Wall: 455580 ms; generated 2026-12-29T07:03:44.629Z.
