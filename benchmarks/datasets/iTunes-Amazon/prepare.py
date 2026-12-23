"""Prepare the iTunes-Amazon benchmark from the DeepMatcher fixed split.

iTunes-Amazon is published as two music-catalogue tables (iTunes 6,907 rows,
Amazon 55,923 rows) and a fixed pair-wise split (321 train / 109 valid / 109
test pairs). The tables already live in `benchmarks/datasets/` as
`Magellan-iTunes.csv` and `Magellan-Amazon.csv` (the same files, byte for
byte), so this script reads them in place and materialises the split in the
linkage-table form the harness already knows:

  left.csv             iTunes offers (ids prefixed `L`)
  right.csv            Amazon offers (ids prefixed `R`)
  positive_mapping.csv the 27 test-split matches
  labeled_pairs.csv    the 109 test pairs with their labels, so the harness
                       can score the pair-wise protocol on the labelled
                       universe instead of on unlabelled candidate pairs

Both tables number their rows from 0, so a bare id would make the pair key
ambiguous; the side prefix keeps the two id spaces disjoint and the linkage
keys orientation-preserving.

Usage:
  python3 prepare.py [source_dir] [output_dir]
"""
import csv
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DATASETS = os.path.dirname(HERE)
SRC = sys.argv[1] if len(sys.argv) > 1 else HERE
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE

FIELDS = [
    "Song_Name",
    "Artist_Name",
    "Album_Name",
    "Genre",
    "Price",
    "CopyRight",
    "Time",
    "Released",
]
SPLIT = "test.csv"


def load(path):
    with open(path, newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def write_table(path, side, target):
    prefix = "L" if side == "left" else "R"
    header = ["id"] + FIELDS
    rows = load(path)
    with open(os.path.join(OUT, target), "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=header)
        writer.writeheader()
        for row in rows:
            record = {"id": f"{prefix}{row['id']}"}
            for field in FIELDS:
                record[field] = row.get(field, "")
            writer.writerow(record)
    return len(rows)


def main():
    pairs = [
        (f"L{row['ltable_id']}", f"R{row['rtable_id']}", int(row["label"]))
        for row in load(os.path.join(SRC, SPLIT))
    ]

    os.makedirs(OUT, exist_ok=True)
    n_left = write_table(
        os.path.join(DATASETS, "Magellan-iTunes.csv"), "left", "left.csv"
    )
    n_right = write_table(
        os.path.join(DATASETS, "Magellan-Amazon.csv"), "right", "right.csv"
    )

    with open(os.path.join(OUT, "positive_mapping.csv"), "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["id_left", "id_right"])
        for lid, rid, label in sorted(pairs):
            if label == 1:
                writer.writerow([lid, rid])

    with open(os.path.join(OUT, "labeled_pairs.csv"), "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["id_left", "id_right", "label"])
        for lid, rid, label in sorted(pairs):
            writer.writerow([lid, rid, label])

    positives = sum(1 for _, _, label in pairs if label == 1)
    print(f"left={n_left} right={n_right} pairs={len(pairs)} positives={positives}")


if __name__ == "__main__":
    main()
