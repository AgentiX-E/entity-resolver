# Per-pair threshold calibration — billiger-de-valid -> 4 board(s)

- Validation split: billiger-de-valid-pairwise-decision-anchored-seed-20261228-report.json (billiger-de-valid, anchored), 2470 pairs, 485 positives
- Rule: maximise F1 over the 0.01..0.99 grid; ties go to the higher cut; a neutral verdict counts as no match
- Chosen cut: 0.1 (validation F1 81.91 at the cut vs 78.99 at 0.5)
- The chosen cut is applied unchanged to every test board; the oracle columns are that board's own best cut, shown as an upper bound only
- Prior-weighted cut: the validation scores reweighted to the board's positive share before picking the F1-maximising cut
- Prevalence cut: the board's top-`prevalence` share of scores predicted as matches (no labels used)

| Test board | Style | Pairs | P @0.5 | R @0.5 | F1 @0.5 | F1 @cut | Delta F1 | Oracle cut | Oracle F1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| billiger-de-unseen-pairwise-decision-anchored-seed-20261228-rerun-report (billiger-de-unseen) | anchored | 4447 | 52.10 | 89.08 | 65.75 | 61.42 | -4.33 | 0.99 | 72.93 |
| billiger-de-en-unseen-pairwise-decision-anchored-seed-20261228-report (billiger-de-en-unseen) | anchored | 4447 | 55.81 | 85.63 | 67.57 | 64.67 | -2.90 | 0.95 | 71.47 |
| billiger-de-50cc-pairwise-decision-anchored-seed-20261228-report (billiger-de-50cc) | anchored | 4418 | 56.34 | 85.89 | 68.04 | 66.89 | -1.15 | 0.99 | 71.54 |
| wdc-products-50cc-unseen-pairwise-decision-anchored-seed-20261228-report (wdc-products-50cc-unseen) | anchored | 4500 | 87.99 | 85.00 | 86.47 | 86.53 | +0.06 | 0.2 | 86.53 |

| Test board | Prior-weighted cut | F1 @prior | Delta vs cut | Prevalence cut | F1 @prevalence | Delta vs cut |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| billiger-de-unseen-pairwise-decision-anchored-seed-20261228-rerun-report (billiger-de-unseen) | 0.1 | 61.42 | +0.00 | 1 | 72.93 | +11.51 |
| billiger-de-en-unseen-pairwise-decision-anchored-seed-20261228-report (billiger-de-en-unseen) | 0.1 | 64.67 | +0.00 | 0.9 | 71.47 | +6.80 |
| billiger-de-50cc-pairwise-decision-anchored-seed-20261228-report (billiger-de-50cc) | 0.1 | 66.89 | +0.00 | 1 | 71.54 | +4.64 |
| wdc-products-50cc-unseen-pairwise-decision-anchored-seed-20261228-report (wdc-products-50cc-unseen) | 0.1 | 86.53 | +0.00 | 0.4 | 86.11 | -0.42 |

Generated 2026-12-29T12:37:22.713Z.
