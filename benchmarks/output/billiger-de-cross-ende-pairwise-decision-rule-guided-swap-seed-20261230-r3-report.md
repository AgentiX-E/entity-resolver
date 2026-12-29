# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Bidirectional: both record orders scored and averaged; the per-pair rows keep `forwardScore` and `swappedScore`
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 8854; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 3387196 prompt + 460925 completion; cost $0.784694 + design $0.000000; $0.1773 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 84.62 | 71.39 | 77.44 | 242 | 44 | 97 | 4044 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 84.30 | 72.86 | 78.16 | 247 | 46 | 92 | 4042 |
| 0.3 | 84.43 | 71.98 | 77.71 | 244 | 45 | 95 | 4043 |
| 0.5 | 84.62 | 71.39 | 77.44 | 242 | 44 | 97 | 4044 |
| 0.7 | 90.41 | 58.41 | 70.97 | 198 | 21 | 141 | 4067 |
| 0.9 | 90.83 | 58.41 | 71.10 | 198 | 20 | 141 | 4068 |

Wall: 450387 ms; generated 2026-12-29T23:44:36.157Z.
