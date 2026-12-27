# NCVR 5-party — zero-config pairwise board

Sample: prepared 20000 pairs (10000 positive, 10000 negative) from NCVR 5Party official archive; per-source 20000, seed 42 from https://media.githubusercontent.com/media/OlivierBinette/ul-benchmark-datasets-for-entity-resolution-archive/9f0b9dff95d8a3067c19ca0d53ba5beb5339b2d6/Entity%20Resolution/ncvoters-5Party-ocp20.tar.gz. Pairs: 20000 (10000 positive).

| Reading | F1 | Precision | Recall |
| --- | ---: | ---: | ---: |
| Best operating point (weight bits) | 0.9930 | 0.9938 | 0.9923 |
| Fixed 0.5 probability cut | 0.6677 | 0.5011 | 1.0000 |

EM prior lambda 0.9819; comparisons: name:alias_set, firstName:ensemble, lastName:ensemble, address:token_sort, postcode:jaro_winkler.
