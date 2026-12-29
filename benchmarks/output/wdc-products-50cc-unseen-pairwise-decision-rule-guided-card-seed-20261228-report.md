# Per-pair LLM decision — wdc-products-50cc-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided-card (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 1, circuit-open 0, request-failed 0, declined 0
- Tokens: 2142672 prompt + 248853 completion; cost $0.369663 + design $0.001001; $0.0824 per 1,000 pairs
- Budget: estimated $0.078667; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 95.83 | 64.40 | 77.03 | 322 | 14 | 178 | 3986 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 95.83 | 64.40 | 77.03 | 322 | 14 | 178 | 3986 |
| 0.3 | 95.83 | 64.40 | 77.03 | 322 | 14 | 178 | 3986 |
| 0.5 | 95.83 | 64.40 | 77.03 | 322 | 14 | 178 | 3986 |
| 0.7 | 96.06 | 63.40 | 76.39 | 317 | 13 | 183 | 3987 |
| 0.9 | 96.06 | 63.40 | 76.39 | 317 | 13 | 183 | 3987 |

Wall: 465154 ms; generated 2026-12-29T14:10:18.470Z.
