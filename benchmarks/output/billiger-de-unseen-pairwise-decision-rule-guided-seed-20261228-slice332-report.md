# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4447 (in slice 487, scored 487, skipped 3960); positives 45, negatives 442
- Calls: 487; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 197240 prompt + 26168 completion; cost $0.045289 + design $0.000000; $0.0930 per 1,000 pairs
- Budget: estimated $0.012992; stopped for budget: false
- Per-pair scores stored for threshold calibration: 487

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 86.11 | 68.89 | 76.54 | 31 | 5 | 14 | 437 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 86.11 | 68.89 | 76.54 | 31 | 5 | 14 | 437 |
| 0.3 | 86.11 | 68.89 | 76.54 | 31 | 5 | 14 | 437 |
| 0.5 | 86.11 | 68.89 | 76.54 | 31 | 5 | 14 | 437 |
| 0.7 | 85.29 | 64.44 | 73.42 | 29 | 5 | 16 | 437 |
| 0.9 | 85.29 | 64.44 | 73.42 | 29 | 5 | 16 | 437 |

Wall: 36727 ms; generated 2026-12-29T16:08:11.142Z.
