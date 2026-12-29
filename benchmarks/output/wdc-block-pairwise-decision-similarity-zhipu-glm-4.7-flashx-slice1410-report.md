# Per-pair LLM decision — wdc-block-s (zhipu / glm-4.7-flashx)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4500 (in slice 499, scored 499, skipped 4001); positives 45, negatives 454
- Calls: 499; neutral: unparseable 1, circuit-open 0, request-failed 0, declined 0
- Tokens: 91134 prompt + 29417 completion; cost $0.018156 + design $0.000000; $0.0364 per 1,000 pairs
- Budget: estimated $0.006896; stopped for budget: false
- Per-pair scores stored for threshold calibration: 499

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 45.74 | 95.56 | 61.87 | 43 | 51 | 2 | 403 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 43.88 | 95.56 | 60.14 | 43 | 55 | 2 | 399 |
| 0.3 | 45.74 | 95.56 | 61.87 | 43 | 51 | 2 | 403 |
| 0.5 | 45.74 | 95.56 | 61.87 | 43 | 51 | 2 | 403 |
| 0.7 | 45.74 | 95.56 | 61.87 | 43 | 51 | 2 | 403 |
| 0.9 | 48.28 | 93.33 | 63.64 | 42 | 45 | 3 | 409 |

Wall: 385737 ms; generated 2026-12-29T13:29:23.215Z.
