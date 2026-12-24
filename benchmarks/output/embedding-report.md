| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |
| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |
| WDC-Products | 0.3433 | 0.3493 | +0.0061 | 0.3617 | +0.0184 | 1000 / 724 | 8373 / 54100 |
| WDC-Products-HalfSeen | 0.4111 | 0.4212 | +0.0101 | 0.4362 | +0.0251 | 893 / 689 | 5678 / 48546 |
| WDC-Products-Unseen | 0.3931 | 0.4002 | +0.0071 | 0.4104 | +0.0172 | 701 / 530 | 4735 / 32763 |
| WDC-Products-50cc | 0.4124 | 0.4138 | +0.0014 | 0.4270 | +0.0146 | 740 / 553 | 4669 / 35381 |
| WDC-Products-50cc-HalfSeen | 0.4675 | 0.4629 | -0.0046 | 0.4726 | +0.0051 | 590 / 443 | 3505 / 32367 |
| WDC-Products-50cc-Unseen | 0.4647 | 0.4674 | +0.0027 | 0.4966 | +0.0319 | 391 / 309 | 3552 / 21125 |
| WDC-Products-20cc | 0.4824 | 0.4853 | +0.0029 | 0.4832 | +0.0008 | 676 / 511 | 5258 / 35805 |
| WDC-Products-20cc-HalfSeen | 0.5281 | 0.5314 | +0.0033 | 0.5345 | +0.0063 | 524 / 398 | 3797 / 57041 |
| WDC-Products-20cc-Unseen | 0.5026 | 0.5089 | +0.0063 | 0.5176 | +0.0150 | 382 / 283 | 5797 / 20026 |

Mean ΔF1 title +0.0039 (8/9 cells); composite +0.0150 (9/9 cells); settled model Xenova/bge-small-en-v1.5 (384-d, quantized, local ONNX); composite text = title + description.
