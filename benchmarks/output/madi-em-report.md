# MaDI-Bench entity-matching stage (base tasks, zero-config, no normalization)

Pinned commit: `062058d09c8abd97026e6d4e9908b433753f58d3`.

| Domain | Source pair | Positives | Candidates | Best F1 | Val-calibrated test F1 | P2 (paper) | P3 (LLM, paper) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| companies | forbes_dbpedia | 63 | 10674 | 0.8673 | 0.8077 | 0.8929 | 0.9068 |
| companies | forbes_fullcontact | 113 | 6547 | 0.8095 | 0.8095 | 0.8929 | 0.9068 |
| games | dbpedia_metacritic | 106 | 608834 | 0.8203 | 0.6013 | 0.6730 | 0.6315 |
| games | dbpedia_sales | 116 | 500904 | 0.6571 | 0.6349 | 0.6730 | 0.6315 |
| music | musicbrainz_discogs | 333 | 27435 | 0.9024 | 0.8938 | 0.9484 | 0.9810 |
| music | musicbrainz_lastfm | 333 | 38712 | 0.8793 | 0.8548 | 0.9484 | 0.9810 |
| products | prod1_prod2 | 50 | 6764 | 0.7188 | 0.7188 | 0.8548 | 0.6600 |
| products | prod1_prod3 | 50 | 6012 | 0.6957 | 0.6891 | 0.8548 | 0.6600 |
| products | prod1_prod4 | 50 | 5241 | 0.7928 | 0.7451 | 0.8548 | 0.6600 |
