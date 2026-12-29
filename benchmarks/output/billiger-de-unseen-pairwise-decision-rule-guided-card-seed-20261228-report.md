# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided-card (identity card from the design call)
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 2402597 prompt + 239486 completion; cost $0.403450 + design $0.001316; $0.0910 per 1,000 pairs
- Budget: estimated $0.087081; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.81 | 57.76 | 68.72 | 201 | 36 | 147 | 4063 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.81 | 57.76 | 68.72 | 201 | 36 | 147 | 4063 |
| 0.3 | 84.81 | 57.76 | 68.72 | 201 | 36 | 147 | 4063 |
| 0.5 | 84.81 | 57.76 | 68.72 | 201 | 36 | 147 | 4063 |
| 0.7 | 84.75 | 57.47 | 68.49 | 200 | 36 | 148 | 4063 |
| 0.9 | 84.62 | 56.90 | 68.04 | 198 | 36 | 150 | 4063 |

Wall: 471230 ms; generated 2026-12-29T14:09:02.953Z.
