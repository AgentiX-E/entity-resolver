# Per-pair LLM decision — billiger-de-cross-enen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (frozen identity card, no design call)
- Labelled pairs: 4427 (in slice 4427, scored 4427, skipped 0); positives 339, negatives 4088
- Calls: 4427; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1824929 prompt + 229339 completion; cost $0.411400 + design $0.000000; $0.0929 per 1,000 pairs
- Budget: estimated $0.117890; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4427

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 55.51 | 81.71 | 66.11 | 277 | 222 | 62 | 3866 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 47.30 | 90.27 | 62.07 | 306 | 341 | 33 | 3747 |
| 0.3 | 48.94 | 88.79 | 63.10 | 301 | 314 | 38 | 3774 |
| 0.5 | 55.51 | 81.71 | 66.11 | 277 | 222 | 62 | 3866 |
| 0.7 | 61.52 | 76.40 | 68.16 | 259 | 162 | 80 | 3926 |
| 0.9 | 66.20 | 69.32 | 67.72 | 235 | 120 | 104 | 3968 |

Wall: 291796 ms; generated 2026-12-29T17:14:36.499Z.
