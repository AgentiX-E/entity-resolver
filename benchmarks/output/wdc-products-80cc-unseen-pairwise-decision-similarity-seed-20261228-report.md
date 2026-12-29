# Per-pair LLM decision — wdc-products-80cc-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 2, circuit-open 0, request-failed 0, declined 0
- Tokens: 865975 prompt + 221593 completion; cost $0.183341 + design $0.000000; $0.0407 per 1,000 pairs
- Budget: estimated $0.077753; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 67.95 | 95.00 | 79.23 | 475 | 224 | 25 | 3776 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 47.59 | 98.80 | 64.24 | 494 | 544 | 6 | 3456 |
| 0.3 | 64.65 | 96.20 | 77.33 | 481 | 263 | 19 | 3737 |
| 0.5 | 67.95 | 95.00 | 79.23 | 475 | 224 | 25 | 3776 |
| 0.7 | 71.23 | 92.60 | 80.52 | 463 | 187 | 37 | 3813 |
| 0.9 | 85.50 | 81.40 | 83.40 | 407 | 69 | 93 | 3931 |

Wall: 3830097 ms; generated 2026-12-29T08:32:03.862Z.
