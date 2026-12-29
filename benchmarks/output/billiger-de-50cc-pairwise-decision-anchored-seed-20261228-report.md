# Per-pair LLM decision — billiger-de-50cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4418 (in slice 4418, scored 4418, skipped 0); positives 326, negatives 4092
- Calls: 4418; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1918085 prompt + 228262 completion; cost $0.332500 + design $0.009519; $0.0774 per 1,000 pairs
- Budget: estimated $0.094387; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4418

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 56.34 | 85.89 | 68.04 | 280 | 217 | 46 | 3875 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 52.74 | 91.41 | 66.89 | 298 | 267 | 28 | 3825 |
| 0.3 | 53.22 | 88.65 | 66.51 | 289 | 254 | 37 | 3838 |
| 0.5 | 56.34 | 85.89 | 68.04 | 280 | 217 | 46 | 3875 |
| 0.7 | 57.94 | 82.82 | 68.18 | 270 | 196 | 56 | 3896 |
| 0.9 | 63.92 | 76.07 | 69.47 | 248 | 140 | 78 | 3952 |

Wall: 1008448 ms; generated 2026-12-29T12:19:12.871Z.
