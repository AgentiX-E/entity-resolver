# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official temporal split (n from the manifest-checked split; rule distillation at the fixed 0.5 cut, split=temporal, records=400, pairs=100; prepared 2000 pairs (1659 positive, 0 skipped) from local file temporal.jsonl; stride 1, limit 0, config sample_1000). Pairs: 2000 (1659 positive).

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

### Rule distillation (one design call, zero-token execution)

Identity card: Two records denote the same entity when they share a strong unique identifier (registration, tax, INN, OGRN, IMO, LEI, passport, ID number, addressEntity, permId, or wikidataId) or when their normalized names and corroborating attributes (address, jurisdiction, dates, country) agree closely.

Design: 400 pseudonymized records + 66 near-duplicate pairs, 3844 values replaced (leak-free); policy: 24 rule(s) over 37 condition(s); 1056 pairs decided by a rule (1046 match / 10 no_match), 944 passed to the base score.

| Rule-distilled reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 0.9312 | 0.8721 | 0.9988 |
| Fixed 0.5 probability cut | 0.9138 | 0.8986 | 0.9295 |

| Blend | Best F1 | Best P | Best R | 0.5-cut F1 | 0.5-cut P | 0.5-cut R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| override | 0.9312 | 0.8721 | 0.9988 | 0.9101 | 0.8965 | 0.9241 |
| monotone | 0.9312 | 0.8721 | 0.9988 | 0.9101 | 0.8965 | 0.9241 |
| logodds | 0.9312 | 0.8721 | 0.9988 | 0.9138 | 0.8986 | 0.9295 |

Reported blend: logodds.

- addressEntity exact >= 1 -> match (0.99) — 6 pair(s)
- imoNumber exact >= 1 -> match (0.98) — 221 pair(s)
- leiCode exact >= 1 -> match (0.98) — 6 pair(s)
- ogrnCode exact >= 1 -> match (0.97) — 89 pair(s)
- innCode exact >= 1 -> match (0.97) — 106 pair(s)
- kppCode exact >= 1 -> match (0.95) — 119 pair(s)
- registrationNumber exact >= 1 -> match (0.95) — 188 pair(s)
- taxNumber exact >= 1 -> match (0.95) — 16 pair(s)
- passportNumber exact >= 1 -> match (0.95) — 12 pair(s)
- idNumber exact >= 1 -> match (0.95) — 5 pair(s)
- permId exact >= 1 -> match (0.95) — 0 pair(s)
- wikidataId exact >= 1 -> match (0.95) — 1 pair(s)
- mmsi exact >= 1 -> match (0.93) — 0 pair(s)
- email exact >= 1 -> match (0.9) — 16 pair(s)
- phone exact >= 1 -> match (0.9) — 3 pair(s)
- name token_set >= 0.95 AND jurisdiction exact >= 1 -> match (0.93) — 147 pair(s)
- name token_set >= 0.95 AND address token_set >= 0.85 -> match (0.92) — 21 pair(s)
- name token_set >= 0.95 AND incorporationDate exact >= 1 -> match (0.9) — 0 pair(s)
- name token_set >= 0.95 AND country exact >= 1 -> match (0.88) — 49 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate exact >= 1 -> match (0.93) — 34 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthPlace token_set >= 0.85 -> match (0.88) — 5 pair(s)
- name token_set >= 0.85 AND address token_set >= 0.7 AND jurisdiction exact >= 1 -> match (0.85) — 2 pair(s)
- name token_set >= 0.8 AND address token_set >= 0.6 -> no_match (0.6) — 10 pair(s)
- name token_set >= 0.8 AND jurisdiction exact >= 1 AND country exact >= 1 -> no_match (0.55) — 0 pair(s)

Design cost: 100043 prompt + 1554 completion tokens = $0.003505 for 2000 pairs (inference tokens: 0).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 1900 of 2000 (95.0%); 100 pairs touch a placeholder-caption entity (100 of the 1659 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9586 | 0.9457 | 0.9718 |
| Fixed 0.5 probability cut | 0.9373 | 0.8917 | 0.9878 |

EM prior lambda 0.9104; comparisons: name:alias_set, address:token_sort, incorporationDate:date_diff, kppCode:exact, innCode:numeric_diff, birthDate:date_diff, permId:exact, phone:exact, createdAt:date_diff, imoNumber:exact.
