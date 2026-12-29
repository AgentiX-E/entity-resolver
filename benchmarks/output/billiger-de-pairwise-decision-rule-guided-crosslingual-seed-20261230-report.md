# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Cross-lingual note: on — the prompt states that a language difference is neither a conflict nor evidence of a match
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1943432 prompt + 247666 completion; cost $0.440125 + design $0.000000; $0.0994 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.64 | 66.96 | 75.92 | 227 | 32 | 112 | 4056 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 87.64 | 66.96 | 75.92 | 227 | 32 | 112 | 4056 |
| 0.3 | 87.64 | 66.96 | 75.92 | 227 | 32 | 112 | 4056 |
| 0.5 | 87.64 | 66.96 | 75.92 | 227 | 32 | 112 | 4056 |
| 0.7 | 88.80 | 65.49 | 75.38 | 222 | 28 | 117 | 4060 |
| 0.9 | 88.66 | 64.60 | 74.74 | 219 | 28 | 120 | 4060 |

Wall: 279612 ms; generated 2026-12-29T18:46:13.419Z.
