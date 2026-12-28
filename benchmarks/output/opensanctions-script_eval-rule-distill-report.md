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

Identity card: Two records refer to the same entity when their strong identifiers (registration, tax, INN, OGRN, LEI, IMO, passport, ID, permId, wikidataId, email, phone, website) agree, or when a normalized personal or organizational name agrees closely together with corroborating attributes such as birth date, country, jurisdiction, or address.

Design: 264 pseudonymized records + 0 near-duplicate pairs, 8276 values replaced (leak-free); policy: 24 rule(s) over 44 condition(s); 762 pairs decided by a rule (758 match / 4 no_match), 1238 passed to the base score.

| Rule-distilled reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point | 0.9478 | 0.9263 | 0.9704 |
| Fixed 0.5 probability cut | 0.9112 | 0.8453 | 0.9883 |

| Blend | Best F1 | Best P | Best R | 0.5-cut F1 | 0.5-cut P | 0.5-cut R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| override | 0.9239 | 0.8709 | 0.9836 | 0.9118 | 0.8469 | 0.9875 |
| monotone | 0.9477 | 0.9289 | 0.9673 | 0.9118 | 0.8469 | 0.9875 |
| logodds | 0.9478 | 0.9263 | 0.9704 | 0.9112 | 0.8453 | 0.9883 |

Reported blend: logodds.

- wikidataId exact >= 1 -> match (0.99) — 377 pair(s)
- leiCode exact >= 1 -> match (0.98) — 6 pair(s)
- ogrnCode exact >= 1 -> match (0.98) — 65 pair(s)
- innCode exact >= 1 -> match (0.97) — 32 pair(s)
- taxNumber exact >= 1 -> match (0.97) — 11 pair(s)
- registrationNumber exact >= 1 -> match (0.96) — 33 pair(s)
- imoNumber exact >= 1 -> match (0.96) — 13 pair(s)
- permId exact >= 1 -> match (0.96) — 23 pair(s)
- idNumber exact >= 1 -> match (0.95) — 23 pair(s)
- passportNumber exact >= 1 -> match (0.95) — 4 pair(s)
- email token_set >= 0.9 -> match (0.94) — 12 pair(s)
- phone digit_token_set >= 0.9 -> match (0.93) — 4 pair(s)
- website token_set >= 0.9 -> match (0.9) — 3 pair(s)
- name token_set >= 0.92 AND birthDate date_diff <= 0.02 -> match (0.93) — 8 pair(s)
- name token_set >= 0.9 AND country exact >= 1 AND birthDate date_diff <= 0.05 -> match (0.9) — 0 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND birthDate date_diff <= 0.02 -> match (0.92) — 4 pair(s)
- firstName token_set >= 0.9 AND lastName token_set >= 0.9 AND country exact >= 1 -> match (0.86) — 70 pair(s)
- name token_set >= 0.88 AND addressEntity exact >= 1 -> match (0.9) — 15 pair(s)
- name token_set >= 0.88 AND address token_set >= 0.85 -> match (0.85) — 35 pair(s)
- name token_set >= 0.88 AND jurisdiction exact >= 1 AND incorporationDate date_diff <= 0.02 -> match (0.88) — 17 pair(s)
- name token_set >= 0.85 AND country exact >= 1 AND addressEntity exact >= 1 -> match (0.87) — 0 pair(s)
- name token_set >= 0.8 AND birthDate date_diff <= 0.05 AND country exact >= 1 -> match (0.8) — 1 pair(s)
- name token_set >= 0.75 AND birthDate date_diff <= 0.05 AND country exact >= 1 AND gender exact >= 1 -> match (0.78) — 2 pair(s)
- name token_set >= 0.6 AND birthDate date_diff <= 0.02 AND country exact >= 1 -> no_match (0.7) — 4 pair(s)

Design cost: 82257 prompt + 1766 completion tokens = $0.003098 for 2000 pairs (inference tokens: 0).

### Named-entity subset (both endpoints have a name caption, not a schema label)

Pairs: 1990 of 2000 (99.5%); 10 pairs touch a placeholder-caption entity (10 of the 1283 positives).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9488 | 0.9234 | 0.9756 |
| Fixed 0.5 probability cut | 0.9178 | 0.8510 | 0.9961 |

EM prior lambda 0.7544; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, birthDate:date_diff, address:token_sort, email:exact, incorporationDate:exact, innCode:numeric_diff, ogrnCode:numeric_diff, phone:exact.
