# Per-pair LLM decision — billiger-de-cross-ende (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Cross-lingual note: on — the prompt states that a language difference is neither a conflict nor evidence of a match
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1866251 prompt + 243557 completion; cost $0.426111 + design $0.000000; $0.0963 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 86.26 | 66.67 | 75.21 | 226 | 36 | 113 | 4052 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 86.26 | 66.67 | 75.21 | 226 | 36 | 113 | 4052 |
| 0.3 | 86.26 | 66.67 | 75.21 | 226 | 36 | 113 | 4052 |
| 0.5 | 86.26 | 66.67 | 75.21 | 226 | 36 | 113 | 4052 |
| 0.7 | 86.43 | 65.78 | 74.71 | 223 | 35 | 116 | 4053 |
| 0.9 | 86.43 | 65.78 | 74.71 | 223 | 35 | 116 | 4053 |

Wall: 263546 ms; generated 2026-12-29T18:46:25.710Z.
