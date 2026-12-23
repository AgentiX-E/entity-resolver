"""Prepare the Walmart-Amazon benchmark from the DeepMatcher fixed split.

Walmart-Amazon is published by the Magellan/DeepMatcher group as two product
tables (Walmart 2,554 rows, Amazon 22,074 rows) and a fixed pair-wise split
(6,144 train / 2,049 valid / 2,049 test pairs). The split is the evaluation
universe used by the DeepMatcher and Ditto papers, so this script materialises
it in the linkage-table form the harness already knows:

  left.csv             Walmart offers (ids prefixed `L`)
  right.csv            Amazon offers (ids prefixed `R`)
  positive_mapping.csv the 193 test-split matches
  labeled_pairs.csv    the 2,049 test pairs with their labels, so the harness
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
SRC = sys.argv[1] if len(sys.argv) > 1 else HERE
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE

FIELDS = ["title", "category", "brand", "modelno", "price"]
SPLIT = "test.csv"


def load(path):
    with open(path, newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def write_table(rows, side, target):
    prefix = "L" if side == "left" else "R"
    header = ["id"] + FIELDS
    with open(os.path.join(OUT, target), "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=header)
        writer.writeheader()
        for row in rows:
            record = {"id": f"{prefix}{row['id']}"}
            for field in FIELDS:
                record[field] = row.get(field, "")
            writer.writerow(record)


def main():
    left = load(os.path.join(SRC, "tableA.csv"))
    right = load(os.path.join(SRC, "tableB.csv"))
    pairs = [
        (f"L{row['ltable_id']}", f"R{row['rtable_id']}", int(row["label"]))
        for row in load(os.path.join(SRC, SPLIT))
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
