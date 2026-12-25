| Dataset | Tier | Universe | Precision | Recall | F1 | B³ | Scored pairs | Elapsed ms |
| ------- | ---- | --------: | --------: | -----: | -: | -: | -----------: | ---------: |
| AntiLeak-clean | clean | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1002 | 1367 |
| AntiLeak-light | light | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1006 | 1284 |
| AntiLeak-heavy | heavy | 2500 | 0.7194 | 0.8460 | 0.7776 | 0.9335 | 1002 | 1358 |
| AntiLeak-twin | twin | 2500 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1500 | 1254 |

Mean F1 0.9444 and B³ 0.9834 across 4 tiers; generator antileak-v1; every model code carries a seed-minted nonce and every tier passed the audit.
