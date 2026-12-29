# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Cross-lingual note: on — the prompt states that a language difference is neither a conflict nor evidence of a match
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3886864 prompt + 494047 completion; cost $0.879495 + design $0.000000; $0.1987 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 86.43 | 71.39 | 78.19 | 242 | 38 | 97 | 4050 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.69 | 73.45 | 78.67 | 249 | 45 | 90 | 4043 |
| 0.3 | 85.96 | 72.27 | 78.53 | 245 | 40 | 94 | 4048 |
| 0.5 | 86.43 | 71.39 | 78.19 | 242 | 38 | 97 | 4050 |
| 0.7 | 91.70 | 61.95 | 73.94 | 210 | 19 | 129 | 4069 |
| 0.9 | 92.20 | 59.29 | 72.17 | 201 | 17 | 138 | 4071 |

Wall: 587316 ms; generated 2026-12-29T18:52:46.798Z.
