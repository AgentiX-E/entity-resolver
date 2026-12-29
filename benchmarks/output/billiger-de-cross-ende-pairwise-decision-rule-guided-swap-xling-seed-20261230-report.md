# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Cross-lingual note: on — the prompt states that a language difference is neither a conflict nor evidence of a match
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3732502 prompt + 485122 completion; cost $0.851020 + design $0.000000; $0.1922 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.38 | 71.68 | 77.51 | 243 | 45 | 96 | 4043 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 81.15 | 74.93 | 77.91 | 254 | 59 | 85 | 4029 |
| 0.3 | 83.22 | 73.16 | 77.86 | 248 | 50 | 91 | 4038 |
| 0.5 | 84.38 | 71.68 | 77.51 | 243 | 45 | 96 | 4043 |
| 0.7 | 90.75 | 60.77 | 72.79 | 206 | 21 | 133 | 4067 |
| 0.9 | 91.86 | 59.88 | 72.50 | 203 | 18 | 136 | 4070 |

Wall: 586033 ms; generated 2026-12-29T18:52:50.833Z.
