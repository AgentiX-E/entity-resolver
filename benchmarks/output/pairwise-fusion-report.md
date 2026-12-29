# Per-pair score fusion — anchored × rule-guided (stored scores, no API call)

| Cell | Pairs | Pos | rule-only (true) | anchored-only (true) | both (true) | anchored F1 | rule-guided F1 | max F1 | min F1 | mean F1 | best |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| billiger-de-unseen-s28 | 4447 | 348 | 1 (1) | 303 (68) | 292 (242) | 65.75 | 75.82 | 65.89 | 75.63 | 75.31 | rule-guided 75.82 |
| billiger-de-unseen-s29 | 4447 | 348 | 1 (1) | 298 (60) | 290 (247) | 65.60 | 77.62 | 65.74 | 77.43 | 74.19 | rule-guided 77.62 |
| billiger-de-en-unseen-s28 | 4447 | 348 | 1 (1) | 250 (66) | 284 (232) | 67.57 | 73.62 | 67.72 | 73.42 | 72.70 | rule-guided 73.62 |
| billiger-de-50cc-s28 | 4418 | 326 | 6 (6) | 244 (49) | 253 (231) | 68.04 | 81.03 | 69.00 | 79.79 | 75.25 | rule-guided 81.03 |
| wdc-products-50cc-unseen-s28 | 4500 | 500 | 2 (2) | 142 (99) | 341 (326) | 86.47 | 77.82 | 86.70 | 77.53 | 84.30 | max 86.70 |

## billiger-de-unseen-s28

| Strategy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| anchored | 52.10 | 89.08 | 65.75 |
| rule-guided | 82.94 | 69.83 | 75.82 |
| max | 52.18 | 89.37 | 65.89 |
| min | 82.88 | 69.54 | 75.63 |
| mean | 72.41 | 78.45 | 75.31 |
| weighted-0.3 | 57.92 | 86.21 | 69.28 |
| weighted-0.5 | 72.41 | 78.45 | 75.31 |
| weighted-0.7 | 82.94 | 69.83 | 75.82 |
| gate-uncertain | 82.94 | 69.83 | 75.82 |

## billiger-de-unseen-s29

| Strategy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| anchored | 52.21 | 88.22 | 65.60 |
| rule-guided | 85.22 | 71.26 | 77.62 |
| max | 52.29 | 88.51 | 65.74 |
| min | 85.17 | 70.98 | 77.43 |
| mean | 69.70 | 79.31 | 74.19 |
| weighted-0.3 | 55.60 | 87.07 | 67.86 |
| weighted-0.5 | 69.70 | 79.31 | 74.19 |
| weighted-0.7 | 85.22 | 71.26 | 77.62 |
| gate-uncertain | 85.22 | 71.26 | 77.62 |

## billiger-de-en-unseen-s28

| Strategy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| anchored | 55.81 | 85.63 | 67.57 |
| rule-guided | 81.75 | 66.95 | 73.62 |
| max | 55.89 | 85.92 | 67.72 |
| min | 81.69 | 66.67 | 73.42 |
| mean | 71.59 | 73.85 | 72.70 |
| weighted-0.3 | 58.55 | 83.62 | 68.88 |
| weighted-0.5 | 71.59 | 73.85 | 72.70 |
| weighted-0.7 | 81.75 | 66.95 | 73.62 |
| gate-uncertain | 81.75 | 66.95 | 73.62 |

## billiger-de-50cc-s28

| Strategy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| anchored | 56.34 | 85.89 | 68.04 |
| rule-guided | 91.51 | 72.70 | 81.03 |
| max | 56.86 | 87.73 | 69.00 |
| min | 91.30 | 70.86 | 79.79 |
| mean | 70.51 | 80.67 | 75.25 |
| weighted-0.3 | 58.58 | 85.89 | 69.65 |
| weighted-0.5 | 70.51 | 80.67 | 75.25 |
| weighted-0.7 | 91.44 | 72.09 | 80.62 |
| gate-uncertain | 91.41 | 71.78 | 80.41 |

## wdc-products-50cc-unseen-s28

| Strategy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: |
| anchored | 87.99 | 85.00 | 86.47 |
| rule-guided | 95.63 | 65.60 | 77.82 |
| max | 88.04 | 85.40 | 86.70 |
| min | 95.60 | 65.20 | 77.53 |
| mean | 91.16 | 78.40 | 84.30 |
| weighted-0.3 | 88.96 | 82.20 | 85.45 |
| weighted-0.5 | 91.16 | 78.40 | 84.30 |
| weighted-0.7 | 95.63 | 65.60 | 77.82 |
| gate-uncertain | 95.63 | 65.60 | 77.82 |

Generated 2026-12-29T14:25:19.232Z.
