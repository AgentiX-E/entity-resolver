| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |
| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |
| WDC-Products | 0.4325 | 0.4297 | -0.0028 | 0.4415 | +0.0090 | 1000 / 724 | 13074 / 64639 |
| WDC-Products-HalfSeen | 0.4968 | 0.4797 | -0.0171 | 0.4830 | -0.0139 | 893 / 689 | 9821 / 72679 |
| WDC-Products-Unseen | 0.4623 | 0.4639 | +0.0015 | 0.4658 | +0.0035 | 701 / 530 | 7978 / 57413 |
| WDC-Products-50cc | 0.4893 | 0.4835 | -0.0058 | 0.5007 | +0.0114 | 740 / 553 | 6484 / 52876 |
| WDC-Products-50cc-HalfSeen | 0.5298 | 0.5265 | -0.0033 | 0.5311 | +0.0013 | 590 / 443 | 6263 / 36165 |
| WDC-Products-50cc-Unseen | 0.5270 | 0.5179 | -0.0091 | 0.5375 | +0.0105 | 391 / 309 | 4590 / 22513 |
| WDC-Products-20cc | 0.5400 | 0.5316 | -0.0084 | 0.5481 | +0.0081 | 676 / 511 | 5692 / 41322 |
| WDC-Products-20cc-HalfSeen | 0.5919 | 0.5803 | -0.0116 | 0.5996 | +0.0077 | 524 / 398 | 6897 / 45217 |
| WDC-Products-20cc-Unseen | 0.5913 | 0.5839 | -0.0073 | 0.5864 | -0.0049 | 382 / 283 | 4568 / 31443 |

Mean ΔF1 title -0.0071 (1/9 cells); composite +0.0037 (7/9 cells); settled model Xenova/bge-small-en-v1.5 (384-d, quantized, local ONNX); composite text = title + description.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products | 0.4325 | 0.3109 | -0.1216 | — | — | 3198 / 7485 |
| WDC-Products-HalfSeen | 0.4968 | 0.3642 | -0.1326 | — | — | 2917 / 6761 |
| WDC-Products-Unseen | 0.4623 | 0.3627 | -0.0997 | — | — | 2890 / 7006 |
| WDC-Products-50cc | 0.4893 | 0.3685 | -0.1208 | — | — | 2732 / 6509 |
| WDC-Products-50cc-HalfSeen | 0.5298 | 0.3871 | -0.1426 | — | — | 2986 / 6821 |
| WDC-Products-50cc-Unseen | 0.5270 | 0.4062 | -0.1208 | — | — | 2796 / 6692 |
| WDC-Products-20cc | 0.5400 | 0.4016 | -0.1384 | — | — | 2739 / 6669 |
| WDC-Products-20cc-HalfSeen | 0.5919 | 0.4919 | -0.1000 | — | — | 2803 / 6827 |
| WDC-Products-20cc-Unseen | 0.5913 | 0.4866 | -0.1046 | — | — | 2666 / 6744 |
Mean ΔF1 continuous -0.1201 (0/9 cells); zero provider texts (label-free exponential tilt on raw similarities).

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
