# Per-pair LLM decision — wdc-block-m (deepseek / deepseek-chat)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 4500, scored 4500, skipped 0); positives 500, negatives 4000
- Calls: 4500; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 1584206 prompt + 251780 completion; cost $0.292304 + design $0.008163; $0.0668 per 1,000 pairs
- Budget: estimated $0.085425; stopped for budget: false
- Per-pair scores stored for threshold calibration: 4500

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 82.89 | 87.20 | 84.99 | 436 | 90 | 64 | 3910 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 81.06 | 89.00 | 84.84 | 445 | 104 | 55 | 3896 |
| 0.3 | 81.28 | 88.60 | 84.78 | 443 | 102 | 57 | 3898 |
| 0.5 | 82.89 | 87.20 | 84.99 | 436 | 90 | 64 | 3910 |
| 0.7 | 84.54 | 86.40 | 85.46 | 432 | 79 | 68 | 3921 |
| 0.9 | 87.26 | 80.80 | 83.90 | 404 | 59 | 96 | 3941 |

Wall: 462467 ms; generated 2026-12-29T13:15:23.033Z.
