| Split | Pairs | CC best B³ | Unique best B³ | Δ best | CC at cut | Unique at cut | Δ at cut | Unique P / R |
| ----- | ----: | ---------: | -------------: | -----: | --------: | ------------: | -------: | ------------ |
| WDC-Products-Multi | 21651 | 0.6827 | 0.7021 | +0.0193 | 0.6827 | 0.6928 | +0.0100 | 0.8600 / 0.5800 |
| WDC-Products-Multi-HalfSeen | 18865 | 0.7040 | 0.7502 | +0.0462 | 0.7040 | 0.7181 | +0.0141 | 0.8810 / 0.6060 |
| WDC-Products-Multi-Unseen | 17185 | 0.7042 | 0.7563 | +0.0521 | 0.7042 | 0.7140 | +0.0098 | 0.9210 / 0.5830 |
| WDC-Products-Multi-50cc | 20102 | 0.7206 | 0.7376 | +0.0170 | 0.7206 | 0.7238 | +0.0031 | 0.8940 / 0.6080 |
| WDC-Products-Multi-50cc-HalfSeen | 18758 | 0.7377 | 0.7732 | +0.0355 | 0.7377 | 0.7408 | +0.0031 | 0.9010 / 0.6290 |
| WDC-Products-Multi-50cc-Unseen | 16436 | 0.7433 | 0.7879 | +0.0446 | 0.7433 | 0.7604 | +0.0171 | 0.8950 / 0.6610 |
| WDC-Products-Multi-20cc | 19078 | 0.7344 | 0.7784 | +0.0440 | 0.7344 | 0.7463 | +0.0119 | 0.9050 / 0.6350 |
| WDC-Products-Multi-20cc-HalfSeen | 17210 | 0.7599 | 0.8088 | +0.0489 | 0.7599 | 0.7700 | +0.0101 | 0.9300 / 0.6570 |
| WDC-Products-Multi-20cc-Unseen | 17621 | 0.7521 | 0.8103 | +0.0583 | 0.7521 | 0.7765 | +0.0245 | 0.9330 / 0.6650 |

Mean ΔB³ best +0.0407 (9/9 cells) and at cut +0.0115 (9/9 cells). Baseline is the shipped connected components; unique is greedy one-to-one matching (`mergePolicy: "unique"`) on the same ranking. The at-cut column applies both product functions at the baseline best cut, converted from log-odds with `weightToProbability`.
