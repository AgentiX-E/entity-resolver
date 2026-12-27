# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official script_eval split (n from the manifest-checked split; bounded LLM gate at the fixed 0.5 cut, split=script_eval, pairs=800, below=800, budget=1600000). Pairs: 2000 (1283 positive).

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

Boundary drawn at the fixed 0.5 probability cut; 1300 of 1600 requested pairs read: 587 accepted, 713 rejected, 0 neutral (0 unparseable, 0 circuit open, 0 failed, 0 declined); 500 below-cut pairs read and 11 promoted.

| Gated reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9836 | 0.9874 | 0.9797 |
| Fixed 0.5 probability cut | 0.9829 | 0.9814 | 0.9844 |

Gate cost: 1450651 prompt + 94183 completion tokens = $0.229472 for 2000 pairs (1776 pairs after the gate).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 1990 of 2000 (99.5%); 10 pairs touch a placeholder-caption entity (10 of the 1283 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9488 | 0.9234 | 0.9756 |
| Fixed 0.5 probability cut | 0.9178 | 0.8510 | 0.9961 |

EM prior lambda 0.7544; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, birthDate:date_diff, address:token_sort, email:exact, incorporationDate:exact, innCode:numeric_diff, ogrnCode:numeric_diff, phone:exact.
