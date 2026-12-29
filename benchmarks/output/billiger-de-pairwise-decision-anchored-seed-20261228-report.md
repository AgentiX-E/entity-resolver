# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1978848 prompt + 236255 completion; cost $0.343221 + design $0.009465; $0.0797 per 1,000 pairs
- Budget: estimated $0.094704; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 53.58 | 83.78 | 65.36 | 284 | 246 | 55 | 3842 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 45.32 | 91.45 | 60.61 | 310 | 374 | 29 | 3714 |
| 0.3 | 47.63 | 89.09 | 62.08 | 302 | 332 | 37 | 3756 |
| 0.5 | 53.58 | 83.78 | 65.36 | 284 | 246 | 55 | 3842 |
| 0.7 | 62.76 | 79.06 | 69.97 | 268 | 159 | 71 | 3929 |
| 0.9 | 68.27 | 71.09 | 69.65 | 241 | 112 | 98 | 3976 |

Wall: 505330 ms; generated 2026-12-29T07:07:36.740Z.
