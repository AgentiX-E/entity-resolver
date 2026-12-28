# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official common_auto_merge split (anchored semantic execution over the 800 boundary candidates of the fixed 0.5 cut, split=common_auto_merge). Pairs: 1000 (1000 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 1.0000 | 1.0000 | 1.0000 |
| Fixed 0.5 probability cut | 0.9029 | 1.0000 | 0.8230 |

EM prior lambda 0.8236; comparisons: name:alias_set, post:exact, status:exact, holder:exact, startDate:date_diff, endDate:date_diff, person:exact, relative:exact, organization:org_ensemble, percentage:numeric_diff.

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

Identity card: Two records describe the same entity when they share the same name and the same holder/post identifiers (or the same predecessor/successor pair for relationship records), with dates and status consistent.

Execution: 577 of 800 boundary candidates evaluated by deepseek/deepseek-chat with the anchored prompt; cost 119734 prompt + 29851 completion tokens = $0.025100; stopped for budget: no.

| Anchored reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 1.0000 | 1.0000 | 1.0000 |
| Fixed 0.5 probability cut | 0.9696 | 1.0000 | 0.9410 |

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 8 of 1000 (0.8%); 992 pairs touch a placeholder-caption entity (992 of the 1000 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 1.0000 | 1.0000 | 1.0000 |
| Fixed 0.5 probability cut | 1.0000 | 1.0000 | 1.0000 |

EM prior lambda 1.0000; comparisons: name:alias_set, organization:org_ensemble, startDate:date_diff, endDate:date_diff.
