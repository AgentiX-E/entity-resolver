"""Normalise the DBLP-Scholar CSVs for the benchmark harness.

The published Scholar.csv starts with a UTF-8 BOM and quoted header names.
Under latin-1 that BOM becomes three characters and the first column is read
as `i>?"id"`, which is not a valid SQL identifier and made the DuckDB linkage
path fail with a parser error. This script decodes both files as latin-1,
renames the mangled first column to `id` and writes clean UTF-8 copies.

Usage:
  unzip DBLP-Scholar.zip -d benchmarks/datasets/DBLP-Scholar
  python3 benchmarks/datasets/DBLP-Scholar/prepare.py
"""
import csv
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else HERE
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE


def clean(name, target):
    src = os.path.join(SRC, name)
    with open(src, newline="", encoding="latin-1") as handle:
        rows = list(csv.reader(handle))
    header = rows[0]
    header[0] = "id"
    with open(os.path.join(OUT, target), "w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(header)
        writer.writerows(rows[1:])
    print(f"{target}: {len(rows) - 1} rows, columns={header}")


clean("DBLP1.csv", "dblp1.csv")
clean("Scholar.csv", "scholar.csv")
