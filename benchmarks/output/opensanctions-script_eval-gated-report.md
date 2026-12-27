# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official script_eval split (n from the manifest-checked split; bounded LLM gate at the fixed 0.5 cut, split=script_eval, pairs=400, budget=200000). Pairs: 2000 (1283 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9466 | 0.9262 | 0.9680 |
| Fixed 0.5 probability cut | 0.9096 | 0.8425 | 0.9883 |

EM prior lambda 0.7553; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, birthDate:date_diff, address:token_sort, email:exact, incorporationDate:exact, innCode:numeric_diff, ogrnCode:numeric_diff, phone:exact.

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

Boundary drawn at the fixed 0.5 probability cut; 145 of 400 requested pairs read: 28 accepted, 117 rejected, 0 neutral (0 unparseable, 0 circuit open, 0 failed, 0 declined); stopped at the token budget.

| Gated reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9495 | 0.9135 | 0.9883 |
| Fixed 0.5 probability cut | 0.9495 | 0.9135 | 0.9883 |

Gate cost: 192965 prompt + 11334 completion tokens = $0.030193 for 2000 pairs (1883 pairs after the gate).
