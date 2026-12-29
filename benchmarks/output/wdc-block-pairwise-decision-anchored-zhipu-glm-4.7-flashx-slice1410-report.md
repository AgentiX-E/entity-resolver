# Per-pair LLM decision — wdc-block-s (zhipu / glm-4.7-flashx)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 499, scored 499, skipped 4001); positives 45, negatives 454
- Calls: 499; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 189936 prompt + 37981 completion; cost $0.028491 + design $0.002699; $0.0625 per 1,000 pairs
- Budget: estimated $0.009595; stopped for budget: false
- Per-pair scores stored for threshold calibration: 499

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 63.64 | 62.22 | 62.92 | 28 | 16 | 17 | 438 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 63.64 | 62.22 | 62.92 | 28 | 16 | 17 | 438 |
| 0.3 | 63.64 | 62.22 | 62.92 | 28 | 16 | 17 | 438 |
| 0.5 | 63.64 | 62.22 | 62.92 | 28 | 16 | 17 | 438 |
| 0.7 | 63.64 | 62.22 | 62.92 | 28 | 16 | 17 | 438 |
| 0.9 | 63.64 | 62.22 | 62.92 | 28 | 16 | 17 | 438 |

Wall: 339082 ms; generated 2026-12-29T13:21:50.153Z.
