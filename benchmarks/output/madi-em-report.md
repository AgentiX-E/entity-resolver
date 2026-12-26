# MaDI-Bench entity-matching stage (base tasks, zero-config, no normalization)

Pinned commit: `062058d09c8abd97026e6d4e9908b433753f58d3`.

| Domain | Source pair | Positives | Candidates | Best F1 | Val-calibrated test F1 | P2 (paper) | P3 (LLM, paper) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| companies | forbes_dbpedia | 63 | 11289 | 0.9516 | 0.9516 | 0.8929 | 0.9068 |
| companies | forbes_fullcontact | 113 | 7051 | 0.8750 | 0.8231 | 0.8929 | 0.9068 |
| games | dbpedia_metacritic | 106 | 608834 | 0.8203 | 0.6013 | 0.6730 | 0.6315 |
| games | dbpedia_sales | 116 | 500904 | 0.6571 | 0.6349 | 0.6730 | 0.6315 |
| music | musicbrainz_discogs | 333 | 21100 | 0.9866 | 0.9646 | 0.9484 | 0.9810 |
| music | musicbrainz_lastfm | 333 | 23941 | 0.9821 | 0.9820 | 0.9484 | 0.9810 |
| products | prod1_prod2 | 50 | 6372 | 0.7402 | 0.7402 | 0.8548 | 0.6600 |
| products | prod1_prod3 | 50 | 5752 | 0.7018 | 0.6838 | 0.8548 | 0.6600 |
| products | prod1_prod4 | 50 | 4972 | 0.8182 | 0.7925 | 0.8548 | 0.6600 |
