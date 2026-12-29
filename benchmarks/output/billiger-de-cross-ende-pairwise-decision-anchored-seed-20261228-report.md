# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1928229 prompt + 239469 completion; cost $0.337055 + design $0.011013; $0.0786 per 1,000 pairs
- Budget: estimated $0.096252; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 56.64 | 85.55 | 68.16 | 290 | 222 | 49 | 3866 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 48.90 | 92.04 | 63.87 | 312 | 326 | 27 | 3762 |
| 0.3 | 50.42 | 88.20 | 64.16 | 299 | 294 | 40 | 3794 |
| 0.5 | 56.64 | 85.55 | 68.16 | 290 | 222 | 49 | 3866 |
| 0.7 | 60.84 | 81.12 | 69.53 | 275 | 177 | 64 | 3911 |
| 0.9 | 69.39 | 70.21 | 69.79 | 238 | 105 | 101 | 3983 |

Wall: 375944 ms; generated 2026-12-29T15:24:49.979Z.
