# OpenSanctions Pairs — zero-config pairwise board

Sample: OpenSanctions Pairs official script_eval split (n from the manifest-checked split; rule distillation at the fixed 0.5 cut, split=script_eval, records=400, pairs=100; prepared 2000 pairs (1283 positive, 0 skipped) from local file script_eval.jsonl; stride 1, limit 0, config sample_1000). Pairs: 2000 (1283 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9470 | 0.9269 | 0.9680 |
| Fixed 0.5 probability cut | 0.9112 | 0.8453 | 0.9883 |

EM prior lambda 0.7535; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, birthDate:date_diff, address:token_sort, email:exact, incorporationDate:exact, innCode:numeric_diff, ogrnCode:numeric_diff, phone:exact.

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

Identity card: Two records refer to the same entity when they share a strong unique identifier (tax/registration/LEI/IMO/permId/wikidata/ICIJ/passport/idNumber) or when their normalized names, dates of birth, and corroborating attributes (country, address, contact details) agree closely.

Design: 264 pseudonymized records + 0 near-duplicate pairs, 8276 values replaced (leak-free); policy: 24 rule(s) over 45 condition(s); 813 pairs decided by a rule (802 match / 11 no_match), 1187 passed to the base score.

| Rule-distilled reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 0.9181 | 0.8649 | 0.9782 |
| Fixed 0.5 probability cut | 0.9069 | 0.8442 | 0.9797 |

- wikidataId exact >= 1 -> match (0.99) — 377 pair(s)
- icijId exact >= 1 -> match (0.99) — 3 pair(s)
- leiCode exact >= 1 -> match (0.98) — 5 pair(s)
- imoNumber exact >= 1 -> match (0.98) — 13 pair(s)
- permId exact >= 1 -> match (0.97) — 51 pair(s)
- ogrnCode exact >= 1 -> match (0.97) — 46 pair(s)
- innCode exact >= 1 -> match (0.96) — 32 pair(s)
- taxNumber exact >= 1 -> match (0.96) — 8 pair(s)
- registrationNumber exact >= 1 -> match (0.95) — 26 pair(s)
- idNumber exact >= 1 -> match (0.95) — 23 pair(s)
- passportNumber exact >= 1 -> match (0.94) — 4 pair(s)
- kppCode exact >= 1 AND innCode exact >= 1 -> match (0.95) — 0 pair(s)
- name token_set >= 0.92 AND birthDate exact >= 1 AND country exact >= 1 -> match (0.93) — 42 pair(s)
- name token_set >= 0.9 AND birthDate exact >= 1 AND birthPlace token_set >= 0.8 -> match (0.9) — 4 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate exact >= 1 -> match (0.9) — 98 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate exact >= 1 AND country exact >= 1 -> match (0.92) — 0 pair(s)
- email token_set >= 0.9 AND name token_set >= 0.8 -> match (0.9) — 9 pair(s)
- phone digit_token_set >= 0.9 AND name token_set >= 0.8 -> match (0.88) — 3 pair(s)
- website token_set >= 0.9 AND name token_set >= 0.8 -> match (0.88) — 3 pair(s)
- address token_set >= 0.9 AND name token_set >= 0.85 -> match (0.87) — 45 pair(s)
- addressEntity exact >= 1 AND name token_set >= 0.8 -> match (0.86) — 0 pair(s)
- name token_set >= 0.95 AND country exact >= 1 AND birthDate exact <= 0.5 -> match (0.8) — 10 pair(s)
- name token_set >= 0.85 AND birthDate exact >= 1 AND country exact <= 0.5 -> no_match (0.7) — 0 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate exact <= 0.5 -> no_match (0.65) — 11 pair(s)

Design cost: 82257 prompt + 1744 completion tokens = $0.003088 for 2000 pairs (inference tokens: 0).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 1990 of 2000 (99.5%); 10 pairs touch a placeholder-caption entity (10 of the 1283 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9488 | 0.9234 | 0.9756 |
| Fixed 0.5 probability cut | 0.9178 | 0.8510 | 0.9961 |

EM prior lambda 0.7544; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, birthDate:date_diff, address:token_sort, email:exact, incorporationDate:exact, innCode:numeric_diff, ogrnCode:numeric_diff, phone:exact.
