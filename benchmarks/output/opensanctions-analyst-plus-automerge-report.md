# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official analyst-judged + auto-merge combined split (prepared 4000 pairs (2950 positive, 0 skipped) from local file os-combined.jsonl; stride 1, limit 0, config sample_1000). Pairs: 4000 (2950 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9439 | 0.9150 | 0.9746 |
| Fixed 0.5 probability cut | 0.9361 | 0.8994 | 0.9759 |

EM prior lambda 0.7948; comparisons: name:alias_set, lastName:ensemble, address:token_sort, firstName:ensemble, birthDate:date_diff, wikidataId:exact, description:idf_cosine, incorporationDate:date_diff, email:exact, ogrnCode:numeric_diff.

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

Pairs: 2975 of 4000 (74.4%); 1025 pairs touch a placeholder-caption entity (1025 of the 2950 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9496 | 0.9445 | 0.9548 |
| Fixed 0.5 probability cut | 0.9242 | 0.8709 | 0.9844 |

EM prior lambda 0.7359; comparisons: name:alias_set, lastName:ensemble, address:token_sort, firstName:ensemble, birthDate:date_diff, wikidataId:exact, description:idf_cosine, incorporationDate:date_diff, email:exact, ogrnCode:numeric_diff.
