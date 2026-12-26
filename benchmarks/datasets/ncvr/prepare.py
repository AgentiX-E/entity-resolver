"""
Prepare a labelled pair sample from the official NCVR 5-party archive.

The archive (University of Leipzig, Saeedi et al., CC BY 4.0) holds five
corrupted copies of one million North Carolina voter records. Each file is
`ncvr_numrec_1000000_modrec_2_ocp_20_myp_<k>_nump_5.csv` with columns
`recid,givenname,surname,suburb,postcode`; records sharing a `recid` are the
same person, so equality of `recid` is the ground truth.

The archive is 5M records; enumerating every pair is not a meaningful board,
so this script reads the first `--per-source` rows of each of the five files
(100,000 records at the default 20,000 per source), enumerates the
cross-source same-`recid` pairs as positives, samples random different-`recid`
pairs as negatives, and writes the same JSONL shape the OpenSanctions board
consumes, with entity properties so the shared projection can be reused:

    {"left": {"id": ..., "properties": {...}}, "right": ..., "judgement": ...}

Sampling is deterministic for a given `--seed`. No record value is printed.
"""
import argparse
import csv
import glob
import json
import os
import random
import re
import sys


def source_files(directory: str) -> list[str]:
    files = []
    for path in glob.glob(os.path.join(directory, "**", "*.csv"), recursive=True):
        match = re.search(r"myp_(\d+)_nump", os.path.basename(path))
        if match:
            files.append((int(match.group(1)), path))
    files.sort()
    if len(files) != 5:
        raise SystemExit(f"expected five 5Party CSV files under {directory}, found {len(files)}")
    return [path for _, path in files]


def load_records(files: list[str], per_source: int) -> list[dict]:
    records = []
    for source, path in enumerate(files):
        with open(path, newline="", encoding="utf-8") as stream:
            reader = csv.DictReader(stream)
            for row_number, row in enumerate(reader):
                if row_number >= per_source:
                    break
                given = (row.get("givenname") or "").strip()
                surname = (row.get("surname") or "").strip()
                suburb = (row.get("suburb") or "").strip()
                postcode = (row.get("postcode") or "").strip()
                full_name = " ".join(part for part in (given, surname) if part)
                properties = {}
                if full_name:
                    properties["name"] = [full_name]
                if given:
                    properties["firstName"] = [given]
                if surname:
                    properties["lastName"] = [surname]
                if suburb:
                    properties["address"] = [suburb]
                if postcode:
                    properties["postcode"] = [postcode]
                records.append(
                    {
                        "id": f"s{source}:{row_number}",
                        "source": source,
                        "recid": (row.get("recid") or "").strip(),
                        "properties": properties,
                    }
                )
    return records


def block_key(record: dict, prefix: int) -> str:
    names = record["properties"].get("lastName") or [""]
    return names[0][:prefix]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", required=True, help="directory holding the extracted 5Party CSV files")
    parser.add_argument("--per-source", type=int, default=20000)
    parser.add_argument("--pairs", type=int, default=20000)
    parser.add_argument("--positive-ratio", type=float, default=0.5)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--negative-mode",
        choices=["block", "random"],
        default="block",
        help="sample negatives from one blocking block (impostor pairs) or uniformly at random",
    )
    parser.add_argument("--block-prefix", type=int, default=3)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    files = source_files(args.dir)
    records = load_records(files, args.per_source)
    by_recid: dict[str, list[dict]] = {}
    for record in records:
        if record["recid"]:
            by_recid.setdefault(record["recid"], []).append(record)

    positive_candidates = []
    for recid in sorted(by_recid):
        group = by_recid[recid]
        for i in range(len(group)):
            for j in range(i + 1, len(group)):
                if group[i]["source"] != group[j]["source"]:
                    positive_candidates.append((group[i], group[j]))
    rng = random.Random(args.seed)
    rng.shuffle(positive_candidates)
    target_pos = min(len(positive_candidates), round(args.pairs * args.positive_ratio))
    positives = positive_candidates[:target_pos]
    target_neg = args.pairs - len(positives)

    block_of = {record["id"]: block_key(record, args.block_prefix) for record in records}
    blocks: dict[str, list[dict]] = {}
    for record in records:
        blocks.setdefault(block_of[record["id"]], []).append(record)

    negatives = []
    seen = set()
    attempts = 0
    while len(negatives) < target_neg and attempts < target_neg * 80:
        attempts += 1
        left = records[rng.randrange(len(records))]
        if args.negative_mode == "block":
            pool = blocks[block_of[left["id"]]]
            right = pool[rng.randrange(len(pool))]
        else:
            right = records[rng.randrange(len(records))]
        if left["id"] == right["id"] or left["recid"] == right["recid"]:
            continue
        key = (left["id"], right["id"]) if left["id"] < right["id"] else (right["id"], left["id"])
        if key in seen:
            continue
        seen.add(key)
        negatives.append((left, right))

    if args.negative_mode == "block":
        covered = sum(
            1
            for left, right in positive_candidates
            if block_of[left["id"]] == block_of[right["id"]]
        )
        print(
            f"blocking prefix {args.block_prefix}: positives sharing a block "
            f"{covered}/{len(positive_candidates)} ({covered / max(1, len(positive_candidates)):.3f})"
        )

    kept = 0
    positive_count = 0
    with open(args.out, "w", encoding="utf-8") as sink:
        for judgement, pairs in (("positive", positives), ("negative", negatives)):
            for left, right in pairs:
                sink.write(
                    json.dumps(
                        {
                            "left": {"id": left["id"], "properties": left["properties"]},
                            "right": {"id": right["id"], "properties": right["properties"]},
                            "judgement": judgement,
                        }
                    )
                    + "\n"
                )
                kept += 1
                if judgement == "positive":
                    positive_count += 1
    print(
        f"prepared {kept} pairs ({positive_count} positive, {kept - positive_count} negative) "
        f"from NCVR 5Party official archive; per-source {args.per_source}, seed {args.seed}"
    )
    return 0 if kept > 0 else 4


if __name__ == "__main__":
    raise SystemExit(main())
