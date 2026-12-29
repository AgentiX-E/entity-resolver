# Per-pair LLM decision — wdc-products-50cc-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: rule-guided
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1454172 prompt + 231751 completion; cost $0.268529 + design $0.000000; $0.0597 per 1,000 pairs
- Budget: estimated $0.077666; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 95.63 | 65.60 | 77.82 | 328 | 15 | 172 | 3985 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 95.63 | 65.60 | 77.82 | 328 | 15 | 172 | 3985 |
| 0.3 | 95.63 | 65.60 | 77.82 | 328 | 15 | 172 | 3985 |
| 0.5 | 95.63 | 65.60 | 77.82 | 328 | 15 | 172 | 3985 |
| 0.7 | 95.88 | 65.20 | 77.62 | 326 | 14 | 174 | 3986 |
| 0.9 | 95.88 | 65.20 | 77.62 | 326 | 14 | 174 | 3986 |

Wall: 454757 ms; generated 2026-12-29T13:38:13.623Z.
