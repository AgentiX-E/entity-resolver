# OpenSanctions Pairs — zero-config pairwise board

Sample: prepared 5000 pairs (4453 positive, 0 skipped) from direct snapshot https://data.opensanctions.org/contrib/training/pairs-20251209.json.gz (sha256 4044cf5f6edb...); stride 50, limit 5000, config default. Pairs: 5000 (4453 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9484 | 0.9380 | 0.9589 |
| Fixed 0.5 probability cut | 0.9466 | 0.9328 | 0.9607 |

EM prior lambda 0.9240; comparisons: name:alias_set, birthDate:date_diff, modifiedAt:date_diff, firstName:ensemble, address:token_sort, lastName:ensemble, title:idf_cosine, createdAt:date_diff, incorporationDate:date_diff, phone:exact.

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

Pairs: 4900 of 5000 (98.0%); 100 pairs touch a placeholder-caption entity (100 of the 4453 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9581 | 0.9376 | 0.9796 |
| Fixed 0.5 probability cut | 0.9556 | 0.9306 | 0.9821 |

EM prior lambda 0.9436; comparisons: name:alias_set, birthDate:date_diff, modifiedAt:date_diff, firstName:ensemble, address:token_sort, lastName:ensemble, title:idf_cosine, createdAt:date_diff, incorporationDate:date_diff, phone:exact.
