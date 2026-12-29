# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Escalation: `conflict` asked of the primary `negative` pairs only — 4150 pairs, 4150 calls, $0.383624, neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3541558 prompt + 467558 completion; cost $0.811876 + design $0.000000; $0.1834 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.73 | 71.68 | 78.90 | 243 | 34 | 96 | 4054 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.76 | 72.86 | 78.79 | 247 | 41 | 92 | 4047 |
| 0.3 | 86.93 | 72.57 | 79.10 | 246 | 37 | 93 | 4051 |
| 0.5 | 87.73 | 71.68 | 78.90 | 243 | 34 | 96 | 4054 |
| 0.7 | 93.09 | 59.59 | 72.66 | 202 | 15 | 137 | 4073 |
| 0.9 | 92.89 | 57.82 | 71.27 | 196 | 15 | 143 | 4073 |

Wall: 764151 ms; generated 2026-12-29T23:19:43.945Z.
