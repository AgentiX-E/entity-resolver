| Split | Pairs | CC best B³ | Unique best B³ | Δ best | CC at cut | Unique at cut | Δ at cut | Unique P / R |
| ----- | ----: | ---------: | -------------: | -----: | --------: | ------------: | -------: | ------------ |
| WDC-Products-Multi | 21651 | 0.7161 | 0.7341 | +0.0180 | 0.7161 | 0.7092 | -0.0070 | 0.9050 / 0.5830 |
| WDC-Products-Multi-HalfSeen | 18865 | 0.7579 | 0.8044 | +0.0465 | 0.7579 | 0.7630 | +0.0052 | 0.9080 / 0.6580 |
| WDC-Products-Multi-Unseen | 17185 | 0.7429 | 0.7967 | +0.0538 | 0.7429 | 0.7511 | +0.0082 | 0.9110 / 0.6390 |
| WDC-Products-Multi-50cc | 20102 | 0.7587 | 0.7776 | +0.0189 | 0.7587 | 0.7642 | +0.0054 | 0.9270 / 0.6500 |
| WDC-Products-Multi-50cc-HalfSeen | 18758 | 0.7746 | 0.8322 | +0.0576 | 0.7746 | 0.7816 | +0.0069 | 0.9300 / 0.6740 |
| WDC-Products-Multi-50cc-Unseen | 16436 | 0.7777 | 0.8292 | +0.0516 | 0.7777 | 0.7854 | +0.0077 | 0.9350 / 0.6770 |
| WDC-Products-Multi-20cc | 19078 | 0.7697 | 0.8189 | +0.0491 | 0.7697 | 0.7934 | +0.0237 | 0.9190 / 0.6980 |
| WDC-Products-Multi-20cc-HalfSeen | 17210 | 0.7995 | 0.8429 | +0.0435 | 0.7995 | 0.8038 | +0.0043 | 0.9330 / 0.7060 |
| WDC-Products-Multi-20cc-Unseen | 17621 | 0.8010 | 0.8596 | +0.0586 | 0.8010 | 0.8237 | +0.0227 | 0.9450 / 0.7300 |

Mean ΔB³ best +0.0442 (9/9 cells) and at cut +0.0086 (8/9 cells). Baseline is the shipped connected components; unique is greedy one-to-one matching (`mergePolicy: "unique"`) on the same ranking. The at-cut column applies both product functions at the baseline best cut, converted from log-odds with `weightToProbability`.
