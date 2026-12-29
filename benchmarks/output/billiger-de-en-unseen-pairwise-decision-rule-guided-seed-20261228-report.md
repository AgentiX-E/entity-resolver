# Per-pair LLM decision — billiger-de-en-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1627769 prompt + 223249 completion; cost $0.290453 + design $0.000000; $0.0653 per 1,000 pairs
- Budget: estimated $0.085765; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 81.75 | 66.95 | 73.62 | 233 | 52 | 115 | 4047 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 81.75 | 66.95 | 73.62 | 233 | 52 | 115 | 4047 |
| 0.3 | 81.75 | 66.95 | 73.62 | 233 | 52 | 115 | 4047 |
| 0.5 | 81.75 | 66.95 | 73.62 | 233 | 52 | 115 | 4047 |
| 0.7 | 81.56 | 66.09 | 73.02 | 230 | 52 | 118 | 4047 |
| 0.9 | 81.72 | 65.52 | 72.73 | 228 | 51 | 120 | 4048 |

Wall: 427091 ms; generated 2026-12-29T13:38:24.775Z.
