# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Escalation: `conflict` asked of the primary `negative` pairs only — 4145 pairs, 4145 calls, $0.371378, neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3387196 prompt + 460805 completion; cost $0.784666 + design $0.000000; $0.1772 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 85.46 | 71.09 | 77.62 | 241 | 41 | 98 | 4047 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.64 | 73.16 | 78.48 | 248 | 45 | 91 | 4043 |
| 0.3 | 85.26 | 71.68 | 77.88 | 243 | 42 | 96 | 4046 |
| 0.5 | 85.46 | 71.09 | 77.62 | 241 | 41 | 98 | 4047 |
| 0.7 | 90.87 | 58.70 | 71.33 | 199 | 20 | 140 | 4068 |
| 0.9 | 90.83 | 58.41 | 71.10 | 198 | 20 | 141 | 4068 |

Wall: 764596 ms; generated 2026-12-29T23:19:54.394Z.
