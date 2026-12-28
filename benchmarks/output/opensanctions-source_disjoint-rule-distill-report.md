# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official source_disjoint split (n from the manifest-checked split; rule distillation at the fixed 0.5 cut, split=source_disjoint, records=400, pairs=100; prepared 3000 pairs (2865 positive, 0 skipped) from local file source_disjoint.jsonl; stride 1, limit 0, config sample_1000). Pairs: 3000 (2865 positive).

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

### Rule distillation (one design call, zero-token execution)

Identity card: Two records denote the same entity when they share a strong identifier (tax/registration/LEI/IMO/permId/wikidataId) or when their normalized names and corroborating attributes (country, birthDate, address, topics) agree closely.

Design: 400 pseudonymized records + 22 near-duplicate pairs, 4765 values replaced (leak-free); policy: 23 rule(s) over 41 condition(s); 1770 pairs decided by a rule (1765 match / 5 no_match), 1230 passed to the base score.

| Rule-distilled reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 0.9780 | 0.9578 | 0.9990 |
| Fixed 0.5 probability cut | 0.9676 | 0.9806 | 0.9550 |

| Blend | Best F1 | Best P | Best R | 0.5-cut F1 | 0.5-cut P | 0.5-cut R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| override | 0.9780 | 0.9578 | 0.9990 | 0.9676 | 0.9806 | 0.9550 |
| monotone | 0.9780 | 0.9578 | 0.9990 | 0.9676 | 0.9806 | 0.9550 |
| logodds | 0.9780 | 0.9578 | 0.9990 | 0.9676 | 0.9806 | 0.9550 |

Reported blend: logodds.

- wikidataId exact >= 1 -> match (0.99) — 391 pair(s)
- taxNumber exact >= 1 -> match (0.97) — 19 pair(s)
- registrationNumber exact >= 1 -> match (0.97) — 21 pair(s)
- ogrnCode exact >= 1 -> match (0.97) — 86 pair(s)
- innCode exact >= 1 -> match (0.96) — 37 pair(s)
- leiCode exact >= 1 -> match (0.96) — 8 pair(s)
- permId exact >= 1 -> match (0.96) — 2 pair(s)
- imoNumber exact >= 1 -> match (0.95) — 55 pair(s)
- idNumber exact >= 1 -> match (0.95) — 10 pair(s)
- passportNumber exact >= 1 -> match (0.95) — 9 pair(s)
- email exact >= 1 -> match (0.94) — 10 pair(s)
- phone exact >= 1 -> match (0.92) — 2 pair(s)
- name token_set >= 0.95 AND country exact >= 1 -> match (0.93) — 457 pair(s)
- name token_set >= 0.95 AND topics token_set >= 0.9 -> match (0.9) — 449 pair(s)
- name token_set >= 0.9 AND birthDate exact >= 1 -> match (0.9) — 43 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate exact >= 1 -> match (0.9) — 103 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND country exact >= 1 -> match (0.88) — 55 pair(s)
- address token_set >= 0.9 AND name token_set >= 0.85 -> match (0.88) — 2 pair(s)
- addressEntity exact >= 1 -> match (0.9) — 0 pair(s)
- name token_set >= 0.85 AND country exact >= 1 AND topics token_set >= 0.8 -> match (0.85) — 3 pair(s)
- name token_set >= 0.8 AND country exact >= 1 AND birthDate exact >= 1 -> match (0.82) — 1 pair(s)
- name token_set >= 0.7 AND country exact >= 1 AND topics token_set >= 0.7 AND birthDate exact >= 1 -> match (0.78) — 2 pair(s)
- name token_set >= 0.6 AND country exact >= 1 AND topics token_set >= 0.6 AND birthDate exact >= 1 -> no_match (0.6) — 5 pair(s)

Design cost: 77228 prompt + 1556 completion tokens = $0.002859 for 3000 pairs (inference tokens: 0).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 2935 of 3000 (97.8%); 65 pairs touch a placeholder-caption entity (65 of the 2865 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9829 | 0.9798 | 0.9861 |
| Fixed 0.5 probability cut | 0.9776 | 0.9806 | 0.9746 |

EM prior lambda 0.9551; comparisons: name:alias_set, address:token_sort, lastName:ensemble, birthDate:date_diff, firstName:ensemble, createdAt:date_diff, modifiedAt:date_diff, email:exact, wikidataId:exact, description:idf_cosine.
