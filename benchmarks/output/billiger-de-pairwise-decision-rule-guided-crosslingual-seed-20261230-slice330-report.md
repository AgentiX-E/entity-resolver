# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Cross-lingual note: on — the prompt states that a language difference is neither a conflict nor evidence of a match
- Labelled pairs: 4427 (in slice 495, scored 495, skipped 3932); positives 38, negatives 457
- Calls: 495; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 216188 prompt + 27873 completion; cost $0.049148 + design $0.000000; $0.0993 per 1,000 pairs
- Budget: estimated $0.013193; stopped for budget: false
- Per-pair scores stored for threshold calibration: 495

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |
| 0.3 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |
| 0.5 | 87.50 | 73.68 | 80.00 | 28 | 4 | 10 | 453 |
| 0.7 | 86.67 | 68.42 | 76.47 | 26 | 4 | 12 | 453 |
| 0.9 | 86.67 | 68.42 | 76.47 | 26 | 4 | 12 | 453 |

Wall: 32662 ms; generated 2026-12-29T18:43:34.425Z.
