# Per-pair threshold calibration — billiger-de-valid -> 2 board(s)

- Validation split: billiger-de-valid-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report.json (billiger-de-valid, rule-guided), 2470 pairs, 485 positives
- Rule: maximise F1 over the 0.01..0.99 grid; ties go to the higher cut; a neutral verdict counts as no match
- Chosen cut: 0.25 (validation F1 70.60 at the cut vs 68.85 at 0.5)
- The chosen cut is applied unchanged to every test board; the oracle columns are that board's own best cut, shown as an upper bound only
- Prior-weighted cut: the validation scores reweighted to the board's positive share before picking the F1-maximising cut
- Prevalence cut: the board's top-`prevalence` share of scores predicted as matches (no labels used)

| Test board | Style | Pairs | P @0.5 | R @0.5 | F1 @0.5 | F1 @cut | Delta F1 | Oracle cut | Oracle F1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| billiger-de-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report (billiger-de) | rule-guided | 4427 | 87.73 | 71.68 | 78.90 | 78.79 | -0.11 | 0.45 | 79.16 |
| billiger-de-cross-ende-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report (billiger-de-cross-ende) | rule-guided | 4427 | 85.46 | 71.09 | 77.62 | 78.48 | +0.86 | 0.25 | 78.48 |

| Test board | Prior-weighted cut | F1 @prior | Delta vs cut | Prevalence cut | F1 @prevalence | Delta vs cut |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| billiger-de-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report (billiger-de) | 0.25 | 78.79 | +0.00 | 0 | 14.23 | -64.56 |
| billiger-de-cross-ende-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report (billiger-de-cross-ende) | 0.25 | 78.48 | +0.00 | 0 | 14.23 | -64.26 |

Generated 2026-12-29T23:35:15.935Z.
