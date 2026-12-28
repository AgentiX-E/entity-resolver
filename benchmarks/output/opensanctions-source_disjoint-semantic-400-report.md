# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official source_disjoint split (anchored semantic execution over the 400 boundary candidates of the fixed 0.5 cut, split=source_disjoint). Pairs: 3000 (2865 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9780 | 0.9578 | 0.9990 |
| Fixed 0.5 probability cut | 0.9665 | 0.9806 | 0.9529 |

EM prior lambda 0.9319; comparisons: name:alias_set, address:token_sort, lastName:ensemble, birthDate:date_diff, firstName:ensemble, createdAt:date_diff, modifiedAt:date_diff, email:exact, wikidataId:exact, description:idf_cosine.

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

### Identity-card anchored semantic execution

Identity card: Two records denote the same entity when they share a strong identifier (tax/registration/LEI/IMO/permId/wikidataId) or when their normalized names and corroborating attributes (country, birthDate, address, topics) agree closely.

Execution: 400 of 400 boundary candidates evaluated by deepseek/deepseek-chat with the anchored prompt; cost 282155 prompt + 26018 completion tokens = $0.046796; stopped for budget: no.

| Anchored reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 0.9802 | 0.9859 | 0.9745 |
| Fixed 0.5 probability cut | 0.9798 | 0.9852 | 0.9745 |

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 2935 of 3000 (97.8%); 65 pairs touch a placeholder-caption entity (65 of the 2865 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9829 | 0.9798 | 0.9861 |
| Fixed 0.5 probability cut | 0.9776 | 0.9806 | 0.9746 |

EM prior lambda 0.9551; comparisons: name:alias_set, address:token_sort, lastName:ensemble, birthDate:date_diff, firstName:ensemble, createdAt:date_diff, modifiedAt:date_diff, email:exact, wikidataId:exact, description:idf_cosine.
