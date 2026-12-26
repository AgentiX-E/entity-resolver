"""Download the MaDI-Bench base-task inputs used by the entity-matching board.

MaDI-Bench (Steiner, Peeters and Bizer, University of Mannheim, 2026,
arXiv:2606.30371, https://github.com/wbsg-uni-mannheim/MaDI-Bench) ships its
tasks as plain files. The board measures the entity-matching stage of four
base tasks (companies, games, music, products) and pins the commit below so a
rerun downloads the exact inputs the reported numbers were measured on.

Only the files the board reads are fetched: the gold schema mapping, the source
tables, and the held-out test and validation pair splits. The full repository
is ~1.8 GB; this subset is ~26 MB. The datasets stay out of git.

Usage:
  python3 benchmarks/datasets/madi-em/prepare.py [output_dir]
"""
import json
import os
import sys
import urllib.request

COMMIT = "062058d09c8abd97026e6d4e9908b433753f58d3"
RAW = f"https://raw.githubusercontent.com/wbsg-uni-mannheim/MaDI-Bench/{COMMIT}/use%20cases"

DOMAINS = {
    "companies": {
        "data": ["forbes.csv", "dbpedia.csv", "fullcontact.csv"],
        "pairs": [
            "forbes_2_dbpedia",
            "forbes_2_fullcontact",
        ],
    },
    "games": {
        "data": ["dbpedia.csv", "metacritic.csv", "sales.csv"],
        "pairs": [
            "dbpedia_2_metacritic",
            "dbpedia_2_sales",
        ],
    },
    "music": {
        "data": ["musicbrainz.csv", "discogs.csv", "lastfm.csv"],
        "pairs": [
            "musicbrainz_2_discogs",
            "musicbrainz_2_lastfm",
        ],
    },
    "products": {
        "data": ["dataset_1.json", "dataset_2.json", "dataset_3.json", "dataset_4.json"],
        "pairs": [
            "prod1_to_prod2",
            "prod1_to_prod3",
            "prod1_to_prod4",
        ],
    },
}

# The games metacritic validation split is published with the sides reversed.
REVERSED_VAL = {("games", "dbpedia_2_metacritic"): "metacritic_2_dbpedia_val.csv"}


def fetch(rel_path, target):
    url = f"{RAW}/{rel_path}".replace(" ", "%20")
    os.makedirs(os.path.dirname(target), exist_ok=True)
    for attempt in range(5):
        try:
            urllib.request.urlretrieve(url, target)
            return
        except Exception as error:  # retry transient 5xx from raw.githubusercontent
            if attempt == 4:
                raise
            print(f"retry {rel_path}: {error}")


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    for domain, spec in DOMAINS.items():
        files = ["schemamatching/sm_mapping_gold.json"]
        files += [f"data/{name}" for name in spec["data"]]
        for pair in spec["pairs"]:
            files.append(f"entitymatching/{pair}_test.csv")
            val = REVERSED_VAL.get((domain, pair), f"{pair}_val.csv")
            files.append(f"entitymatching/{val}")
        for rel in files:
            target = os.path.join(out, domain, rel)
            if os.path.exists(target) and os.path.getsize(target) > 0:
                continue
            fetch(f"{domain}/base/input/{rel}", target)
            print(f"downloaded {domain}/{rel}")
    print(f"MaDI-Bench inputs ready under {out} (commit {COMMIT})")


if __name__ == "__main__":
    main()
