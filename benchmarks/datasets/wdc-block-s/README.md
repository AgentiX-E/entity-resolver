# WDC Block small

Subset of the WDC Block blocking benchmark (Brinkmann, Shraga and Bizer, 2024),
files `tableA.csv`, `tableB.csv` and `test.csv` from
`wdcproducts80cc20rnd050un_block_s_train_s.zip`.

Source:
<https://data.dws.informatik.uni-mannheim.de/largescaleproductcorpus/data/wdc-block/wdcproducts80cc20rnd050un_block_s_train_s.zip>

Benchmark page:
<https://webdatacommons.org/largescaleproductcorpus/wdc-block>

Paper: A. Brinkmann, R. Shraga, C. Bizer. *SC-Block: Supervised Contrastive
Blocking within Entity Resolution Pipelines.* arXiv:2303.03132, 2023.

Statistics: table A 5,000 offers, table B 5,000 offers (25,000,000 pairs),
test set 4,500 labelled pairs (500 positives, 4,000 negatives), 67,294 unique
tokens. The archive's `train.csv` and `valid.csv` are not used by the blocking
board, which is label-free, and are omitted to keep the repository small.

Terms of use are stated on the benchmark page above; the files are included
here unmodified so the board is reproducible offline.
