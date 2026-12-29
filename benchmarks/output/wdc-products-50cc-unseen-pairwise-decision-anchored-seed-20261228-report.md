# Per-pair LLM decision — wdc-products-50cc-unseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1832172 prompt + 254034 completion; cost $0.327656 + design $0.006323; $0.0742 per 1,000 pairs
- Budget: estimated $0.083989; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 87.99 | 85.00 | 86.47 | 425 | 58 | 75 | 3942 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 85.11 | 88.00 | 86.53 | 440 | 77 | 60 | 3923 |
| 0.3 | 85.27 | 86.80 | 86.03 | 434 | 75 | 66 | 3925 |
| 0.5 | 87.99 | 85.00 | 86.47 | 425 | 58 | 75 | 3942 |
| 0.7 | 88.91 | 81.80 | 85.21 | 409 | 51 | 91 | 3949 |
| 0.9 | 90.26 | 77.80 | 83.57 | 389 | 42 | 111 | 3958 |

Wall: 1022013 ms; generated 2026-12-29T12:19:08.142Z.
