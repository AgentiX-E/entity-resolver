# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official common_analyst_judged split (n=3000, seed 42; bounded LLM gate at the fixed 0.5 cut). Pairs: 3000 (1950 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9432 | 0.9449 | 0.9415 |
| Fixed 0.5 probability cut | 0.9180 | 0.8707 | 0.9708 |

EM prior lambda 0.7311; comparisons: name:alias_set, lastName:ensemble, address:token_sort, firstName:ensemble, birthDate:date_diff, wikidataId:exact, description:idf_cosine, incorporationDate:date_diff, email:exact, ogrnCode:numeric_diff.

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

Boundary drawn at the fixed 0.5 probability cut; 195 of 400 requested pairs read: 58 accepted, 137 rejected, 0 neutral (0 unparseable, 0 circuit open, 0 failed, 0 declined); stopped at the token budget.

| Gated reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9491 | 0.9288 | 0.9703 |
| Fixed 0.5 probability cut | 0.9491 | 0.9288 | 0.9703 |

Gate cost: 186624 prompt + 13801 completion tokens = $0.029992 for 3000 pairs (2863 pairs after the gate).
