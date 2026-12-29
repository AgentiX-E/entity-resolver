# Per-pair LLM decision — wdc-block-m (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 832706 prompt + 213535 completion; cost $0.176380 + design $0.000000; $0.0392 per 1,000 pairs
- Budget: estimated $0.077581; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 65.71 | 95.80 | 77.95 | 479 | 250 | 21 | 3750 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 49.95 | 99.60 | 66.53 | 498 | 499 | 2 | 3501 |
| 0.3 | 63.85 | 98.20 | 77.38 | 491 | 278 | 9 | 3722 |
| 0.5 | 65.71 | 95.80 | 77.95 | 479 | 250 | 21 | 3750 |
| 0.7 | 67.87 | 93.80 | 78.76 | 469 | 222 | 31 | 3778 |
| 0.9 | 82.88 | 85.20 | 84.02 | 426 | 88 | 74 | 3912 |

Wall: 443804 ms; generated 2026-12-29T07:03:45.336Z.
