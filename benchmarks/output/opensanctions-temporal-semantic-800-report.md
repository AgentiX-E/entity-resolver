# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official temporal split (anchored semantic execution over the 800 boundary candidates of the fixed 0.5 cut, split=temporal). Pairs: 2000 (1659 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9316 | 0.8734 | 0.9982 |
| Fixed 0.5 probability cut | 0.9124 | 0.8988 | 0.9265 |

EM prior lambda 0.8636; comparisons: name:alias_set, address:token_sort, incorporationDate:date_diff, kppCode:exact, innCode:numeric_diff, birthDate:date_diff, permId:exact, phone:exact, createdAt:date_diff, imoNumber:exact.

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

Identity card: Two records denote the same entity when they share a strong unique identifier (registration, tax, INN, OGRN, IMO, LEI, passport, ID number, addressEntity, permId, or wikidataId) or when their normalized names and corroborating attributes (address, jurisdiction, dates, country) agree closely.

Execution: 690 of 800 boundary candidates evaluated by deepseek/deepseek-chat with the anchored prompt; cost 305628 prompt + 40113 completion tokens = $0.054022; stopped for budget: no.

| Anchored reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 0.9425 | 0.9617 | 0.9241 |
| Fixed 0.5 probability cut | 0.9418 | 0.9571 | 0.9271 |

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 1900 of 2000 (95.0%); 100 pairs touch a placeholder-caption entity (100 of the 1659 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9586 | 0.9457 | 0.9718 |
| Fixed 0.5 probability cut | 0.9373 | 0.8917 | 0.9878 |

EM prior lambda 0.9104; comparisons: name:alias_set, address:token_sort, incorporationDate:date_diff, kppCode:exact, innCode:numeric_diff, birthDate:date_diff, permId:exact, phone:exact, createdAt:date_diff, imoNumber:exact.
