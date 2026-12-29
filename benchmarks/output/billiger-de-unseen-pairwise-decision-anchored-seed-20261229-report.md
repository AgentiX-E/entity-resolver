# Per-pair LLM decision — billiger-de-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1940109 prompt + 239078 completion; cost $0.338591 + design $0.009983; $0.0784 per 1,000 pairs
- Budget: estimated $0.095748; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 52.21 | 88.22 | 65.60 | 307 | 281 | 41 | 3818 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 48.79 | 92.82 | 63.96 | 323 | 339 | 25 | 3760 |
| 0.3 | 49.92 | 91.38 | 64.57 | 318 | 319 | 30 | 3780 |
| 0.5 | 52.21 | 88.22 | 65.60 | 307 | 281 | 41 | 3818 |
| 0.7 | 55.43 | 86.49 | 67.56 | 301 | 242 | 47 | 3857 |
| 0.9 | 61.95 | 80.46 | 70.00 | 280 | 172 | 68 | 3927 |

Wall: 457876 ms; generated 2026-12-29T13:15:23.529Z.
