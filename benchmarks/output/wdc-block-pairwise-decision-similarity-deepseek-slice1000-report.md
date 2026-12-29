# Per-pair LLM decision — wdc-block-s (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4500 (in slice 167, scored 167, skipped 4333); positives 20, negatives 147
- Calls: 167; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 30530 prompt + 8034 completion; cost $0.006531 + design $0.000000; $0.0391 per 1,000 pairs
- Budget: estimated $0.002878; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 66.67 | 100.00 | 80.00 | 20 | 10 | 0 | 137 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 45.45 | 100.00 | 62.50 | 20 | 24 | 0 | 123 |
| 0.3 | 62.50 | 100.00 | 76.92 | 20 | 12 | 0 | 135 |
| 0.5 | 66.67 | 100.00 | 80.00 | 20 | 10 | 0 | 137 |
| 0.7 | 71.43 | 100.00 | 83.33 | 20 | 8 | 0 | 139 |
| 0.9 | 89.47 | 85.00 | 87.18 | 17 | 2 | 3 | 145 |

Wall: 17258 ms; generated 2026-12-29T07:08:02.794Z.
