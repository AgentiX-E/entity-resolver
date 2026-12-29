# Per-pair LLM decision — wdc-block-s (zhipu / glm-4.7-flashx)

- Protocol: one prompt per labelled pair, `{"score": 0..1}`, threshold 0.5, a neutral answer counted as no match
- Prompt style: similarity
- Labelled pairs: 4500 (in slice 167, scored 167, skipped 4333); positives 20, negatives 147
- Calls: 167; neutral: unparseable 0, circuit-open 0, request-failed 0, declined 0
- Tokens: 30697 prompt + 10538 completion; cost $0.006358 + design $0.000000; $0.0381 per 1,000 pairs
- Budget: estimated $0.002308; stopped for budget: false

| Reading | Precision | Recall | F1 | TP | FP | FN | TN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| threshold 0.5 | 44.44 | 100.00 | 61.54 | 20 | 25 | 0 | 122 |

| Threshold | Precision | Recall | F1 | TP | FP | FN | TN |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.1 | 42.55 | 100.00 | 59.70 | 20 | 27 | 0 | 120 |
| 0.3 | 44.44 | 100.00 | 61.54 | 20 | 25 | 0 | 122 |
| 0.5 | 44.44 | 100.00 | 61.54 | 20 | 25 | 0 | 122 |
| 0.7 | 44.44 | 100.00 | 61.54 | 20 | 25 | 0 | 122 |
| 0.9 | 45.45 | 100.00 | 62.50 | 20 | 24 | 0 | 123 |

Wall: 94875 ms; generated 2026-12-29T07:03:26.905Z.
