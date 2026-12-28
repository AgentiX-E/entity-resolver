# TGTM Directory company-matching board

Source: https://thegtmdirectory.com/data/company-matching/company-matching-pairs.json (edition 2026-10, CC0-1.0). Pairs: 1700 (1600 test pairs + 100 recent renames); 800 test positives.

Zero-configuration projection of the four published columns onto the shipped pipeline: comparisons name:org_ensemble, city:levenshtein, city_ensemble:ensemble, region:levenshtein; EM prior lambda 0.7028; 98203 ms.

| Reading | Accuracy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: |
| Best operating point | 0.8475 | 0.8286 | 0.8762 | 0.8518 |
| Fixed 0.5 probability cut | 0.7575 | 0.6779 | 0.9812 | 0.8018 |

Recent-rename recall 1.0000; without-alias accuracy 0.8771; published rank 10 of 21 (best operating point).

| Group (test universe) | Pairs | Accuracy |
| --- | ---: | ---: |
| brand vs legal name | 400 | 0.9200 |
| renamed company | 240 | 1.0000 |
| alias | 160 | 0.5813 |
| look-alike name | 680 | 0.7897 |
| random pair | 120 | 0.9833 |

## Rule distillation (one design call, zero-token execution)

Identity card: Two records refer to the same entity when their name strings are near-identical after normalization (punctuation, spacing, and trailing legal-form tokens ignored) and any populated city/region/domain fields agree, with small token insertions or deletions tolerated only when the shared name prefix is long and the location context matches.

Design: 400 pseudonymized records + 100 near-duplicate pairs, 1452 values replaced (leak-free); policy: 24 rule(s) over 48 condition(s); 708 pairs decided by a rule (692 match / 16 no_match), 992 passed to the base score.

| Rule-distilled reading | Accuracy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: |
| Best operating point | 0.7312 | 0.6939 | 0.8275 | 0.7548 |
| Fixed 0.5 probability cut | 0.6781 | 0.6119 | 0.9738 | 0.7516 |

- name token_set >= 0.95 AND city exact >= 1 AND region exact >= 1 -> match (0.97) — 0 pair(s)
- name token_set >= 0.95 AND city exact >= 1 -> match (0.95) — 1 pair(s)
- name token_set >= 0.95 AND region exact >= 1 -> match (0.93) — 0 pair(s)
- name token_set >= 0.95 -> match (0.9) — 53 pair(s)
- name token_sort >= 0.9 AND city exact >= 1 AND region exact >= 1 -> match (0.9) — 34 pair(s)
- name token_sort >= 0.9 AND city exact >= 1 -> match (0.87) — 6 pair(s)
- name token_sort >= 0.9 AND region exact >= 1 -> match (0.85) — 6 pair(s)
- name token_sort >= 0.9 -> match (0.82) — 237 pair(s)
- name jaro_winkler >= 0.92 AND city exact >= 1 AND region exact >= 1 -> match (0.88) — 8 pair(s)
- name jaro_winkler >= 0.92 AND city exact >= 1 -> match (0.85) — 3 pair(s)
- name jaro_winkler >= 0.92 AND region exact >= 1 -> match (0.83) — 0 pair(s)
- name jaro_winkler >= 0.92 -> match (0.8) — 92 pair(s)
- name token_set >= 0.8 AND city exact >= 1 AND region exact >= 1 -> match (0.85) — 0 pair(s)
- name token_set >= 0.8 AND city exact >= 1 -> match (0.82) — 0 pair(s)
- name token_set >= 0.8 AND region exact >= 1 -> match (0.8) — 0 pair(s)
- name token_set >= 0.8 -> match (0.75) — 0 pair(s)
- name token_sort >= 0.8 AND city exact >= 1 AND region exact >= 1 -> match (0.8) — 36 pair(s)
- name token_sort >= 0.8 AND city exact >= 1 -> match (0.77) — 14 pair(s)
- name token_sort >= 0.8 AND region exact >= 1 -> match (0.75) — 5 pair(s)
- name token_sort >= 0.8 -> match (0.7) — 183 pair(s)
- name token_set >= 0.6 AND city exact >= 1 AND region exact >= 1 -> match (0.7) — 12 pair(s)
- name token_set >= 0.6 AND city exact >= 1 -> match (0.65) — 1 pair(s)
- name token_set >= 0.6 AND region exact >= 1 -> match (0.62) — 1 pair(s)
- name token_set >= 0.6 -> no_match (0.6) — 16 pair(s)

