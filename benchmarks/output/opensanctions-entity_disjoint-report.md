# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official entity_disjoint split (prepared 3000 pairs (1950 positive, 0 skipped) from local file entity_disjoint.jsonl; stride 1, limit 0, config sample_1000). Pairs: 3000 (1950 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.8389 | 0.7709 | 0.9200 |
| Fixed 0.5 probability cut | 0.8185 | 0.7213 | 0.9462 |

EM prior lambda 0.8820; comparisons: name:token_sort, birthDate:date_diff, lastName:ensemble, firstName:ensemble, phone:exact, modifiedAt:date_diff, address:token_sort, incorporationDate:date_diff, ogrnCode:numeric_diff, kppCode:exact.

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
