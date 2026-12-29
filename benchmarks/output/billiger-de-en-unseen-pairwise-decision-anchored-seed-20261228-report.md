# Per-pair LLM decision — billiger-de-en-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4447 (in slice 4447, scored 4447, skipped 0); positives 348, negatives 4099
- Calls: 4447; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1761179 prompt + 235886 completion; cost $0.312665 + design $0.009570; $0.0725 per 1,000 pairs
- Budget: estimated $0.095335; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4447

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 55.81 | 85.63 | 67.57 | 298 | 236 | 50 | 3863 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 50.48 | 89.94 | 64.67 | 313 | 307 | 35 | 3792 |
| 0.3 | 51.60 | 88.22 | 65.11 | 307 | 288 | 41 | 3811 |
| 0.5 | 55.81 | 85.63 | 67.57 | 298 | 236 | 50 | 3863 |
| 0.7 | 58.55 | 83.62 | 68.88 | 291 | 206 | 57 | 3893 |
| 0.9 | 68.98 | 74.14 | 71.47 | 258 | 116 | 90 | 3983 |

Wall: 978819 ms; generated 2026-12-29T12:19:04.826Z.