Design cost: 19757 prompt + 1420 completion tokens = $0.001193 for 1700 pairs (inference tokens: 0); rank 18 of 21; recent-rename recall 0.9700, without-alias accuracy 0.7507.

## Blueprint semantic execution (identity-card anchored boundary)

Identity card: Two records refer to the same entity when their name strings are near-identical after normalization (punctuation, spacing, and trailing legal-form tokens ignored) and any populated city/region/domain fields agree, with small token insertions or deletions tolerated only when the shared name prefix is long and the location context matches.

Execution: 400 of 400 boundary candidates evaluated by deepseek/deepseek-chat with the anchored prompt; the returned score replaces the base probability for those pairs only.

| Semantic-arm reading | Accuracy | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: |
| Best operating point | 0.8475 | 0.8286 | 0.8762 | 0.8518 |
| Fixed 0.5 probability cut | 0.8050 | 0.7542 | 0.9050 | 0.8227 |

Execution cost: 83839 prompt + 21348 completion tokens = $0.017723; stopped for budget: no; rank 10 of 21; recent-rename recall 1.0000, without-alias accuracy 0.8771.

## Published TGTM methods (edition 2026-10)

| Method | Family | Accuracy | Precision | Recall | Cost / 1k (USD) | Ranked |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| GPT-6.1 Sol | Frontier LLM | 0.9637 | 0.9934 | 0.9337 | 0.326049 | yes |
| Gemini 4 Argon | Frontier LLM | 0.9569 | 0.9946 | 0.9187 | 0.252004 | yes |
| Claude Opus 5.5 | Frontier LLM | 0.9413 | 0.9986 | 0.8838 | 1.038302 | yes |
| GPT-6 Luna | Small LLM | 0.9012 | 0.9938 | 0.8075 | 0.028975 | yes |
| Grok 4.7 | Frontier LLM | 0.8875 | 0.9984 | 0.7762 | 1.133176 | yes |
| Claude Haiku 5.5 | Small LLM | 0.8706 | 0.9917 | 0.7475 | 0.034109 | yes |
| Voyage rerank-3-lite | Reranker | 0.8681 | 0.8436 | 0.9038 | 0.000376 | yes |
| Gemini 3.5 Flash-Lite | Small LLM | 0.8650 | 0.9983 | 0.7312 | 0.051474 | yes |
| Voyage rerank-3 | Reranker | 0.8644 | 0.8851 | 0.8375 | 0.000939 | yes |
| Jev 1.14 | Jev | 0.8475 | 0.9290 | 0.7525 | 0.014388 | yes |
| Logistic regression | Classic ML | 0.8469 | 0.8675 | 0.8187 | 0.000000 | yes |
| DeepSeek V4.1 Flash | Open model | 0.8462 | 0.9014 | 0.7775 | 0.127489 | no |
| Voyage 4 | Embedding | 0.8375 | 0.8230 | 0.8600 | 0.000432 | yes |
| gemini-embedding-2 | Embedding | 0.8206 | 0.7931 | 0.8675 | 0.001372 | yes |
| OpenAI text-embedding-3-large | Embedding | 0.8125 | 0.7914 | 0.8488 | 0.000935 | yes |
| Voyage 4 lite | Embedding | 0.8031 | 0.8005 | 0.8075 | 0.000144 | yes |
| OpenAI text-embedding-3-small | Embedding | 0.7881 | 0.7921 | 0.7812 | 0.000144 | yes |
| Token-set similarity | String similarity | 0.7725 | 0.9192 | 0.5975 | 0.000000 | yes |
| Jaro-Winkler similarity | String similarity | 0.7094 | 0.8798 | 0.4850 | 0.000000 | yes |
| Exact name match | Rule | 0.7006 | 0.9938 | 0.4037 | 0.000000 | yes |
| Domain match | Rule | 0.6544 | 0.9524 | 0.3250 | 0.000000 | yes |
