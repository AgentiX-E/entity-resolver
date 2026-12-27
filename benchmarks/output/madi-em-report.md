# MaDI-Bench entity-matching stage (base tasks, zero-config; products normalisation arm)

Pinned commit: `062058d09c8abd97026e6d4e9908b433753f58d3`.

| Domain | Source pair | Positives | Candidates | Best F1 | Val-calibrated test F1 | P2 (paper) | P3 (LLM, paper) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| companies | forbes_dbpedia | 63 | 39501 | 0.9516 | 0.9516 | 0.8929 | 0.9068 |
| companies | forbes_fullcontact | 113 | 33822 | 0.8750 | 0.8231 | 0.8929 | 0.9068 |
| games | dbpedia_metacritic | 106 | 931600 | 0.8203 | 0.6013 | 0.6730 | 0.6315 |
| games | dbpedia_sales | 116 | 931485 | 0.6571 | 0.6349 | 0.6730 | 0.6315 |
| music | musicbrainz_discogs | 333 | 95260 | 0.9866 | 0.9788 | 0.9484 | 0.9810 |
| music | musicbrainz_lastfm | 333 | 95062 | 0.9821 | 0.9709 | 0.9484 | 0.9810 |
| products | prod1_prod2 | 50 | 32480 | 0.7500 | 0.7500 | 0.8548 | 0.6600 |
| products | prod1_prod3 | 50 | 33292 | 0.7538 | 0.7302 | 0.8548 | 0.6600 |
| products | prod1_prod4 | 50 | 33292 | 0.8364 | 0.8257 | 0.8548 | 0.6600 |

## Products normalised arm (bench-side unit/text canonicalisation)

| Source pair | Baseline best F1 | Normalised best F1 | Δ | Normalised val-calibrated F1 |
| --- | ---: | ---: | ---: | ---: |
| prod1_prod2 | 0.7500 | 0.7442 | -0.0058 | 0.7442 |
| prod1_prod3 | 0.7538 | 0.7541 | +0.0003 | 0.7360 |
| prod1_prod4 | 0.8364 | 0.8333 | -0.0030 | 0.8214 |
| **macro** | 0.7801 | 0.7772 | -0.0029 | 0.7672 |
