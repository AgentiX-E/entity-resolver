# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official common_analyst_judged split (n from the manifest-checked split; rule distillation at the fixed 0.5 cut, split=analyst, records=400, pairs=100; prepared 3000 pairs (1950 positive, 0 skipped) from local file common_analyst_judged.jsonl; stride 1, limit 0, config sample_1000). Pairs: 3000 (1950 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9437 | 0.9459 | 0.9415 |
| Fixed 0.5 probability cut | 0.9163 | 0.8676 | 0.9708 |

EM prior lambda 0.7309; comparisons: name:alias_set, lastName:ensemble, address:token_sort, firstName:ensemble, birthDate:date_diff, wikidataId:exact, description:idf_cosine, incorporationDate:date_diff, email:exact, ogrnCode:numeric_diff.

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

Identity card: Two records refer to the same entity when they share a strong unique identifier (tax/registration/LEI/IMO/passport/wikidata) or when their normalized names, dates, and corroborating attributes (address, birth date, country, program) align closely enough to indicate the same person or organization.

Design: 400 pseudonymized records + 100 near-duplicate pairs, 8265 values replaced (leak-free); policy: 24 rule(s) over 49 condition(s); 988 pairs decided by a rule (988 match / 0 no_match), 2012 passed to the base score.

| Rule-distilled reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9437 | 0.9459 | 0.9415 |
| Fixed 0.5 probability cut | 0.9179 | 0.8676 | 0.9744 |

- wikidataId exact >= 1 -> match (0.99) — 330 pair(s)
- leiCode exact >= 1 -> match (0.98) — 14 pair(s)
- imoNumber exact >= 1 -> match (0.98) — 29 pair(s)
- innCode exact >= 1 -> match (0.97) — 105 pair(s)
- ogrnCode exact >= 1 -> match (0.97) — 4 pair(s)
- taxNumber exact >= 1 -> match (0.96) — 14 pair(s)
- registrationNumber exact >= 1 -> match (0.95) — 31 pair(s)
- passportNumber exact >= 1 -> match (0.95) — 12 pair(s)
- idNumber exact >= 1 -> match (0.94) — 9 pair(s)
- addressEntity exact >= 1 AND name token_set >= 0.7 -> match (0.93) — 19 pair(s)
- name token_set >= 0.9 AND birthDate exact >= 1 -> match (0.92) — 237 pair(s)
- name token_set >= 0.9 AND address token_set >= 0.8 -> match (0.9) — 56 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate exact >= 1 -> match (0.9) — 54 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND country exact >= 1 -> match (0.85) — 50 pair(s)
- name token_set >= 0.85 AND country exact >= 1 AND programId token_set >= 0.8 -> match (0.85) — 13 pair(s)
- email exact >= 1 -> match (0.9) — 8 pair(s)
- phone exact >= 1 AND name token_set >= 0.7 -> match (0.88) — 0 pair(s)
- website exact >= 1 AND name token_set >= 0.7 -> match (0.88) — 0 pair(s)
- name token_set >= 0.9 AND birthDate date_diff >= 0.95 -> match (0.85) — 1 pair(s)
- name token_set >= 0.8 AND birthDate exact >= 1 AND country exact >= 1 -> match (0.88) — 2 pair(s)
- name token_set >= 0.95 AND birthDate exact >= 1 AND gender exact >= 1 -> match (0.9) — 0 pair(s)
- name token_set >= 0.9 AND birthDate exact >= 1 AND country exact >= 1 AND gender exact >= 1 -> match (0.92) — 0 pair(s)
- name token_set >= 0.85 AND birthDate exact >= 1 AND country exact >= 1 AND gender exact >= 1 -> match (0.9) — 0 pair(s)
- name token_set >= 0.8 AND birthDate exact >= 1 AND country exact >= 1 AND gender exact >= 1 -> match (0.88) — 0 pair(s)

Design cost: 602906 prompt + 1440 completion tokens = $0.169354 for 3000 pairs (inference tokens: 0).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 2967 of 3000 (98.9%); 33 pairs touch a placeholder-caption entity (33 of the 1950 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9510 | 0.9444 | 0.9577 |
| Fixed 0.5 probability cut | 0.9250 | 0.8699 | 0.9875 |

EM prior lambda 0.7409; comparisons: name:alias_set, lastName:ensemble, address:token_sort, firstName:ensemble, birthDate:date_diff, wikidataId:exact, description:idf_cosine, incorporationDate:date_diff, email:exact, ogrnCode:numeric_diff.
