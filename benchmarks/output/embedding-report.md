| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |
| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |
| WDC-Products | 0.3433 | 0.3493 | +0.0061 | 0.3617 | +0.0184 | 1000 / 724 | 6589 / 50551 |
| WDC-Products-HalfSeen | 0.4111 | 0.4212 | +0.0101 | 0.4362 | +0.0251 | 893 / 689 | 4215 / 67895 |
| WDC-Products-Unseen | 0.3931 | 0.4002 | +0.0071 | 0.4104 | +0.0172 | 701 / 530 | 7155 / 47541 |
| WDC-Products-50cc | 0.4124 | 0.4138 | +0.0014 | 0.4270 | +0.0146 | 740 / 553 | 8339 / 44427 |
| WDC-Products-50cc-HalfSeen | 0.4675 | 0.4629 | -0.0046 | 0.4726 | +0.0051 | 590 / 443 | 4598 / 38594 |
| WDC-Products-50cc-Unseen | 0.4647 | 0.4674 | +0.0027 | 0.4966 | +0.0319 | 391 / 309 | 2546 / 24047 |
| WDC-Products-20cc | 0.4824 | 0.4853 | +0.0029 | 0.4832 | +0.0008 | 676 / 511 | 3593 / 36372 |
| WDC-Products-20cc-HalfSeen | 0.5281 | 0.5314 | +0.0033 | 0.5345 | +0.0063 | 524 / 398 | 3332 / 30678 |
| WDC-Products-20cc-Unseen | 0.5026 | 0.5089 | +0.0063 | 0.5176 | +0.0150 | 382 / 283 | 3279 / 21951 |

Mean ΔF1 title +0.0039 (8/9 cells); composite +0.0150 (9/9 cells); settled model Xenova/bge-small-en-v1.5 (384-d, quantized, local ONNX); composite text = title + description.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products | 0.3433 | 0.3173 | -0.0260 | — | — | 950 / 1871 |
| WDC-Products-HalfSeen | 0.4111 | 0.4088 | -0.0022 | — | — | 886 / 1825 |
| WDC-Products-Unseen | 0.3931 | 0.3762 | -0.0170 | — | — | 985 / 2174 |
| WDC-Products-50cc | 0.4124 | 0.3944 | -0.0180 | — | — | 892 / 1778 |
| WDC-Products-50cc-HalfSeen | 0.4675 | 0.4612 | -0.0063 | — | — | 956 / 1826 |
| WDC-Products-50cc-Unseen | 0.4647 | 0.4617 | -0.0030 | — | — | 837 / 1821 |
| WDC-Products-20cc | 0.4824 | 0.4590 | -0.0234 | — | — | 724 / 1557 |
| WDC-Products-20cc-HalfSeen | 0.5281 | 0.5315 | +0.0034 | — | — | 790 / 1647 |
| WDC-Products-20cc-Unseen | 0.5026 | 0.5264 | +0.0238 | — | — | 864 / 1804 |
Mean ΔF1 continuous -0.0077 (2/9 cells); Mean ΔB³ continuous +0.0000 (0/0 cells); zero provider texts (label-free exponential tilt on raw similarities).

| Dataset | Baseline F1 | Title F1 | Composite F1 | Baseline B³ | Title B³ | Composite B³ |
| ------- | ----------: | -------: | -----------: | ----------: | -------: | -----------: |
| WDC-Products-Multi | 0.3026 | 0.3079 | 0.3139 | 0.6822 | 0.6876 | 0.6830 |
| WDC-Products-Multi-HalfSeen | 0.3804 | 0.3833 | 0.4051 | 0.7101 | 0.7085 | 0.7116 |
| WDC-Products-Multi-Unseen | 0.3523 | 0.3645 | 0.3685 | 0.7041 | 0.7112 | 0.7072 |
| WDC-Products-Multi-50cc | 0.3703 | 0.3785 | 0.3997 | 0.7206 | 0.7219 | 0.7221 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4199 | 0.4369 | 0.4451 | 0.7375 | 0.7432 | 0.7397 |
| WDC-Products-Multi-50cc-Unseen | 0.4330 | 0.4375 | 0.4671 | 0.7405 | 0.7479 | 0.7463 |
| WDC-Products-Multi-20cc | 0.4211 | 0.4298 | 0.4385 | 0.7326 | 0.7448 | 0.7444 |
| WDC-Products-Multi-20cc-HalfSeen | 0.4823 | 0.4989 | 0.5072 | 0.7545 | 0.7659 | 0.7709 |
| WDC-Products-Multi-20cc-Unseen | 0.4704 | 0.4771 | 0.4886 | 0.7521 | 0.7589 | 0.7598 |

Mean ΔF1 title +0.0091 (9/9 cells); composite +0.0224 (9/9 cells); Mean ΔB³ title +0.0062 (8/9 cells); composite +0.0056 (9/9 cells); B³ = best B-cubed F1 over the same score ranking as the pair F1 sweep.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products-Multi | 0.3026 | 0.2977 | -0.0049 | 0.6822 | 0.6914 | 840 / 2146 |
| WDC-Products-Multi-HalfSeen | 0.3804 | 0.3977 | +0.0172 | 0.7101 | 0.7230 | 852 / 2425 |
| WDC-Products-Multi-Unseen | 0.3523 | 0.3593 | +0.0070 | 0.7041 | 0.7285 | 872 / 1939 |
| WDC-Products-Multi-50cc | 0.3703 | 0.3721 | +0.0018 | 0.7206 | 0.7306 | 775 / 1897 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4199 | 0.4491 | +0.0292 | 0.7375 | 0.7611 | 837 / 2451 |
| WDC-Products-Multi-50cc-Unseen | 0.4330 | 0.4496 | +0.0166 | 0.7405 | 0.7606 | 846 / 2565 |
| WDC-Products-Multi-20cc | 0.4211 | 0.4424 | +0.0213 | 0.7326 | 0.7597 | 767 / 2131 |
| WDC-Products-Multi-20cc-HalfSeen | 0.4823 | 0.5130 | +0.0308 | 0.7545 | 0.7908 | 731 / 1896 |
| WDC-Products-Multi-20cc-Unseen | 0.4704 | 0.5154 | +0.0450 | 0.7521 | 0.7897 | 761 / 2557 |
Mean ΔF1 continuous +0.0182 (8/9 cells); Mean ΔB³ continuous +0.0224 (9/9 cells); zero provider texts (label-free exponential tilt on raw similarities).
