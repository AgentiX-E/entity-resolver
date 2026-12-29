# Per-pair LLM decision — billiger-de-20cc (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4429 (in slice 4429, scored 4429, skipped 0); positives 347, negatives 4082
- Calls: 4429; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1744955 prompt + 229920 completion; cost $0.399742 + design $0.000000; $0.0903 per 1,000 pairs
- Budget: estimated $0.117922; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4429

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 90.78 | 73.78 | 81.40 | 256 | 26 | 91 | 4056 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 90.78 | 73.78 | 81.40 | 256 | 26 | 91 | 4056 |
| 0.3 | 90.78 | 73.78 | 81.40 | 256 | 26 | 91 | 4056 |
| 0.5 | 90.78 | 73.78 | 81.40 | 256 | 26 | 91 | 4056 |
| 0.7 | 91.40 | 73.49 | 81.47 | 255 | 24 | 92 | 4058 |
| 0.9 | 91.37 | 73.20 | 81.28 | 254 | 24 | 93 | 4058 |

Wall: 361830 ms; generated 2026-12-29T16:07:07.638Z.
