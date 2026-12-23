"""Convert the WDC Products pairwise split into linkage tables.

WDC Products is published as a pair-wise classification benchmark: 4,500
labelled pairs (500 matches, 4,000 non-matches) over ~1,000 offers per side.
The pipeline and the competitor harness are linkage matchers, so the split is
materialised as two tables plus the three files the harness already knows:

  left.csv            offers that appear as the left side of a pair
  right.csv           offers that appear as the right side of a pair
  positive_mapping.csv  the 500 labelled matches (the ground truth)
  labeled_pairs.csv     all 4,500 pairs with their label, so the harness can
                        score the pair-wise protocol on the labelled universe
                        instead of on unlabelled candidate pairs

Usage (80cc; the 50cc/20cc splits use the same script with their own _gs file
and output directory):
  curl -LO https://data.dws.informatik.uni-mannheim.de/largescaleproductcorpus/data/wdc-products/80pair.zip
  unzip -p 80pair.zip wdcproducts80cc20rnd000un_gs.json.gz > gs.json.gz
  python3 prepare.py gs.json.gz
  rm gs.json.gz 80pair.zip

The generated CSVs are committed, so the benchmark harness does not need the
download at run time.
"""
import csv
import gzip
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    HERE, "wdcproducts80cc20rnd000un_gs.json.gz"
)
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE

FIELDS = ["brand", "title", "description", "price", "priceCurrency"]


def offer(row, side):
    # Offers are reused across the two sides of the pair-wise split (990 ids
    # appear on both sides), so a bare id would make the pair key ambiguous:
    # (A, B) and (B, A) would collapse to the same key. The side prefix keeps
    # the two id spaces disjoint and the linkage keys orientation-preserving.
    record = {"id": f"{'L' if side == 'left' else 'R'}{row[f'id_{side}']}"}
    for field in FIELDS:
        value = row.get(f"{field}_{side}")
        record[field] = "" if value is None else str(value)
    return record


def main():
    left, right, pairs = {}, {}, []
    with gzip.open(SRC, "rt", encoding="utf-8") as handle:
        for line in handle:
            row = json.loads(line)
            lid, rid = f"L{row['id_left']}", f"R{row['id_right']}"
            left.setdefault(lid, offer(row, "left"))
            right.setdefault(rid, offer(row, "right"))
            pairs.append((lid, rid, int(row["label"])))

    os.makedirs(OUT, exist_ok=True)
    header = ["id"] + FIELDS
    for name, table in (("left.csv", left), ("right.csv", right)):
        with open(os.path.join(OUT, name), "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=header)
            writer.writeheader()
            for key in sorted(table):
                writer.writerow(table[key])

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
    print(
        f"left={len(left)} right={len(right)} pairs={len(pairs)} positives={positives}"
    )


if __name__ == "__main__":
    main()
