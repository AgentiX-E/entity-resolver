# OpenSanctions Pairs — zero-config pairwise board

Sample: direct snapshot pairs-20251209 (sha256 4044cf5f...), stride 50, limit 5000. Pairs: 5000 (4453 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9446 | 0.8988 | 0.9953 |
| Fixed 0.5 probability cut | 0.9080 | 0.9151 | 0.9010 |

EM prior lambda 0.8944; comparisons: name:token_sort, birthDate:date_diff, modifiedAt:date_diff, firstName:ensemble, address:token_sort, lastName:ensemble, title:idf_cosine, createdAt:date_diff, incorporationDate:date_diff, phone:exact.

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
