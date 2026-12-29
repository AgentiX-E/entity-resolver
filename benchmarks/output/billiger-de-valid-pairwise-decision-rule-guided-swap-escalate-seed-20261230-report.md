# Per-pair LLM decision — billiger-de-valid (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Escalation: `conflict` asked of the primary `negative` pairs only — 2191 pairs, 2191 calls, $0.198954, neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Labelled pairs: 2470 (in slice 2470, scored 2470, skipped 0); positives 485, negatives 1985
- Calls: 4940; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1946200 prompt + 257686 completion; cost $0.446612 + design $0.000000; $0.1808 per 1,000 pairs
- Budget: estimated $0.065618; stopped for budget: false
- Per-pair scores stored for threshold calibration: 2470

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 94.27 | 54.23 | 68.85 | 263 | 16 | 222 | 1969 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 93.54 | 56.70 | 70.60 | 275 | 19 | 210 | 1966 |
| 0.3 | 94.37 | 55.26 | 69.70 | 268 | 16 | 217 | 1969 |
| 0.5 | 94.27 | 54.23 | 68.85 | 263 | 16 | 222 | 1969 |
| 0.7 | 96.02 | 44.74 | 61.04 | 217 | 9 | 268 | 1976 |
| 0.9 | 95.98 | 44.33 | 60.65 | 215 | 9 | 270 | 1976 |

Wall: 377486 ms; generated 2026-12-29T23:19:31.855Z.
