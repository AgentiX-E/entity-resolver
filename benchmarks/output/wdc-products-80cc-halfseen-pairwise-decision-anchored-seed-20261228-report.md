# Per-pair LLM decision — wdc-products-80cc-halfseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1661087 prompt + 256297 completion; cost $0.304335 + design $0.007421; $0.0693 per 1,000 pairs
- Budget: estimated $0.085006; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 81.69 | 91.00 | 86.09 | 455 | 102 | 45 | 3898 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 80.59 | 92.20 | 86.01 | 461 | 111 | 39 | 3889 |
| 0.3 | 80.78 | 91.60 | 85.85 | 458 | 109 | 42 | 3891 |
| 0.5 | 81.69 | 91.00 | 86.09 | 455 | 102 | 45 | 3898 |
| 0.7 | 82.23 | 89.80 | 85.85 | 449 | 97 | 51 | 3903 |
| 0.9 | 87.23 | 80.60 | 83.78 | 403 | 59 | 97 | 3941 |

Wall: 432305 ms; generated 2026-12-29T09:39:46.170Z.
