| Dataset | Baseline F1 | Title F1 | Δ Title | Composite F1 | Δ Composite | Texts (title / composite) | ms (title / composite) |
| ------- | ----------: | -------: | ------: | -----------: | ----------: | ------------------------: | ---------------------: |
| WDC-Products | 0.4347 | 0.4376 | +0.0029 | 0.4427 | +0.0080 | 1000 / 724 | 16353 / 15933 |
| WDC-Products-HalfSeen | 0.4972 | 0.4858 | -0.0114 | 0.4904 | -0.0068 | 893 / 689 | 15885 / 17126 |
| WDC-Products-Unseen | 0.4608 | 0.4690 | +0.0082 | 0.4693 | +0.0085 | 701 / 530 | 12302 / 12564 |
| WDC-Products-50cc | 0.5000 | 0.4990 | -0.0010 | 0.5096 | +0.0096 | 740 / 553 | 14279 / 13406 |
| WDC-Products-50cc-HalfSeen | 0.5320 | 0.5324 | +0.0004 | 0.5362 | +0.0042 | 590 / 443 | 12973 / 11783 |
| WDC-Products-50cc-Unseen | 0.5338 | 0.5392 | +0.0054 | 0.5390 | +0.0051 | 391 / 309 | 9350 / 9551 |
| WDC-Products-20cc | 0.5447 | 0.5580 | +0.0134 | 0.5806 | +0.0359 | 676 / 511 | 12670 / 11536 |
| WDC-Products-20cc-HalfSeen | 0.5910 | 0.5919 | +0.0009 | 0.5998 | +0.0089 | 524 / 398 | 11129 / 10116 |
| WDC-Products-20cc-Unseen | 0.5961 | 0.5964 | +0.0004 | 0.5984 | +0.0023 | 382 / 283 | 10152 / 8096 |

Mean ΔF1 title +0.0021 (7/9 cells); composite +0.0084 (8/9 cells); settled model embedding-3 (2048-d, Zhipu API, texts capped at 5000 chars); measured provider input tokens 931545 (CNY 0.4658); composite text = title + description.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products | 0.4347 | 0.3132 | -0.1215 | — | — | 1432 / 2613 |
| WDC-Products-HalfSeen | 0.4972 | 0.3647 | -0.1325 | — | — | 1418 / 2334 |
| WDC-Products-Unseen | 0.4608 | 0.3634 | -0.0974 | — | — | 1403 / 2520 |
| WDC-Products-50cc | 0.5000 | 0.3708 | -0.1292 | — | — | 1254 / 2217 |
| WDC-Products-50cc-HalfSeen | 0.5320 | 0.3884 | -0.1436 | — | — | 1378 / 2391 |
| WDC-Products-50cc-Unseen | 0.5338 | 0.4069 | -0.1270 | — | — | 1388 / 2489 |
| WDC-Products-20cc | 0.5447 | 0.4032 | -0.1415 | — | — | 1230 / 2118 |
| WDC-Products-20cc-HalfSeen | 0.5910 | 0.4922 | -0.0988 | — | — | 1235 / 2363 |
| WDC-Products-20cc-Unseen | 0.5961 | 0.4878 | -0.1083 | — | — | 1166 / 2265 |
Mean ΔF1 continuous -0.1222 (0/9 cells); zero provider texts (label-free exponential tilt on raw similarities).

| Dataset | Baseline F1 | Title F1 | Composite F1 | Baseline B³ | Title B³ | Composite B³ |
| ------- | ----------: | -------: | -----------: | ----------: | -------: | -----------: |
| WDC-Products-Multi | 0.3594 | 0.3716 | 0.3798 | 0.7161 | 0.7150 | 0.7095 |
| WDC-Products-Multi-HalfSeen | 0.4396 | 0.4438 | 0.4505 | 0.7579 | 0.7524 | 0.7513 |
| WDC-Products-Multi-Unseen | 0.4062 | 0.4040 | 0.4119 | 0.7429 | 0.7384 | 0.7408 |
| WDC-Products-Multi-50cc | 0.4468 | 0.4532 | 0.4664 | 0.7587 | 0.7549 | 0.7568 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4970 | 0.5017 | 0.5038 | 0.7746 | 0.7761 | 0.7730 |
| WDC-Products-Multi-50cc-Unseen | 0.4828 | 0.4881 | 0.4981 | 0.7777 | 0.7778 | 0.7788 |
| WDC-Products-Multi-20cc | 0.4929 | 0.5078 | 0.5117 | 0.7697 | 0.7761 | 0.7705 |
| WDC-Products-Multi-20cc-HalfSeen | 0.5603 | 0.5629 | 0.5561 | 0.7995 | 0.8020 | 0.7975 |
| WDC-Products-Multi-20cc-Unseen | 0.5510 | 0.5577 | 0.5613 | 0.8010 | 0.8001 | 0.7966 |

Mean ΔF1 title +0.0061 (8/9 cells); composite +0.0115 (8/9 cells); Mean ΔB³ title -0.0006 (4/9 cells); composite -0.0026 (2/9 cells); B³ = best B-cubed F1 over the same score ranking as the pair F1 sweep.


| Dataset | Baseline F1 | Continuous F1 | Δ Continuous | Baseline B³ | Continuous B³ | ms (base / continuous) |
| ------- | ----------: | ------------: | -----------: | ----------: | ------------: | ---------------------: |
| WDC-Products-Multi | 0.3594 | 0.3157 | -0.0437 | 0.7161 | 0.7008 | 1125 / 2668 |
| WDC-Products-Multi-HalfSeen | 0.4396 | 0.3558 | -0.0838 | 0.7579 | 0.7148 | 1089 / 2515 |
| WDC-Products-Multi-Unseen | 0.4062 | 0.3546 | -0.0516 | 0.7429 | 0.7151 | 1130 / 2649 |
| WDC-Products-Multi-50cc | 0.4468 | 0.3135 | -0.1334 | 0.7587 | 0.7156 | 1004 / 2312 |
| WDC-Products-Multi-50cc-HalfSeen | 0.4970 | 0.4079 | -0.0891 | 0.7746 | 0.7460 | 1071 / 2602 |
| WDC-Products-Multi-50cc-Unseen | 0.4828 | 0.4130 | -0.0698 | 0.7777 | 0.7437 | 1133 / 2576 |
| WDC-Products-Multi-20cc | 0.4929 | 0.3829 | -0.1099 | 0.7697 | 0.7329 | 963 / 2788 |
| WDC-Products-Multi-20cc-HalfSeen | 0.5603 | 0.4282 | -0.1321 | 0.7995 | 0.7587 | 971 / 3713 |
| WDC-Products-Multi-20cc-Unseen | 0.5510 | 0.4186 | -0.1324 | 0.8010 | 0.7578 | 950 / 2439 |
Mean ΔF1 continuous -0.0940 (0/9 cells); Mean ΔB³ continuous -0.0348 (0/9 cells); zero provider texts (label-free exponential tilt on raw similarities).
