| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |
| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |
| WDC-Products | 0.4347 | 0.4356 | +0.0009 | 0.4475 | +0.0128 | 1000 / 724 | 21673 / 85531 |
| WDC-Products-50cc | 0.5000 | 0.4914 | -0.0086 | 0.5129 | +0.0129 | 785 / 586 | 11049 / 54181 |
| WDC-Products-20cc | 0.5447 | 0.5399 | -0.0048 | 0.5561 | +0.0115 | 742 / 552 | 7435 / 51786 |
| WDC-Products-HalfSeen | 0.4972 | 0.4794 | -0.0177 | 0.4858 | -0.0113 | 822 / 639 | 7261 / 64877 |
| WDC-Products-Unseen | 0.4608 | 0.4644 | +0.0036 | 0.4670 | +0.0062 | 701 / 530 | 9217 / 52346 |
| WDC-Products-50cc-HalfSeen | 0.5320 | 0.5287 | -0.0033 | 0.5344 | +0.0024 | 550 / 419 | 7168 / 31772 |
| WDC-Products-50cc-Unseen | 0.5338 | 0.5253 | -0.0086 | 0.5448 | +0.0109 | 391 / 309 | 6293 / 28312 |
| WDC-Products-20cc-HalfSeen | 0.5910 | 0.5830 | -0.0079 | 0.6031 | +0.0121 | 524 / 398 | 5290 / 38091 |
| WDC-Products-20cc-Unseen | 0.5961 | 0.5894 | -0.0067 | 0.5940 | -0.0021 | 382 / 283 | 5453 / 27083 |

Mean ΔF1 title -0.0059 (2/9 cells); composite +0.0062 (7/9 cells); settled model Xenova/bge-small-en-v1.5 (384-d, quantized, local ONNX); composite text = title + description.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products | 0.4347 | 0.3132 | -0.1215 | — | — | 3858 / 7904 |
| WDC-Products-50cc | 0.5000 | 0.3708 | -0.1292 | — | — | 3262 / 7115 |
| WDC-Products-20cc | 0.5447 | 0.4032 | -0.1415 | — | — | 2888 / 6746 |
| WDC-Products-HalfSeen | 0.4972 | 0.3647 | -0.1325 | — | — | 3049 / 6825 |
| WDC-Products-Unseen | 0.4608 | 0.3634 | -0.0974 | — | — | 2982 / 7700 |
| WDC-Products-50cc-HalfSeen | 0.5320 | 0.3884 | -0.1436 | — | — | 3167 / 6718 |
| WDC-Products-50cc-Unseen | 0.5338 | 0.4069 | -0.1270 | — | — | 2967 / 6794 |
| WDC-Products-20cc-HalfSeen | 0.5910 | 0.4922 | -0.0988 | — | — | 2831 / 6603 |
| WDC-Products-20cc-Unseen | 0.5961 | 0.4878 | -0.1083 | — | — | 2675 / 6199 |
Mean ΔF1 continuous -0.1222 (0/9 cells); zero provider texts (label-free exponential tilt on raw similarities).

| Dataset | Baseline F1 | Title F1 | Composite F1 | Baseline B³ | Title B³ | Composite B³ |
| ------- | ----------: | -------: | -----------: | ----------: | -------: | -----------: |
| WDC-Products-Multi | 0.3594 | 0.3621 | 0.3726 | 0.7161 | 0.7128 | 0.7176 |
| WDC-Products-Multi-HalfSeen | 0.4396 | 0.4488 | 0.4484 | 0.7579 | 0.7474 | 0.7478 |
| WDC-Products-Multi-Unseen | 0.4062 | 0.4107 | 0.4144 | 0.7429 | 0.7442 | 0.7420 |
| WDC-Products-Multi-50cc | 0.4468 | 0.4542 | 0.4578 | 0.7587 | 0.7554 | 0.7587 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4970 | 0.4934 | 0.4987 | 0.7746 | 0.7727 | 0.7733 |
| WDC-Products-Multi-50cc-Unseen | 0.4828 | 0.4913 | 0.4936 | 0.7777 | 0.7755 | 0.7831 |
| WDC-Products-Multi-20cc | 0.4929 | 0.5009 | 0.5032 | 0.7697 | 0.7755 | 0.7729 |
| WDC-Products-Multi-20cc-HalfSeen | 0.5603 | 0.5676 | 0.5570 | 0.7995 | 0.8000 | 0.7977 |
| WDC-Products-Multi-20cc-Unseen | 0.5510 | 0.5582 | 0.5589 | 0.8010 | 0.8025 | 0.7984 |

Mean ΔF1 title +0.0057 (8/9 cells); composite +0.0076 (8/9 cells); Mean ΔB³ title -0.0013 (4/9 cells); composite -0.0007 (3/9 cells); B³ = best B-cubed F1 over the same score ranking as the pair F1 sweep.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products-Multi | 0.3594 | 0.3157 | -0.0437 | 0.7161 | 0.7008 | 2768 / 7301 |
| WDC-Products-Multi-HalfSeen | 0.4396 | 0.3558 | -0.0838 | 0.7579 | 0.7148 | 2719 / 6953 |
| WDC-Products-Multi-Unseen | 0.4062 | 0.3546 | -0.0516 | 0.7429 | 0.7151 | 2587 / 6833 |
| WDC-Products-Multi-50cc | 0.4468 | 0.3135 | -0.1334 | 0.7587 | 0.7156 | 2603 / 6716 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4970 | 0.4079 | -0.0891 | 0.7746 | 0.7460 | 2687 / 7196 |
| WDC-Products-Multi-50cc-Unseen | 0.4828 | 0.4130 | -0.0698 | 0.7777 | 0.7437 | 2573 / 6738 |
| WDC-Products-Multi-20cc | 0.4929 | 0.3829 | -0.1099 | 0.7697 | 0.7329 | 2625 / 7381 |
| WDC-Products-Multi-20cc-HalfSeen | 0.5603 | 0.4282 | -0.1321 | 0.7995 | 0.7587 | 2524 / 7653 |
| WDC-Products-Multi-20cc-Unseen | 0.5510 | 0.4186 | -0.1324 | 0.8010 | 0.7578 | 2537 / 6816 |
Mean ΔF1 continuous -0.0940 (0/9 cells); Mean ΔB³ continuous -0.0348 (0/9 cells); zero provider texts (label-free exponential tilt on raw similarities).
