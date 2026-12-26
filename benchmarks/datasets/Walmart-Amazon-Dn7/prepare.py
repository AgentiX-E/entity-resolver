"""Prepare the Dn7 Walmart-Amazon benchmark from the DeepBlocker-derived split.

`Dn7` is the Walmart-Amazon dataset published with the clean-clean supervised
matching collection (Papadakis, Zenodo record 7252010, `magellanNewDatasets.tar.gz`,
`newDatasets/Dn7`). It carries 2,554 Walmart offers against 22,074 Amazon offers
with a different schema from the classic DeepMatcher board (title, modelno,
price, shipweight, brand, dimensions; no category) and a fixed pair-wise split
(26,050 train / 8,684 validation / 8,684 test pairs, 457 / 153 / 153 matches).

The archive double-encodes CSV quoting: every value arrives wrapped in literal
double quotes (`\"\"Draper ...\"\"`). Left in place those quotes become tokens in
the blocked representation; the raw archive scores 0.3087 F1 against 0.5734 once
the wrapping quote layer is removed. The script unwraps exactly that one layer
and leaves the value itself untouched.

Both tables number their rows from 0, so the side prefix keeps the two id spaces
disjoint; the labelled universe is the 8,684 test pairs.

Usage:
  python3 prepare.py [source_dir] [output_dir]
"""
import csv
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else HERE
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE

FIELDS = ["title", "modelno", "price", "shipweight", "brand", "dimensions"]
SPLIT = "test_set.csv"


def unwrap(value: str) -> str:
    value = (value or "").strip()
    if len(value) >= 2 and value[0] == '"' and value[-1] == '"':
        return value[1:-1].replace('""', '"')
    return value


def write_table(rows, side, target):
    prefix = "L" if side == "left" else "R"
    header = ["id"] + FIELDS
    with open(os.path.join(OUT, target), "w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(header)
        for row in rows:
            record = [f"{prefix}{row['id']}"] + [unwrap(row.get(field, "")) for field in FIELDS]
            writer.writerow(record)


def main():
    with open(os.path.join(SRC, "tableA.csv"), newline="", encoding="utf-8") as handle:
        left = list(csv.DictReader(handle))
    with open(os.path.join(SRC, "tableB.csv"), newline="", encoding="utf-8") as handle:
        right = list(csv.DictReader(handle))
    with open(os.path.join(SRC, SPLIT), newline="", encoding="utf-8") as handle:
        split = list(csv.DictReader(handle))
    pairs = [
        (f"L{row['left_id']}", f"R{row['right_id']}", int(str(row["label"]).strip()))
        for row in split
    ]

    os.makedirs(OUT, exist_ok=True)
    write_table(left, "left", "left.csv")
    write_table(right, "right", "right.csv")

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
    print(f"left={len(left)} right={len(right)} pairs={len(pairs)} positives={positives}")


if __name__ == "__main__":
    main()
