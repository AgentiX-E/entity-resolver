"""Convert a WDC Products multi-class split into a dedupe table.

WDC Products publishes a multi-class formulation of every pair-wise split over
the same offers: 1,000 offers describing 500 products. The harness evaluates
clustering as pairwise decisions, so the split is materialised as:

  offers.csv           the 1,000 offers (id, brand, title, description, price, priceCurrency)
  cluster_labels.csv   id,cluster -- the ground-truth product of each offer
  positive_mapping.csv all within-cluster offer pairs (the 500 true pairs when
                       clusters are size 2), which is the ground truth the
                       linkage datasets also publish

The 1,000 offers are exactly the offers of the matching pair-wise split, so the
multi-class and pair-wise numbers measure the same records under the two
formulations.

Usage (80cc; the 50cc/20cc splits use the same script with their own _gs file
and output directory):
  unzip -p 80multi.zip wdcproductsmulti80cc20rnd000un_gs.json.gz > gs.json.gz
  python3 multi_prepare.py gs.json.gz ../../wdc-products-multi
  rm gs.json.gz
"""
import csv
import gzip
import json
import os
import sys

here = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    here, "wdcproductsmulti80cc20rnd000un_gs.json.gz"
)
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, "..", "wdc-products-multi")

FIELDS = ["brand", "title", "description", "price", "priceCurrency"]


def main():
    records = []
    with gzip.open(SRC, "rt", encoding="utf-8") as handle:
        for line in handle:
            row = json.loads(line)
            record = {"id": str(row["id"])}
            for field in FIELDS:
                value = row.get(field)
                record[field] = "" if value is None else str(value)
            record["_cluster"] = str(row["cluster_id"])
            records.append(record)

    clusters = {}
    for record in records:
        clusters.setdefault(record["_cluster"], []).append(record["id"])

    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "offers.csv"), "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["id"] + FIELDS)
        writer.writeheader()
        for record in sorted(records, key=lambda r: int(r["id"])):
            writer.writerow({k: record[k] for k in ["id"] + FIELDS})

    with open(os.path.join(OUT, "cluster_labels.csv"), "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["id", "cluster"])
        for record in sorted(records, key=lambda r: int(r["id"])):
            writer.writerow([record["id"], record["_cluster"]])

    pairs = []
    for cluster in sorted(clusters, key=int):
        members = sorted(clusters[cluster], key=int)
        for i in range(len(members)):
            for j in range(i + 1, len(members)):
                pairs.append((members[i], members[j]))

    with open(os.path.join(OUT, "positive_mapping.csv"), "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["id_left", "id_right"])
        for left, right in pairs:
            writer.writerow([left, right])

    print(f"offers={len(records)} clusters={len(clusters)} positives={len(pairs)}")


if __name__ == "__main__":
    main()
