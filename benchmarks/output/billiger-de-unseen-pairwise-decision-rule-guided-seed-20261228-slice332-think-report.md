# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-flash)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4447 (in slice 487, scored 487, skipped 3960); positives 45, negatives 442
- Calls: 487; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 209415 prompt + 101012 completion; cost $0.092030 + design $0.000000; $0.1890 per 1,000 pairs
- Budget: estimated $0.012992; stopped for budget: false
- Per-pair scores stored for threshold calibration: 487

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 68.18 | 66.67 | 67.42 | 30 | 14 | 15 | 428 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 66.67 | 66.67 | 66.67 | 30 | 15 | 15 | 427 |
| 0.3 | 68.18 | 66.67 | 67.42 | 30 | 14 | 15 | 428 |
| 0.5 | 68.18 | 66.67 | 67.42 | 30 | 14 | 15 | 428 |
| 0.7 | 68.18 | 66.67 | 67.42 | 30 | 14 | 15 | 428 |
| 0.9 | 68.18 | 66.67 | 67.42 | 30 | 14 | 15 | 428 |

Wall: 178075 ms; generated 2026-12-29T16:09:26.045Z.
