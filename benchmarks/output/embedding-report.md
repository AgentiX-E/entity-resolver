| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |
| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |
| WDC-Products | 0.4234 | 0.4190 | -0.0044 | 0.4220 | -0.0014 | 1000 / 724 | 18801 / 83098 |
| WDC-Products-HalfSeen | 0.4817 | 0.4771 | -0.0045 | 0.4766 | -0.0050 | 893 / 689 | 7725 / 65675 |
| WDC-Products-Unseen | 0.4472 | 0.4436 | -0.0036 | 0.4564 | +0.0092 | 701 / 530 | 7419 / 50241 |
| WDC-Products-50cc | 0.4831 | 0.4691 | -0.0139 | 0.4832 | +0.0001 | 740 / 553 | 9204 / 60841 |
| WDC-Products-50cc-HalfSeen | 0.5320 | 0.5315 | -0.0005 | 0.5280 | -0.0040 | 590 / 443 | 5933 / 49367 |
| WDC-Products-50cc-Unseen | 0.5181 | 0.5185 | +0.0004 | 0.5336 | +0.0155 | 391 / 309 | 5577 / 33971 |
| WDC-Products-20cc | 0.5347 | 0.5309 | -0.0038 | 0.5270 | -0.0077 | 676 / 511 | 7715 / 52501 |
| WDC-Products-20cc-HalfSeen | 0.5830 | 0.5798 | -0.0032 | 0.5859 | +0.0029 | 524 / 398 | 5010 / 42040 |
| WDC-Products-20cc-Unseen | 0.5802 | 0.5833 | +0.0031 | 0.5850 | +0.0048 | 382 / 283 | 5290 / 28500 |

Mean ΔF1 title -0.0034 (2/9 cells); composite +0.0016 (5/9 cells); settled model Xenova/bge-small-en-v1.5 (384-d, quantized, local ONNX); composite text = title + description.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products | 0.4234 | 0.3109 | -0.1125 | — | — | 2990 / 7060 |
| WDC-Products-HalfSeen | 0.4817 | 0.3642 | -0.1175 | — | — | 3128 / 6890 |
| WDC-Products-Unseen | 0.4472 | 0.3627 | -0.0845 | — | — | 2977 / 7000 |
| WDC-Products-50cc | 0.4831 | 0.3685 | -0.1146 | — | — | 3228 / 7797 |
| WDC-Products-50cc-HalfSeen | 0.5320 | 0.3871 | -0.1448 | — | — | 3011 / 6915 |
| WDC-Products-50cc-Unseen | 0.5181 | 0.4062 | -0.1119 | — | — | 2853 / 7211 |
| WDC-Products-20cc | 0.5347 | 0.4016 | -0.1331 | — | — | 3119 / 7834 |
| WDC-Products-20cc-HalfSeen | 0.5830 | 0.4919 | -0.0911 | — | — | 2765 / 6724 |
| WDC-Products-20cc-Unseen | 0.5802 | 0.4866 | -0.0936 | — | — | 2650 / 6585 |
Mean ΔF1 continuous -0.1115 (0/9 cells); zero provider texts (label-free exponential tilt on raw similarities).

| Dataset | Baseline F1 | Title F1 | Composite F1 | Baseline B³ | Title B³ | Composite B³ |
| ------- | ----------: | -------: | -----------: | ----------: | -------: | -----------: |
| WDC-Products-Multi | 0.3594 | 0.3639 | 0.3734 | 0.7161 | 0.7133 | 0.7178 |
| WDC-Products-Multi-HalfSeen | 0.4396 | 0.4454 | 0.4473 | 0.7579 | 0.7487 | 0.7479 |
| WDC-Products-Multi-Unseen | 0.4062 | 0.4091 | 0.4151 | 0.7429 | 0.7422 | 0.7431 |
| WDC-Products-Multi-50cc | 0.4468 | 0.4566 | 0.4587 | 0.7587 | 0.7558 | 0.7593 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4970 | 0.4929 | 0.4978 | 0.7746 | 0.7733 | 0.7717 |
| WDC-Products-Multi-50cc-Unseen | 0.4828 | 0.4946 | 0.4949 | 0.7777 | 0.7741 | 0.7820 |
| WDC-Products-Multi-20cc | 0.4929 | 0.5030 | 0.5022 | 0.7697 | 0.7727 | 0.7711 |
| WDC-Products-Multi-20cc-HalfSeen | 0.5603 | 0.5639 | 0.5604 | 0.7995 | 0.7995 | 0.7982 |
| WDC-Products-Multi-20cc-Unseen | 0.5510 | 0.5629 | 0.5579 | 0.8010 | 0.8018 | 0.8014 |

Mean ΔF1 title +0.0063 (8/9 cells); composite +0.0080 (9/9 cells); Mean ΔB³ title -0.0019 (3/9 cells); composite -0.0006 (6/9 cells); B³ = best B-cubed F1 over the same score ranking as the pair F1 sweep.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products-Multi | 0.3594 | 0.3157 | -0.0437 | 0.7161 | 0.7008 | 2961 / 7607 |
| WDC-Products-Multi-HalfSeen | 0.4396 | 0.3558 | -0.0838 | 0.7579 | 0.7148 | 2712 / 6976 |
| WDC-Products-Multi-Unseen | 0.4062 | 0.3546 | -0.0516 | 0.7429 | 0.7151 | 4520 / 11423 |
| WDC-Products-Multi-50cc | 0.4468 | 0.3135 | -0.1334 | 0.7587 | 0.7156 | 2753 / 9969 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4970 | 0.4079 | -0.0891 | 0.7746 | 0.7460 | 2904 / 7539 |
| WDC-Products-Multi-50cc-Unseen | 0.4828 | 0.4130 | -0.0698 | 0.7777 | 0.7437 | 2695 / 9289 |
| WDC-Products-Multi-20cc | 0.4929 | 0.3829 | -0.1099 | 0.7697 | 0.7329 | 6701 / 10341 |
| WDC-Products-Multi-20cc-HalfSeen | 0.5603 | 0.4282 | -0.1321 | 0.7995 | 0.7587 | 5954 / 11963 |
| WDC-Products-Multi-20cc-Unseen | 0.5510 | 0.4186 | -0.1324 | 0.8010 | 0.7578 | 5028 / 13269 |
Mean ΔF1 continuous -0.0940 (0/9 cells); Mean ΔB³ continuous -0.0348 (0/9 cells); zero provider texts (label-free exponential tilt on raw similarities).
