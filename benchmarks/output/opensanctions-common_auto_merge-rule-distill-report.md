# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official common_auto_merge split (n from the manifest-checked split; rule distillation at the fixed 0.5 cut, split=common_auto_merge, records=400, pairs=100; prepared 1000 pairs (1000 positive, 0 skipped) from local file common_auto_merge.jsonl; stride 1, limit 0, config sample_1000). Pairs: 1000 (1000 positive).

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

### Rule distillation (one design call, zero-token execution)

Identity card: Two records describe the same entity when they share the same name and the same holder/post identifiers (or the same predecessor/successor pair for relationship records), with dates and status consistent.

Design: 400 pseudonymized records + 100 near-duplicate pairs, 2837 values replaced (leak-free); policy: 24 rule(s) over 94 condition(s); 918 pairs decided by a rule (918 match / 0 no_match), 82 passed to the base score.

| Rule-distilled reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 1.0000 | 1.0000 | 1.0000 |
| Fixed 0.5 probability cut | 0.9029 | 1.0000 | 0.8230 |

| Blend | Best F1 | Best P | Best R | 0.5-cut F1 | 0.5-cut P | 0.5-cut R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| override | 1.0000 | 1.0000 | 1.0000 | 0.9832 | 1.0000 | 0.9670 |
| monotone | 1.0000 | 1.0000 | 1.0000 | 0.9832 | 1.0000 | 0.9670 |
| logodds | 1.0000 | 1.0000 | 1.0000 | 0.9029 | 1.0000 | 0.8230 |

Reported blend: logodds.

- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 -> match (0.97) — 773 pair(s)
- name exact >= 1 AND predecessor exact >= 1 AND successor exact >= 1 -> match (0.97) — 144 pair(s)
- name exact >= 1 AND holder exact >= 1 AND startDate exact >= 1 AND endDate exact >= 1 -> match (0.95) — 1 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND status exact >= 1 -> match (0.96) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND startDate exact >= 1 -> match (0.95) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND endDate exact >= 1 -> match (0.95) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND status exact <= 0 -> match (0.94) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND startDate exact <= 0 -> match (0.94) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND endDate exact <= 0 -> match (0.94) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND startDate exact >= 1 -> match (0.93) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND endDate exact >= 1 -> match (0.93) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND status exact >= 1 -> match (0.92) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND startDate exact >= 1 -> match (0.91) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND endDate exact >= 1 -> match (0.91) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND status exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND startDate exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND endDate exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND status exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND startDate exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND endDate exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND status exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND startDate exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND endDate exact >= 1 -> match (0.9) — 0 pair(s)
- name exact >= 1 AND holder exact >= 1 AND post exact >= 1 AND status exact >= 1 -> match (0.9) — 0 pair(s)

Design cost: 26796 prompt + 2374 completion tokens = $0.008371 for 1000 pairs (inference tokens: 0).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 8 of 1000 (0.8%); 992 pairs touch a placeholder-caption entity (992 of the 1000 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 1.0000 | 1.0000 | 1.0000 |
| Fixed 0.5 probability cut | 1.0000 | 1.0000 | 1.0000 |

EM prior lambda 1.0000; comparisons: name:alias_set, organization:org_ensemble, startDate:date_diff, endDate:date_diff.
