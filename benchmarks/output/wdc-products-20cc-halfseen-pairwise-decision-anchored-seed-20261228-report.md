# Per-pair LLM decision — wdc-products-20cc-halfseen (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1551059 prompt + 256492 completion; cost $0.289006 + design $0.005949; $0.0655 per 1,000 pairs
- Budget: estimated $0.083579; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 90.16 | 88.00 | 89.07 | 440 | 48 | 60 | 3952 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 87.62 | 92.00 | 89.76 | 460 | 65 | 40 | 3935 |
| 0.3 | 88.69 | 89.40 | 89.04 | 447 | 57 | 53 | 3943 |
| 0.5 | 90.16 | 88.00 | 89.07 | 440 | 48 | 60 | 3952 |
| 0.7 | 90.49 | 85.60 | 87.98 | 428 | 45 | 72 | 3955 |
| 0.9 | 91.51 | 79.80 | 85.26 | 399 | 37 | 101 | 3963 |

Wall: 409813 ms; generated 2026-12-29T14:10:19.438Z.
