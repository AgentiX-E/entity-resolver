# Per-pair LLM decision — billiger-de (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Escalation: `conflict` asked of the primary `negative` pairs only — 4184 pairs, 4184 calls, $0.387331, neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1770779 prompt + 232942 completion; cost $0.405438 + design $0.000000; $0.0916 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 90.12 | 64.60 | 75.26 | 219 | 24 | 120 | 4064 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 90.12 | 64.60 | 75.26 | 219 | 24 | 120 | 4064 |
| 0.3 | 90.12 | 64.60 | 75.26 | 219 | 24 | 120 | 4064 |
| 0.5 | 90.12 | 64.60 | 75.26 | 219 | 24 | 120 | 4064 |
| 0.7 | 91.18 | 64.01 | 75.22 | 217 | 21 | 122 | 4067 |
| 0.9 | 91.53 | 63.72 | 75.13 | 216 | 20 | 123 | 4068 |

Wall: 463650 ms; generated 2026-12-29T23:20:11.334Z.
