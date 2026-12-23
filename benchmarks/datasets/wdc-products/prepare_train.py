"""Convert a WDC Products development split into the supervised baseline's pairs.

The WDC Products publication ships, per corner-case ratio, three development
sets (`train_small`, `train_medium`, `train_large`) and their validations.
The harness is label-free at test time, but a supervised column is what makes
the size of that advantage visible: the same comparison features, the same
labelled universe, learned weights instead of EM-estimated ones.

This script materialises one development file into the flat pair table the
supervised baseline reads:

  train_pairs.csv   label, title_left, title_right, description_left,
                    description_right, price_left, price_right

Only the fields the shipped WDC configuration compares are carried over. The
pairs are the published 2,500 development pairs (500 matches) of the `small`
size; the `train` size is a hyper-parameter of the supervised model, not a
property of the benchmark, so the smallest published one is the default.

Usage:
  unzip -p 80pair.zip wdcproducts80cc20rnd000un_train_small.json.gz > train.json.gz
  python3 prepare_train.py train.json.gz ../wdc-products
"""
import csv
import gzip
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    HERE, "wdcproducts80cc20rnd000un_train_small.json.gz"
)
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE

FIELDS = ["title", "description", "price"]
HEADER = ["label"] + [f"{field}_{side}" for field in FIELDS for side in ("left", "right")]


def value(row, field, side):
    raw = row.get(f"{field}_{side}")
    return "" if raw is None else str(raw)


def main():
    out_path = os.path.join(OUT, "train_pairs.csv")
    written = positives = 0
    with gzip.open(SRC, "rt", encoding="utf-8") as handle, open(
        out_path, "w", encoding="utf-8", newline=""
    ) as target:
        writer = csv.writer(target, quoting=csv.QUOTE_ALL, lineterminator="\n")
        writer.writerow(HEADER)
        for line in handle:
            row = json.loads(line)
            label = int(row.get("label", 0))
            positives += 1 if label == 1 else 0
            writer.writerow(
                [label] + [value(row, field, side) for field in FIELDS for side in ("left", "right")]
            )
            written += 1
    print(f"{out_path}: {written} pairs ({positives} positives)")


if __name__ == "__main__":
    main()
