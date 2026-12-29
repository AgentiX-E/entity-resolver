# Second-opinion escalation — billiger-de-valid -> 4 board(s)

- Validation split: billiger-de-valid-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report.json (billiger-de-valid, rule-guided), 2470 pairs, 485 positives, 2191 escalated
- Rule: a pair whose second score clears the cut joins the escalated verdict; maximise F1 over the 0.01..0.99 grid; ties go to the higher cut
- Chosen cut: 0.9 (validation F1 77.56 at the cut vs 68.85 for the primary reading; the grid includes an "off" candidate)
- The chosen cut is applied unchanged to every test board; the oracle column is that board's own best cut, shown as an upper bound only

| Test board | Style | Pairs | Escalated | P @primary | R @primary | F1 @primary | P @cut | R @cut | F1 @cut | Delta F1 | Promoted TP/FP | Oracle cut | Oracle F1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| billiger-de-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report (billiger-de) | rule-guided | 4427 | 4150 | 87.73 | 71.68 | 78.90 | 56.29 | 85.84 | 67.99 | -10.91 | 48/192 | off | 78.90 |
| billiger-de-cross-ende-pairwise-decision-rule-guided-swap-escalate-seed-20261230-report (billiger-de-cross-ende) | rule-guided | 4427 | 4145 | 85.46 | 71.09 | 77.62 | 50.68 | 87.91 | 64.29 | -13.32 | 57/249 | off | 77.62 |
| billiger-de-pairwise-decision-rule-guided-escalate-seed-20261230-report (billiger-de) | rule-guided | 4427 | 4184 | 90.12 | 64.60 | 75.26 | 56.77 | 84.07 | 67.78 | -7.48 | 66/193 | off | 75.26 |
| billiger-de-cross-ende-pairwise-decision-rule-guided-escalate-seed-20261230-report (billiger-de-cross-ende) | rule-guided | 4427 | 4174 | 86.17 | 64.31 | 73.65 | 51.15 | 85.25 | 63.94 | -9.71 | 71/241 | off | 73.65 |

Generated 2026-12-29T23:35:15.707Z.
