# Per-pair threshold calibration — billiger-de-valid -> 4 board(s)

- Validation split: billiger-de-valid-pairwise-decision-anchored-seed-20261228-report.json (billiger-de-valid, anchored), 2470 pairs, 485 positives
- Rule: maximise F1 over the 0.01..0.99 grid; ties go to the higher cut; a neutral verdict counts as no match
- Chosen cut: 0.1 (validation F1 81.91 at the cut vs 78.99 at 0.5)
- The chosen cut is applied unchanged to every test board; the oracle columns are that board's own best cut, shown as an upper bound only
- Prior-weighted cut: the validation scores reweighted to the board's positive share before picking the F1-maximising cut
- Prevalence cut: the board's top-`prevalence` share of scores predicted as matches (no labels used)

| Test board | Style | Pairs | P @0.5 | R @0.5 | F1 @0.5 | F1 @cut | Delta F1 | Oracle cut | Oracle F1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| billiger-de-unseen-pairwise-decision-anchored-seed-20261229-report (billiger-de-unseen) | anchored | 4447 | 52.21 | 88.22 | 65.60 | 63.96 | -1.64 | 0.9 | 70.00 |
| billiger-de-en-unseen-pairwise-decision-anchored-seed-20261229-report (billiger-de-en-unseen) | anchored | 4447 | 49.52 | 88.22 | 63.43 | 61.37 | -2.06 | 0.99 | 68.73 |
| billiger-de-50cc-pairwise-decision-anchored-seed-20261229-report (billiger-de-50cc) | anchored | 4418 | 59.50 | 88.34 | 71.11 | 69.21 | -1.90 | 0.99 | 73.75 |
| wdc-block-m-pairwise-decision-anchored-seed-20261229-report (wdc-block-m) | anchored | 4500 | 82.89 | 87.20 | 84.99 | 84.84 | -0.15 | 0.85 | 85.46 |

| Test board | Prior-weighted cut | F1 @prior | Delta vs cut | Prevalence cut | F1 @prevalence | Delta vs cut |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| billiger-de-unseen-pairwise-decision-anchored-seed-20261229-report (billiger-de-unseen) | 0.1 | 63.96 | +0.00 | 1 | 69.48 | +5.52 |
| billiger-de-en-unseen-pairwise-decision-anchored-seed-20261229-report (billiger-de-en-unseen) | 0.1 | 61.37 | +0.00 | 1 | 68.73 | +7.36 |
| billiger-de-50cc-pairwise-decision-anchored-seed-20261229-report (billiger-de-50cc) | 0.1 | 69.21 | +0.00 | 1 | 73.75 | +4.53 |
| wdc-block-m-pairwise-decision-anchored-seed-20261229-report (wdc-block-m) | 0.1 | 84.84 | +0.00 | 0.85 | 85.46 | +0.62 |

Generated 2026-12-29T13:28:25.108Z.
