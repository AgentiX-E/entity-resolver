# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official entity_disjoint split (prepared 3000 pairs (1950 positive, 0 skipped) from local file entity_disjoint.jsonl; stride 1, limit 0, config sample_1000). Pairs: 3000 (1950 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9013 | 0.8530 | 0.9554 |
| Fixed 0.5 probability cut | 0.8642 | 0.7787 | 0.9708 |

EM prior lambda 0.8241; comparisons: name:alias_set, birthDate:date_diff, lastName:ensemble, firstName:ensemble, phone:exact, modifiedAt:date_diff, address:token_sort, incorporationDate:date_diff, ogrnCode:numeric_diff, kppCode:exact.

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

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 2964 of 3000 (98.8%); 36 pairs touch a placeholder-caption entity (36 of the 1950 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9089 | 0.8516 | 0.9744 |
| Fixed 0.5 probability cut | 0.8717 | 0.7793 | 0.9890 |

EM prior lambda 0.8355; comparisons: name:alias_set, birthDate:date_diff, lastName:ensemble, firstName:ensemble, phone:exact, modifiedAt:date_diff, address:token_sort, incorporationDate:date_diff, ogrnCode:numeric_diff, kppCode:exact.
