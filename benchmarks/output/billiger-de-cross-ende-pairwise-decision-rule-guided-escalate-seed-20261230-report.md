# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Escalation: `conflict` asked of the primary `negative` pairs only — 4174 pairs, 4174 calls, $0.374536, neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1693598 prompt + 231661 completion; cost $0.393091 + design $0.000000; $0.0888 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 86.17 | 64.31 | 73.65 | 218 | 35 | 121 | 4053 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 86.17 | 64.31 | 73.65 | 218 | 35 | 121 | 4053 |
| 0.3 | 86.17 | 64.31 | 73.65 | 218 | 35 | 121 | 4053 |
| 0.5 | 86.17 | 64.31 | 73.65 | 218 | 35 | 121 | 4053 |
| 0.7 | 86.59 | 62.83 | 72.82 | 213 | 33 | 126 | 4055 |
| 0.9 | 86.94 | 62.83 | 72.95 | 213 | 32 | 126 | 4056 |

Wall: 501906 ms; generated 2026-12-29T23:20:03.387Z.
