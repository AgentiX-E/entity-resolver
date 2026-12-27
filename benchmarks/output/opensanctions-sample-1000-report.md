# OpenSanctions Pairs — zero-config pairwise board

Sample: prepared 1000 pairs (769 positive, 0 skipped) from Hugging Face sample_1000 (revision v1); stride 1, limit 0, config sample_1000. Pairs: 1000 (769 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9503 | 0.9207 | 0.9818 |
| Fixed 0.5 probability cut | 0.9491 | 0.9185 | 0.9818 |

EM prior lambda 0.7976; comparisons: name:alias_set, birthDate:date_diff, firstName:ensemble, lastName:ensemble, holder:exact, post:exact, startDate:date_diff, endDate:date_diff, address:token_sort, ogrnCode:numeric_diff.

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
