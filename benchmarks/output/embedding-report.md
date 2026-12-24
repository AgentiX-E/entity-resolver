| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |
| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |
| WDC-Products | 0.3431 | 0.3491 | +0.0061 | 0.3659 | +0.0228 | 1000 / 724 | 7552 / 46161 |
| WDC-Products-HalfSeen | 0.4120 | 0.4229 | +0.0109 | 0.4380 | +0.0260 | 893 / 689 | 4403 / 49558 |
| WDC-Products-Unseen | 0.3931 | 0.3996 | +0.0064 | 0.4092 | +0.0161 | 701 / 530 | 4581 / 37775 |
| WDC-Products-50cc | 0.4140 | 0.4142 | +0.0002 | 0.4256 | +0.0116 | 740 / 553 | 3975 / 44842 |
| WDC-Products-50cc-HalfSeen | 0.4675 | 0.4629 | -0.0046 | 0.4771 | +0.0096 | 590 / 443 | 4100 / 32691 |
| WDC-Products-50cc-Unseen | 0.4647 | 0.4657 | +0.0010 | 0.4967 | +0.0320 | 391 / 309 | 3232 / 26115 |
| WDC-Products-20cc | 0.4821 | 0.4830 | +0.0009 | 0.4828 | +0.0008 | 676 / 511 | 4474 / 36970 |
| WDC-Products-20cc-HalfSeen | 0.5281 | 0.5314 | +0.0033 | 0.5329 | +0.0047 | 524 / 398 | 3161 / 25787 |
| WDC-Products-20cc-Unseen | 0.5011 | 0.5101 | +0.0090 | 0.5133 | +0.0122 | 382 / 283 | 3024 / 18810 |

Mean ΔF1 title +0.0037 (8/9 cells); composite +0.0151 (9/9 cells); settled model Xenova/bge-small-en-v1.5 (384-d, quantized, local ONNX); composite text = title + description.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products | 0.3431 | 0.3179 | -0.0252 | — | — | 1121 / 2067 |
| WDC-Products-HalfSeen | 0.4120 | 0.4067 | -0.0054 | — | — | 1069 / 1732 |
| WDC-Products-Unseen | 0.3931 | 0.3775 | -0.0156 | — | — | 1183 / 1874 |
| WDC-Products-50cc | 0.4140 | 0.3928 | -0.0211 | — | — | 948 / 1560 |
| WDC-Products-50cc-HalfSeen | 0.4675 | 0.4387 | -0.0288 | — | — | 1148 / 1676 |
| WDC-Products-50cc-Unseen | 0.4647 | 0.4496 | -0.0151 | — | — | 1140 / 1853 |
| WDC-Products-20cc | 0.4821 | 0.4626 | -0.0195 | — | — | 948 / 1576 |
| WDC-Products-20cc-HalfSeen | 0.5281 | 0.5177 | -0.0104 | — | — | 1002 / 1598 |
| WDC-Products-20cc-Unseen | 0.5011 | 0.5246 | +0.0235 | — | — | 918 / 1462 |
Mean ΔF1 continuous -0.0131 (1/9 cells); zero provider texts (label-free exponential tilt on raw similarities).

| Dataset | Baseline F1 | Title F1 | Composite F1 | Baseline B³ | Title B³ | Composite B³ |
| ------- | ----------: | -------: | -----------: | ----------: | -------: | -----------: |
| WDC-Products-Multi | 0.3024 | 0.3068 | 0.3147 | 0.6827 | 0.6855 | 0.6833 |
| WDC-Products-Multi-HalfSeen | 0.3810 | 0.3851 | 0.4024 | 0.7040 | 0.7088 | 0.7093 |
| WDC-Products-Multi-Unseen | 0.3514 | 0.3656 | 0.3717 | 0.7042 | 0.7098 | 0.7090 |
| WDC-Products-Multi-50cc | 0.3706 | 0.3755 | 0.3985 | 0.7206 | 0.7213 | 0.7208 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4206 | 0.4379 | 0.4425 | 0.7377 | 0.7435 | 0.7389 |
| WDC-Products-Multi-50cc-Unseen | 0.4376 | 0.4395 | 0.4683 | 0.7433 | 0.7468 | 0.7495 |
| WDC-Products-Multi-20cc | 0.4219 | 0.4298 | 0.4404 | 0.7344 | 0.7422 | 0.7447 |
| WDC-Products-Multi-20cc-HalfSeen | 0.4883 | 0.4992 | 0.5080 | 0.7599 | 0.7648 | 0.7690 |
| WDC-Products-Multi-20cc-Unseen | 0.4704 | 0.4742 | 0.4881 | 0.7521 | 0.7590 | 0.7573 |

Mean ΔF1 title +0.0077 (9/9 cells); composite +0.0212 (9/9 cells); Mean ΔB³ title +0.0047 (9/9 cells); composite +0.0047 (9/9 cells); B³ = best B-cubed F1 over the same score ranking as the pair F1 sweep.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products-Multi | 0.3024 | 0.2787 | -0.0236 | 0.6827 | 0.6867 | 922 / 2198 |
| WDC-Products-Multi-HalfSeen | 0.3810 | 0.3895 | +0.0086 | 0.7040 | 0.7245 | 949 / 1979 |
| WDC-Products-Multi-Unseen | 0.3514 | 0.3690 | +0.0176 | 0.7042 | 0.7226 | 997 / 1848 |
| WDC-Products-Multi-50cc | 0.3706 | 0.3799 | +0.0093 | 0.7206 | 0.7331 | 867 / 1757 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4206 | 0.4522 | +0.0316 | 0.7377 | 0.7611 | 956 / 2117 |
| WDC-Products-Multi-50cc-Unseen | 0.4376 | 0.4478 | +0.0102 | 0.7433 | 0.7576 | 927 / 1777 |
| WDC-Products-Multi-20cc | 0.4219 | 0.4553 | +0.0335 | 0.7344 | 0.7541 | 800 / 1964 |
| WDC-Products-Multi-20cc-HalfSeen | 0.4883 | 0.5274 | +0.0391 | 0.7599 | 0.7921 | 849 / 1698 |
| WDC-Products-Multi-20cc-Unseen | 0.4704 | 0.5121 | +0.0417 | 0.7521 | 0.7852 | 825 / 1813 |
Mean ΔF1 continuous +0.0187 (8/9 cells); Mean ΔB³ continuous +0.0198 (9/9 cells); zero provider texts (label-free exponential tilt on raw similarities).
