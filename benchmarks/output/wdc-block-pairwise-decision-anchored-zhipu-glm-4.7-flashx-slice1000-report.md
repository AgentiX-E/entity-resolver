# Per-pair LLM decision — wdc-block-s (zhipu / glm-4.7-flashx)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: anchored (identity card from the design call)
- Labelled pairs: 4500 (in slice 167, scored 167, skipped 4333); positives 20, negatives 147
- Calls: 167; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 47564 prompt + 12558 completion; cost $0.008354 + design $0.002719; $0.0663 per 1,000 pairs
- Budget: estimated $0.005027; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 37.25 | 95.00 | 53.52 | 19 | 32 | 1 | 115 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 37.25 | 95.00 | 53.52 | 19 | 32 | 1 | 115 |
| 0.3 | 37.25 | 95.00 | 53.52 | 19 | 32 | 1 | 115 |
| 0.5 | 37.25 | 95.00 | 53.52 | 19 | 32 | 1 | 115 |
| 0.7 | 37.25 | 95.00 | 53.52 | 19 | 32 | 1 | 115 |
| 0.9 | 37.25 | 95.00 | 53.52 | 19 | 32 | 1 | 115 |

Wall: 111521 ms; generated 2026-12-29T08:33:40.374Z.
