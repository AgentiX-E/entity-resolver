# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official script_eval split (n from the manifest-checked split; bounded LLM gate at the fixed 0.5 cut, split=script_eval, pairs=800, below=800, beyond=0, rejectBelow=0.5, secondOpinion=true, batch=1, audit=true, budget=2000000). Pairs: 2000 (1283 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9470 | 0.9269 | 0.9680 |
| Fixed 0.5 probability cut | 0.9112 | 0.8453 | 0.9883 |

EM prior lambda 0.7535; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, birthDate:date_diff, address:token_sort, email:exact, incorporationDate:exact, innCode:numeric_diff, ogrnCode:numeric_diff, phone:exact.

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

Boundary drawn at the fixed 0.5 probability cut; 1300 of 1600 requested pairs read: 591 accepted, 709 rejected, 0 neutral (0 unparseable, 0 circuit open, 0 failed, 0 declined); 500 below-cut pairs read and 6 promoted at verdict >= 0.9; 88 rejected above-cut pairs re-asked with the conflict prompt and 5 recovered at verdict >= 0.5.

| Gated reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9844 | 0.9822 | 0.9867 |
| Fixed 0.5 probability cut | 0.9844 | 0.9822 | 0.9867 |

Gate cost: 1573788 prompt + 102074 completion tokens = $0.248929 for 2000 pairs (1783 pairs after the gate).

#### Gate audit (labelled populations)

| Gate audit population | Pairs | Positives |
| --- | ---: | ---: |
| above-accepted | 578 | 567 |
| above-rejected | 217 | 6 |
| above-recovered | 5 | 2 |
| above-unread | 700 | 693 |
| below-promoted | 6 | 4 |
| below-unpromoted | 7 | 0 |
| below-rejected | 487 | 11 |

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 1990 of 2000 (99.5%); 10 pairs touch a placeholder-caption entity (10 of the 1283 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9488 | 0.9234 | 0.9756 |
| Fixed 0.5 probability cut | 0.9178 | 0.8510 | 0.9961 |

EM prior lambda 0.7544; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, birthDate:date_diff, address:token_sort, email:exact, incorporationDate:exact, innCode:numeric_diff, ogrnCode:numeric_diff, phone:exact.
