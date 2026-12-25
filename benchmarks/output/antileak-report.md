| Dataset | Tier | Universe | Precision | Recall | F1 | B³ | Scored pairs | Elapsed ms |
| ------- | ---- | --------: | --------: | -----: | -: | -: | -----------: | ---------: |
| AntiLeak-clean | clean | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1002 | 1360 |
| AntiLeak-light | light | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1006 | 1339 |
| AntiLeak-heavy | heavy | 2500 | 1.0000 | 0.6740 | 0.8053 | 0.9413 | 1002 | 1340 |
| AntiLeak-twin | twin | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1500 | 1261 |

Mean F1 0.9513 and B³ 0.9853 across 4 tiers; generator antileak-v1; every model code carries a seed-minted nonce and every tier passed the audit.
