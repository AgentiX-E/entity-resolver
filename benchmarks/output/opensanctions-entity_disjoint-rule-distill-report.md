# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official entity_disjoint split (n from the manifest-checked split; rule distillation at the fixed 0.5 cut, split=entity_disjoint, records=400, pairs=100; prepared 3000 pairs (1950 positive, 0 skipped) from local file entity_disjoint.jsonl; stride 1, limit 0, config sample_1000). Pairs: 3000 (1950 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9013 | 0.8530 | 0.9554 |
| Fixed 0.5 probability cut | 0.8642 | 0.7787 | 0.9708 |

EM prior lambda 0.8241; comparisons: name:alias_set, birthDate:date_diff, lastName:ensemble, firstName:ensemble, phone:exact, modifiedAt:date_diff, address:token_sort, incorporationDate:date_diff, ogrnCode:numeric_diff, kppCode:exact.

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

Identity card: Two records denote the same entity when they share a strong stable identifier (registration, tax, INN, OGRN, LEI, ISIN, IMO, MMSI, passport, idNumber, wikidataId, permId, email, phone, website) or when their normalized names and corroborating attributes (birth date, country, address, legal form) agree closely.

Design: 400 pseudonymized records + 18 near-duplicate pairs, 5291 values replaced (leak-free); policy: 24 rule(s) over 43 condition(s); 1202 pairs decided by a rule (1202 match / 0 no_match), 1798 passed to the base score.

| Rule-distilled reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 0.9041 | 0.8730 | 0.9374 |
| Fixed 0.5 probability cut | 0.8657 | 0.7792 | 0.9738 |

| Blend | Best F1 | Best P | Best R | 0.5-cut F1 | 0.5-cut P | 0.5-cut R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| override | 0.8709 | 0.7876 | 0.9738 | 0.8655 | 0.7789 | 0.9738 |
| monotone | 0.9013 | 0.8530 | 0.9554 | 0.8655 | 0.7789 | 0.9738 |
| logodds | 0.9041 | 0.8730 | 0.9374 | 0.8657 | 0.7792 | 0.9738 |

Reported blend: logodds.

- wikidataId exact >= 1 -> match (0.99) — 346 pair(s)
- registrationNumber exact >= 1 -> match (0.97) — 25 pair(s)
- ogrnCode exact >= 1 -> match (0.97) — 54 pair(s)
- innCode exact >= 1 -> match (0.96) — 32 pair(s)
- taxNumber exact >= 1 -> match (0.95) — 4 pair(s)
- leiCode exact >= 1 -> match (0.96) — 8 pair(s)
- isin exact >= 1 -> match (0.96) — 0 pair(s)
- imoNumber exact >= 1 -> match (0.96) — 21 pair(s)
- mmsi exact >= 1 -> match (0.95) — 0 pair(s)
- passportNumber exact >= 1 -> match (0.95) — 6 pair(s)
- idNumber exact >= 1 -> match (0.94) — 6 pair(s)
- permId exact >= 1 -> match (0.94) — 0 pair(s)
- email exact >= 1 -> match (0.93) — 6 pair(s)
- phone exact >= 1 -> match (0.9) — 3 pair(s)
- website exact >= 1 -> match (0.9) — 1 pair(s)
- name token_set >= 0.95 AND birthDate exact >= 1 -> match (0.95) — 362 pair(s)
- name token_set >= 0.95 AND country exact >= 1 AND address token_set >= 0.85 -> match (0.93) — 36 pair(s)
- name token_set >= 0.95 AND legalForm token_set >= 0.9 AND jurisdiction exact >= 1 -> match (0.92) — 44 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate exact >= 1 -> match (0.92) — 73 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND country exact >= 1 AND birthPlace token_set >= 0.85 -> match (0.88) — 1 pair(s)
- name token_set >= 0.9 AND country exact >= 1 AND topics token_set >= 0.8 -> match (0.85) — 173 pair(s)
- name token_set >= 0.85 AND birthDate exact >= 1 AND gender exact >= 1 -> match (0.86) — 1 pair(s)
- name token_set >= 0.85 AND country exact >= 1 AND birthDate exact >= 1 -> match (0.88) — 0 pair(s)
- name token_set >= 0.9 AND country exact >= 1 AND birthDate exact >= 1 AND gender exact >= 1 -> no_match (0.6) — 0 pair(s)

Design cost: 78576 prompt + 1769 completion tokens = $0.003004 for 3000 pairs (inference tokens: 0).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 2964 of 3000 (98.8%); 36 pairs touch a placeholder-caption entity (36 of the 1950 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9089 | 0.8516 | 0.9744 |
| Fixed 0.5 probability cut | 0.8717 | 0.7793 | 0.9890 |

EM prior lambda 0.8355; comparisons: name:alias_set, birthDate:date_diff, lastName:ensemble, firstName:ensemble, phone:exact, modifiedAt:date_diff, address:token_sort, incorporationDate:date_diff, ogrnCode:numeric_diff, kppCode:exact.
