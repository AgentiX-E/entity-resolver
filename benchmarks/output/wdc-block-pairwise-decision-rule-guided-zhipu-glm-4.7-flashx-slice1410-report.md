# Per-pair LLM decision — wdc-block-s (zhipu / glm-4.7-flashx)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4500 (in slice 499, scored 499, skipped 4001); positives 45, negatives 454
- Calls: 499; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 156503 prompt + 33819 completion; cost $0.024488 + design $0.000000; $0.0491 per 1,000 pairs
- Budget: estimated $0.006896; stopped for budget: false
- Per-pair scores stored for threshold calibration: 499

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 70.00 | 62.22 | 65.88 | 28 | 12 | 17 | 442 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 70.00 | 62.22 | 65.88 | 28 | 12 | 17 | 442 |
| 0.3 | 70.00 | 62.22 | 65.88 | 28 | 12 | 17 | 442 |
| 0.5 | 70.00 | 62.22 | 65.88 | 28 | 12 | 17 | 442 |
| 0.7 | 70.00 | 62.22 | 65.88 | 28 | 12 | 17 | 442 |
| 0.9 | 70.00 | 62.22 | 65.88 | 28 | 12 | 17 | 442 |

Wall: 488206 ms; generated 2026-12-29T14:13:44.161Z.
