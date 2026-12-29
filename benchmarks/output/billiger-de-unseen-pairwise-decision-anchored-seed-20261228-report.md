# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 1, circuit-open 0, request-failed 0, declined 0
- Tokens: 1935176 prompt + 241867 completion; cost $0.338662 + design $0.009812; $0.0784 per 1,000 pairs
- Budget: estimated $0.095577; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 53.23 | 89.94 | 66.88 | 313 | 275 | 35 | 3824 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 48.94 | 92.82 | 64.09 | 323 | 337 | 25 | 3762 |
| 0.3 | 50.00 | 91.95 | 64.78 | 320 | 320 | 28 | 3779 |
| 0.5 | 53.23 | 89.94 | 66.88 | 313 | 275 | 35 | 3824 |
| 0.7 | 59.33 | 86.78 | 70.48 | 302 | 207 | 46 | 3892 |
| 0.9 | 67.15 | 80.46 | 73.20 | 280 | 137 | 68 | 3962 |

Wall: 3793373 ms; generated 2026-12-29T08:33:18.533Z.
