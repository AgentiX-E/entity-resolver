# Blueprint blocking design — WDC Block small

One design call (deepseek/deepseek-chat, 34369 prompt + 1082 completion tokens, $0.009949) over 400 pseudonymized records (1281 values replaced, payload 80893 chars, dropped 0 records / 0 pairs).

Identity card: Two records describe the same product when their titles and/or descriptions agree on the same distinctive model codes, brand tokens and numeric identifiers, with price and currency consistent rather than contradictory.

Policy tuple: 14 identity rule(s), 5 entity type(s), 5 blocking key(s). Design fields: brand, description, page_url, price, pricecurrency, title (annotation columns excluded).

| # | Field | Mode | Width |
| ---: | --- | --- | ---: |
| 1 | `title` | prefix | 6 |
| 2 | `title` | token | — |
| 3 | `brand` | prefix | 4 |
| 4 | `description` | prefix | 8 |
| 5 | `price` | digits | — |

Execution (zero tokens): 5,000 × 5,000 = 25,000,000 pairs; **270,507** candidates, reduction ratio **0.9892**, pair completeness **0.6580** (329 of 500 positives), blocking 86.7 ms.

Published reference rows (nearest-neighbour blockers with k tuned for 99.5% recall on the validation split, Table 4 of the SC-Block paper, not recomputed): BM25 (k=50) recall 0.9686 at 250,000 candidates; BM25-3 (k=50) 0.9417 at 250,000; SC-Block (large dev, k=14) 0.9350 at 70,000; SC-Block (medium dev, k=50) 0.9260 at 250,000; SC-Block (small dev, k=50) 0.7175 at 250,000.
