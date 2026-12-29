# Per-pair LLM decision — billiger-de-20cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4429 (in slice 4429, scored 4429, skipped 0); positives 347, negatives 4082
- Calls: 4429; neutral: unparseable 4, circuit-open 0, request-failed 0, declined 0
- Tokens: 1934489 prompt + 217915 completion; cost $0.331881 + design $0.001237; $0.0752 per 1,000 pairs
- Budget: estimated $0.086495; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 72.52 | 92.80 | 81.42 | 322 | 122 | 25 | 3960 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 67.41 | 95.39 | 79.00 | 331 | 160 | 16 | 3922 |
| 0.3 | 68.55 | 94.24 | 79.37 | 327 | 150 | 20 | 3932 |
| 0.5 | 72.52 | 92.80 | 81.42 | 322 | 122 | 25 | 3960 |
| 0.7 | 74.82 | 89.05 | 81.32 | 309 | 104 | 38 | 3978 |
| 0.9 | 77.27 | 83.29 | 80.17 | 289 | 85 | 58 | 3997 |

Wall: 3479542 ms; generated 2026-12-29T08:33:20.469Z.
