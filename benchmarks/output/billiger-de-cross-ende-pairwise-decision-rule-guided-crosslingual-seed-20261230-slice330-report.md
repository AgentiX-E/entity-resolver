# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Cross-lingual note: on — the prompt states that a language difference is neither a conflict nor evidence of a match
- Labelled pairs: 4427 (in slice 495, scored 495, skipped 3932); positives 38, negatives 457
- Calls: 495; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 207644 prompt + 27276 completion; cost $0.047521 + design $0.000000; $0.0960 per 1,000 pairs
- Budget: estimated $0.013193; stopped for budget: false
- Per-pair scores stored for threshold calibration: 495

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 90.32 | 73.68 | 81.16 | 28 | 3 | 10 | 454 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 90.32 | 73.68 | 81.16 | 28 | 3 | 10 | 454 |
| 0.3 | 90.32 | 73.68 | 81.16 | 28 | 3 | 10 | 454 |
| 0.5 | 90.32 | 73.68 | 81.16 | 28 | 3 | 10 | 454 |
| 0.7 | 89.66 | 68.42 | 77.61 | 26 | 3 | 12 | 454 |
| 0.9 | 89.29 | 65.79 | 75.76 | 25 | 3 | 13 | 454 |

Wall: 32973 ms; generated 2026-12-29T18:43:22.753Z.
