# Per-pair LLM decision — wdc-products-50cc-halfseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1755131 prompt + 257312 completion; cost $0.317828 + design $0.007680; $0.0723 per 1,000 pairs
- Budget: estimated $0.085746; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.03 | 88.60 | 87.81 | 443 | 66 | 57 | 3934 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 83.42 | 91.60 | 87.32 | 458 | 91 | 42 | 3909 |
| 0.3 | 84.99 | 90.60 | 87.71 | 453 | 80 | 47 | 3920 |
| 0.5 | 87.03 | 88.60 | 87.81 | 443 | 66 | 57 | 3934 |
| 0.7 | 89.05 | 84.60 | 86.77 | 423 | 52 | 77 | 3948 |
| 0.9 | 92.24 | 78.40 | 84.76 | 392 | 33 | 108 | 3967 |

Wall: 434113 ms; generated 2026-12-29T14:10:20.399Z.
