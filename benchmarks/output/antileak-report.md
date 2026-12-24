| Dataset | Tier | Universe | Precision | Recall | F1 | B³ | Scored pairs | Elapsed ms |
| ------- | ---- | --------: | --------: | -----: | -: | -: | -----------: | ---------: |
| AntiLeak-clean | clean | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1002 | 1374 |
| AntiLeak-light | light | 2500 | 1.0000 | 1.0000 | 1.0000 | 0.9985 | 1006 | 296 |
| AntiLeak-heavy | heavy | 2500 | 1.0000 | 0.6300 | 0.7730 | 0.9333 | 1002 | 287 |
| AntiLeak-twin | twin | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1500 | 244 |

Mean F1 0.9433 and B³ 0.9829 across 4 tiers; generator antileak-v1; every model code carries a seed-minted nonce and every tier passed the audit.
