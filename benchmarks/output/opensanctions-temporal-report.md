# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official temporal split (prepared 2000 pairs (1659 positive, 0 skipped) from local file temporal.jsonl; stride 1, limit 0, config sample_1000). Pairs: 2000 (1659 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9192 | 0.9192 | 0.9192 |
| Fixed 0.5 probability cut | 0.8972 | 0.8655 | 0.9313 |

EM prior lambda 0.8941; comparisons: name:alias_set, address:token_sort, incorporationDate:date_diff, kppCode:exact, innCode:numeric_diff, birthDate:date_diff, permId:exact, phone:exact, createdAt:date_diff, imoNumber:exact.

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
