# Per-pair LLM decision — wdc-products-80cc-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 2, circuit-open 0, request-failed 0, declined 0
- Tokens: 1607821 prompt + 249341 completion; cost $0.294963 + design $0.007504; $0.0672 per 1,000 pairs
- Budget: estimated $0.085257; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.81 | 86.00 | 85.40 | 430 | 77 | 70 | 3923 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 82.86 | 88.00 | 85.35 | 440 | 91 | 60 | 3909 |
| 0.3 | 83.21 | 87.20 | 85.16 | 436 | 88 | 64 | 3912 |
| 0.5 | 84.81 | 86.00 | 85.40 | 430 | 77 | 70 | 3923 |
| 0.7 | 85.69 | 83.80 | 84.73 | 419 | 70 | 81 | 3930 |
| 0.9 | 89.10 | 73.60 | 80.61 | 368 | 45 | 132 | 3955 |

Wall: 3884354 ms; generated 2026-12-29T08:31:14.812Z.
