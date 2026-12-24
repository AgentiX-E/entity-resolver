| Split | Pairs | CC best B³ | Unique best B³ | Δ best | CC at cut | Unique at cut | Δ at cut | Unique P / R |
| ----- | ----: | ---------: | -------------: | -----: | --------: | ------------: | -------: | ------------ |
| WDC-Products-Multi | 21622 | 0.6822 | 0.7015 | +0.0192 | 0.6822 | 0.6910 | +0.0088 | 0.8590 / 0.5780 |
| WDC-Products-Multi-HalfSeen | 18749 | 0.7101 | 0.7565 | +0.0463 | 0.7101 | 0.7210 | +0.0108 | 0.8920 / 0.6050 |
| WDC-Products-Multi-Unseen | 17160 | 0.7041 | 0.7569 | +0.0529 | 0.7041 | 0.7127 | +0.0086 | 0.9240 / 0.5800 |
| WDC-Products-Multi-50cc | 20091 | 0.7206 | 0.7409 | +0.0202 | 0.7206 | 0.7238 | +0.0031 | 0.8940 / 0.6080 |
| WDC-Products-Multi-50cc-HalfSeen | 18735 | 0.7375 | 0.7716 | +0.0342 | 0.7375 | 0.7398 | +0.0023 | 0.9000 / 0.6280 |
| WDC-Products-Multi-50cc-Unseen | 16429 | 0.7405 | 0.7851 | +0.0445 | 0.7405 | 0.7549 | +0.0143 | 0.9020 / 0.6490 |
| WDC-Products-Multi-20cc | 19067 | 0.7326 | 0.7784 | +0.0458 | 0.7326 | 0.7463 | +0.0137 | 0.9050 / 0.6350 |
| WDC-Products-Multi-20cc-HalfSeen | 17205 | 0.7545 | 0.8064 | +0.0519 | 0.7545 | 0.7921 | +0.0376 | 0.9020 / 0.7060 |
| WDC-Products-Multi-20cc-Unseen | 17617 | 0.7521 | 0.8113 | +0.0593 | 0.7521 | 0.7765 | +0.0245 | 0.9330 / 0.6650 |

Mean ΔB³ best +0.0416 (9/9 cells) and at cut +0.0138 (9/9 cells). Baseline is the shipped connected components; unique is greedy one-to-one matching (`mergePolicy: "unique"`) on the same ranking. The at-cut column applies both product functions at the baseline best cut, converted from log-odds with `weightToProbability`.
