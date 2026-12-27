# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official common_analyst_judged split (n from the manifest-checked split; bounded LLM gate at the fixed 0.5 cut, split=analyst, pairs=800, below=800, beyond=0, rejectBelow=0.5, batch=1, audit=true, budget=1600000). Pairs: 3000 (1950 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9437 | 0.9459 | 0.9415 |
| Fixed 0.5 probability cut | 0.9163 | 0.8676 | 0.9708 |

EM prior lambda 0.7309; comparisons: name:alias_set, lastName:ensemble, address:token_sort, firstName:ensemble, birthDate:date_diff, wikidataId:exact, description:idf_cosine, incorporationDate:date_diff, email:exact, ogrnCode:numeric_diff.

| Published baseline (paper v3, 3,000-pair split) | F1 | LLM | Stack |
| --- | ---: | --- | --- |
| gpt-5.2-pro | 0.9805 | yes | API |
| claude-sonnet-4.5 | 0.9783 | yes | API |
| claude-opus-4.5 | 0.9775 | yes | API |
| gpt-4o | 0.9751 | yes | API |
| deepseek-r1-qwen-14b | 0.9427 | yes | Python (open weights) |
| gpt-5-nano | 0.8957 | yes | API |
| nomenklatura RegressionV1 | 0.8580 | no | Python |
| llama-3.1-8b | 0.7653 | yes | Python (open weights) |

### Bounded LLM gate (opt-in, label-free boundary)

Boundary drawn at the fixed 0.5 probability cut; 1470 of 1600 requested pairs read: 599 accepted, 871 rejected, 0 neutral (0 unparseable, 0 circuit open, 0 failed, 0 declined); 670 below-cut pairs read and 22 promoted at verdict >= 0.9; stopped at the token budget.

| Gated reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9735 | 0.9666 | 0.9805 |
| Fixed 0.5 probability cut | 0.9735 | 0.9666 | 0.9805 |

Gate cost: 1500815 prompt + 99931 completion tokens = $0.238117 for 3000 pairs (2774 pairs after the gate).

#### Gate audit (labelled populations)

| Gate audit population | Pairs | Positives |
| --- | ---: | ---: |
| above-accepted | 574 | 550 |
| above-rejected | 226 | 3 |
| above-unread | 1382 | 1340 |
| below-promoted | 22 | 22 |
| below-unpromoted | 3 | 1 |
| below-rejected | 645 | 34 |
| below-unread | 148 | 0 |

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 2967 of 3000 (98.9%); 33 pairs touch a placeholder-caption entity (33 of the 1950 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9510 | 0.9444 | 0.9577 |
| Fixed 0.5 probability cut | 0.9250 | 0.8699 | 0.9875 |

EM prior lambda 0.7409; comparisons: name:alias_set, lastName:ensemble, address:token_sort, firstName:ensemble, birthDate:date_diff, wikidataId:exact, description:idf_cosine, incorporationDate:date_diff, email:exact, ogrnCode:numeric_diff.
